/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + __dirname + '/Azm_Product_Manager.html');
  await p.pdf({ path: __dirname + '/Azeem_Omar_Mufti_Cover_Letter_Azm_Product_Manager.pdf', format: 'A4', printBackground: true });
  await b.close();
})();
