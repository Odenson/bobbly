// The ONE place Blobby makes network requests.
// Uses Electron's net.fetch (Chromium's network stack: Windows proxy, certificate store, IPv6 fallback),
// because Node's built-in fetch fails to connect on some Windows PCs ("fetch failed").
// Every module takes this as its default; tests inject a fake instead. test/test-net-single-path.js
// fails if any other file calls fetch directly.
function netFetch(url, opts) {
  let electronNet = null;
  try { electronNet = require('electron').net; } catch (e) { /* plain node (tests) */ }
  if (electronNet && typeof electronNet.fetch === 'function') return electronNet.fetch(url, opts);
  return globalThis.fetch(url, opts);
}
module.exports = { netFetch };
