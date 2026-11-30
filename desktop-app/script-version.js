// Pure check: is the Google script older than the app expects? (REQ-063)
// A missing scriptVersion counts as 0. A non-number counts as outdated.
function isScriptOutdated(reply, expected) {
  const v = reply ? reply.scriptVersion : undefined;
  if (v === undefined || v === null) return 0 < expected;
  if (typeof v !== 'number' || Number.isNaN(v)) return true;
  return v < expected;
}

module.exports = { isScriptOutdated };
