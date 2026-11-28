const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('./core-block.cjs');

function mk(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); }
  return d;
}
const blk = (v, t) => `<!-- pipeline-kit:core begin ${v} -->\n${t}\n<!-- pipeline-kit:core end -->`;
const tpl = (t) => mk({ 'AGENTS.md': blk('2.0.0', t), 'docs/project-instructions.md': blk('2.0.0', 'pi ' + t) });
const repo = (v, t, proj) => mk({
  '.pipeline.yml': 'default_branch: dev\nrelease_branch: main\n',
  'AGENTS.md': `top\n${blk(v, t)}\n${proj}`, 'docs/project-instructions.md': blk(v, 'pi ' + t) + '\nmine',
});

test('check reports outdated and changes nothing', () => {
  const r = repo('1.0.0', 'old __DEFAULT_BRANCH__', 'PROJECT'); const before = fs.readFileSync(path.join(r, 'AGENTS.md'), 'utf8');
  const res = run('check', r, tpl('new __DEFAULT_BRANCH__'));
  assert.deepStrictEqual(res.map((x) => x.status), ['outdated', 'outdated']);
  assert.strictEqual(fs.readFileSync(path.join(r, 'AGENTS.md'), 'utf8'), before);
});

test('apply rewrites only the core block and fills placeholders', () => {
  const r = repo('1.0.0', 'old', 'PROJECT');
  run('apply', r, tpl('new __DEFAULT_BRANCH__'));
  assert.strictEqual(fs.readFileSync(path.join(r, 'AGENTS.md'), 'utf8'), `top\n${blk('2.0.0', 'new dev')}\nPROJECT`);
  assert.ok(fs.readFileSync(path.join(r, 'docs/project-instructions.md'), 'utf8').endsWith('\nmine'));
  assert.deepStrictEqual(run('check', r, tpl('new __DEFAULT_BRANCH__')).map((x) => x.status), ['current', 'current']);
});

test('edited under the current label is drift; same text under an old label is just a relabel', () => {
  assert.strictEqual(run('check', repo('2.0.0', 'tweaked', 'P'), tpl('same'))[0].status, 'edited');
  assert.strictEqual(run('check', repo('1.0.0', 'same', 'P'), tpl('same'))[0].status, 'relabel');
});

test('missing markers are reported, not rewritten', () => {
  const r = mk({ 'AGENTS.md': 'no markers', 'docs/project-instructions.md': 'x' });
  const res = run('apply', r, tpl('t'));
  assert.deepStrictEqual(res.map((x) => x.status), ['no-markers', 'no-markers']);
  assert.strictEqual(fs.readFileSync(path.join(r, 'AGENTS.md'), 'utf8'), 'no markers');
});

test('optional autopilot prompt is checked only when the repo has it', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const t = path.join(base, 'template');
  for (const [f, x] of Object.entries({ 'AGENTS.md': blk('2.0.0', 't'), 'docs/project-instructions.md': blk('2.0.0', 'pi t') })) { fs.mkdirSync(path.dirname(path.join(t, f)), { recursive: true }); fs.writeFileSync(path.join(t, f), x); }
  const mod = path.join(base, 'modules', 'autopilot', 'docs');
  fs.mkdirSync(mod, { recursive: true }); fs.writeFileSync(path.join(mod, 'autopilot-prompt.md'), blk('2.0.0', 'auto'));
  const none = repo('2.0.0', 't', 'P');
  assert.strictEqual(run('check', none, t).length, 2);
  fs.writeFileSync(path.join(none, 'docs/autopilot-prompt.md'), 'x\n' + blk('1.0.0', 'old') + '\nmine');
  const res = run('apply', none, t);
  assert.strictEqual(res[2].status, 'outdated');
  assert.strictEqual(fs.readFileSync(path.join(none, 'docs/autopilot-prompt.md'), 'utf8'), 'x\n' + blk('2.0.0', 'auto') + '\nmine');
});
