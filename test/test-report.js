// Tests for scripts/make-test-report.js (feature test report generator).
'use strict';
const fs = require('fs');
const path = require('path');
const r = require('../scripts/make-test-report.js');
let failed = 0;
function t(name, ok) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) failed++; }

const p = r.parseOutput('ok   REQ-001 a thing\nFAIL REQ-002 broken\nok: 131 checks\n3 tests, 1 failed\n  indented passed ignored');
t('REPORT parseOutput reads ok and FAIL lines with their REQ ids', p.checks.length === 2 && p.checks[0].pass && !p.checks[1].pass && p.checks[1].reqs[0] === 'REQ-002');
t('REPORT parseOutput keeps the last summary line', p.summary === '3 tests, 1 failed');
t('REPORT parseChanges reads add, change and delete rows', r.parseChanges('| REQ-1 | add | x |\n| REQ-2 | Change | y |\n| REQ-3 | delete | z |\n| text | foo |').map((c) => c.id + c.kind).join() === 'REQ-1add,REQ-2change,REQ-3delete');

const good = { name: 'a.js', exit: 0, summary: '', checks: [{ pass: true, name: 'REQ-1 x', reqs: ['REQ-1'] }] };
const bad = { name: 'b.js', exit: 1, summary: '', checks: [{ pass: false, name: 'REQ-2 y', reqs: ['REQ-2'] }] };
const ch = [{ id: 'REQ-1', kind: 'add' }, { id: 'REQ-9', kind: 'add' }, { id: 'REQ-5', kind: 'delete' }];
t('REPORT verdict READY when all pass and every requirement is covered', r.buildReport('s', [good], [{ id: 'REQ-1', kind: 'add' }], 'd').verdict === 'READY');
t('REPORT verdict READY WITH GAPS when a requirement has no passing test', r.buildReport('s', [good], ch, 'd').verdict === 'READY WITH GAPS');
t('REPORT deleted requirements are n/a, not gaps', r.buildReport('s', [good], ch, 'd').reqRows[2].covered === null);
t('REPORT verdict NOT READY when a file fails', r.buildReport('s', [good, bad], ch, 'd').verdict === 'NOT READY');
t('REPORT a failing check does not count as coverage', r.buildReport('s', [bad], [{ id: 'REQ-2', kind: 'add' }], 'd').uncovered.join() === 'REQ-2');

const rep = r.buildReport('s<x>', [good, bad], ch, '2026-01-01');
const md = r.toMarkdown(rep);
const html = r.toHtml(rep);
t('REPORT markdown has verdict, requirement table and failures', /Verdict: NOT READY/.test(md) && /\| REQ-9 \| add \| NO/.test(md) && /b\.js: REQ-2 y/.test(md));
t('REPORT html is escaped, self-contained and has no script or external link', !/<x>/.test(html) && !/<script|<link|https?:\/\//i.test(html) && /<!doctype html>/.test(html));
t('REPORT html opens failing files', /<details open><summary><b>b\.js/.test(html));
t('REPORT html has dark mode and a phone-width viewport', /prefers-color-scheme:dark/.test(html) && /name="viewport"/.test(html));
const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'make-test-report.js'), 'utf8');
t('REPORT script only writes test-report.md and test-report.html inside the plan folder', (src.match(/writeFileSync\(/g) || []).length === 2 && /plans', slug/.test(src));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
