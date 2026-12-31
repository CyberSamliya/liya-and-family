// Adds a Content Security Policy to a finished page: the browser then runs only the page's own scripts (named by hash)
// and connects only to the listed addresses. GitHub Pages cannot send headers, so the policy is a <meta> tag.
// A <meta> policy cannot stop other sites from framing the page (frame-ancestors works only as a header).
import { createHash } from 'node:crypto';
export const DATABASE = 'https://cossjxrtskwjpywbwcxk.supabase.co', HUMAN_CHECK = 'https://challenges.cloudflare.com';
export function withCsp(html, { ownFiles = true, connect = [], humanCheck = false } = {}) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  const self = ownFiles ? ["'self'"] : [], human = humanCheck ? [HUMAN_CHECK] : [], list = v => v.length ? v.join(' ') : "'none'";
  const policy = [`default-src 'none'`, `script-src ${list([...self, ...human, ...hashes])}`, `style-src 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self' data:`,
    `connect-src ${list([...self, ...connect])}`, `frame-src ${list(human)}`, `base-uri 'none'`, `form-action 'none'`].join('; ');
  const at = '<meta charset="utf-8">'; if (!html.includes(at)) throw Error('The page needs <meta charset="utf-8"> before its policy');
  return html.replace(at, () => `${at}<meta http-equiv="Content-Security-Policy" content="${policy}">`);
}
