// Parent portal with Privacy Notice version 4: agree once, register with less, correct details, and the confirming email.
// Also: with the version 3 database the page keeps asking what that database still needs. Made-up family only.
const fs=require('fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'parent@example.invalid',email_confirmed_at:'2026-10-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-10-01T00:00:00Z'};
const session={access_token:'test-token',refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}}),tick=(ms=40)=>new Promise(r=>setTimeout(r,ms));
function portal({version,accepted=true,students=[],mailWorks=true}){
 const calls=[],state={accepted,students};
 const dom=new JSDOM(fs.readFileSync('parent-portal.html','utf8'),{url:'https://example.test/parent-portal.html',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};
  w.sessionStorage.setItem('ewket-parent-session',JSON.stringify(session));
  w.fetch=async(url,init={})=>{const u=String(url),n=u.split('/').pop(),body=init.body?JSON.parse(init.body):{};calls.push([n,body]);const status=()=>({current:'parent-notice-'+version,accepted:state.accepted});
   if(u.includes('/auth/v1/user'))return json(user);if(n==='ewket_registration_status')return json(true);if(n==='ewket_my_students')return json(state.students);
   if(n==='ewket_notice_status')return json(status());if(n==='ewket_accept_notice'){state.accepted=true;return json(status());}
   if(n==='ewket_register_student'){state.accepted=true;state.students=[...state.students,{student_uuid:'aaaa0000-0000-4000-8000-000000000009',student_id:'EW009',nickname:body.p_nickname,real_name:body.p_real_name,grade:body.p_grade,age_years:body.p_age}];return json({student_uuid:'aaaa0000-0000-4000-8000-000000000009',student_id:'EW009'});}
   if(n==='ewket_update_student'){state.students=state.students.map(s=>s.student_uuid===body.p_student?{...s,real_name:body.p_real_name,nickname:body.p_nickname,grade:body.p_grade,age_years:body.p_age}:s);return new Response(null,{status:204});}
   if(n==='consent-message')return mailWorks?json({sent:true}):json({sent:false},502);
   if(/^ewket_student_/.test(n))return json([]);if(/^ewket_sync_/.test(n))return json(0);return json({},404);};}});
 const w=dom.window,d=w.document;
 return{w,d,calls,named:n=>calls.filter(c=>c[0]===n).map(c=>c[1]),until:async(f,m)=>{for(let i=0;i<80;i++){if(f())return;await tick();}assert.fail(m+'\n'+d.getElementById('root').textContent.slice(-1500));},
  btn:(t,root=d)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===t),field:(t,root=d)=>[...root.querySelectorAll('label.field')].find(l=>l.textContent.startsWith(t))?.querySelector('input,select'),
  type(el,v){const P=el.tagName==='SELECT'?w.HTMLSelectElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}};
}
const old={student_uuid:'aaaa0000-0000-4000-8000-000000000001',student_id:'EW001',nickname:'Fox',real_name:'Fictional Child',grade:'3',age_years:8,age_recorded_at:'2026-10-01',public_recognition_consent:false,consent_message_sent_at:null};
(async()=>{
 { // The version 3 database: nothing changes for parents.
  const p=portal({version:'v3',accepted:false});await p.until(()=>p.d.querySelector('#register-child'),'form');
  assert.ok(p.field('Child’s full name').required);assert.ok(p.field('Age').required);assert.ok(p.btn('I agree to version 3'));assert.match(p.d.querySelector('#register-child').textContent,/\(version 3\)/);
  assert.equal(p.named('consent-message').length,0);p.w.close();
  const q=portal({version:'v3',students:[old]});await q.until(()=>q.d.querySelector('.child-card'),'card');await tick(200);assert.ok(!q.d.querySelector('.edit-details'));assert.match(q.d.getElementById('root').textContent,/Need to fix the name, grade, or age\? Email/);assert.equal(q.named('consent-message').length,0);q.w.close();
 }
 { // Version 4, new family: nickname and grade are enough.
  const p=portal({version:'v4',accepted:false});await p.until(()=>p.d.querySelector('#register-child'),'form');const form=p.d.querySelector('#register-child');
  assert.ok(!p.field('Age',form),'age is not asked');assert.ok(!p.field('Child’s full name',form).required,'the name is optional');assert.match(form.textContent,/\(version 4\)/);
  p.type(p.field('Nickname',form),'Owl');p.type(p.field('Grade',form),'2');const boxes=()=>[...form.querySelectorAll('input[type=checkbox]')];assert.equal(boxes().length,1,'public recognition is not offered without a name');
  await tick();assert.ok(p.btn('Register my child').disabled);boxes()[0].click();await tick();assert.ok(!p.btn('Register my child').disabled);p.btn('Register my child').click();
  await p.until(()=>p.d.querySelector('.child-card'),'registered');const sent=p.named('ewket_register_student')[0];
  assert.deepEqual([sent.p_real_name,sent.p_nickname,sent.p_grade,sent.p_age,sent.p_parent_acknowledged],[null,'Owl','2',null,true]);
  await p.until(()=>/We sent a confirming email to parent@example\.invalid/.test(p.d.getElementById('root').textContent),'email note');assert.equal(p.named('consent-message').length,1);
  const card=p.d.querySelector('.child-card');assert.ok(!/Age/.test(card.querySelector('.child-meta').textContent),'no age shown');assert.ok(!card.querySelector('.consent-check'),'no recognition box without a name');p.w.close();
 }
 { // Version 4, existing family: agree again, then correct and remove details.
  const p=portal({version:'v4',accepted:false,students:[old]});await p.until(()=>p.btn('I agree to version 4'),'banner');assert.equal(p.named('consent-message').length,0,'no email before agreeing');
  p.btn('I agree to version 4').click();await p.until(()=>p.named('consent-message').length===1,'email asked for after agreeing');assert.equal(p.named('ewket_accept_notice')[0].p_version,'parent-notice-v4');assert.ok(!p.d.querySelector('.notice-update'));
  const e=()=>p.d.querySelector('.edit-details');await p.until(e,'edit box');assert.equal(p.field('Age',e()).value,'8','a stored age can be corrected or removed');
  p.type(p.field('Nickname',e()),' Falcon ');p.type(p.field('Child’s full name',e()),'');p.type(p.field('Grade',e()),'4');p.type(p.field('Age',e()),'');await tick();p.btn('Save changes',e()).click();
  await p.until(()=>p.d.querySelector('.child-head h3').textContent==='Falcon','saved');assert.deepEqual(p.named('ewket_update_student')[0],{p_student:old.student_uuid,p_real_name:null,p_nickname:'Falcon',p_grade:'4',p_age:null});
  assert.match(p.d.getElementById('root').textContent,/details were saved/);assert.ok(!p.field('Age',e()),'once removed, age is not asked again');p.w.close();
 }
 { // A family that already agreed gets a message still owed, once per visit. A failed email shows nothing false.
  const p=portal({version:'v4',students:[old],mailWorks:false});await p.until(()=>p.named('consent-message').length===1,'owed message asked for');await tick(200);assert.ok(!/confirming email/.test(p.d.getElementById('root').textContent));assert.equal(p.named('consent-message').length,1);p.w.close();
  const q=portal({version:'v4',students:[{...old,consent_message_sent_at:'2027-01-05T15:00:00Z'}]});await q.until(()=>/Confirming email sent/.test(q.d.getElementById('root').textContent),'sent date on the card');await tick(200);assert.equal(q.named('consent-message').length,0);q.w.close();
 }
 console.log('Passed: version 4 asks for less, lets parents correct details, asks for one confirming email, and version 3 is unchanged.');
})().catch(e=>{console.error(e);process.exit(1);});
