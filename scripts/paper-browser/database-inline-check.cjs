/** Real database builder + shared settings panel with mocked network/auth/payment actions.
 * Requires esbuild, Tailwind, playwright-core and @sparticuz/chromium in node_modules.
 * Writes screenshots, print PDFs and result.json to .cache/database-inline-browser.
 * No production writes or debits. Run: node scripts/paper-browser/database-inline-check.cjs
 */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../.."),
  out = path.join(root, ".cache/database-inline-browser");
fs.mkdirSync(out, { recursive: true });
// Source-owned English fixtures exercise the same adapter used by both live routes.
require('../../tests/helpers/class8-reference.cjs');
const {preparedEnglishItems}=require('../../lib/english/prepared-items.ts');
const {englishLegacyPaper}=require('../../lib/english/legacy-builder.ts');
const englishModels=[6,7,8,9,10,11,12].flatMap(grade=>[1,2].flatMap(paper=>{
  const item=preparedEnglishItems(grade,paper)[0];
  return item?[{grade,paper,draft:item.draft,model:englishLegacyPaper(item.draft)}]:[];
}));
const {englishItemGroups}=require('../../lib/english/item-bank.ts');
const {englishExchangeCandidates}=require('../../lib/english/exchange.ts');
const englishExchanges=englishModels.map(({grade,paper,draft})=>{
  const groupId=englishItemGroups(draft)[0].key;
  const choices=englishExchangeCandidates(draft,groupId,preparedEnglishItems(grade,paper).map(x=>x.draft));
  return {groupId,updatedAt:draft.updatedAt,choices:choices.map(({draft,...choice})=>choice),
    applied:choices[0]?{ok:true,draft:choices[0].draft,paper:englishLegacyPaper(choices[0].draft)}:null};
});
fs.writeFileSync(path.join(out,'english-exchanges.json'),JSON.stringify(englishExchanges));
fs.writeFileSync(path.join(out,'english-models.json'),JSON.stringify(englishModels));
fs.writeFileSync(
  path.join(out, "entry.jsx"),
  `
import React from 'react';import{createRoot}from'react-dom/client';
import Builder from '${root}/components/qb-builder';
import EnglishBuilder from '${root}/components/english-legacy-builder';
import englishModels from './english-models.json';
import englishExchanges from './english-exchanges.json';
import Panel from '${root}/components/paper-builder/settings';
import {defaults} from '${root}/lib/paper-builder';
import {autoModelSettings} from '${root}/lib/auto-model-paper';
function Drawer(){const [open,setOpen]=React.useState(false),[s,update]=React.useState(defaults);return <><button id="open-drawer" onClick={()=>setOpen(true)}>Open settings</button><Panel settings={s} update={update} open={open} onClose={()=>setOpen(false)} edit={false} setEdit={()=>{}} onPrint={()=>{}} counts={{MCQ:2,CQ:0,SHORT:0}}/></>;}

import '${root}/components/desktop-polish.css';
const params=new URLSearchParams(location.search);
window.fixtures=[{id:'q1',text:'Original database question?',type:'MCQ',correct:'a',options:{a:'One',b:'Two'},category:params.get('grade')||'SSC',subject:params.get('subject')||'Math',topic:'Numbers'}];
window.fixtures.push({...window.fixtures[0],id:'other',text:'Unaffected question?'});localStorage.setItem('qb:selected','["q1","other"]');
window.fetch=async(url,init)=>{if(url==='/api/qb/questions')return Response.json({items:window.fixtures});if(url==='/api/qb/replacement')return Response.json({alternatives:[{id:'q2',label:'Related alternative',subject:'Math',topic:'Numbers',type:'MCQ',locked:false,item:{...window.fixtures[0],id:'q2',text:'Choose this related question?'}},{id:'q3',label:'Locked alternative',subject:'Math',topic:'Numbers',type:'MCQ',locked:true}]});throw Error('Unexpected network: '+url);};
const shortItem={...window.fixtures[0],id:'short-clean',subject:'গণিত',type:'SHORT',correct:'',options:{},text:'সংক্ষিপ্ত প্রশ্ন: প্রথম বারোটি সংখ্যার যোগফল কত?',explanation:'পূর্ণ সমাধান'};
const englishFixture=englishModels[Number(params.get('model')||0)];
window.englishExchangeFixture=englishExchanges[Number(params.get('model')||0)];
createRoot(document.getElementById('root')).render(location.pathname==='/english'?<EnglishBuilder draftKey="fixture-owned" initial={englishFixture.draft} paper={englishFixture.model}/>:location.pathname==='/drawer'?<Drawer/>:location.pathname==='/short'?<Builder purchased={{id:'local',items:[shortItem],settings:autoModelSettings('SSC','গণিত','CQ')}}/>:<Builder/>);
`,
);
const mockActions = `export async function listPaperHeaders(){return {ok:true,items:[]};}export async function savePaperHeader(){return {ok:true};}
export async function loadEnglishPaper(){return {};}
export async function listEnglishExchanges(){await new Promise(r=>setTimeout(r,80));return {ok:true,...window.englishExchangeFixture};}
export async function applyEnglishExchange(key,groupId,candidateId){window.englishExchangeApplied={key,groupId,candidateId};return structuredClone(window.englishExchangeFixture.applied);}
export async function saveEnglishPaper(key,draft){window.englishSave={key,draft};return {ok:true,updatedAt:'2026-11-20T12:00:00.000Z'};}
export async function checkPurchasedPaperAccess(){return {ok:true};}export async function checkQuestionAccess(){return {ok:true};}
export async function quoteQuestions(){return {ok:true,total:0,balance:2000,counts:{MCQ:2,SHORT:0,CQ:0},admin:false,canAfford:true};}export async function purchaseQuestions(){return {ok:true};}`;
(async () => {
  await require("esbuild").build({
    entryPoints: [path.join(out, "entry.jsx")],
    bundle: true,
    outfile: path.join(out, "app.js"),
    jsx: "automatic",
    loader: { ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" },
    alias: { "@": root },
    nodePaths: [path.join(root, "node_modules")],
    external: ["/fonts/*"],
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "local-fixtures",
        setup(b) {
          b.onResolve({ filter: /^@\/app\/actions\// }, (a) => ({
            path: a.path,
            namespace: "actions",
          }));
          b.onLoad({ filter: /.*/, namespace: "actions" }, () => ({
            contents: mockActions,
          }));
          b.onResolve({ filter: /^next\/link$/ }, (a) => ({
            path: a.path,
            namespace: "link",
          }));
          b.onLoad({ filter: /.*/, namespace: "link" }, () => ({
            contents:
              'import React from "react";export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}',
            loader: "jsx",
            resolveDir: root,
          }));

        },
      },
    ],
  });
  require("node:child_process").execFileSync(
    path.join(root, "node_modules/.bin/tailwindcss"),
    [
      "-i",
      path.join(root, "app/globals.css"),
      "-o",
      path.join(out, "global.css"),
      "--content",
      path.join(root, "components/**/*.{tsx,css}"),
      "--minify",
    ],
    { stdio: "pipe" },
  );
  fs.writeFileSync(
    path.join(out, "index.html"),
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/global.css"><link rel="stylesheet" href="/app.css"><style>:root{--font-en:serif;--font-bn:QmPaperKalpurush;--qk-body:QmPaperKalpurush,serif;--qk-head:QmPaperKalpurush,serif}body{margin:0;background:#f1f5f9}@page{size:A4;margin:0}</style><main class="qm-app mx-auto max-w-[1440px] px-4 py-6"><div id="root"></div></main><script src="/app.js"></script>',
  );
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://local");
    const file = u.pathname.startsWith("/vendor/ocr/")
      ? path.join(root, "public/vendor/ocr", path.basename(u.pathname))
      : u.pathname.startsWith("/fonts/")
        ? path.join(root, "public/fonts", path.basename(u.pathname))
        : path.join(
            out,
            ["/", "/qb", "/drawer", "/short", "/english"].includes(u.pathname)
              ? "index.html"
              : path.basename(u.pathname),
          );
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      file.endsWith(".js")
        ? "text/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".woff2")
            ? "font/woff2"
            : "text/html",
    );
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "0.0.0.0", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const { chromium } = require("playwright-core"),
    pkg = process.env.CHROMIUM_EXECUTABLE_PATH
      ? null
      : require("@sparticuz/chromium"),
    engine = pkg?.default ?? pkg;
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.CHROMIUM_EXECUTABLE_PATH || (await engine.executablePath()),
      args: engine?.args || ["--no-sandbox"],
    });
    for (const width of [320, 390, 640, 768, 1024, 1280, 1536]) {
      const context=await browser.newContext({viewport:{width,height:900}}), page=await context.newPage(), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+'/qb');
      await page.locator('#paper .paper-sheet .paper-question').first().waitFor();
      await page.waitForTimeout(700);
      const metrics=await page.evaluate(()=>{
        const panel=document.querySelector('.qb-settings-sidebar'), paper=document.querySelector('#paper'), rail=panel.getBoundingClientRect(), preview=paper.getBoundingClientRect();
        return {rail:{x:rail.x,right:rail.right,width:rail.width},preview:{x:preview.x,right:preview.right,width:preview.width},overflow:document.documentElement.scrollWidth>innerWidth,bodyOverflow:document.body.style.overflow,modal:!!document.querySelector('[aria-modal="true"]'),scale:document.querySelector('.paper-page-viewport')?.getAttribute('style')};
      });
      assert.ok(metrics.rail.width>70,JSON.stringify(metrics));
      assert.ok(metrics.rail.right<=metrics.preview.x,JSON.stringify(metrics));
      assert.ok(metrics.preview.width>100);
      assert.equal(metrics.overflow,false,JSON.stringify(metrics));
      assert.equal(metrics.modal,false); assert.notEqual(metrics.bodyOverflow,'hidden');
      const cards=page.locator('.qb-header-cards [role="tab"]');
      assert.equal(await cards.count(),2);
      const firstCard=await cards.nth(0).boundingBox(),secondCard=await cards.nth(1).boundingBox();
      assert.ok(Math.abs(firstCard.width-secondCard.width)<1);
      assert.equal(firstCard.height,secondCard.height);
      assert.equal(await page.getByRole('tabpanel').isVisible(),false);
      for(const mode of ['Smart','Dynamic']){
        await page.getByRole('tab',{name:mode+' Header',exact:true}).click();
        assert.equal(await page.getByRole('tabpanel').isVisible(),true);
        await page.getByRole('button',{name:'Create your first '+mode+' Header',exact:true}).click();
        assert.equal(await page.getByRole('dialog').isVisible(),true);
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog').count(),0);
      }
      await page.getByRole('tab',{name:'Dynamic Header',exact:true}).click();
      assert.equal(await page.getByRole('tabpanel').isVisible(),false);
      // Exercise live updates, history and unrestricted focus across both columns.
      const edit=page.getByRole('switch',{name:'এডিটিং মোড',exact:false});
      await edit.check();
      assert.equal(await edit.isChecked(),true);
      await edit.uncheck();
      const size=page.getByRole('spinbutton',{name:'ফন্ট সাইজ',exact:true});
      const originalSize=await size.inputValue();
      await size.fill('18');
      await page.locator('.qb-settings-sidebar').getByRole('button',{name:'↶ আনডু',exact:true}).click();
      assert.equal(await size.inputValue(),originalSize);
      await page.locator('.qb-settings-sidebar').getByRole('button',{name:'↷ রিডু',exact:true}).click();
      assert.equal(await size.inputValue(),'18');
      assert.equal(await page.getByText('প্রশ্নের মূল্য ও account balance',{exact:true}).count(),0);
      assert.equal(await page.getByRole('navigation',{name:'প্রশ্নপত্রের অংশ'}).count(),0);
      assert.equal(await page.getByText('Page Setup ও অতিরিক্ত সেটিংস',{exact:true}).count(),0);
      assert.equal(await page.getByText('সম্পাদিত মডেলের কাঠামো বদলেছে',{exact:true}).count(),0);
      await page.getByRole('button',{name:'ডিফল্ট হেডার এডিট করুন',exact:true}).click();
      const school=page.locator('textarea[aria-label="প্রতিষ্ঠানের নাম"]:visible').first();
      await school.fill('Live school '+width);
      assert.equal(await school.evaluate(el=>el===document.activeElement),true);
      await page.getByRole('button',{name:'ডিফল্ট হেডার সেভ করুন',exact:true}).click();
      await page.waitForFunction(t=>document.querySelector('#paper .paper-sheet')?.textContent.includes(t),'Live school '+width);
      await page.evaluate(()=>{window.printCalls=0;window.print=()=>window.printCalls++;});
      await page.locator('.qb-settings-sidebar').getByRole('button',{name:'ডাউনলোড / প্রিন্ট',exact:true}).click();
      await page.getByRole('dialog',{name:'কোন ফরম্যাটে ডাউনলোড করবেন?'}).getByRole('button',{name:/^PDF/}).click();
      await page.waitForFunction(()=>window.printCalls===1);
      assert.equal(await page.locator('.qb-settings-sidebar').isVisible(),true);
      await page.evaluate(()=>{document.querySelector('.qb-settings-sidebar').scrollTop=0;window.scrollTo(0,0);});
      await page.screenshot({path:path.join(out,`database-${width}.png`),fullPage:true});
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('.qb-settings-sidebar').isVisible(),false);
      assert.equal(await page.locator('#paper .paper-sheet').first().isVisible(),true);
      if([390,1280].includes(width)) await page.pdf({path:path.join(out,`database-${width}.pdf`),preferCSSPageSize:true});
      assert.deepEqual(errors,[]); results.push({width,...metrics,printSidebarHidden:true,liveHeader:true,undoRedo:true,printAction:true,markedBlocksRemoved:true,equalHeaderCards:true,smartDynamicDialogs:true,errors});
      await context.close();
    }
    for(const width of [390,1280]){
      const shortPage=await browser.newPage({viewport:{width,height:900}});
      await shortPage.goto(base+'/short');
      assert.equal(await shortPage.getByText('সম্পাদিত মডেলের কাঠামো বদলেছে',{exact:true}).count(),0);
      const question=shortPage.locator('#paper .paper-sheet .paper-question').first();await question.waitFor();
      assert.match(await question.innerText(),/প্রথম বারোটি সংখ্যার যোগফল/);
      assert.doesNotMatch(await question.innerText(),/সংক্ষিপ্ত প্রশ্ন[:ঃ]/);
      assert.equal(await question.locator('img').count(),0);
      assert.match(await shortPage.locator('#paper .paper-sheet').first().innerText(),/সংক্ষিপ্ত উত্তর প্রশ্ন/);
      await shortPage.locator('#paper').screenshot({path:path.join(out,`short-clean-${width}.png`)});
      await shortPage.emulateMedia({media:'print'});
      await shortPage.pdf({path:path.join(out,`short-clean-${width}.pdf`),preferCSSPageSize:true});
      results.push({shortPrefixClean:true,shortSectionHeadingPreserved:true,shortPrint:true,width});
      await shortPage.close();
    }
    // Every school class uses the same workspace; the selection path must not select a layout.
    for(const grade of [...Array.from({length:12},(_,i)=>String(i+1)),'SSC','HSC']) for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+'/qb?'+new URLSearchParams({grade:'Class '+grade,subject:grade==='6'?'বাংলা':'Science'}));
      await page.locator('#paper .paper-sheet .paper-question').first().waitFor();
      const rail=await page.locator('.qb-settings-sidebar').boundingBox(),preview=await page.locator('#paper').boundingBox();
      assert.ok(rail.right===undefined && rail.x+rail.width<=preview.x);
      assert.equal(await page.getByRole('dialog').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.equal(await page.locator('.qb-header-cards [role="tab"]').count(),2);
      assert.equal(await page.getByText('Page Setup ও অতিরিক্ত সেটিংস',{exact:true}).count(),0);
      assert.deepEqual(errors,[]);results.push({grade,width,sharedDatabaseLayout:true});await page.close();
    }
    for(let i=0;i<englishModels.length;i++)for(const width of [390,1280]){
      const {grade,paper,model}=englishModels[i],page=await browser.newPage({viewport:{width,height:900}}),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+'/english?model='+i);
      await page.locator('#paper .paper-sheet .paper-question').first().waitFor();
      const rail=await page.locator('.qb-settings-sidebar').boundingBox(),preview=await page.locator('#paper').boundingBox();
      assert.ok(rail.x+rail.width<=preview.x);
      assert.equal(await page.getByRole('dialog').count(),0);
      assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.equal(await page.locator('.qb-header-cards [role="tab"]').count(),2);
      assert.equal(await page.getByRole('navigation',{name:'প্রশ্নপত্রের অংশ'}).count(),0);
      assert.equal(await page.getByText('Page Setup ও অতিরিক্ত সেটিংস',{exact:true}).count(),0);
      // English save button in the rail still reaches the owned-draft save action.
      await page.locator('.qb-settings-sidebar').getByRole('button',{name:'সংরক্ষণ করুন',exact:true}).click();
      assert.equal(await page.locator('#paper-save-name').evaluate(el=>el===document.activeElement),true);
      await page.locator('#paper-save-name').click();
      await page.waitForFunction(()=>!!window.englishSave);
      assert.equal(await page.evaluate(()=>window.englishSave.key),'fixture-owned');
      assert.equal(await page.evaluate(()=>window.englishSave.draft.selection.grade),grade);
      await page.getByRole('switch',{name:'এডিটিং মোড',exact:false}).check();
      const exchangeButton=page.getByRole('button',{name:'Exchange',exact:true}).first();
      await exchangeButton.click();
      const chooser=page.getByRole('dialog',{name:'English Exchange — বিকল্প প্রশ্ন'});
      await chooser.waitFor();
      await page.waitForFunction(()=>!document.querySelector('dialog[open] [role="status"]')?.textContent.includes('যাচাই'));
      assert.equal(await page.evaluate(()=>!!window.englishExchangeApplied),false);
      if(englishExchanges[i].choices.length){
        if([8,10].includes(grade))await page.screenshot({path:path.join(out,`english-exchange-${grade}-${paper}-${width}.png`),fullPage:true});
        await chooser.getByRole('button',{name:'বন্ধ করুন',exact:true}).click();
        assert.equal(await page.evaluate(()=>!!window.englishExchangeApplied),false);
        await exchangeButton.click();await chooser.waitFor();
        await chooser.getByRole('button',{name:/এই প্রশ্নসেটটি নিন/}).first().click();
        await chooser.waitFor({state:'hidden'});
        await page.locator('#paper .paper-sheet .paper-question').first().waitFor();
        await page.locator('#paper-save-name').click();
        await page.waitForFunction(expected=>JSON.stringify(window.englishSave?.draft.output)===expected,JSON.stringify(englishExchanges[i].applied.draft.output));
        assert.equal(await page.evaluate(()=>window.englishExchangeApplied.groupId),englishExchanges[i].groupId);
      }else{
        assert.match(await chooser.innerText(),/অন্য অনুমোদিত বিকল্প এখন নেই/);
        await chooser.getByRole('button',{name:'বন্ধ করুন',exact:true}).click();
      }
      await page.evaluate(()=>{window.printCalls=0;window.print=()=>window.printCalls++;});
      await page.locator('.qb-settings-sidebar').getByRole('button',{name:'ডাউনলোড / প্রিন্ট',exact:true}).click();
      await page.getByRole('dialog',{name:'কোন ফরম্যাটে ডাউনলোড করবেন?'}).getByRole('button',{name:/^PDF/}).click();
      await page.waitForFunction(()=>window.printCalls===1);
      await page.evaluate(()=>{document.querySelector('.qb-settings-sidebar').scrollTop=0;window.scrollTo(0,0);});
      if([6,8,12].includes(grade)&&paper===2)await page.screenshot({path:path.join(out,`english-${grade}-${paper}-${width}.png`),fullPage:true});
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('.qb-settings-sidebar').isVisible(),false);
      if(grade===8&&paper===2)await page.pdf({path:path.join(out,`english-${grade}-${paper}-${width}.pdf`),preferCSSPageSize:true});
      assert.deepEqual(errors,[]);results.push({grade,paper,width,sharedEnglishLayout:true,englishExchange:true,exchangeHasStock:!!englishExchanges[i].choices.length,ownedSave:true,guardedPrint:true,questions:model.items.length});await page.close();
    }
    const drawerPage=await browser.newPage({viewport:{width:390,height:900}});
    await drawerPage.goto(base+'/drawer');
    await drawerPage.locator('#open-drawer').click();
    assert.equal(await drawerPage.getByRole('dialog').isVisible(),true);
    assert.equal(await drawerPage.evaluate(()=>document.body.style.overflow),'hidden');
    await drawerPage.keyboard.press('Escape');
    assert.equal(await drawerPage.getByRole('dialog').count(),0);
    assert.equal(await drawerPage.evaluate(()=>document.body.style.overflow),'');
    assert.equal(await drawerPage.locator('#open-drawer').evaluate(el=>el===document.activeElement),true);
    await drawerPage.close();
    results.push({sharedDefaultDrawer:true,escapeRestoresFocusAndScroll:true});
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify({ results }, null, 2),
    );
    console.log(JSON.stringify({ ok: true, results }, null, 2));
  } finally {
    await browser?.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
