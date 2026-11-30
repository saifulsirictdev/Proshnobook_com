/* Real QbStart with in-memory navigation and sample availability. No server/DB writes. */
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..'), out = path.join(root, '.cache/category-style-browser');
fs.mkdirSync(out, {recursive:true});
(async()=>{
  fs.writeFileSync(path.join(out,'entry.jsx'), `import React from 'react';import{createRoot}from'react-dom/client';import QbStart from '${root}/components/qb-start';import '${root}/components/qb-start.css';import '${root}/components/design-system.css';import '${root}/components/ui-typography.css';createRoot(document.getElementById('root')).render(<main style={{maxWidth:600,margin:'auto',padding:'32px 16px'}}><h1 style={{fontSize:26,fontWeight:800,textAlign:'center',color:'#17334c'}}>অনলাইনে প্রশ্নপত্র তৈরি করুন</h1><p style={{textAlign:'center',color:'#65758a',lineHeight:1.7}}>শ্রেণি, বিষয় ও প্রশ্নের ধরন বেছে আপনার প্রশ্নপত্র সাজান।</p><QbStart pairs={[{category:'6',subject:'বিজ্ঞান'},{category:'SSC',subject:'গণিত'}]}/></main>);`);
  await require('esbuild').build({entryPoints:[path.join(out,'entry.jsx')],bundle:true,outfile:path.join(out,'app.js'),jsx:'automatic',alias:{'@':root},nodePaths:[path.join(root,'node_modules')],plugins:[{name:'navigation-only',setup(b){b.onResolve({filter:/^next\/navigation$/},()=>({path:'nav',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const useRouter=()=>({push:url=>{window.testNavigation=url}});export const useSearchParams=()=>new URLSearchParams(location.search);`,loader:'js'}));}}]});
  require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i',path.join(root,'app/globals.css'),'-o',path.join(out,'global.css'),'--content',path.join(root,'components/qb-start.tsx'),'--minify'],{stdio:'pipe'});
  fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><style>@font-face{font-family:Kalpurush;src:url(/Kalpurush.woff2)}:root{--qm-bangla:Kalpurush;--qm-latin:sans-serif;--font-bn:Kalpurush;--font-en:sans-serif;--qk-body:Kalpurush}body{margin:0;background:#f4f7fb;font-family:Kalpurush,sans-serif}</style><body class="qm-app"><div id="root"></div><script src="/app.js"></script></body></html>`);
  const server=http.createServer((req,res)=>{const name=path.basename(new URL(req.url,'http://local').pathname)||'index.html';const f=name==='Kalpurush.woff2'?path.join(root,'public/fonts',name):path.join(out,name);if(!fs.existsSync(f)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.woff2')?'font/woff2':'text/html');res.end(fs.readFileSync(f));});
  await new Promise(r=>server.listen(0,'0.0.0.0',r));
  const browser=await require('playwright-core').chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const errors=[],results=[];
  try{
    const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));const url=`http://127.0.0.1:${server.address().port}/`;
    for(const width of [320,390,708,1440]){
      await page.setViewportSize({width,height:1000});await page.goto(url);await page.locator('.qbs-panel').waitFor();await page.evaluate(()=>document.fonts.ready);
      const next=page.locator('.qbs-continue');assert.ok(await next.isDisabled());
      await page.screenshot({path:path.join(out,`initial-${width}.png`),fullPage:true});
      await page.getByRole('button',{name:'SSC',exact:false}).click();assert.equal(await page.getByRole('button',{name:'SSC',exact:false}).getAttribute('aria-pressed'),'true');assert.ok(await page.getByLabel('বিষয়',{exact:true}).isDisabled());
      await page.getByRole('button',{name:'HSC',exact:false}).click();assert.equal(await page.getByRole('button',{name:'SSC',exact:false}).getAttribute('aria-pressed'),'false');
      await page.getByLabel('Class 1-8',{exact:true}).selectOption('6');await page.getByLabel('বিষয়',{exact:true}).selectOption('বিজ্ঞান');
      await page.getByRole('button',{name:'Chapter',exact:false}).click();await page.locator('select[name="questionType"]').selectOption('MCQ');assert.ok(await next.isEnabled());
      await next.click();const nav=await page.evaluate(()=>window.testNavigation);assert.ok(nav.startsWith('/question-builder/prepare?'));assert.equal(new URL(nav,'http://local').searchParams.get('questionType'),'MCQ');assert.equal(new URL(nav,'http://local').searchParams.get('category'),'6');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
      await page.screenshot({path:path.join(out,`selected-${width}.png`),fullPage:true});
      await page.getByRole('button',{name:'Job',exact:false}).click();assert.ok(await next.isDisabled());assert.equal(await page.getByLabel('বিষয়',{exact:true}).inputValue(),'');
      await page.getByRole('button',{name:'Admission',exact:false}).click();assert.ok(await next.isDisabled());
      results.push({width,selection:'PASS',reset:'PASS',navigation:'PASS',overflow:false});
    }
    await page.goto(url);await page.getByRole('button',{name:'SSC',exact:false}).focus();assert.equal(await page.getByRole('button',{name:'SSC',exact:false}).evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
    await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'SSC',exact:false}).hover();assert.equal(await page.getByRole('button',{name:'SSC',exact:false}).evaluate(el=>getComputedStyle(el).transform),'none');
    assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({results,errors,keyboard:'PASS',reducedMotion:'PASS'},null,2));console.log(JSON.stringify({viewports:results.length,errors,keyboard:'PASS',reducedMotion:'PASS'}));
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
