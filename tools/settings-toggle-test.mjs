// node tools/settings-toggle-test.mjs — the v2/mt settings toggles persist and the query string still wins.
import assert from 'node:assert/strict';
globalThis.localStorage = { m: {}, getItem(k) { return Object.hasOwn(this.m, k) ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); } };
globalThis.location = new URL('http://x/');
const { omitV2Enabled, setOmitV2Enabled } = await import('../src/omit-v2.ts');
const { mtWanted, setMtWanted } = await import('../src/threads.ts');
assert.equal(omitV2Enabled(), false);
assert.equal(mtWanted(), false);
setOmitV2Enabled(true); setMtWanted(true);
assert.equal(omitV2Enabled(), true);
assert.equal(mtWanted(), true);
setOmitV2Enabled(false); setMtWanted(false);
assert.equal(omitV2Enabled(), false);
assert.equal(mtWanted(), false);
globalThis.location = new URL('http://x/?v2=1&mt=1');
assert.equal(omitV2Enabled(), true);
assert.equal(mtWanted(), true);
console.log('settings-toggle tests ok');
