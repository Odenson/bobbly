#!/usr/bin/env node
// Runs every test file and writes a feature test report for plans/<slug>/:
//   test-report.md    (for agents: compact, plain text)
//   test-report.html  (for people: self-contained, no scripts, no external files)
// Usage: node scripts/make-test-report.js <slug>
// Everything comes from the real run. Nothing is typed in by hand.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function parseOutput(text) {
  const checks = [];
  let summary = '';
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trimEnd();
    let m = /^(ok|FAIL)\s+(.*)$/.exec(line);
    if (m && !/^ok:/.test(line)) {
      const name = m[2].trim();
      checks.push({ pass: m[1] === 'ok', name, reqs: [...new Set(name.match(/REQ-\d+/g) || [])] });
      continue;
    }
    if (/\b(passed|failed)\b/i.test(line) && !/^\s/.test(line)) summary = line;
    else if (/^ok:\s/.test(line)) summary = line;
  }
  return { checks, summary };
}

function parseChanges(md) {
  const out = [];
  for (const line of String(md).split(/\r?\n/)) {
    const m = /^\|\s*(REQ-\d+)\s*\|\s*(add|change|delete)\s*\|/i.exec(line);
    if (m) out.push({ id: m[1], kind: m[2].toLowerCase() });
  }
  return out;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildReport(slug, files, changes, when) {
  const totalChecks = files.reduce((n, f) => n + f.checks.length, 0);
  const failedFiles = files.filter((f) => f.exit !== 0 || f.checks.some((c) => !c.pass));
  const covered = new Set();
  files.forEach((f) => f.checks.forEach((c) => c.pass && c.reqs.forEach((r) => covered.add(r))));
  const reqRows = changes.map((c) => ({
    ...c,
    covered: c.kind === 'delete' ? null : covered.has(c.id),
    files: files.filter((f) => f.checks.some((x) => x.pass && x.reqs.includes(c.id))).map((f) => f.name),
  }));
  const uncovered = reqRows.filter((r) => r.covered === false).map((r) => r.id);
  const verdict = failedFiles.length ? 'NOT READY' : uncovered.length ? 'READY WITH GAPS' : 'READY';
  return { slug, when, files, totalChecks, failedFiles: failedFiles.map((f) => f.name), reqRows, uncovered, verdict };
}

function toMarkdown(r) {
  const L = [];
  L.push(`# Test report: ${r.slug}`, '', `Generated ${r.when} by scripts/make-test-report.js from a real run.`, '');
  L.push(`Verdict: ${r.verdict}`);
  L.push(`Files: ${r.files.length}. Named checks: ${r.totalChecks}. Failing files: ${r.failedFiles.length ? r.failedFiles.join(', ') : 'none'}.`, '');
  L.push('## Requirements built or changed', '');
  if (!r.reqRows.length) L.push('None listed in requirements-changes.md.');
  else {
    L.push('| Requirement | Change | Covered | Tests |', '|---|---|---|---|');
    for (const q of r.reqRows) L.push(`| ${q.id} | ${q.kind} | ${q.covered === null ? 'n/a' : q.covered ? 'yes' : 'NO'} | ${q.files.join(', ') || '-'} |`);
  }
  L.push('', '## Test files', '', '| File | Result | Checks | Summary |', '|---|---|---|---|');
  for (const f of r.files) {
    const bad = f.exit !== 0 || f.checks.some((c) => !c.pass);
    L.push(`| ${f.name} | ${bad ? 'FAIL' : 'pass'} | ${f.checks.length || '-'} | ${f.summary || '-'} |`);
  }
  const fails = r.files.flatMap((f) => f.checks.filter((c) => !c.pass).map((c) => `${f.name}: ${c.name}`));
  L.push('', '## Failures', '', ...(fails.length ? fails.map((x) => `- ${x}`) : ['None.']));
  L.push('', '## Every named check', '');
  for (const f of r.files) {
    if (!f.checks.length) continue;
    L.push(`### ${f.name}`, '');
    for (const c of f.checks) L.push(`- ${c.pass ? 'pass' : 'FAIL'}: ${c.name}`);
    L.push('');
  }
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

function toHtml(r) {
  const cls = r.verdict === 'READY' ? 'ok' : r.verdict === 'NOT READY' ? 'bad' : 'warn';
  const reqs = r.reqRows.length
    ? '<table><tr><th>Requirement</th><th>Change</th><th>Covered</th><th>Tests</th></tr>' +
      r.reqRows.map((q) => `<tr><td>${esc(q.id)}</td><td>${esc(q.kind)}</td><td class="${q.covered === false ? 'bad' : ''}">${q.covered === null ? 'n/a' : q.covered ? 'yes' : 'NO'}</td><td>${esc(q.files.join(', ') || '-')}</td></tr>`).join('') + '</table>'
    : '<p>None listed in requirements-changes.md.</p>';
  const files = r.files.map((f) => {
    const bad = f.exit !== 0 || f.checks.some((c) => !c.pass);
    const rows = f.checks.map((c) => `<li class="${c.pass ? 'ok' : 'bad'}">${c.pass ? 'pass' : 'FAIL'}: ${esc(c.name)}</li>`).join('');
    return `<details${bad ? ' open' : ''}><summary><b>${esc(f.name)}</b> <span class="${bad ? 'bad' : 'ok'}">${bad ? 'FAIL' : 'pass'}</span> ${f.checks.length ? f.checks.length + ' checks' : ''} ${esc(f.summary || '')}</summary>${rows ? `<ul>${rows}</ul>` : '<p>This file prints a summary only.</p>'}</details>`;
  }).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Test report: ${esc(r.slug)}</title>
<style>
:root{--bg:#fff;--fg:#1b1f23;--mut:#5b6670;--ok:#1a7f37;--bad:#c62828;--warn:#b26a00;--line:#d8dee4}
@media (prefers-color-scheme:dark){:root{--bg:#14181c;--fg:#e6e9ec;--mut:#9aa5b1;--ok:#56d364;--bad:#ff7b72;--warn:#e3b341;--line:#2d343b}}
body{margin:0 auto;max-width:960px;padding:16px;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
h1{margin:.2em 0}.mut{color:var(--mut)}.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}
.verdict{font-size:1.4em;font-weight:700}table{border-collapse:collapse;width:100%;display:block;overflow-x:auto}
th,td{border:1px solid var(--line);padding:4px 8px;text-align:left}details{border-bottom:1px solid var(--line);padding:6px 0}
summary{cursor:pointer}ul{margin:6px 0 6px 18px;padding:0}li{margin:2px 0}
</style></head><body>
<h1>Test report: ${esc(r.slug)}</h1>
<p class="mut">Generated ${esc(r.when)} from a real run of every test file.</p>
<p class="verdict ${cls}">${esc(r.verdict)}</p>
<p>${r.files.length} test files, ${r.totalChecks} named checks. Failing files: ${r.failedFiles.length ? esc(r.failedFiles.join(', ')) : 'none'}.</p>
<h2>Requirements built or changed</h2>${reqs}
<h2>Test files</h2>${files}
</body></html>
`;
}

function runAll(testDir) {
  const names = fs.readdirSync(testDir).filter((f) => /^test-.*\.js$/.test(f)).sort();
  return names.map((name) => {
    const p = spawnSync(process.execPath, [path.join(testDir, name)], { encoding: 'utf8', cwd: ROOT });
    const parsed = parseOutput((p.stdout || '') + '\n' + (p.stderr || ''));
    return { name, exit: p.status === null ? 1 : p.status, ...parsed };
  });
}

function main() {
  const slug = process.argv[2];
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) { console.error('Usage: node scripts/make-test-report.js <slug>'); process.exit(2); }
  const dir = path.join(ROOT, 'plans', slug);
  if (!fs.existsSync(dir)) { console.error(`No plan folder: plans/${slug}`); process.exit(2); }
  const ch = path.join(dir, 'requirements-changes.md');
  const changes = fs.existsSync(ch) ? parseChanges(fs.readFileSync(ch, 'utf8')) : [];
  const r = buildReport(slug, runAll(path.join(ROOT, 'test')), changes, new Date().toISOString().slice(0, 10));
  fs.writeFileSync(path.join(dir, 'test-report.md'), toMarkdown(r));
  fs.writeFileSync(path.join(dir, 'test-report.html'), toHtml(r));
  console.log(`${r.verdict}: ${r.files.length} files, ${r.totalChecks} named checks, report in plans/${slug}/`);
  process.exit(r.failedFiles.length ? 1 : 0);
}

module.exports = { parseOutput, parseChanges, buildReport, toMarkdown, toHtml, esc };
if (require.main === module) main();
