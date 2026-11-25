const fs=require('fs');
const env=Object.fromEntries(fs.readFileSync(require('path').join(__dirname,'..','..','..','.env'),'utf8').split('\n').filter(l=>l.includes('=')).map(l=>[l.split('=')[0],l.slice(l.indexOf('=')+1)]));
const G='http://localhost:18080/api/auth'; let fails=0;
const check=(n,c,x)=>{ if(!c) fails++; console.log(`${c?'PASS':'FAIL'}  ${n}${c?'':'  -> '+String(JSON.stringify(x)).slice(0,300)}`); };
const call=async(m,p,t,b)=>{const r=await fetch(G+p,{method:m,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(b?{'Content-Type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});const x=await r.text();let j;try{j=JSON.parse(x)}catch{j=x}return{status:r.status,json:j}};
(async()=>{
 const A=(await call('POST','/login',null,{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD})).json.accessToken;
 const n=`Audit ${Date.now().toString().slice(-6)}`;
 const c=(await call('POST','/admin/colleges',A,{name:n})).json.college;
 await call('PATCH',`/admin/colleges/${c.id}`,A,{name:n+' X'});
 const u=(await call('POST','/admin/users',A,{role:'trainer',fullName:'Audit T',email:`aud${Date.now()}@x.com`,password:'Demo@12345'})).json.user;
 await call('POST',`/admin/users/${u.id}/reset-password`,A,{password:'Demo@67890'});
 await call('POST','/admin/colleges',A,{name:''});       // fails -> must NOT be logged
 await call('DELETE',`/admin/colleges/${c.id}`,A);
 await new Promise(r=>setTimeout(r,500));
 let r=await call('GET','/admin/audit?limit=10',A); const e=r.json.entries;
 check('audit lists recent changes',r.status===200&&e.length>=5,r.json);
 const find=(a,t)=>e.find(x=>x.action===a&&x.entityType===t);
 check('college created recorded with actor',find('created','colleges')?.actorName&&find('created','colleges')?.actorRole==='admin',e[0]);
 check('college updated + deleted recorded',!!find('updated','colleges')&&!!find('deleted','colleges'),e.map(x=>x.action+':'+x.entityType));
 check('reset-password action recorded on users',!!find('reset-password','users'),e.map(x=>x.action+':'+x.entityType));
 check('passwords are hidden in details',!JSON.stringify(e).includes('Demo@'),e.find(x=>x.entityType==='users')?.details);
 check('failed request is not logged',!e.some(x=>x.status>=400),e.map(x=>x.status));
 r=await call('GET','/admin/audit?entityType=users&limit=5',A); check('filter by item type',r.json.entries.every(x=>x.entityType==='users')&&r.json.entries.length>0,r.json);
 const T=(await call('POST','/login',null,{email:`${u.email}`,password:'Demo@67890'})).json.accessToken;
 r=await call('GET','/admin/audit',T); check('trainer cannot read the audit log',r.status===403,r);
 console.log(fails?`\n${fails} FAILED`:'\nALL PASSED'); process.exit(fails?1:0);
})();
