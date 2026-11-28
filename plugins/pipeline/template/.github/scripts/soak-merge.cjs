// Merges green risk:low PRs once they have soaked. No model involved.
// Tests: node --test .github/scripts/soak-merge.test.cjs
// Config (soak_hours, default_branch) comes from .pipeline.yml on the default branch.

const { load } = require('./pipeline-config.cjs');

const HOLD_LABELS = ['mobile', 'human', 'review-before-merge', 'autonomy-paused'];
const PASSING = ['success', 'skipped', 'neutral'];

// Pure. Returns { ok: true } or { ok: false, why }.
//   pr      - REST pull request ({ draft, mergeable, labels:[{name}], created_at })
//   checks  - check runs on the head commit ({ status, conclusion })
//   headDate / readyDates - ISO dates: head commit, each ready_for_review event
function eligible({ pr, checks, headDate, readyDates = [], now = Date.now(), soakHours }) {
  const labels = pr.labels.map((l) => l.name);
  if (pr.draft) return { ok: false, why: 'draft' };
  if (!labels.includes('risk:low')) return { ok: false, why: 'not risk:low' };
  const hold = HOLD_LABELS.find((l) => labels.includes(l));
  if (hold) return { ok: false, why: `labeled ${hold}` };
  if (pr.mergeable !== true) return { ok: false, why: 'not mergeable (conflict or still computing)' };
  if (!checks.length) return { ok: false, why: 'no checks' };
  if (checks.some((c) => c.status !== 'completed' || !PASSING.includes(c.conclusion))) return { ok: false, why: 'checks not green' };
  // A push or an undraft restarts the clock.
  const start = Math.max(...[pr.created_at, headDate, ...readyDates].filter(Boolean).map((d) => Date.parse(d)));
  if (now - start < soakHours * 3600e3) return { ok: false, why: 'still soaking' };
  return { ok: true };
}

async function run({ github, context, core, config = load() }) {
  const { owner, repo } = context.repo;
  // Kill switch: any open issue or PR labeled autonomy-paused. A failed check throws, so nothing merges.
  const paused = await github.paginate(github.rest.issues.listForRepo, { owner, repo, labels: 'autonomy-paused', state: 'open', per_page: 1 });
  if (paused.length) { core.notice(`Paused by #${paused[0].number}`); return; }

  const prs = await github.paginate(github.rest.pulls.list, { owner, repo, state: 'open', base: config.default_branch, per_page: 100 });
  for (const listed of prs) {
    const { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: listed.number });
    const sha = pr.head.sha;
    const checks = await github.paginate(github.rest.checks.listForRef, { owner, repo, ref: sha, per_page: 100 }, (r) => r.data);
    const { data: commit } = await github.rest.repos.getCommit({ owner, repo, ref: sha });
    const events = await github.paginate(github.rest.issues.listEventsForTimeline, { owner, repo, issue_number: pr.number, per_page: 100 });
    const readyDates = events.filter((e) => e.event === 'ready_for_review').map((e) => e.created_at);
    const verdict = eligible({ pr, checks, headDate: commit.commit.committer.date, readyDates, soakHours: config.soak_hours });
    if (!verdict.ok) { core.info(`#${pr.number}: skip (${verdict.why})`); continue; }
    await github.rest.pulls.merge({ owner, repo, pull_number: pr.number, merge_method: 'merge' });
    core.notice(`Merged #${pr.number}`);
  }
}

module.exports = { eligible, run };
