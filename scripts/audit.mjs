import {chromium} from '@playwright/test';
import fs from 'node:fs';
fs.mkdirSync('artifacts',{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const routes=['/','/projets','/financements','/festivals','/carte','/reseau','/copilote','/recherche?q=Tunis'];
const results=[];
for(const width of [1536,1280,768,390,375,430]){
 const page=await browser.newPage({viewport:{width,height:1024}});
 let errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 for(const route of routes){
  errors=[];const response=await page.goto('http://localhost:3000'+route,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(route==='/'||route==='/carte'?1700:400);
  const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src),backendRequests:performance.getEntriesByType('resource').filter(r=>r.name.includes(':3001/')).map(r=>r.name)}));
  results.push({width,route,status:response.status(),...state,errors:[...errors]});
 }
 if(width===1280||width===768){await page.goto('http://localhost:3000/');await page.waitForTimeout(2000);await page.screenshot({path:'artifacts/dashboard-'+width+'.png',fullPage:true});}
 await page.close();
}
await browser.close();
fs.writeFileSync('artifacts/audit.json',JSON.stringify(results,null,2));
const failed=results.filter(r=>r.status!==200||r.overflow||r.brokenImages.length||r.backendRequests.length||r.errors.length);
console.log(JSON.stringify({checks:results.length,failed},null,2));
if(failed.length)process.exitCode=1;
