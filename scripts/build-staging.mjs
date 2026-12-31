// Builds the test site into .staging/ (never committed). It does not change the published files in the root or docs folders.
// Differences from production: the skill path is on, parent accounts are off, and search engines are asked to stay away.
import { buildSync } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const out = '.staging', commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
rmSync(out, { recursive: true, force: true }); mkdirSync(out + '/assets', { recursive: true }); mkdirSync('.preview', { recursive: true });
for (const f of ['community-kit', 'lesson-art', 'approved-design-art.webp', 'learning-together.webp', 'welcome-children-photo.webp', 'social-preview.png', 'ewket-kids-cover.webp', 'ewket-kids-cover-640.webp', 'ewket-kids-cover-960.webp', 'ewket-kids-cover-1280.webp']) cpSync('public/' + f, `${out}/${f}`, { recursive: true });
cpSync('public/fonts', out + '/assets/fonts', { recursive: true }); cpSync('assets/amharic-lessons.json', out + '/assets/amharic-lessons.json'); cpSync('privacy.html', out + '/privacy.html');
writeFileSync('.preview/link.tsx', `import type {AnchorHTMLAttributes} from 'react';export default function Link({href,...props}:AnchorHTMLAttributes<HTMLAnchorElement>){return <a href={href==='/'?'#':href} {...props}/>;}`);
writeFileSync('.preview/staging-main.tsx', `import {createRoot} from 'react-dom/client';import LearningCenter from '../app/learn/learning-center';createRoot(document.getElementById('root')!).render(<LearningCenter initialPage={location.pathname.includes('learning-center')?'learning':'welcome'}/>);`);
writeFileSync('.preview/staging-skills.tsx', `import {createRoot} from 'react-dom/client';import SkillsApp from '../app/skills/skills-app';createRoot(document.getElementById('root')!).render(<SkillsApp/>);`);
writeFileSync('.preview/staging-review.tsx', `import {createRoot} from 'react-dom/client';import Review from '../app/content-review/review';createRoot(document.getElementById('root')!).render(<Review/>);`);
const font = [['400', '400'], ['600 800', '700']].map(([w, f]) => `@font-face{font-family:"Ewket Ethiopic";font-weight:${w};font-display:swap;src:url("assets/fonts/noto-sans-ethiopic-${f}.woff2") format("woff2");unicode-range:U+1200-139F,U+2D80-2DDF,U+AB00-AB2F}`).join('');
function page(name, files, title) {
  buildSync({ entryPoints: [`.preview/staging-${name}.tsx`], bundle: true, minify: true, jsx: 'automatic', outfile: `.preview/staging-${name}.js`, logLevel: 'error', define: { 'process.env.NEXT_PUBLIC_EWKET_PILOT': '"1"' }, alias: { 'next/link': resolve('.preview/link.tsx'), '@/lib/account-link': resolve('lib/account-link.offline.ts'), '@': process.cwd() } });
  const js = readFileSync(`.preview/staging-${name}.js`, 'utf8'), file = `assets/${name}-${createHash('sha256').update(js).digest('hex').slice(0, 12)}.js`;
  if (js.includes('supabase.co')) throw Error(`${name} still contains the production database address`);
  writeFileSync(`${out}/${file}`, js);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="ewket-renderer" content="static"><meta name="ewket-build" content="staging ${commit}"><title>${title}</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23675090'/%3E%3Ctext x='32' y='44' font-family='Arial' font-size='40' fill='white' text-anchor='middle'%3EE%3C/text%3E%3C/svg%3E"><style>${font}body{margin:0}*{box-sizing:border-box}${readFileSync(`.preview/staging-${name}.css`, 'utf8')}</style></head><body><noscript><p>These lessons need JavaScript.</p></noscript><div id="root"></div><script src="${file}"></script></body></html>`;
  for (const f of files) writeFileSync(`${out}/${f}`, html);
}
page('main', ['index.html', 'learning-center.html'], 'Ewket Kids test site');
page('skills', ['skills.html'], 'Grade 3 math · Ewket Kids');
page('review', ['content-review.html'], 'Content check · Ewket Kids');
const off = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Turned off on the test site</title></head><body style="font:18px/1.6 Arial,sans-serif;max-width:620px;margin:60px auto;padding:0 20px;color:#351053"><h1>Turned off on the test site</h1><p>Parent accounts are not connected here, so nothing on this site can reach real families' information.</p><p><a href="learning-center.html">Back to learning</a></p></body></html>`;
for (const f of ['parent-portal.html', 'admin.html']) writeFileSync(`${out}/${f}`, off);
// The browser itself blocks any connection to another site.
writeFileSync(out + '/_headers', `/*\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`);
writeFileSync(out + '/robots.txt', 'User-agent: *\nDisallow: /\n');
execFileSync('node', ['scripts/content.mjs', 'publish', '--channel', 'staging', '--preview', '--out', out + '/assets/curriculum'], { stdio: 'inherit' });
console.log(`Built ${out} from ${commit}.`);
