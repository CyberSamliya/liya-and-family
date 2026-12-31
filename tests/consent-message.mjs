// The confirming email helper: who may ask, what the message says, and when it counts as sent. Made-up data; no email is sent.
import assert from 'node:assert/strict';
const { handle } = await import('../supabase/functions/consent-message/handler.js');
const claim = { batch: 'b-1', email: 'parent-a@example.invalid', student_ids: ['EW001', 'EW002'], notice: 'parent-notice-v4' };
async function run({ method = 'POST', auth = 'Bearer parent-token', origin = 'https://ewketkids.org', claimed = claim, claimStatus = 200, mailFails = false, serverKey = 'server-key', markStatus = 200 } = {}) {
  const calls = [], mail = [], notes = [];
  const fetchStub = async (url, o) => { const n = url.split('/').pop(); calls.push([n, o.headers.Authorization || null, o.headers.apikey, JSON.parse(o.body)]); return new Response(JSON.stringify(n.endsWith('_claim') ? claimed : 2), { status: n.endsWith('_claim') ? claimStatus : markStatus }); };
  const res = await handle(new Request('https://db.example/functions/v1/consent-message', { method, headers: { ...(auth ? { Authorization: auth } : {}), apikey: 'public-key', ...(origin ? { Origin: origin } : {}) } }),
    { url: 'https://db.example', serverKey, fetch: fetchStub, note: m => notes.push(m), send: async m => { if (mailFails) throw Error('mailbox parent-a@example.invalid refused'); mail.push(m); } });
  return { status: res.status, body: res.status === 204 ? null : await res.json(), allow: res.headers.get('access-control-allow-origin'), calls, mail, notes };
}
let r = await run();
assert.deepEqual([r.status, r.body], [200, { sent: true }]); assert.equal(r.mail.length, 1); assert.equal(r.mail[0].to, claim.email);
assert.deepEqual(r.calls, [['ewket_consent_message_claim', 'Bearer parent-token', 'public-key', {}], ['ewket_consent_message_sent', null, 'server-key', { p_batch: 'b-1' }]], 'the claim uses the parent’s own sign-in; only the mark uses the server key');
const text = r.mail[0].text;
for (const w of ['EW001 and EW002', 'version 4', 'https://ewketkids.org/privacy.html', 'https://ewketkids.org/parent-portal.html', 'hello@ewketkids.org', 'take back your permission', 'did not']) assert.ok(text.includes(w), 'the message says: ' + w);
assert.equal(r.allow, 'https://ewketkids.org');
r = await run({ claimed: null }); assert.deepEqual([r.status, r.body, r.mail.length, r.calls.length], [200, { sent: false }, 0, 1], 'nothing to send');
r = await run({ auth: null }); assert.deepEqual([r.status, r.calls.length, r.mail.length], [401, 0, 0], 'signed out');
r = await run({ claimStatus: 403, claimed: { message: 'Sign in required' } }); assert.deepEqual([r.status, r.mail.length], [401, 0], 'database refuses');
r = await run({ mailFails: true }); assert.deepEqual([r.status, r.body, r.calls.length], [502, { sent: false }, 1], 'a failed email is never marked as sent'); assert.ok(!JSON.stringify(r.notes).includes('@'), 'no address in the logs');
r = await run({ markStatus: 500 }); assert.deepEqual([r.status, r.body], [200, { sent: true }]); assert.equal(r.notes.length, 1, 'a missing mark is noted');
r = await run({ origin: 'https://other.example' }); assert.deepEqual([r.status, r.calls.length], [403, 0], 'another website'); assert.equal(r.allow, null);
r = await run({ method: 'OPTIONS', auth: null }); assert.deepEqual([r.status, r.allow], [204, 'https://ewketkids.org']);
r = await run({ method: 'GET' }); assert.equal(r.status, 405);
r = await run({ serverKey: 'eyJold.style.key' }); assert.equal(r.calls[1][1], 'Bearer eyJold.style.key', 'an older-style server key is also sent as a sign-in');
console.log('Passed: confirming email goes only to the signed-in parent, holds no names, and is marked only after it was sent.');
