// Optional auto-release module: gates + plan for .github/workflows/auto-release.yml.
// Pure functions are unit-tested (node --test .github/scripts/auto-release.test.cjs);
// the CLI does the GitHub I/O with `gh api` (REST) and prints a markdown report.
// It decides whether to release and files/updates the single "Auto-release status"
// issue on refusal. It only RELEASES when repo variable RELEASE_ENABLED=true;
// otherwise it stays a dry run that never merges or pushes. Settings: `auto_release` and
// `release` in .pipeline.yml.
//   node .github/scripts/auto-release.cjs pre       -> writes needs_ci=true|false to $GITHUB_OUTPUT
//   node .github/scripts/auto-release.cjs final     -> reads CI_RESULT, reports, writes go=true|false
//   node .github/scripts/auto-release.cjs release   -> the real release (migrations, bump, promote, smoke test, tag)
//   node .github/scripts/auto-release.cjs announce -> optional webhook post (RELEASE_WEBHOOK_URL); never fails the run

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { load } = require('./pipeline-config.cjs');

const ISSUE_TITLE = 'Auto-release status';
const REASON_MARKER = /<!-- reasons:(\w+) -->/;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Settings come from .pipeline.yml; every key is optional. A project that leaves them out gets:
// weekly on Mondays at 10:00 UTC, no migrations, no smoke test, version_file bumped, commit-subject notes.
function settings(cfg = load()) {
  const a = cfg.auto_release || {};
  if (a.day && !WEEKDAYS.includes(a.day)) throw new Error(`auto_release.day must be one of ${WEEKDAYS.join(', ')} (or empty): got "${a.day}"`);
  if (a.timezone) new Intl.DateTimeFormat('en-US', { timeZone: a.timezone }); // throws on an unknown zone
  const list = (v) => [].concat(v || []).filter(Boolean);
  return {
    defaultBranch: cfg.default_branch,
    releaseBranch: cfg.release_branch,
    versionFile: (cfg.release || {}).version_file || 'package.json',
    product: a.product || cfg.project || 'this project',
    day: a.day === undefined ? 'Mon' : a.day, // '' = any weekday
    hour: a.hour === undefined || a.hour === '' ? 10 : Number(a.hour),
    timezone: a.timezone || 'UTC',
    prodUrl: a.prod_url || (cfg.deploy || {}).prod_url || '',
    smokePath: a.smoke_path || (cfg.deploy || {}).health_path || '/',
    // Hosts that post no GitHub deployment statuses (Coolify): poll this path until its body shows the new version.
    versionPath: a.version_path || (cfg.deploy || {}).version_path || '',
    deployTimeoutMinutes: Number(a.deploy_timeout_minutes || 20),
    assignee: a.assignee || process.env.RELEASE_ASSIGNEE || '',
    bumpCommand: a.bump_command || '',
    bumpFiles: list(a.bump_files),
    migrationsPath: a.migrations_path || '',
    migrateDryRun: a.migrate_dry_run_command || '',
    migrate: a.migrate_command || '',
    announceFormat: a.announce_format || 'discord',
    rollbackCommand: a.rollback_command || '', // runs when the smoke test fails; empty = no automatic rollback (never a git revert)
    blockingIssues: list(a.blocking_issue_titles), // open issues with these titles refuse a release (e.g. a failed dev migration run)
  };
}

// The hour (0-23) in a time zone.
function zonedHour(date, timeZone = 'UTC') {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hour12: false }).format(date)) % 24;
}

// The day (YYYY-MM-DD) a run belongs to. GitHub starts scheduled runs hours late, so a day lasts from
// `hour` until `hour` the next day: Monday's run still counts as Monday's when it starts at 5am on Tuesday.
function releaseSlot(date, { hour = 10, timezone = 'UTC' } = {}) {
  const day = new Date(`${zonedDate(date, timezone)}T00:00:00Z`);
  if (zonedHour(date, timezone) < hour) day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

// Weekly cadence: release only in this weekday's slot; '' = any day. Manual runs bypass.
function isReleaseDay(date, { day = 'Mon', hour = 10, timezone = 'UTC' } = {}) {
  if (!day) return true;
  return WEEKDAYS[(new Date(releaseSlot(date, { hour, timezone })).getUTCDay() + 6) % 7] === day;
}

// Once per release day: did a release reach the release branch in this slot? That covers both crons, a manual
// release, and a release that failed its smoke test. Other commits (a hotfix) don't count.
function alreadyShipped(now, commits, s) {
  return isReleaseDay(now, s) && commits.some((c) => /^Release v/.test(c.commit.message)
    && releaseSlot(new Date(c.commit.committer.date), s) === releaseSlot(now, s));
}

// A release that failed after it started leaves this in the status issue, so the day's other cron doesn't retry it.
const failedMarker = (slot) => `<!-- failed-slot:${slot} -->`;

// Every run rewrites the status issue, a dry run included, so the old marker has to be carried into the new body.
function keepFailedMarker(oldBody, newBody) {
  const [marker] = String(oldBody || '').match(/<!-- failed-slot:[\d-]+ -->/) || [];
  return !marker || newBody.includes('<!-- failed-slot:') ? newBody : `${marker}\n${newBody}`;
}

// The job can cross the slot's edge while it builds, so every step uses the time the `pre` step ran.
const runTime = () => new Date(process.env.AUTO_RELEASE_NOW || Date.now());

function nextVersion(current, minor) {
  const [maj, min, pat] = current.replace(/^v/, '').split('.').map(Number);
  return minor ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`;
}

// Commit subjects -> bullets. Drops merges, release bumps, and "(#N)" noise.
function notesFromSubjects(subjects) {
  const seen = new Set();
  const out = [];
  for (const s of subjects) {
    if (/^(Merge |Release v)/.test(s)) continue;
    const t = s.replace(/\s*\(#\d+\)\s*$/, '').trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

// Returns the reasons to refuse; empty list means go.
function refusals({ paused, aheadBy, ciResult, branch = 'dev', blockers = [], unshipped = '' }) {
  if (paused) return ['Kill switch is on (`autonomy-paused`).'];
  if (aheadBy === 0) return []; // nothing to release is not a refusal
  const r = blockers.map((t) => `Open issue "${t}" must be resolved first.`);
  if (unshipped) r.push(`An earlier release stopped halfway: v${unshipped} is on \`${branch}\` but never reached the release branch. Close its leftover release PR if one is open, then run Auto-release by hand with "release" ticked.`);
  if (ciResult !== 'success') r.push(`Verify commands on \`${branch}\` head did not pass (${ciResult || 'not run'}).`);
  return r;
}

function hash(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h.toString(16);
}

function gh(args, input) {
  return execFileSync('gh', ['api', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });
}
const ghJson = (args, input) => JSON.parse(gh(args, input) || 'null');

// Titles from `auto_release.blocking_issue_titles` that have an open issue (not a PR).
function blockingIssues(repo, s) {
  if (!s.blockingIssues.length) return [];
  const open = ghJson([`repos/${repo}/issues?state=open&per_page=100`]);
  return s.blockingIssues.filter((t) => open.some((i) => !i.pull_request && i.title === t));
}

// The kill switch pauses autonomous work only. A manual dispatch is an owner's direct ask
// (agents dispatch a release only after an owner's go), so it runs even while paused.
const isManualRun = (env = process.env) => env.GITHUB_EVENT_NAME === 'workflow_dispatch';
function pausedFor(killSwitchOn, manual) {
  return killSwitchOn && !manual;
}

function facts(repo, s) {
  const killSwitchOn = ghJson([`repos/${repo}/issues?labels=autonomy-paused&state=open&per_page=1`]).length > 0;
  const paused = pausedFor(killSwitchOn, isManualRun());
  const cmp = ghJson([`repos/${repo}/compare/${s.releaseBranch}...${s.defaultBranch}`]);
  const files = cmp.files || [];
  return {
    paused,
    killSwitchOn,
    blockers: blockingIssues(repo, s),
    aheadBy: cmp.ahead_by,
    subjects: cmp.commits.map((c) => c.commit.message.split('\n')[0]),
    migrations: s.migrationsPath ? files.map((f) => f.filename).filter((f) => f.startsWith(s.migrationsPath)) : [],
    truncated: files.length >= 300,
  };
}

function findIssue(repo) {
  const open = ghJson([`repos/${repo}/issues?state=open&per_page=100`]);
  return open.find((i) => !i.pull_request && i.title === ISSUE_TITLE);
}

function upsertIssue(repo, reasons, body) {
  const issue = findIssue(repo);
  const marker = `<!-- reasons:${hash(reasons.join('|'))} -->`;
  const full = keepFailedMarker(issue && issue.body, `${marker}\n${body}`);
  if (reasons.length) {
    if (!issue) {
      ghJson([`repos/${repo}/issues`, '-X', 'POST', '--input', '-'], JSON.stringify({ title: ISSUE_TITLE, body: full, labels: ['human'] }));
      return;
    }
    const changed = (issue.body.match(REASON_MARKER) || [])[1] !== hash(reasons.join('|'));
    ghJson([`repos/${repo}/issues/${issue.number}`, '-X', 'PATCH', '--input', '-'], JSON.stringify({ body: full }));
    ghJson([`repos/${repo}/issues/${issue.number}/labels`, '-X', 'POST', '--input', '-'], JSON.stringify({ labels: ['human'] }));
    if (changed) {
      ghJson([`repos/${repo}/issues/${issue.number}/comments`, '-X', 'POST', '--input', '-'], JSON.stringify({ body: `Still not releasing:\n\n${reasons.map((x) => `- ${x}`).join('\n')}` }));
    }
  } else if (issue) {
    ghJson([`repos/${repo}/issues/${issue.number}`, '-X', 'PATCH', '--input', '-'], JSON.stringify({ body: keepFailedMarker(issue.body, `${marker}\nClear as of ${new Date().toISOString()}.`) }));
    try { gh([`repos/${repo}/issues/${issue.number}/labels/human`, '-X', 'DELETE']); } catch { /* label already gone */ }
  }
}

// Expand-only guard for the migrations under `auto_release.migrations_path`: returns a reason per risky added file.
// A migration may carry `-- contract-approved: #PR` for an intentional drop/rename (#923); it
// is honoured only when `isApproved(PR)` confirms that PR merged as `risk:high`, so a human
// approved that exact change. Anything else still fails closed.
const UNSAFE_SQL = /\b(drop\s+(table|column|view|index|schema|function|type|policy|constraint)|rename\s+(to|column|constraint)|set\s+not\s+null|truncate|delete\s+from)\b/i;
const APPROVAL_MARKER = /^\s*--\s*contract-approved:\s*#(\d+)\b/;
function approvalOf(addedLines) {
  for (const l of addedLines) {
    const m = l.match(APPROVAL_MARKER);
    if (m) return Number(m[1]);
  }
  return null;
}
function unsafeMigrations(files, isApproved = () => false, dir = '') {
  const out = [];
  for (const f of files) {
    if (!dir || !f.filename.startsWith(dir)) continue;
    if (f.status !== 'added') { out.push(`\`${f.filename}\` was ${f.status}; released migrations must not change.`); continue; }
    if (f.patch === undefined) { out.push(`\`${f.filename}\` has no readable diff (too large).`); continue; }
    const lines = f.patch.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
    const added = lines.map((l) => l.replace(/--.*$/, '')).join('\n');
    const m = added.match(UNSAFE_SQL);
    if (!m) continue;
    const pr = approvalOf(lines);
    if (pr && isApproved(pr)) continue;
    out.push(`\`${f.filename}\` contains \`${m[0].trim()}\`; not expand-only.` + (pr ? ` (\`contract-approved: #${pr}\` was not accepted: #${pr} must be a merged \`risk:high\` PR.)` : ' To release it on purpose, add `-- contract-approved: #PR` naming the merged `risk:high` PR that approved it.'));
  }
  return out;
}

// Network check for the marker above: the named PR merged and carries `risk:high`.
function prApproved(repo, n) {
  try {
    const pr = ghJson([`repos/${repo}/pulls/${n}`]);
    return Boolean(pr.merged_at) && (pr.labels || []).some((l) => l.name === 'risk:high');
  } catch { return false; }
}

function zonedDate(date, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(date); // YYYY-MM-DD
}

const CATEGORIES = ['New', 'Improved', 'Fixed'];
const FALLBACK_NOTES = [{ category: 'Improved', items: ['Behind-the-scenes fixes and improvements.'] }];

const notesPrompt = (product) => `You write release notes for ${product}. Below are the commit subjects going into this release.
Write 2-5 user-facing bullet points summarizing what's new. Plain English, no jargon, no technical details, no PR numbers. Skip purely internal changes (docs, CI, refactors, tooling).
Group each bullet under "New", "Improved", or "Fixed" (in that order). Drop any group that has no bullets.
Reply with ONLY JSON: [{"category":"New","items":["..."]}]. If nothing is user-facing, reply [].`;

// Pure: validate/normalize the model's reply into release.json note groups, or null.
function parseNoteGroups(text) {
  let raw;
  try { raw = JSON.parse(String(text).match(/\[[\s\S]*\]/)[0]); } catch { return null; }
  if (!Array.isArray(raw)) return null;
  const groups = CATEGORIES.map((category) => {
    const g = raw.find((x) => x && x.category === category);
    const items = g && Array.isArray(g.items) ? g.items.filter((i) => typeof i === 'string' && i.trim()).map((i) => i.trim()) : [];
    return { category, items };
  }).filter((g) => g.items.length);
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return count >= 1 && count <= 8 ? groups : null;
}

// LLM-written notes (needs ANTHROPIC_API_KEY); falls back to commit subjects if the
// key is missing or the call/reply is bad, so a release is never blocked on this.
async function writeNotes(subjects, product = 'this project') {
  const clean = notesFromSubjects(subjects);
  const fallback = clean.length ? [{ category: 'Improved', items: clean.slice(0, 8) }] : FALLBACK_NOTES;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('ANTHROPIC_API_KEY not set — using commit subjects for notes.'); return fallback; }
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.RELEASE_NOTES_MODEL || 'claude-haiku-5-5',
        max_tokens: 4000, // headroom: the model may spend some on thinking before the text block
        messages: [{ role: 'user', content: `${notesPrompt(product)}\n\nCommits:\n${subjects.map((x) => `- ${x}`).join('\n')}` }],
      }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const body = await r.json();
    // The reply can lead with a `thinking` block, so take the first text block.
    const groups = parseNoteGroups((body.content || []).find((c) => c.type === 'text')?.text || '');
    if (groups) return groups;
    console.log('Model reply unusable — using commit subjects for notes.');
  } catch (e) { console.log(`Release-notes call failed (${e.message}) — using commit subjects.`); }
  return fallback;
}

function notesMarkdown(groups) {
  return groups.map((g) => `### ${g.category}\n${g.items.map((i) => `- ${i}`).join('\n')}`).join('\n\n');
}

// Pure: the notes groups handed to the bump (falls back so a release never has empty notes).
function noteGroups(notes) {
  return notes && notes.length ? notes : FALLBACK_NOTES;
}

// Pure: set `version` in a version file's text. JSON files keep their other keys; anything else is a plain VERSION file.
function withVersion(text, version, isJson) {
  if (!isJson) return `${version}\n`;
  return `${JSON.stringify({ ...JSON.parse(text), version }, null, 2)}\n`;
}

// Pure: should this run actually release?
function shouldRelease({ reasons, aheadBy, due, enabled }) {
  return enabled && due && aheadBy > 0 && reasons.length === 0;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Wait for the new deploy, then check that the smoke path serves 200. deployState() returns
// 'success' | 'failure' | 'pending': from GitHub deployment statuses (hosts that post them) or
// from versionDeployed() (hosts that don't, like Coolify).
async function smokeTest(base, deployState, { tries = 80, delayMs = 15000, path = '/login' } = {}) {
  let last = 'no response';
  for (let i = 0; i < tries; i++) {
    try {
      const state = await deployState();
      if (state === 'failure') return { ok: false, detail: 'the deployment failed' };
      if (state === 'success') {
        const res = await fetch(`${base}${path}`, { redirect: 'manual' });
        if (res.status === 200) return { ok: true };
        last = `${path} returned ${res.status}`;
      } else last = 'the new deployment never went live (still building, or the build failed)';
    } catch (e) { last = String(e.message || e); }
    await sleep(delayMs);
  }
  return { ok: false, detail: last };
}

// 'success' once `base + path` answers 200 with a body that contains `version`, else 'pending'.
// A failed build leaves the old container serving the old version, so it reads as pending until the timeout.
async function versionDeployed(base, path, version) {
  const res = await fetch(`${base}${path}`, { redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
  const exact = new RegExp(`(^|[^\\d.])${version.replace(/\./g, '\\.')}($|[^\\d.])`); // 1.2.3, not 1.2.30
  return res.status === 200 && exact.test(await res.text()) ? 'success' : 'pending';
}

// Latest GitHub deployment status for a commit (hosts like Vercel post these).
function deployStateFor(repo, sha) {
  const deps = ghJson([`repos/${repo}/deployments?sha=${sha}&per_page=10`]) || [];
  let pending = true;
  for (const d of deps) {
    const [st] = ghJson([`repos/${repo}/deployments/${d.id}/statuses?per_page=1`]) || [];
    if (!st) continue;
    if (st.state === 'success') return 'success';
    if (st.state === 'failure' || st.state === 'error') pending = false;
  }
  return deps.length && !pending ? 'failure' : 'pending';
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const post = (repo, path, body, method = 'POST') => ghJson([`repos/${repo}/${path}`, '-X', method, '--input', '-'], JSON.stringify(body));

function stillPaused(repo) {
  if (isManualRun()) return false;
  return ghJson([`repos/${repo}/issues?labels=autonomy-paused&state=open&per_page=1`]).length > 0;
}

function mergePr(repo, number, title) {
  post(repo, `pulls/${number}/merge`, { merge_method: 'merge', commit_title: title }, 'PUT');
}

// Run a configured shell command with the workflow's environment (secrets arrive as env vars).
function sh(command, env = {}) {
  execFileSync('bash', ['-c', command], { stdio: 'inherit', env: { ...process.env, ...env } });
}

// Failure ping to the same webhook as the announcement (RELEASE_WEBHOOK_URL). Never throws.
async function notifyFailure(text) {
  const hook = process.env.RELEASE_WEBHOOK_URL;
  if (!hook) return;
  const s = settings();
  const msg = `${s.product.split(',')[0]} release problem: ${text}`.slice(0, 1800);
  const payload = s.announceFormat === 'text' ? { text: msg } : { content: msg };
  try { await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); } catch { /* the status issue still has it */ }
}

async function release() {
  const repo = process.env.GITHUB_REPOSITORY;
  const s = settings();
  const f = facts(repo, s);
  const cmp = ghJson([`repos/${repo}/compare/${s.releaseBranch}...${s.defaultBranch}`]);
  const refuse = (reasons, heading = 'Release aborted before changing anything.') => {
    const body = `${failedMarker(releaseSlot(runTime(), s))}\n**${heading}**\n${reasons.map((r) => `- ${r}`).join('\n')}`;
    console.log(body);
    upsertIssue(repo, reasons, body);
    process.exitCode = 1;
    return notifyFailure(reasons.join(' '));
  };
  if (stillPaused(repo)) return refuse(['Kill switch turned on during the run (`autonomy-paused`).']);
  const unsafe = unsafeMigrations(cmp.files || [], (n) => prApproved(repo, n), s.migrationsPath);
  if (f.truncated) unsafe.push('Diff has 300+ files; too big to verify migrations automatically.');
  if (unsafe.length) return refuse(unsafe);

  const isJson = s.versionFile.endsWith('.json');
  const current = readVersion(s.versionFile);
  const version = nextVersion(current, false);
  const tag = `v${version}`;
  const date = zonedDate(new Date(), s.timezone);
  const notes = noteGroups(await writeNotes(f.subjects, s.product));
  const md = notesMarkdown(notes);

  // 1. Migrations first: expand-only, so the running release keeps working.
  if (f.migrations.length && s.migrate) {
    console.log('Migrations the release will apply:', f.migrations.join(', '));
    if (s.migrateDryRun) {
      try {
        // Preview first: a failure here (bad connection, history mismatch) stops before anything changes.
        sh(s.migrateDryRun);
      } catch {
        return refuse(['The migration dry run failed. Nothing was changed or merged. Check the run log.']);
      }
    }
    if (stillPaused(repo)) return refuse(['Kill switch turned on before the migrations were applied (`autonomy-paused`). Nothing was changed.']);
    console.log('Applying migrations.');
    try {
      sh(s.migrate);
    } catch {
      return refuse(['The migration command failed. Nothing was merged. Check the run log; fix forward before retrying.']);
    }
  }

  // 2. Version bump through a PR into the default branch.
  const assign = (n) => { if (s.assignee) post(repo, `issues/${n}`, { assignees: [s.assignee] }, 'PATCH'); };
  let bump;
  try {
    const branch = `auto-release/${tag}`;
    git('config', 'user.name', 'github-actions[bot]');
    git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
    git('switch', '-c', branch);
    if (s.bumpCommand) {
      // The project's own bump (version file, changelog, ...). It gets VERSION, TAG, DATE and the notes as files.
      const notesJson = `${process.env.RUNNER_TEMP || '/tmp'}/release-notes.json`;
      fs.writeFileSync(notesJson, JSON.stringify(notes));
      sh(s.bumpCommand, { VERSION: version, TAG: tag, DATE: date, NOTES_JSON_FILE: notesJson, NOTES_MD: md });
    } else {
      fs.writeFileSync(s.versionFile, withVersion(fs.readFileSync(s.versionFile, 'utf8'), version, isJson));
    }
    git('add', ...(s.bumpFiles.length ? s.bumpFiles : [s.versionFile]));
    git('commit', '-m', `Release ${tag}`);
    git('push', 'origin', branch);
    bump = post(repo, 'pulls', { title: `Release ${tag} (version bump)`, head: branch, base: s.defaultBranch, body: `Automated version bump and notes for ${tag}.\n\n${md}` });
    assign(bump.number);
    mergePr(repo, bump.number, `Release ${tag} (#${bump.number})`);
  } catch (e) {
    return refuse([`The version bump failed: ${e.message}.`, f.migrations.length && s.migrate ? '**Migrations were already applied**; nothing else changed or merged.' : 'Nothing was merged.'], 'Release aborted.');
  }

  // 3. Promote the default branch to the release branch.
  if (stillPaused(repo)) return refuse(['Kill switch turned on before promoting to the release branch (`autonomy-paused`). The version bump is merged on the default branch' + (f.migrations.length && s.migrate ? '; migrations were already applied.' : '.')], 'Release stopped.');
  const promo = post(repo, 'pulls', { title: `Release ${tag}`, head: s.defaultBranch, base: s.releaseBranch, body: `${md}\n\n_Opened and merged by .github/workflows/auto-release.yml._` });
  assign(promo.number);
  mergePr(repo, promo.number, `Release ${tag} (#${promo.number})`);
  const mergeSha = ghJson([`repos/${repo}/pulls/${promo.number}`]).merge_commit_sha;

  // 4. Smoke test; roll back on failure. No prod_url = no smoke test.
  const smoke = s.prodUrl
    ? await smokeTest(s.prodUrl,
      s.versionPath ? () => versionDeployed(s.prodUrl, s.versionPath, version) : async () => deployStateFor(repo, mergeSha),
      { path: s.smokePath, tries: Math.ceil((s.deployTimeoutMinutes * 60000) / 15000) })
    : (console.log('auto_release.prod_url not set — skipping the smoke test.'), { ok: true });
  if (!smoke.ok) {
    // A git revert of the release merge is NOT a rollback: dev's commits stay ancestors of the release branch,
    // so the next release would silently leave them out. Roll back the deployment instead, or ask a human.
    let rolledBack = false;
    if (s.rollbackCommand) {
      try { sh(s.rollbackCommand, { TAG: tag, MERGE_SHA: mergeSha }); rolledBack = true; } catch (e) { console.error('Rollback failed:', e.message); }
    }
    const reasons = [`${tag} failed the post-deploy smoke test (${smoke.detail}).`,
      rolledBack ? 'Rolled the deployment back with `auto_release.rollback_command`. The release branch still has the merge; fix forward on the default branch.'
        : s.rollbackCommand ? '**Rollback command FAILED.** Production may be serving a broken release. Roll back by hand.'
        : '**No automatic rollback is configured (`auto_release.rollback_command`).** Production may be serving a broken release: roll back the deployment by hand, then fix forward.',
      f.migrations.length && s.migrate ? 'Applied migrations stay (expand-only).' : ''].filter(Boolean);
    upsertIssue(repo, reasons, reasons.map((r) => `- ${r}`).join('\n'));
    process.exitCode = 1;
    await notifyFailure(reasons.join(' '));
    return;
  }

  // 5. Tag + GitHub release, hand the result to the announce step, clear status.
  const rel2 = post(repo, 'releases', { tag_name: tag, target_commitish: mergeSha, name: tag, body: md });
  const notesMd = `${process.env.RUNNER_TEMP || '/tmp'}/release-notes.md`;
  fs.writeFileSync(notesMd, md);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\nurl=${rel2.html_url}\nnotes_file=${notesMd}\n`);
  const body = `Released ${tag}: ${rel2.html_url}`;
  console.log(body);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${body}\n`);
  upsertIssue(repo, [], body);
}

// Optional hook: post the release to a webhook (RELEASE_WEBHOOK_URL). Discord embed by default;
// `announce_format: text` sends {"text": ...} for Slack-style webhooks. Never fails the run.
async function announce() {
  const hook = process.env.RELEASE_WEBHOOK_URL;
  if (!hook) return console.log('RELEASE_WEBHOOK_URL not configured — skipping announcement');
  const s = settings();
  const { RELEASE_TAG: tag, RELEASE_URL: url, RELEASE_NOTES_FILE: file } = process.env;
  const md = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const payload = s.announceFormat === 'text'
    ? { text: `${s.product.split(',')[0]} ${tag}: ${url}\n\n${md}` }
    : { embeds: [{ title: `${s.product.split(',')[0]} ${tag}`, url, description: md, color: 6577151 }] };
  try {
    await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  } catch { console.log('Announcement failed (the release itself succeeded).'); }
}

const parseVersion = (file, text) => (file.endsWith('.json') ? JSON.parse(text).version : text.trim());
const readVersion = (file) => parseVersion(file, fs.readFileSync(file, 'utf8'));
// null when the branch doesn't have the file yet (a project's first release).
function versionOn(repo, file, branch) {
  try {
    const { content } = ghJson([`repos/${repo}/contents/${file}?ref=${branch}`]);
    return parseVersion(file, Buffer.from(content, 'base64').toString('utf8'));
  } catch (e) {
    if (/"status":\s*"404"/.test(String(e.stdout))) return null;
    throw e; // unknown: fail closed
  }
}

async function main(mode) {
  if (mode === 'announce') return announce();
  const repo = process.env.GITHUB_REPOSITORY;
  const s = settings();
  if (mode === 'release') return release(); // `final` just said go; don't judge the time again
  const now = runTime();
  if (mode === 'pre' && process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, `AUTO_RELEASE_NOW=${now.toISOString()}\n`);
  if (process.env.GITHUB_EVENT_NAME === 'schedule') {
    const slot = releaseSlot(now, s);
    const since = new Date(now - 25 * 3600e3).toISOString(); // a slot is at most 25 hours (DST)
    const recent = ghJson([`repos/${repo}/commits?sha=${s.releaseBranch}&since=${since}&per_page=100`]);
    const failed = ((findIssue(repo) || {}).body || '').includes(failedMarker(slot));
    if (failed || alreadyShipped(now, recent, s)) {
      console.log(`Skipping: the ${slot} release already ${failed ? 'failed; see the status issue' : 'went out'}.`);
      if (mode === 'pre') fs.appendFileSync(process.env.GITHUB_OUTPUT, 'needs_ci=false\n');
      return;
    }
  }
  const f = facts(repo, s);
  if (mode === 'pre') {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `needs_ci=${!f.paused && f.aheadBy > 0}\n`);
    return;
  }
  const ciResult = process.env.CI_RESULT || '';
  const current = readVersion(s.versionFile);
  const manual = isManualRun();
  // A scheduled run must not retry a half-done release: each try would merge one more version bump.
  const shipped = manual ? current : versionOn(repo, s.versionFile, s.releaseBranch);
  const unshipped = shipped && shipped !== current ? current : '';
  const reasons = refusals({ paused: f.paused, aheadBy: f.aheadBy, ciResult, branch: s.defaultBranch, blockers: f.blockers, unshipped });
  // Read-only migration dry run on every run with something to release (not only release day), so a broken
  // secret or migration history shows up days early. Applies nothing.
  if (!f.paused && f.aheadBy > 0 && !reasons.length && s.migrateDryRun) {
    try { sh(s.migrateDryRun); } catch { reasons.push('The migration dry run failed (connection or migration history). Nothing was changed. Check the run log.'); }
  }
  // A manual run is a dry run unless its "release" box was ticked (MANUAL_RELEASE=true); ticking it also bypasses the weekday rule.
  const dueNow = manual ? process.env.MANUAL_RELEASE === 'true' : isReleaseDay(now, s);
  const lines = [];
  if (f.aheadBy === 0) {
    lines.push(`Nothing to release: \`${s.defaultBranch}\` has no commits ahead of \`${s.releaseBranch}\`.`);
  } else if (reasons.length) {
    lines.push('**Would NOT release.**', ...reasons.map((r) => `- ${r}`));
  } else {
    const version = nextVersion(current, false);
    const due = manual ? (dueNow ? 'manual run with "release" ticked' : 'manual run without "release" ticked') : dueNow ? `it's ${s.day || 'a weekday'}, release day` : `not release day (releases go out ${s.day}s)`;
    // Say truthfully what this run does; the first line is decided below once `go` is known.
    lines.push(`**VERDICT_PLACEHOLDER v${version}** (${due}) — ${f.aheadBy} commit(s) ahead of \`${s.releaseBranch}\`.`, '', '### Notes (from commit subjects)', ...notesFromSubjects(f.subjects).map((n) => `- ${n}`));
    if (f.migrations.length) lines.push('', '### Migrations the release would apply', ...f.migrations.map((m) => `- \`${m}\``));
  }
  const enabled = process.env.RELEASE_ENABLED === 'true';
  const go = shouldRelease({ reasons, aheadBy: f.aheadBy, due: dueNow, enabled });
  if (f.aheadBy > 0 && !reasons.length && !enabled) lines.push('', '_Dry run: set repo variable `RELEASE_ENABLED=true` to let this release for real._');
  if (f.killSwitchOn && manual) lines.push('', '_The kill switch (`autonomy-paused`) is on, but it only pauses scheduled runs; this manual run goes ahead._');
  if (go) lines.unshift('# RELEASING FOR REAL', '');
  else if (f.aheadBy > 0 && !reasons.length) lines.unshift(`# DRY RUN: nothing will be released${manual && enabled ? ' (tick "release" to release)' : ''}`, '');
  const vi = lines.findIndex((l) => l.includes('VERDICT_PLACEHOLDER'));
  if (vi >= 0) lines[vi] = lines[vi].replace('VERDICT_PLACEHOLDER', go ? 'Releasing' : dueNow && enabled ? 'Would release' : 'Would not release yet');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `go=${go}\n`);
  // A real release was due but a gate refused it: tell the owner now, not only via the status issue.
  if (enabled && dueNow && f.aheadBy > 0 && reasons.length && !f.paused) await notifyFailure(`Release not started: ${reasons.join(' ')}`);
  const body = lines.join('\n');
  console.log(body);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${body}\n`);
  upsertIssue(repo, reasons, `${body}\n\n_Updated ${new Date().toISOString()} by .github/workflows/auto-release.yml (${go ? 'releasing' : 'dry run'})._`);
}

if (require.main === module) Promise.resolve(main(process.argv[2])).catch((e) => { console.error(e); process.exit(1); });

module.exports = { isManualRun, pausedFor, notifyFailure, settings, parseNoteGroups, writeNotes, deployStateFor, versionDeployed, unsafeMigrations, approvalOf, noteGroups, withVersion, shouldRelease, notesMarkdown, smokeTest, isReleaseDay, releaseSlot, alreadyShipped, keepFailedMarker, zonedHour, nextVersion, notesFromSubjects, refusals, hash };
