// Lints the kit itself: skill frontmatter, versions in lockstep, no stray project names,
// every placeholder in the template is one init knows how to fill.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const errors = [];
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? (n === '.git' ? [] : walk(p)) : [p];
});

const plugin = JSON.parse(readFileSync('plugins/pipeline/.claude-plugin/plugin.json', 'utf8'));
const ver = readFileSync('plugins/pipeline/template/PIPELINE_VERSION', 'utf8').trim();
if (plugin.version !== ver) errors.push(`plugin.json ${plugin.version} != PIPELINE_VERSION ${ver}`);
if (!readFileSync('plugins/pipeline/template/.pipeline.yml', 'utf8').includes(`min_pipeline_version: ${ver}`)) errors.push('template .pipeline.yml min_pipeline_version != PIPELINE_VERSION');

for (const f of ['template/AGENTS.md', 'template/docs/project-instructions.md', 'modules/autopilot/docs/autopilot-prompt.md']) {
  const t = readFileSync(`plugins/pipeline/${f}`, 'utf8');
  const m = /<!-- pipeline-kit:core begin ([\w.]+) -->[\s\S]*<!-- pipeline-kit:core end -->/.exec(t);
  if (!m) errors.push(`${f}: missing core block markers`);
  else if (m[1] !== ver) errors.push(`${f}: core block label ${m[1]} != PIPELINE_VERSION ${ver}`);
}

for (const dir of readdirSync('plugins/pipeline/skills')) {
  const t = readFileSync(`plugins/pipeline/skills/${dir}/SKILL.md`, 'utf8');
  const m = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(t);
  if (!m) errors.push(`${dir}: bad frontmatter`);
  else if (m[1] !== dir) errors.push(`${dir}: name is ${m[1]}`);
  else if (m[2].length > 200) errors.push(`${dir}: description over 200 chars`);
}

const banned = /pantry|supabase|sous-chef|vercel-protection|~\/code|worktree-(start|finish)|lane:/i;
const allowedPlaceholders = new Set(['__DEFAULT_BRANCH__', '__RELEASE_BRANCH__']);
for (const f of walk('.').filter((p) => /\.(md|yml|json|cjs|mjs)$/.test(p) && !p.startsWith('scripts/') && !p.endsWith('anthropic-comparison.md'))) {
  const t = readFileSync(f, 'utf8');
  if (banned.test(t)) errors.push(`${f}: project-specific term ${banned.exec(t)[0]}`);
  for (const p of t.match(/__[A-Z_]+__/g) ?? []) if (!allowedPlaceholders.has(p)) errors.push(`${f}: unknown placeholder ${p}`);
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('kit ok');
