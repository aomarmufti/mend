/* eslint-disable @typescript-eslint/no-require-imports -- standalone render script */
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
for(const f of fs.readdirSync('variants').filter(x=>x.endsWith('.html'))){
 await p.goto('file://'+process.cwd()+'/variants/'+f);
 await p.pdf({path:'variants/Azeem_Omar_Mufti_CV_'+f.replace('.html','.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true});}
await b.close()})()
