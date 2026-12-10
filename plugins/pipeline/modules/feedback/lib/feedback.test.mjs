import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fileFeedback, serveScreenshot, labelsFor, toIssueTitle, toIssueMarkdown, parseImages,
  sanitizeContext, sign, verify, isEnabled, HOURLY_CAP,
} from "./feedback.mjs";

const ID = "11111111-2222-3333-4444-555555555555";
const env = { FEEDBACK_GITHUB_TOKEN: "t", FEEDBACK_GITHUB_REPO: "o/r", FEEDBACK_SIGNING_SECRET: "s" };
const png = { imageData: Buffer.from("png bytes").toString("base64"), mediaType: "image/png" };

// A fake pg: records rows in memory, answers the module's few queries.
function fakeDb({ recent = 0 } = {}) {
  const db = { feedback: [], shots: [], updates: [] };
  db.query = async (sql, p) => {
    if (sql.startsWith("select count")) return { rows: [{ n: recent }] };
    if (sql.startsWith("insert into feedback ")) { db.feedback.push(p); return { rows: [{ id: ID }] }; }
    if (sql.startsWith("insert into feedback_screenshots")) { db.shots.push(p); return { rows: [] }; }
    if (sql.startsWith("update feedback")) { db.updates.push(p); return { rows: [] }; }
    if (sql.startsWith("select media_type")) {
      const s = db.shots.find(([id, n]) => id === p[0] && n === p[1]);
      return { rows: s ? [{ media_type: s[2], bytes: s[3] }] : [] };
    }
    throw new Error(`unexpected sql: ${sql}`);
  };
  return db;
}
function fakeFetch(ok = true) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok, status: ok ? 201 : 500, json: async () => ({ number: 7, html_url: "https://github.com/o/r/issues/7" }) };
  };
  f.calls = calls;
  return f;
}
const run = (over = {}) => fileFeedback({
  payload: { text: "Button is broken", category: "bug" }, userKey: "u1", reporter: "a@b.c",
  db: fakeDb(), baseUrl: "https://app.example.com/", env, fetchImpl: fakeFetch(), ...over,
});

test("labels: base, category, discuss and review", () => {
  assert.deepEqual(labelsFor({ category: "idea" }), ["feedback", "enhancement"]);
  assert.deepEqual(labelsFor({ category: "bug", discuss: true, review: true }), ["feedback", "bug", "human", "review-before-merge"]);
  assert.deepEqual(labelsFor({ category: "confusing", discuss: "yes" }), ["feedback", "confusing"]);
});

test("title and body text", () => {
  assert.equal(toIssueTitle("  first line\nsecond"), "[feedback] first line");
  assert.equal(toIssueTitle(""), "[feedback] no description");
  assert.ok(toIssueTitle("x".repeat(100)).endsWith("…"));
  assert.equal(toIssueMarkdown("hi @mark see #12\nok"), "> hi `@mark` see `#12`\n> ok");
});

test("context keeps only known short strings", () => {
  assert.deepEqual(sanitizeContext({ url: "/x", evil: "y", viewport: 3 }), { url: "/x" });
  assert.deepEqual(sanitizeContext(null), {});
});

test("images: type, size and count caps", () => {
  const big = { imageData: Buffer.alloc(6 * 1024 * 1024).toString("base64"), mediaType: "image/png" };
  const gif = { ...png, mediaType: "image/gif" };
  assert.equal(parseImages([png, gif, big, png]).length, 1); // 4th is past MAX_IMAGES
  assert.equal(parseImages("nope").length, 0);
});

test("signatures", () => {
  const s = sign(ID, 1, "k");
  assert.ok(verify(ID, 1, s, "k"));
  assert.ok(!verify(ID, 2, s, "k"));
  assert.ok(!verify(ID, 1, s, "other"));
  assert.ok(!verify(ID, 1, s, undefined));
  assert.ok(!verify(ID, 1, undefined, "k"));
});

test("off without token or repo", async () => {
  assert.equal(isEnabled({ FEEDBACK_GITHUB_TOKEN: "t" }), false);
  assert.equal((await run({ env: {} })).status, 503);
});

test("rejects bad payloads", async () => {
  assert.equal((await run({ payload: { text: " ", category: "bug" } })).status, 400);
  assert.equal((await run({ payload: { text: "x", category: "rant" } })).status, 400);
  assert.equal((await run({ payload: null })).status, 400);
});

test("rate limited", async () => {
  assert.equal((await run({ db: fakeDb({ recent: HOURLY_CAP }) })).status, 429);
});

test("files the issue with screenshots and context", async () => {
  const db = fakeDb(), f = fakeFetch();
  const r = await run({
    db, fetchImpl: f,
    payload: { text: "Broken @x", category: "bug", review: true, images: [png, { ...png, mediaType: "image/gif" }], context: { url: "/tasks" } },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, url: "https://github.com/o/r/issues/7", screenshotsFailed: 1 });
  assert.equal(f.calls[0].url, "https://api.github.com/repos/o/r/issues");
  const { title, body, labels } = f.calls[0].body;
  assert.equal(title, "[feedback] Broken @x");
  assert.deepEqual(labels, ["feedback", "bug", "review-before-merge"]);
  assert.match(body, /^> Broken `@x`/);
  assert.ok(body.includes(`https://app.example.com/api/feedback/screenshot/${ID}/1?sig=${sign(ID, 1, "s")}`));
  assert.match(body, /\*\*Route:\*\* \/tasks/);
  assert.match(body, /\*\*Reporter:\*\* a@b.c/);
  assert.equal(db.shots.length, 1);
  assert.deepEqual(db.updates[0], [ID, 7, "https://github.com/o/r/issues/7"]);
});

test("no signing secret: text still goes, screenshots counted as failed", async () => {
  const db = fakeDb();
  const r = await run({ db, env: { ...env, FEEDBACK_SIGNING_SECRET: "" }, payload: { text: "x", category: "idea", images: [png] } });
  assert.equal(r.body.screenshotsFailed, 1);
  assert.equal(db.shots.length, 0);
});

test("GitHub down: 502, row kept", async () => {
  const db = fakeDb();
  const r = await run({ db, fetchImpl: fakeFetch(false) });
  assert.deepEqual([r.status, r.body], [502, { error: "send_failed", id: ID }]);
  assert.equal(db.feedback.length, 1);
  assert.equal(db.updates.length, 0);
});

test("serves a screenshot only with a valid signature", async () => {
  const db = fakeDb();
  await run({ db, payload: { text: "x", category: "bug", images: [png] } });
  const ok = await serveScreenshot({ id: ID, n: "1", sig: sign(ID, 1, "s"), db, env });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers["Content-Type"], "image/png");
  assert.equal(ok.body.toString(), "png bytes");
  assert.equal((await serveScreenshot({ id: ID, n: "1", sig: "bad", db, env })).status, 404);
  assert.equal((await serveScreenshot({ id: ID, n: "2", sig: sign(ID, 2, "s"), db, env })).status, 404);
  assert.equal((await serveScreenshot({ id: "x'; drop", n: "1", sig: "s", db, env })).status, 404);
});

test("issue filed but the row update fails: still 200", async () => {
  const db = fakeDb();
  const q = db.query;
  db.query = async (sql, p) => { if (sql.startsWith("update")) throw new Error("pool timeout"); return q(sql, p); };
  const err = console.error; console.error = () => {};
  try { assert.equal((await run({ db })).status, 200); } finally { console.error = err; }
});
