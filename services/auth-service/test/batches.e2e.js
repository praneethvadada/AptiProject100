const fs=require('fs');
const env=Object.fromEntries(fs.readFileSync(require('path').join(__dirname,'..','..','..','.env'),'utf8').split('\n').filter(l=>l.includes('=')).map(l=>[l.split('=')[0],l.slice(l.indexOf('=')+1)]));
const G='http://localhost:18080'; let fails=0;
const check=(n,c,x)=>{ if(!c) fails++; console.log(`${c?'PASS':'FAIL'}  ${n}${c?'':'  -> '+String(JSON.stringify(x)).slice(0,300)}`); };
const call=async(m,p,t,b)=>{const r=await fetch(G+'/api/auth'+p,{method:m,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(b?{'Content-Type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});const text=await r.text();let j;try{j=JSON.parse(text)}catch{j=text}return{status:r.status,json:j}};
const sfx=Date.now().toString().slice(-6);
(async()=>{
 const A=(await call('POST','/login',null,{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD})).json.accessToken;
 const col=(await call('POST','/admin/colleges',A,{name:`Batch College ${sfx}`})).json.college;
 const br=(await call('POST',`/admin/colleges/${col.id}/branches`,A,{name:'CSE'})).json.branch;
 let r=await call('POST',`/admin/colleges/${col.id}/batches`,A,{name:'Batch A',programmeWeeks:7});
 check('programme weeks must be 6/8/12/16',r.status===400,r.json);
 r=await call('POST',`/admin/colleges/${col.id}/batches`,A,{name:'Batch A',programmeWeeks:12,hoursPerWeek:6,startsOn:'2027-01-05',endsOn:'2027-03-30'});
 check('create batch',r.status===201&&r.json.batch.programmeWeeks===12&&r.json.batch.hoursPerWeek===6&&r.json.batch.collegeName,r.json); const A1=r.json.batch;
 r=await call('POST',`/admin/colleges/${col.id}/batches`,A,{name:'batch a'}); check('duplicate batch name -> 409 BATCH_EXISTS',r.status===409&&r.json.code==='BATCH_EXISTS',r.json);
 r=await call('POST',`/admin/colleges/${col.id}/batches`,A,{name:'Batch B',programmeWeeks:8,startsOn:'2027-03-01',endsOn:'2027-01-01'}); check('end before start refused',r.status>=400,r.status);
 r=await call('POST',`/admin/colleges/${col.id}/batches`,A,{name:'Batch B',programmeWeeks:8,hoursPerWeek:5}); const B1=r.json.batch;
 r=await call('GET',`/admin/colleges/${col.id}/batches`,A); check('list batches of college',r.json.batches.length===2,r.json);
 r=await call('PATCH',`/admin/batches/${B1.id}`,A,{hoursPerWeek:7.5}); check('edit batch',r.json.batch.hoursPerWeek===7.5,r.json);

 // students into batches
 const s1=(await call('POST',`/admin/branches/${br.id}/students`,A,{rollNumber:`B-${sfx}-1`,fullName:'Stu One'})).json.student;
 const s2=(await call('POST',`/admin/branches/${br.id}/students`,A,{rollNumber:`B-${sfx}-2`})).json.student;
 r=await call('GET',`/admin/colleges/${col.id}/students?unassigned=true`,A); check('unassigned students of the college',r.json.students.length===2,r.json);
 r=await call('POST',`/admin/batches/${A1.id}/students`,A,{studentIds:[s1.id,s2.id]}); check('assign students to batch',r.json.assigned===2&&r.json.batch.rosterCount===2,r.json);
 r=await call('GET',`/admin/colleges/${col.id}/students?unassigned=true`,A); check('none left unassigned',r.json.students.length===0,r.json);
 r=await call('GET',`/admin/batches/${A1.id}/students`,A); check('batch roster',r.json.total===2,r.json);
 r=await call('DELETE',`/admin/batches/${A1.id}/students/${s2.id}`,A); check('remove from batch',r.status===204);

 // trainers
 const mk=async(email)=>{const x=await call('POST','/admin/users',A,{role:'trainer',fullName:email.split('@')[0],email,password:'Demo@12345'}); return x.json.user;};
 const t1=await mk(`t1-${sfx}@x.com`), t2=await mk(`t2-${sfx}@x.com`);
 const au=(await call('POST','/admin/users',A,{role:'content_author',fullName:'Au',email:`au-${sfx}@x.com`,password:'Demo@12345'})).json.user;
 r=await call('POST',`/admin/batches/${A1.id}/trainers`,A,{userId:au.id}); check('only trainers can be assigned',r.status===400&&r.json.code==='NOT_A_TRAINER',r.json);
 r=await call('POST',`/admin/batches/${A1.id}/trainers`,A,{userId:t1.id}); check('assign trainer 1 to batch A',r.status===201&&r.json.batch.trainerCount===1,r.json);
 const T1=(await call('POST','/login',null,{email:`t1-${sfx}@x.com`,password:'Demo@12345'})).json.accessToken;
 const T2=(await call('POST','/login',null,{email:`t2-${sfx}@x.com`,password:'Demo@12345'})).json.accessToken;
 r=await call('GET','/trainer/batches',T1); check('trainer 1 sees only batch A',r.json.batches.length===1&&r.json.batches[0].id===A1.id,r.json);
 r=await call('GET','/trainer/batches',T2); check('trainer 2 sees none',r.json.batches.length===0,r.json);
 r=await call('GET',`/trainer/batches/${A1.id}/students`,T1); check('trainer 1 sees roster (no contact details)',r.status===200&&r.json.students.length===1&&!('email' in r.json.students[0])&&!('phone' in r.json.students[0]),r.json);
 r=await call('GET',`/trainer/batches/${A1.id}/students`,T2); check("trainer 2 cannot read batch A -> 403 NOT_YOUR_BATCH",r.status===403&&r.json.code==='NOT_YOUR_BATCH',r.json);
 r=await call('GET',`/trainer/batches/${B1.id}`,T1); check("trainer 1 cannot read batch B",r.status===403,r.json);
 r=await call('GET','/admin/batches',T1); check('trainer cannot use admin API -> 403',r.status===403,r);
 r=await call('GET','/trainer/batches',null); check('trainer API needs a token',r.status===401,r);

 // join code on a batch + joining sets the student's batch (and the single student role)
 r=await call('POST','/admin/join-codes',A,{label:`${col.name}, Batch A`,batchId:A1.id,requiresRegistration:true,branchId:br.id}); check('join code tied to a batch (college taken from batch)',r.status===201&&r.json.joinCode.batchId===A1.id&&r.json.joinCode.collegeId===col.id,r.json); const jc=r.json.joinCode;
 const m='9'+String(Math.floor(Math.random()*1e9)).padStart(9,'0');
 let o=await (await fetch(G+'/v1/auth/otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({channel:'sms',destination:m})})).json();
 const code=(await (await fetch(G+`/v1/dev/last-otp?destination=${m}`)).json()).code;
 const v=await fetch(G+'/v1/auth/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challengeId:o.challengeId,code})}); const cookie=v.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const V=async(p,b)=>{const x=await fetch(G+p,{method:b?'POST':'GET',headers:{cookie,...(b?{'content-type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});return{status:x.status,json:await x.json()}};
 r=await V('/v1/onboarding',{name:'Own Learner',dateOfBirth:'2002-04-10',category:'college',goalId:'campus-placements'}); check('no join code -> refused while public sign-up is closed',r.status===400&&r.json.details.fields.joinCode,r.json);
 r=await V('/v1/onboarding',{name:'Stu One',dateOfBirth:'2002-04-10',category:'college',joinCode:jc.code,registrationNumber:`B-${sfx}-1`}); check('join with code + roll number',r.status===200&&r.json.next==='home',r.json);
 r=await call('GET','/admin/users?search=Stu%20One',A); const su=r.json.users[0];
 check('role is student (single role)',su&&su.role==='student',su);
 r=await call('GET',`/trainer/batches/${A1.id}/students`,T1); check('trainer 1 now sees the student as joined',r.json.students.find(s=>s.rollNumber===`B-${sfx}-1`)?.joined===true,r.json);
 r=await call('GET',`/admin/batches/${A1.id}`,A); check('batch detail: joined 1, trainers, codes',r.json.batch.joined===1&&r.json.trainers.length===1&&r.json.joinCodes.length===1,r.json);
 // internal scope
 const sc=await fetch('http://localhost:18080/api/auth/internal/scope/'+t1.id,{headers:{Authorization:'Bearer '+A}}); check('/internal is not reachable from outside',sc.status===404,sc.status);
 r=await call('DELETE',`/admin/batches/${A1.id}`,A); check('batch with joined students cannot be deleted',r.status===409&&r.json.code==='BATCH_IN_USE',r.json);
 r=await call('DELETE',`/admin/batches/${B1.id}`,A); check('empty batch can be deleted',r.status===204);
 console.log(fails?`\n${fails} FAILED`:'\nALL PASSED'); process.exit(fails?1:0);
})();
