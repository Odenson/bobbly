// Run: node test/test-net-single-path.js
// Every network request goes through desktop-app/net.js (Electron net.fetch). No other file may call fetch or use http/https clients.
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'desktop-app');
let fail = 0;
for (const f of fs.readdirSync(APP).filter(n => n.endsWith('.js') && n !== 'net.js')) {
  const src = fs.readFileSync(path.join(APP, f), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  const bad = [/(^|[^.\w])fetch\s*\(/, /globalThis\.fetch/, /require\(['"]https['"]\)/, /https\.(get|request)\(/, /net\.fetch/, /XMLHttpRequest/].filter(r => r.test(src));
  if (bad.length) { fail++; console.log('FAIL ' + f + ' makes its own network call: ' + bad.join(' ')); } else console.log('ok   ' + f);
}
const n = require(path.join(APP, 'net.js'));
if (typeof n.netFetch !== 'function') { fail++; console.log('FAIL net.js exports netFetch'); }
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
