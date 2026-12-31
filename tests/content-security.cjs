// Every published page must carry a Content Security Policy that names each inline script by its hash.
// Fails if a page is built without a policy, if a script changes after the policy was written, or if a policy opens up.
const assert=require('node:assert/strict'),fs=require('node:fs'),{createHash}=require('node:crypto');
const db='https://cossjxrtskwjpywbwcxk.supabase.co',human='https://challenges.cloudflare.com';
// What each page may connect to, and which outside scripts it may run.
const pages={'index.html':{connect:["'self'",db],scripts:["'self'"],frames:["'none'"]},'learning-center.html':{connect:["'self'",db],scripts:["'self'"],frames:["'none'"]},'skills.html':{connect:["'self'"],scripts:["'self'"],frames:["'none'"]},
 'parent-portal.html':{connect:[db],scripts:[human],frames:[human]},'admin.html':{connect:[db],scripts:[human],frames:[human]},'privacy.html':{connect:["'none'"],scripts:["'none'"],frames:["'none'"]}};
for(const [name,want] of Object.entries(pages))for(const file of [name,'docs/'+name]){
 const html=fs.readFileSync(file,'utf8'),metas=[...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g)];
 assert.equal(metas.length,1,file+' has one policy');
 assert.ok(metas[0].index<html.search(/<(script|style|link)\b/),file+': the policy comes before anything it controls');
 const p=Object.fromEntries(metas[0][1].split(';').map(d=>d.trim().split(/\s+/)).map(([k,...v])=>[k,v]));
 const hashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
 assert.deepEqual([...p['script-src']].sort(),[...want.scripts,...hashes].sort(),file+' scripts');
 assert.deepEqual(p['default-src'],["'none'"],file);assert.deepEqual(p['base-uri'],["'none'"],file);
 assert.deepEqual(p['connect-src']||p['default-src'],want.connect,file+' connections');assert.deepEqual(p['frame-src']||p['default-src'],want.frames,file+' frames');
 assert.ok(!/unsafe-eval|\*/.test(metas[0][1]),file+' has no wildcard or eval');
}
console.log('Passed: 12 published pages name exactly which scripts and connections they allow.');
