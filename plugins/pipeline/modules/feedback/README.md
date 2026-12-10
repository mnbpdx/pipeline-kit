# Feedback module (optional)

An in-app "Send feedback" form that files a GitHub issue, so testers report from the screen they're on and the issue lands in the pipeline with the right labels. The kit owns the plumbing; the app owns the form, so it matches the app's own UI.

## What it does

The app's form POSTs `{ text, category, context?, images?, discuss?, review? }`. `lib/feedback.mjs` (`fileFeedback`):

1. Checks it (text up to 4,000 chars, category `bug` | `idea` | `confusing`) and rate-limits each user to 30 an hour.
2. Stores it in Postgres first, so nothing is lost if GitHub is down (a row with no `issue_number` never reached GitHub).
3. Stores up to 3 screenshots (JPEG, PNG or WebP, 5 MB each) in Postgres too, each served at a signed, unguessable URL on the app: no storage service, and GitHub and agents can open it without an app login.
4. Opens an issue titled `[feedback] <first line>`: the text as a quote (@mentions and #refs defused), the screenshots, then the app URL, route, viewport, browser, reporter, version and commit.

Labels: always `feedback`; `bug`, `enhancement` or `confusing` by category; `human` when the reporter ticks "talk this through with me first"; `review-before-merge` when they tick "let me check the preview before it merges". The `AGENTS.md` rules then handle each (`human` waits for the owner, `review-before-merge` holds the PR, and agents look at the screenshots before planning).

## Add it to an app

1. **Code.** Copy `lib/feedback.mjs` and `lib/feedback.d.mts` into the app (e.g. `lib/feedback/`), and `db/migrations/feedback.sql` into its migrations with the next number.
2. **Routes** (Next.js shown; any framework works the same way). The handlers take the app's database (anything with pg's `query(sql, params)`), the signed-in user and the app's public URL:

   ```ts
   // app/api/feedback/route.ts: GET tells the form whether to show itself; POST files the report
   import { fileFeedback, isEnabled } from "@/lib/feedback/feedback.mjs";
   export async function GET() { return Response.json({ enabled: isEnabled() }); }
   export async function POST(req: Request) {
     const user = await requireUser(req);               // the app's own auth; 401 without a user
     const payload = await req.json().catch(() => null);
     const { status, body } = await fileFeedback({
       payload, userKey: user.id, reporter: user.email, db: getPool(), baseUrl: process.env.APP_URL!,
     });
     return Response.json(body, { status });
   }

   // app/api/feedback/screenshot/[id]/[n]/route.ts: public, the signature is the key
   import { serveScreenshot } from "@/lib/feedback/feedback.mjs";
   export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
     const { id, n } = await params;
     const r = await serveScreenshot({ id, n, sig: new URL(req.url).searchParams.get("sig"), db: getPool() });
     return new Response(r.body ? new Uint8Array(r.body) : null, { status: r.status, headers: r.headers });
   }
   ```

   `baseUrl` is the app's public address in that environment (prod, dev or the preview), since the screenshots live in that environment's database. Keep the screenshot route outside any login wall.
3. **Form.** Build it in the app's own style. What has worked: a "Send feedback" item in the main menu, hidden when `GET /api/feedback` says `enabled: false`; one text box; Bug / Idea / Confusing pills (Bug first); the two tick boxes above; up to three screenshots from the photo library, re-encoded on the device to JPEG around 1600 px so the request stays small; `context` filled in automatically (`location.pathname`, viewport, `navigator.userAgent`, app version, commit); and a success state that links to the issue and says if a screenshot didn't make it.
4. **Labels.** Create `feedback` and `confusing` (`bug`, `enhancement`, `human` and `review-before-merge` come with the template).
5. **Secrets**, set in Coolify on prod, dev and previews (never in the repo, chat or the cloud environment):
   - `FEEDBACK_GITHUB_TOKEN`: a fine-grained token scoped to this one repo with only **Issues: Read and write** (https://github.com/settings/personal-access-tokens/new). Unset = the form hides itself.
   - `FEEDBACK_GITHUB_REPO`: `owner/name`.
   - `FEEDBACK_SIGNING_SECRET`: a random string (`openssl rand -base64 32`), different per environment. Unset = text only, no screenshots.
6. **Check.** Send one report from the dev deploy with a screenshot: the issue appears with its labels, and its screenshot link opens.

The cloud environment needs the app's domain in its allowed hosts (already a kit setup step) so agents can download screenshots.
