/* eslint-disable @typescript-eslint/no-require-imports -- standalone CV render script, run with plain node */
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.goto('file://'+process.cwd()+'/cv.html');
await p.pdf({path:'Azeem_Omar_Mufti_CV.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});
await b.close()})()
