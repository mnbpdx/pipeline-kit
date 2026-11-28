// Merges green risk:low PRs once they have soaked, and releases dead in-progress claims.
// No model involved.
// Tests: node --test .github/scripts/soak-merge.test.cjs
// Config (soak_hours, default_branch, after_merge) comes from .pipeline.yml on the default branch.

const { load } = require('./pipeline-config.cjs');
const { globToRegExp } = require('./risk-tier.cjs');

const HOLD_LABELS = ['mobile', 'human', 'review-before-merge', 'autonomy-paused'];
const PASSING = ['success', 'skipped', 'neutral'];

// Pure. Returns { ok: true } or { ok: false, why }.
//   pr      - REST pull request ({ draft, mergeable, labels:[{name}], created_at })
//   checks  - check runs on the head commit ({ status, conclusion })
//   statuses - commit statuses (e.g. a Vercel deploy): any `failure` or `error` holds the merge
//   headDate / readyDates - ISO dates: head commit, each ready_for_review event
function eligible({ pr, checks, statuses = [], headDate, readyDates = [], now = Date.now(), soakHours }) {
  const labels = pr.labels.map((l) => l.name);
  if (pr.draft) return { ok: false, why: 'draft' };
  if (!labels.includes('risk:low')) return { ok: false, why: 'not risk:low' };
  const hold = HOLD_LABELS.find((l) => labels.includes(l));
  if (hold) return { ok: false, why: `labeled ${hold}` };
  if (pr.mergeable !== true) return { ok: false, why: 'not mergeable (conflict or still computing)' };
  if (!checks.length) return { ok: false, why: 'no checks' };
  if (checks.some((c) => c.status !== 'completed' || !PASSING.includes(c.conclusion))) return { ok: false, why: 'checks not green' };
  if (statuses.some((s) => s.state === 'failure' || s.state === 'error')) return { ok: false, why: 'a commit status failed (for example a preview deploy)' };
  // A push or an undraft restarts the clock.
  const start = Math.max(...[pr.created_at, headDate, ...readyDates].filter(Boolean).map((d) => Date.parse(d)));
  if (now - start < soakHours * 3600e3) return { ok: false, why: 'still soaking' };
  return { ok: true };
}

// Pure. An `in-progress` issue untouched for claimHours with no open PR that says
// `Closes #N` is a dead claim: returns the issue numbers to release.
function deadClaims({ issues, prs, now = Date.now(), claimHours = 24 }) {
  const claimed = new Set();
  for (const pr of prs) for (const m of (pr.body || '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)) claimed.add(Number(m[1]));
  return issues
    .filter((i) => !i.pull_request && i.labels.some((l) => l.name === 'in-progress'))
    .filter((i) => !claimed.has(i.number) && now - Date.parse(i.updated_at) >= claimHours * 3600e3)
    .map((i) => i.number);
}

// Pure. A merge made with GITHUB_TOKEN fires no push event, so a project that needs a follow-up
// workflow (for example applying migrations) names it in `after_merge`. Returns the workflow
// file to dispatch, or null. `when_paths` (globs) limits it to PRs touching those files; empty = every merge.
function afterMergeWorkflow(files, afterMerge = {}) {
  const wf = afterMerge.dispatch_workflow;
  if (!wf) return null;
  const globs = [].concat(afterMerge.when_paths || []).filter(Boolean).map(globToRegExp);
  if (!globs.length) return wf;
  return files.some((f) => globs.some((re) => re.test(f))) ? wf : null;
}

async function run({ github, context, core, config = load(), dryRun = false }) {
  const { owner, repo } = context.repo;
  // Kill switch: any open issue or PR labeled autonomy-paused. A failed check throws, so nothing merges.
  const paused = await github.paginate(github.rest.issues.listForRepo, { owner, repo, labels: 'autonomy-paused', state: 'open', per_page: 1 });
  if (paused.length) { core.notice(`Paused by #${paused[0].number}`); return; }

  const prs = await github.paginate(github.rest.pulls.list, { owner, repo, state: 'open', per_page: 100 });

  const claimed = await github.paginate(github.rest.issues.listForRepo, { owner, repo, labels: 'in-progress', state: 'open', per_page: 100 });
  for (const n of deadClaims({ issues: claimed, prs })) {
    if (dryRun) { core.info(`dry run: would release stale claim on #${n}`); continue; }
    await github.rest.issues.removeLabel({ owner, repo, issue_number: n, name: 'in-progress' });
    await github.rest.issues.createComment({ owner, repo, issue_number: n, body: 'Claim released: no open PR with `Closes #' + n + '` and no activity for 24h.' });
    core.notice(`Released stale claim on #${n}`);
  }

  for (const listed of prs.filter((p) => p.base.ref === config.default_branch)) {
    // Cheap pre-filter: only risk:low PRs can merge, so skip the per-PR API calls for the rest.
    if (!listed.labels.some((l) => l.name === 'risk:low')) { core.info(`#${listed.number}: skip (not risk:low)`); continue; }
    let { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: listed.number });
    if (pr.mergeable == null) { // GitHub computes mergeability lazily; one retry
      await new Promise((r) => setTimeout(r, 3000));
      ({ data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: listed.number }));
    }
    const sha = pr.head.sha;
    const checks = await github.paginate(github.rest.checks.listForRef, { owner, repo, ref: sha, per_page: 100 }, (r) => r.data);
    const { data: combined } = await github.rest.repos.getCombinedStatusForRef({ owner, repo, ref: sha });
    const { data: commit } = await github.rest.repos.getCommit({ owner, repo, ref: sha });
    const events = await github.paginate(github.rest.issues.listEventsForTimeline, { owner, repo, issue_number: pr.number, per_page: 100 });
    const readyDates = events.filter((e) => e.event === 'ready_for_review').map((e) => e.created_at);
    const verdict = eligible({ pr, checks, statuses: combined.statuses, headDate: commit.commit.committer.date, readyDates, soakHours: config.soak_hours });
    if (!verdict.ok) { core.info(`#${pr.number}: skip (${verdict.why})`); continue; }
    if (dryRun) { core.info(`#${pr.number}: dry run, would merge`); continue; }
    await github.rest.pulls.merge({ owner, repo, pull_number: pr.number, merge_method: 'merge' });
    core.notice(`Merged #${pr.number}`);
    if (config.after_merge?.dispatch_workflow) {
      const files = await github.paginate(github.rest.pulls.listFiles, { owner, repo, pull_number: pr.number, per_page: 100 });
      const wf = afterMergeWorkflow(files.map((f) => f.filename), config.after_merge);
      if (wf) {
        await github.rest.actions.createWorkflowDispatch({ owner, repo, workflow_id: wf, ref: config.default_branch });
        core.notice(`Dispatched ${wf} after #${pr.number}`);
      }
    }
  }
}

module.exports = { eligible, deadClaims, afterMergeWorkflow, run };
