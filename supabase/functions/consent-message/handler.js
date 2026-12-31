// Sends one confirming email after a parent agrees to the Privacy Notice. Draft, not installed anywhere yet.
// The parent's page calls this with the parent's own sign-in. The database decides whether a message is due, gives only that
// parent's address and student numbers, and records it as sent afterwards. Names never appear in the email.
const SITES = ['https://ewketkids.org', 'https://www.ewketkids.org'];
const list = codes => codes.length < 2 ? codes.join('') : `${codes.slice(0, -1).join(', ')} and ${codes.at(-1)}`;
export function message(codes, notice) {
  const version = notice.replace('parent-notice-v', 'version ');
  return { subject: 'Ewket Kids: you gave permission for your child', text: `Hello,

You agreed to the Ewket Kids Parent Privacy Notice (${version}) for student ${list(codes)}.
That lets us keep the details you entered and your child's saved lesson and quiz results.

Read the notice: https://ewketkids.org/privacy.html

You can take back your permission at any time. Open the Parent portal and delete your child's information or your account:
https://ewketkids.org/parent-portal.html
You can also write to hello@ewketkids.org from this address.

If you did not do this, please tell us at hello@ewketkids.org and we will delete the information.

Ewket Kids
We never ask for passwords or identity documents by email.
` };
}
export async function handle(req, { url, serverKey, send, fetch, note = console.error }) {
  const origin = req.headers.get('origin'), headers = { Vary: 'Origin', 'Cache-Control': 'no-store' };
  if (SITES.includes(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' });
  const reply = (status, sent = false) => Response.json({ sent }, { status, headers });
  if (origin && !SITES.includes(origin)) return reply(403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405);
  const auth = req.headers.get('authorization'), apikey = req.headers.get('apikey');
  if (!auth || !apikey) return reply(401);
  const rpc = (name, body, h) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
  const claim = await rpc('ewket_consent_message_claim', {}, { apikey, Authorization: auth });
  if (!claim.ok) return reply(401);
  const due = await claim.json();
  if (!due) return reply(200);
  // Notes for the function log never include the error text, because mail errors can repeat the address.
  try { await send({ to: due.email, ...message(due.student_ids, due.notice) }); } catch { note('consent-message: the email could not be sent'); return reply(502); }
  const mark = await rpc('ewket_consent_message_sent', { p_batch: due.batch }, { apikey: serverKey, ...(serverKey.startsWith('eyJ') ? { Authorization: `Bearer ${serverKey}` } : {}) }).catch(() => null);
  if (!mark?.ok) note('consent-message: sent, but not recorded');
  return reply(200, true);
}
