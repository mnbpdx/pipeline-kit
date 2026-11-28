// node --test .github/scripts/soak-merge.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { eligible, deadClaims } = require('./soak-merge.cjs');

const now = Date.parse('2026-01-10T12:00:00Z');
const base = () => ({
  pr: { draft: false, mergeable: true, created_at: '2026-01-01T00:00:00Z', labels: [{ name: 'risk:low' }] },
  checks: [{ status: 'completed', conclusion: 'success' }, { status: 'completed', conclusion: 'skipped' }],
  headDate: '2026-01-01T00:00:00Z', readyDates: [], now, soakHours: 48,
});
const why = (over) => eligible({ ...base(), ...over }).why;

test('green, soaked risk:low merges', () => assert.equal(eligible(base()).ok, true));
test('draft holds', () => assert.equal(why({ pr: { ...base().pr, draft: true } }), 'draft'));
test('risk:high never merges', () => assert.equal(why({ pr: { ...base().pr, labels: [{ name: 'risk:high' }] } }), 'not risk:low'));
test('no risk label never merges', () => assert.equal(why({ pr: { ...base().pr, labels: [] } }), 'not risk:low'));
test('hold labels', () => {
  for (const l of ['mobile', 'human', 'review-before-merge', 'autonomy-paused']) {
    assert.equal(why({ pr: { ...base().pr, labels: [{ name: 'risk:low' }, { name: l }] } }), `labeled ${l}`);
  }
});
test('conflict or unknown mergeable', () => {
  assert.match(why({ pr: { ...base().pr, mergeable: false } }), /not mergeable/);
  assert.match(why({ pr: { ...base().pr, mergeable: null } }), /not mergeable/);
});
test('red, pending or missing checks', () => {
  assert.equal(why({ checks: [] }), 'no checks');
  assert.equal(why({ checks: [{ status: 'completed', conclusion: 'failure' }] }), 'checks not green');
  assert.equal(why({ checks: [{ status: 'in_progress', conclusion: null }] }), 'checks not green');
});
test('a recent push restarts the soak', () => assert.equal(why({ headDate: '2026-01-09T12:00:00Z' }), 'still soaking'));
test('an undraft restarts the soak', () => assert.equal(why({ readyDates: ['2026-01-10T00:00:00Z'] }), 'still soaking'));
test('exactly soak_hours old merges', () => assert.equal(eligible({ ...base(), headDate: '2026-01-08T12:00:00Z' }).ok, true));

const issue = (n, over = {}) => ({ number: n, updated_at: '2026-01-08T00:00:00Z', labels: [{ name: 'in-progress' }], ...over });
test('stale claim with no PR is released', () => assert.deepEqual(deadClaims({ issues: [issue(5)], prs: [], now }), [5]));
test('claim with an open Closes PR is kept', () => assert.deepEqual(deadClaims({ issues: [issue(5)], prs: [{ body: 'Closes #5' }], now }), []));
test('recent claim is kept', () => assert.deepEqual(deadClaims({ issues: [issue(5, { updated_at: '2026-01-10T06:00:00Z' })], prs: [], now }), []));
test('PRs are never treated as claims', () => assert.deepEqual(deadClaims({ issues: [issue(5, { pull_request: {} })], prs: [], now }), []));

const { afterMergeWorkflow, run } = require('./soak-merge.cjs');
test('afterMergeWorkflow: off by default, path-limited, or every merge', () => {
  assert.equal(afterMergeWorkflow(['a.js'], {}), null);
  assert.equal(afterMergeWorkflow(['a.js'], { dispatch_workflow: 'm.yml', when_paths: ['db/migrations/**'] }), null);
  assert.equal(afterMergeWorkflow(['a.js', 'db/migrations/1.sql'], { dispatch_workflow: 'm.yml', when_paths: ['db/migrations/**'] }), 'm.yml');
  assert.equal(afterMergeWorkflow(['a.js'], { dispatch_workflow: 'm.yml', when_paths: [] }), 'm.yml');
});

// A fake Octokit: one soaked, green risk:low PR touching a migration.
function fakeGithub({ paused = false, files = ['db/migrations/1.sql'] } = {}) {
  const calls = [];
  const rest = {
    issues: { listForRepo: 'issues', listEventsForTimeline: 'events', removeLabel: async () => {}, createComment: async () => {} },
    pulls: {
      list: 'prs', listFiles: 'files',
      get: async () => ({ data: { number: 7, draft: false, mergeable: true, created_at: '2026-01-01T00:00:00Z', head: { sha: 's' }, labels: [{ name: 'risk:low' }], base: { ref: 'dev' } } }),
      merge: async (a) => { calls.push(['merge', a.pull_number]); },
    },
    checks: { listForRef: 'checks' },
    repos: { getCombinedStatusForRef: async () => ({ data: { statuses: [] } }), getCommit: async () => ({ data: { commit: { committer: { date: '2026-01-01T00:00:00Z' } } } }) },
    actions: { createWorkflowDispatch: async (a) => { calls.push(['dispatch', a.workflow_id, a.ref]); } },
  };
  const paginate = async (fn) => {
    if (fn === 'issues') return paused ? [{ number: 804 }] : [];
    if (fn === 'prs') return [{ number: 7, base: { ref: 'dev' }, labels: [{ name: 'risk:low' }] }];
    if (fn === 'checks') return [{ status: 'completed', conclusion: 'success' }];
    if (fn === 'files') return files.map((filename) => ({ filename }));
    return [];
  };
  return { github: { rest, paginate }, calls };
}
const ctx = { repo: { owner: 'o', repo: 'r' } };
const core = { notice() {}, info() {} };
const cfg = { default_branch: 'dev', soak_hours: 48, after_merge: { dispatch_workflow: 'migrate-dev.yml', when_paths: ['db/migrations/**'] } };

test('run merges, then dispatches the after_merge workflow when its paths changed', async () => {
  const { github, calls } = fakeGithub();
  await run({ github, context: ctx, core, config: cfg });
  assert.deepEqual(calls, [['merge', 7], ['dispatch', 'migrate-dev.yml', 'dev']]);
});
test('run does not dispatch when no matching path changed', async () => {
  const { github, calls } = fakeGithub({ files: ['src/a.js'] });
  await run({ github, context: ctx, core, config: cfg });
  assert.deepEqual(calls, [['merge', 7]]);
});
test('dry run neither merges nor dispatches', async () => {
  const { github, calls } = fakeGithub();
  await run({ github, context: ctx, core, config: cfg, dryRun: true });
  assert.deepEqual(calls, []);
});
test('kill switch stops everything', async () => {
  const { github, calls } = fakeGithub({ paused: true });
  await run({ github, context: ctx, core, config: cfg });
  assert.deepEqual(calls, []);
});

test('run skips non-risk:low PRs without extra API calls', async () => {
  const { github, calls } = fakeGithub();
  let gets = 0;
  const get = github.rest.pulls.get;
  github.rest.pulls.get = async (a) => { gets++; return get(a); };
  const paginate = github.paginate;
  github.paginate = async (fn, p) => (fn === 'prs' ? [{ number: 8, base: { ref: 'dev' }, labels: [{ name: 'risk:high' }] }] : paginate(fn, p));
  await run({ github, context: ctx, core, config: cfg });
  assert.equal(gets, 0);
  assert.deepEqual(calls, []);
});

test('a failed commit status (e.g. preview deploy) holds the merge; pending or success does not', () => {
  assert.match(why({ statuses: [{ state: 'failure' }] }), /commit status failed/);
  assert.match(why({ statuses: [{ state: 'error' }] }), /commit status failed/);
  assert.equal(eligible({ ...base(), statuses: [{ state: 'success' }, { state: 'pending' }] }).ok, true);
});
