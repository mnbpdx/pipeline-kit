// pipeline-kit feedback module: in-app feedback -> GitHub issue. The app owns the UI and the route
// wiring; this file owns everything behind them. Plain JS, no dependencies (Node 20+ fetch and crypto),
// framework-free: the app passes in its database (anything with pg's `query(sql, params)`), the
// signed-in user, and its public URL. Contract and setup: the module's README.md.
import { createHmac, timingSafeEqual } from "node:crypto";

export const CATEGORIES = [
  { id: "bug", label: "Bug", labels: ["bug"] },
  { id: "idea", label: "Idea", labels: ["enhancement"] },
  { id: "confusing", label: "Confusing", labels: ["confusing"] },
];
export const BASE_LABEL = "feedback";
export const DISCUSS_LABEL = "human"; // "Talk this through with me first"
export const REVIEW_LABEL = "review-before-merge"; // "Let me check the preview before it merges"

export const MAX_TEXT = 4000;
export const HOURLY_CAP = 30; // per user: a backstop against a stuck tab, not a real limit
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const SCREENSHOT_PATH = "/api/feedback/screenshot"; // + /<id>/<n>?sig=...

/** Feedback is on when the issue token and repo are set (`FEEDBACK_GITHUB_TOKEN`, `FEEDBACK_GITHUB_REPO`). */
export function isEnabled(env = process.env) {
  return Boolean(env.FEEDBACK_GITHUB_TOKEN && env.FEEDBACK_GITHUB_REPO);
}

export function isCategory(v) {
  return CATEGORIES.some((c) => c.id === v);
}

export function labelsFor({ category, discuss, review }) {
  const cat = CATEGORIES.find((c) => c.id === category);
  return [
    BASE_LABEL,
    ...(cat ? cat.labels : []),
    ...(discuss === true ? [DISCUSS_LABEL] : []),
    ...(review === true ? [REVIEW_LABEL] : []),
  ];
}

/** Keeps only short string fields the client may send: url, viewport, userAgent, appVersion, commit. */
export function sanitizeContext(v) {
  if (!v || typeof v !== "object") return {};
  const out = {};
  for (const k of ["url", "viewport", "userAgent", "appVersion", "commit"]) {
    if (typeof v[k] === "string" && v[k]) out[k] = v[k].slice(0, 500);
  }
  return out;
}

/** `[feedback] <first line, up to 70 chars>`. */
export function toIssueTitle(raw) {
  const first = String(raw).trim().split("\n")[0].trim();
  const clipped = first.length > 70 ? `${first.slice(0, 70).trimEnd()}…` : first;
  return `[feedback] ${clipped || "no description"}`;
}

/** The user's text as a blockquote, with @mentions and #refs defused so they don't ping or cross-link. */
export function toIssueMarkdown(raw) {
  return String(raw)
    .trim()
    .slice(0, MAX_TEXT)
    .replace(/(^|[\s(])@([a-zA-Z0-9][a-zA-Z0-9-]*)/g, "$1`@$2`")
    .replace(/(^|[\s(])#(\d+)/g, "$1`#$2`")
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");
}

/** `[{ imageData: base64, mediaType }]` -> valid images only (allowed type, non-empty, under the cap). */
export function parseImages(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const e of raw.slice(0, MAX_IMAGES)) {
    if (!e || typeof e.imageData !== "string" || !IMAGE_TYPES.includes(e.mediaType)) continue;
    const bytes = Buffer.from(e.imageData, "base64");
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) continue;
    out.push({ bytes, mediaType: e.mediaType });
  }
  return out;
}

export function sign(id, n, secret) {
  return createHmac("sha256", secret).update(`${id}/${n}`).digest("base64url");
}

export function verify(id, n, sig, secret) {
  if (!secret || typeof sig !== "string") return false;
  const want = Buffer.from(sign(id, n, secret));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function screenshotUrl(baseUrl, id, n, secret) {
  return `${baseUrl.replace(/\/$/, "")}${SCREENSHOT_PATH}/${id}/${n}?sig=${sign(id, n, secret)}`;
}

function issueBody(text, urls, ctx, reporter, baseUrl) {
  const shots = urls.map((u, i) => `\n\n![screenshot ${i + 1}](${u})`).join("");
  const rows = [
    ["App", baseUrl],
    ["Route", ctx.url],
    ["Viewport", ctx.viewport],
    ["User agent", ctx.userAgent],
    ["Reporter", reporter],
    ["App version", ctx.appVersion],
    ["Commit", ctx.commit],
  ].filter(([, v]) => v);
  return `${toIssueMarkdown(text)}${shots}\n\n---\n\n${rows.map(([k, v]) => `- **${k}:** ${v}`).join("\n")}`;
}

const res = (status, body) => ({ status, body });

/**
 * Handle one submission. Stores it first (so nothing is lost if GitHub is down), stores any
 * screenshots, then files the issue. Returns `{ status, body }` for the app to send as JSON.
 *   payload:  the request JSON: { text, category, context?, images?, discuss?, review? }
 *   userKey:  a stable id for the signed-in user (rate limit); reporter: what the issue shows (e.g. email)
 *   db:       { query(sql, params) } (a pg Pool or client); baseUrl: the app's public URL
 */
export async function fileFeedback({ payload, userKey, reporter, db, baseUrl, env = process.env, fetchImpl = fetch }) {
  if (!isEnabled(env)) return res(503, { error: "not_configured" });
  const { text, category, context, images, discuss, review } = payload ?? {};
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT || !isCategory(category)) {
    return res(400, { error: "bad_request" });
  }
  const ctx = sanitizeContext(context);

  const { rows: [{ n: recent }] } = await db.query(
    "select count(*)::int as n from feedback where user_key = $1 and created_at > now() - interval '1 hour'",
    [String(userKey)],
  );
  if (recent >= HOURLY_CAP) return res(429, { error: "rate_limited" });

  const { rows: [{ id }] } = await db.query(
    "insert into feedback (user_key, category, body, context) values ($1, $2, $3, $4) returning id",
    [String(userKey), category, text.trim(), JSON.stringify(ctx)],
  );

  // Screenshots are best-effort: without a signing secret, or on a bad image, the text still goes.
  const sent = Array.isArray(images) ? images.length : 0;
  const urls = [];
  const secret = env.FEEDBACK_SIGNING_SECRET;
  if (secret) {
    for (const [i, img] of parseImages(images).entries()) {
      try {
        await db.query(
          "insert into feedback_screenshots (feedback_id, n, media_type, bytes) values ($1, $2, $3, $4)",
          [id, i + 1, img.mediaType, img.bytes],
        );
        urls.push(screenshotUrl(baseUrl, id, i + 1, secret));
      } catch {
        // counted in screenshotsFailed
      }
    }
  }

  let issue;
  try {
    const r = await fetchImpl(`https://api.github.com/repos/${env.FEEDBACK_GITHUB_REPO}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.FEEDBACK_GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: toIssueTitle(text),
        body: issueBody(text, urls, ctx, reporter, baseUrl),
        labels: labelsFor({ category, discuss, review }),
      }),
    });
    if (!r.ok) throw new Error(`GitHub ${r.status}`);
    issue = await r.json();
  } catch {
    return res(502, { error: "send_failed", id });
  }
  // The issue exists now: a failed bookkeeping write must not make the reporter retry and file it twice.
  try {
    await db.query("update feedback set issue_number = $2, issue_url = $3 where id = $1", [id, issue.number, issue.html_url]);
  } catch (err) {
    console.error(`feedback: issue #${issue.number} filed but row ${id} not updated`, err);
  }
  return res(200, { ok: true, url: issue.html_url, screenshotsFailed: sent - urls.length });
}

/**
 * Serve one screenshot for `GET <SCREENSHOT_PATH>/<id>/<n>?sig=...`. Public (GitHub and agents
 * aren't app users), so the signature is the only key. Returns `{ status, headers?, body? }`.
 */
export async function serveScreenshot({ id, n, sig, db, env = process.env }) {
  const num = Number(n);
  if (!/^[0-9a-f-]{36}$/i.test(String(id)) || !Number.isInteger(num) || !verify(id, num, sig, env.FEEDBACK_SIGNING_SECRET)) {
    return { status: 404 };
  }
  const { rows } = await db.query(
    "select media_type, bytes from feedback_screenshots where feedback_id = $1 and n = $2",
    [id, num],
  );
  if (!rows[0]) return { status: 404 };
  return {
    status: 200,
    headers: { "Content-Type": rows[0].media_type, "Cache-Control": "private, max-age=31536000, immutable" },
    body: rows[0].bytes,
  };
}
