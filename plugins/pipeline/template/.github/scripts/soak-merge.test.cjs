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
