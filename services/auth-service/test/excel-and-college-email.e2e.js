const fs=require('fs');
const ExcelJS=require('exceljs');
const env=Object.fromEntries(fs.readFileSync(require('path').join(__dirname,'..','..','..','.env'),'utf8').split('\n').filter(l=>l.includes('=')).map(l=>[l.split('=')[0],l.slice(l.indexOf('=')+1)]));
const G='http://localhost:18080'; let fails=0;
const check=(n,c,x)=>{ if(!c) fails++; console.log(`${c?'PASS':'FAIL'}  ${n}${c?'':'  -> '+String(JSON.stringify(x)).slice(0,300)}`); };
const call=async(m,p,t,b)=>{const r=await fetch(G+p,{method:m,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(b&&!(b instanceof FormData)?{'Content-Type':'application/json'}:{})},body:b?(b instanceof FormData?b:JSON.stringify(b)):undefined});const x=await r.text();let j;try{j=JSON.parse(x)}catch{j=x}return{status:r.status,json:j}};
const sfx=Date.now().toString().slice(-6);
const xlsx=async(rows)=>{const wb=new ExcelJS.Workbook();const ws=wb.addWorksheet('Sheet1');rows.forEach(r=>ws.addRow(r));return Buffer.from(await wb.xlsx.writeBuffer());};
const form=(buf,name)=>{const f=new FormData();f.append('file',new Blob([buf]),name);return f;};
(async()=>{
 const A=(await call('POST','/api/auth/login',null,{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD})).json.accessToken;
 let r=await call('POST','/api/auth/admin/colleges',A,{name:`Mail College ${sfx}`,emailDomains:['@Campus-Test.edu','campus-test.edu']});
 check('college saved with email domains (lowercased, no @, no duplicates)',r.status===201&&JSON.stringify(r.json.college.emailDomains)==='["campus-test.edu"]',r.json); const col=r.json.college;
 r=await call('POST','/api/auth/admin/colleges',A,{name:`Bad ${sfx}`,emailDomains:['not a domain']}); check('bad domain refused',r.status===400,r.json);
 r=await call('PATCH',`/api/auth/admin/colleges/${col.id}`,A,{emailDomains:['campus-test.edu','mail.campus-test.edu']}); check('domains editable',r.json.college.emailDomains.length===2,r.json);
 const br=(await call('POST',`/api/auth/admin/colleges/${col.id}/branches`,A,{name:'CSE'})).json.branch;

 // Excel upload: students
 const buf=await xlsx([['Roll No','Name','Email','Mobile'],['X-'+sfx+'-1','Asha Rao','asha@gmail.com','9876543210'],[12345,'Numeric Roll','',''],['','No roll','',''],['X-'+sfx+'-1','Duplicate','','']]);
 r=await call('POST',`/api/auth/admin/branches/${br.id}/students/bulk`,A,form(buf,'students.xlsx'));
 check('xlsx students: 2 saved, 2 reported (aliases, numeric roll)',r.status===201&&r.json.inserted===2&&r.json.failedCount===2,r.json);
 r=await call('GET',`/api/auth/admin/branches/${br.id}/students?search=12345`,A); check('numeric roll number stored as text',r.json.students.length===1,r.json);
 // Excel: staff
 const sb=await xlsx([['role','fullName','email','phone','password'],['trainer','Excel Trainer',`xt${sfx}@x.com`,'','Demo@12345'],['nope','Bad Role',`xb${sfx}@x.com`,'','']]);
 r=await call('POST','/api/auth/admin/users/bulk',A,form(sb,'staff.xlsx')); check('xlsx staff: 1 created, 1 failed',r.json.createdCount===1&&r.json.failedCount===1,r.json);
 r=await call('POST','/api/auth/admin/users/bulk',A,form(Buffer.from('PK-not-a-real-file'),'broken.xlsx')); check('broken xlsx -> clear error',r.status===400&&r.json.code==='INVALID_XLSX',r.json);
 const csv=Buffer.from('rollNumber,fullName\nC-'+sfx+'-1,Csv Student\n'); r=await call('POST',`/api/auth/admin/branches/${br.id}/students/bulk`,A,form(csv,'s.csv')); check('csv still works',r.json.inserted===1,r.json);

 // College email rule
 const otp=(email)=>call('POST','/v1/auth/otp',null,{channel:'email',destination:email});
 r=await otp(`stu${sfx}@campus-test.edu`); check('college email gets a code',r.status===200&&r.json.challengeId,r.json);
 r=await otp(`stu${sfx}@mail.campus-test.edu`); check('second college domain works too',r.status===200,r.json);
 r=await otp(`someone${sfx}@gmail.com`); check('non-college email refused with a helpful message',r.status===400&&r.json.details.fields.destination.includes('college email'),r.json);
 r=await otp('asha@gmail.com'); check('email recorded on the roll list is accepted',r.status===200||r.json.error==='otp_resend_too_soon',r.json);
 r=await otp(env.ADMIN_EMAIL); check('an email that already has an account is accepted (then staff are told to use a password)',r.status===200||r.json.error==='otp_resend_too_soon',r.json);
 console.log(fails?`\n${fails} FAILED`:'\nALL PASSED'); process.exit(fails?1:0);
})();
