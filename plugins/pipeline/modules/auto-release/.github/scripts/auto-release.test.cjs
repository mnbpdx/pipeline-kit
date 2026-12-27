const test = require('node:test');
const assert = require('node:assert/strict');
const { isManualRun, pausedFor, settings, isReleaseDay, releaseSlot, alreadyShipped, keepFailedMarker, zonedHour, nextVersion, notesFromSubjects, refusals, unsafeMigrations, approvalOf, noteGroups, withVersion, shouldRelease, notesMarkdown, smokeTest, versionDeployed, parseNoteGroups, writeNotes } = require('./auto-release.cjs');
const { withDefaults } = require('./pipeline-config.cjs');
const PT = 'America/Los_Angeles';

test('zonedHour handles DST', () => {
  assert.equal(zonedHour(new Date('2026-07-01T17:00:00Z'), PT), 10); // PDT
  assert.equal(zonedHour(new Date('2026-11-05T18:00:00Z'), PT), 10); // PST
  assert.equal(zonedHour(new Date('2026-11-05T17:00:00Z'), PT), 9);
  assert.equal(zonedHour(new Date('2026-11-05T17:00:00Z')), 17); // UTC by default
});

test('nextVersion', () => {
  assert.equal(nextVersion('0.19.0', false), '0.19.1');
  assert.equal(nextVersion('v0.19.3', true), '0.20.0');
});

test('notesFromSubjects drops merges, release bumps, PR numbers, dupes', () => {
  assert.deepEqual(
    notesFromSubjects(['Merge branch x', 'Release v0.19.0', 'Add thing (#12)', 'Add thing', 'Fix bug']),
    ['Add thing', 'Fix bug'],
  );
});

test('refusals', () => {
  assert.deepEqual(refusals({ paused: false, aheadBy: 0, ciResult: '' }), []);
  assert.equal(refusals({ paused: true, aheadBy: 3, ciResult: 'success' }).length, 1);
  assert.equal(refusals({ paused: false, aheadBy: 3, ciResult: 'failure' }).length, 1);
  assert.deepEqual(refusals({ paused: false, aheadBy: 3, ciResult: 'success' }), []);
});

test('isReleaseDay follows the configured weekday and zone', () => {
  const o = { day: 'Mon', timezone: PT };
  assert.equal(isReleaseDay(new Date('2026-11-09T18:00:00Z'), o), true); // Mon 10am PST
  assert.equal(isReleaseDay(new Date('2026-11-10T18:00:00Z'), o), false);
  assert.equal(isReleaseDay(new Date('2026-11-10T03:00:00Z'), o), true); // Mon evening PST
  assert.equal(isReleaseDay(new Date('2026-11-10T18:00:00Z'), { day: '' }), true); // any weekday
});

test('a release day runs from 10am to 10am, so late runs still count', () => {
  const o = { day: 'Mon', hour: 10, timezone: PT };
  const due = (iso) => isReleaseDay(new Date(iso), o);
  assert.equal(due('2026-12-28T17:00:00Z'), false); // Mon 9am PST: the early cron, on time
  assert.equal(due('2026-12-28T18:00:00Z'), true); // Mon 10am
  assert.equal(due('2026-12-15T13:12:31Z'), true); // a real run: Monday's, started Tue 5:12am
  assert.equal(due('2026-12-29T17:59:00Z'), true); // Tue 9:59am
  assert.equal(due('2026-12-29T18:00:00Z'), false); // Tue 10am: Tuesday's own run
  assert.equal(due('2026-07-06T17:00:00Z'), true); // Mon 10am PDT
  assert.equal(due('2026-07-07T16:59:00Z'), true);
  assert.equal(due('2026-07-07T17:00:00Z'), false);
  assert.equal(releaseSlot(new Date('2027-01-01T12:00:00Z'), o), '2026-12-31'); // across a year end
});

test('a half-done release is refused, not retried', () => {
  const [reason] = refusals({ paused: false, aheadBy: 3, ciResult: 'success', unshipped: '0.26.8' });
  assert.match(reason, /v0\.26\.8 is on `dev`/);
  assert.deepEqual(refusals({ paused: false, aheadBy: 3, ciResult: 'success', unshipped: '' }), []);
});

test('alreadyShipped: once per release day', () => {
  const o = { day: 'Mon', hour: 10, timezone: PT };
  const at = (date, message = 'Release v1.2.3 (#9)') => [{ commit: { message, committer: { date } } }];
  const late = new Date('2026-12-29T13:00:00Z'); // Tue 5am PST, still Monday's slot
  assert.equal(alreadyShipped(late, at('2026-12-28T22:00:00Z'), o), true); // released Mon 2pm
  assert.equal(alreadyShipped(late, at('2026-12-28T17:30:00Z'), o), false); // Mon 9:30am: before the slot
  assert.equal(alreadyShipped(late, at('2026-12-28T22:00:00Z', 'Fix login (#8)'), o), false); // a hotfix
  assert.equal(alreadyShipped(late, [], o), false);
  const wed = new Date('2026-12-30T20:00:00Z'); // other days still get their dry run
  assert.equal(alreadyShipped(wed, at('2026-12-30T19:00:00Z'), o), false);
});

const DIR = 'db/migrations/';
const mig = (filename, patch, status = 'added') => ({ filename, patch, status });

test('a rewrite of the status issue keeps the failed-release marker', () => {
  const failed = '<!-- reasons:a -->\n<!-- failed-slot:2026-12-28 -->\n**Release aborted.**';
  const dryRun = keepFailedMarker(failed, '<!-- reasons:b -->\nClear.');
  assert.match(dryRun, /<!-- failed-slot:2026-12-28 -->/);
  assert.equal(keepFailedMarker(dryRun, 'next rewrite'), '<!-- failed-slot:2026-12-28 -->\nnext rewrite');
  const newer = '<!-- failed-slot:2027-01-04 -->\nfailed again';
  assert.equal(keepFailedMarker(failed, newer), newer); // the newer failure replaces the old one
  assert.equal(keepFailedMarker(undefined, 'first body'), 'first body');
});

test('unsafeMigrations allows expand-only SQL, flags the rest', () => {
  assert.deepEqual(unsafeMigrations([mig('db/migrations/1_a.sql', '+ALTER TABLE t ADD COLUMN c text;\n+CREATE INDEX i ON t(c);'), mig('app/x.ts', '+drop table')], undefined, DIR), []);
  assert.deepEqual(unsafeMigrations([mig('db/migrations/2_b.sql', '+DROP TABLE t;')]), []); // no migrations_path = guard off
  assert.equal(unsafeMigrations([mig('db/migrations/2_b.sql', '+ALTER TABLE t DROP COLUMN c;')], undefined, DIR).length, 1);
  assert.equal(unsafeMigrations([mig('db/migrations/3_c.sql', '+ALTER TABLE t ALTER COLUMN c SET NOT NULL;')], undefined, DIR).length, 1);
  assert.equal(unsafeMigrations([mig('db/migrations/4_d.sql', '+-- drop table later\n+SELECT 1;')], undefined, DIR).length, 0);
  assert.equal(unsafeMigrations([mig('db/migrations/1_a.sql', '+x', 'modified')], undefined, DIR).length, 1);
  assert.equal(unsafeMigrations([mig('db/migrations/5_e.sql', undefined)], undefined, DIR).length, 1);
});

test('noteGroups falls back when notes are empty; withVersion keeps other JSON keys', () => {
  const groups = [{ category: 'New', items: ['Did a thing'] }];
  assert.equal(noteGroups(groups), groups);
  assert.equal(noteGroups([])[0].items.length, 1);
  assert.equal(notesMarkdown(groups), '### New\n- Did a thing');
  assert.equal(withVersion('{"name":"x","version":"0.1.0"}', '0.1.1', true), '{\n  "name": "x",\n  "version": "0.1.1"\n}\n');
  assert.equal(withVersion('0.1.0\n', '0.1.1', false), '0.1.1\n');
});

test('parseNoteGroups keeps New/Improved/Fixed order, drops junk, rejects bad replies', () => {
  const good = 'Here you go: [{"category":"Fixed","items":["A"]},{"category":"New","items":["B"," "]},{"category":"Other","items":["C"]}]';
  assert.deepEqual(parseNoteGroups(good), [{ category: 'New', items: ['B'] }, { category: 'Fixed', items: ['A'] }]);
  assert.equal(parseNoteGroups('[]'), null);
  assert.equal(parseNoteGroups('not json'), null);
  assert.equal(parseNoteGroups(JSON.stringify([{ category: 'New', items: Array(9).fill('x') }])), null);
});

test('writeNotes uses the model reply, else commit subjects', async () => {
  const realFetch = globalThis.fetch;
  const realKey = process.env.ANTHROPIC_API_KEY;
  const subjects = ['Add widget (#1)', 'Fix thing'];
  try {
    delete process.env.ANTHROPIC_API_KEY;
    assert.deepEqual(await writeNotes(subjects), [{ category: 'Improved', items: ['Add widget', 'Fix thing'] }]);
    process.env.ANTHROPIC_API_KEY = 'k';
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: '[{"category":"New","items":["You can add widgets."]}]' }] }) });
    assert.deepEqual(await writeNotes(subjects, 'Acme, a widget app'), [{ category: 'New', items: ['You can add widgets.'] }]);
    globalThis.fetch = async () => ({ ok: false, status: 500 });
    assert.equal((await writeNotes(subjects))[0].category, 'Improved');
  } finally {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = realKey;
  }
});

test('shouldRelease needs enabled, due, commits ahead and no refusals', () => {
  const ok = { reasons: [], aheadBy: 2, due: true, enabled: true };
  assert.equal(shouldRelease(ok), true);
  for (const k of [{ enabled: false }, { due: false }, { aheadBy: 0 }, { reasons: ['x'] }]) assert.equal(shouldRelease({ ...ok, ...k }), false);
});

test('smokeTest waits for a successful deployment, then needs the smoke path to serve 200', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 200 });
  try {
    const states = ['pending', 'pending', 'success'];
    assert.deepEqual(await smokeTest('https://x', async () => states.shift(), { tries: 5, delayMs: 1 }), { ok: true });
    assert.equal((await smokeTest('https://x', async () => 'failure', { tries: 5, delayMs: 1 })).ok, false);
    assert.equal((await smokeTest('https://x', async () => 'pending', { tries: 2, delayMs: 1 })).ok, false);
    globalThis.fetch = async () => ({ status: 500 });
    assert.equal((await smokeTest('https://x', async () => 'success', { tries: 2, delayMs: 1 })).ok, false);
  } finally { globalThis.fetch = real; }
});

test('versionDeployed is success only once the path serves 200 with the new version (hosts with no deployment statuses)', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ status: 200, text: async () => '{"version":"1.2.2"}' });
    assert.equal(await versionDeployed('https://x', '/version.json', '1.2.3'), 'pending');
    globalThis.fetch = async () => ({ status: 200, text: async () => '{"version":"1.2.3"}' });
    assert.equal(await versionDeployed('https://x', '/version.json', '1.2.3'), 'success');
    globalThis.fetch = async () => ({ status: 200, text: async () => '{"version":"1.2.30"}' });
    assert.equal(await versionDeployed('https://x', '/version.json', '1.2.3'), 'pending');
    globalThis.fetch = async () => ({ status: 200, text: async () => '1.2.3\n' });
    assert.equal(await versionDeployed('https://x', '/version', '1.2.3'), 'success');
    globalThis.fetch = async () => ({ status: 502, text: async () => '1.2.3' });
    assert.equal(await versionDeployed('https://x', '/version.json', '1.2.3'), 'pending');
  } finally { globalThis.fetch = real; }
});

test('settings fall back to the deploy block for the prod URL, health and version paths', () => {
  const s = settings(withDefaults({ deploy: { prod_url: 'https://app.example.com', health_path: '/login', version_path: '/version.json' } }));
  assert.deepEqual([s.prodUrl, s.smokePath, s.versionPath, s.deployTimeoutMinutes], ['https://app.example.com', '/login', '/version.json', 20]);
  const o = settings(withDefaults({ deploy: { prod_url: 'https://a' }, auto_release: { prod_url: 'https://b', smoke_path: '/ok' } }));
  assert.deepEqual([o.prodUrl, o.smokePath, o.versionPath], ['https://b', '/ok', '']);
});

test('contract-approved lets an intentional drop through only when the PR is accepted', () => {
  const drop = mig('db/migrations/6_f.sql', '+-- contract-approved: #860\n+DROP TABLE t;');
  assert.equal(unsafeMigrations([drop], undefined, DIR).length, 1); // no approver -> refused
  assert.equal(unsafeMigrations([drop], () => false, DIR).length, 1);
  assert.deepEqual(unsafeMigrations([drop], (n) => n === 860, DIR), []);
  assert.equal(unsafeMigrations([drop], (n) => n === 1, DIR).length, 1); // approval for another PR
  assert.equal(unsafeMigrations([mig('db/migrations/7_g.sql', '+DROP TABLE t;')], () => true, DIR).length, 1); // no marker
  assert.equal(approvalOf(['x', '-- contract-approved: #12 reason']), 12);
  assert.equal(approvalOf(['SELECT 1; -- contract-approved: #12']), null); // must be its own comment line
});

test('settings: kit defaults, then .pipeline.yml values', () => {
  const d = settings(withDefaults({ project: 'acme' }));
  assert.deepEqual([d.product, d.day, d.hour, d.timezone, d.prodUrl, d.migrationsPath, d.versionFile], ['acme', 'Mon', 10, 'UTC', '', '', 'package.json']);
  const s = settings(withDefaults({ project: 'acme', release_branch: 'main', release: { version_file: 'VERSION' }, auto_release: { day: '', hour: 9, timezone: PT, bump_files: [], migrations_path: 'db/' } }));
  assert.deepEqual([s.day, s.hour, s.timezone, s.versionFile, s.migrationsPath, s.bumpFiles], ['', 9, PT, 'VERSION', 'db/', []]);
});

test('settings rejects a weekday or zone it cannot use, instead of silently never releasing', () => {
  assert.throws(() => settings(withDefaults({ auto_release: { day: 'Monday' } })), /auto_release.day/);
  assert.throws(() => settings(withDefaults({ auto_release: { timezone: 'Mars/Base' } })));
});

test('refusals: open blocking issues refuse a release, but not when there is nothing to release', () => {
  const ok = { paused: false, aheadBy: 3, ciResult: 'success' };
  assert.deepEqual(refusals({ ...ok, blockers: [] }), []);
  assert.match(refusals({ ...ok, blockers: ['Dev migrations failed'] })[0], /Dev migrations failed/);
  assert.deepEqual(refusals({ ...ok, aheadBy: 0, blockers: ['Dev migrations failed'] }), []);
});

test('kill switch pauses scheduled runs, not manual dispatches', () => {
  assert.equal(pausedFor(true, false), true);
  assert.equal(pausedFor(true, true), false);
  assert.equal(pausedFor(false, false), false);
  assert.equal(isManualRun({ GITHUB_EVENT_NAME: 'workflow_dispatch' }), true);
  assert.equal(isManualRun({ GITHUB_EVENT_NAME: 'schedule' }), false);
});
