// Core-block sync for the kit-managed part of AGENTS.md and docs/project-instructions.md.
// A repo's file = [anything above] + core block + project section. Only the core block is ever rewritten.
//   node core-block.cjs check <repoDir> [templateDir]   report drift, change nothing (exit 1 if not current)
//   node core-block.cjs apply <repoDir> [templateDir]   rewrite core blocks to the template's version
// templateDir defaults to ../template beside this script. Placeholders (__DEFAULT_BRANCH__, __RELEASE_BRANCH__)
// are filled from the repo's .pipeline.yml. Tests: node --test core-block.test.cjs
const fs = require('node:fs');
const path = require('node:path');

// Optional files come from a module and are skipped when the repo doesn't have them.
const FILES = [{ f: 'AGENTS.md' }, { f: 'docs/project-instructions.md' }, { f: 'docs/autopilot-prompt.md', optional: true, tpl: ['modules', 'autopilot'] }];
const BEGIN = /<!-- pipeline-kit:core begin ([\w.]+) -->/;
const END = '<!-- pipeline-kit:core end -->';

function extract(text) {
  const b = BEGIN.exec(text);
  if (!b) return null;
  const e = text.indexOf(END, b.index);
  if (e < 0) return null;
  const endAt = e + END.length;
  return { version: b[1], start: b.index, end: endAt, block: text.slice(b.index, endAt) };
}

function fill(text, cfgText) {
  const get = (k) => { const m = new RegExp(`^${k}:[ \\t]*([^\\s#]*)`, 'm').exec(cfgText); return m ? m[1] : ''; };
  const def = get('default_branch') || 'main';
  return text.replace(/__DEFAULT_BRANCH__/g, def).replace(/__RELEASE_BRANCH__/g, get('release_branch') || def);
}

const body = (block) => block.replace(BEGIN, '<begin>');

function run(mode, repo, tpl) {
  tpl = tpl || path.join(__dirname, '..', 'template');
  const cfgPath = path.join(repo, '.pipeline.yml');
  const cfg = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8') : '';
  const results = [];
  for (const { f, optional, tpl: sub } of FILES) {
    const file = path.join(repo, f);
    if (optional && !fs.existsSync(file)) continue;
    const src = sub ? path.join(tpl, '..', ...sub, f) : path.join(tpl, f);
    if (!fs.existsSync(src)) { results.push({ file: f, status: 'no-template' }); continue; }
    const want = extract(fill(fs.readFileSync(src, 'utf8'), cfg));
    if (!fs.existsSync(file)) { results.push({ file: f, status: 'missing' }); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const have = extract(text);
    if (!have) { results.push({ file: f, status: 'no-markers' }); continue; }
    if (have.block === want.block) { results.push({ file: f, status: 'current', version: have.version }); continue; }
    // Same text under an older label counts as current once relabeled; edited text under the current label is drift.
    const edited = body(have.block) !== body(want.block);
    const status = !edited ? 'relabel' : have.version === want.version ? 'edited' : 'outdated';
    results.push({ file: f, status, from: have.version, to: want.version });
    if (mode === 'apply') fs.writeFileSync(file, text.slice(0, have.start) + want.block + text.slice(have.end));
  }
  return results;
}

module.exports = { extract, fill, run };

if (require.main === module) {
  const [mode, repo, tpl] = process.argv.slice(2);
  if (!['check', 'apply'].includes(mode) || !repo) { console.error('usage: core-block.cjs <check|apply> <repoDir> [templateDir]'); process.exit(2); }
  const res = run(mode, repo, tpl);
  for (const r of res) console.log(`${r.status.padEnd(9)} ${r.file}${r.from ? ` (${r.from} -> ${r.to})` : ''}`);
  process.exit(mode === 'check' && res.some((r) => r.status !== 'current') ? 1 : 0);
}
