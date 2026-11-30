const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), Module = require('node:module'), path = require('node:path'), ts = require('typescript');
require('./helpers/class8-reference.cjs');
const { preparedEnglishItems } = require('../lib/english/prepared-items.ts');
const { englishItemGroups, assembleEnglishItems } = require('../lib/english/item-bank.ts');
const { englishExchangeCandidates } = require('../lib/english/exchange.ts');
const { englishLegacyPaper } = require('../lib/english/legacy-builder.ts');
const { validateEnglishDraft } = require('../lib/english/draft.ts');
const { defaults } = require('../lib/paper-builder.ts');
const stock = preparedEnglishItems(10, 1).map(x => x.draft);
const draft = assembleEnglishItems(stock, 10, () => 0).draft;
const group = englishItemGroups(draft)[0];

test('English exchanges are atomic same-grade/paper/style/task groups with their passages and answer keys', () => {
  const original = JSON.stringify(draft);
  const choices = englishExchangeCandidates(draft, group.key, stock);
  assert.ok(choices.length > 0 && choices.length <= 6);
  assert.equal(new Set(choices.map(c => c.id)).size, choices.length);
  for (const choice of choices) {
    const next = validateEnglishDraft(choice.draft);
    assert.equal(next.selection.grade, 10); assert.equal(next.selection.paper, 1);
    assert.deepEqual(next.output.tasks.map(t => t.id), draft.output.tasks.map(t => t.id));
    const targetIds = new Set(group.draft.output.tasks.map(t => t.id));
    assert.equal(choice.taskCount, targetIds.size);
    for (const task of draft.output.tasks.filter(t => !targetIds.has(t.id))) assert.deepEqual(next.output.tasks.find(t => t.id === task.id), task);
    assert.notDeepEqual(next.output.passages.find(p => p.key === group.group), draft.output.passages.find(p => p.key === group.group));
    assert.equal(englishLegacyPaper(next).items.length, englishLegacyPaper(draft).items.length);
  }
  assert.equal(JSON.stringify(draft), original);
});

test('wrong grade/paper/style, current content, missing stock and forged group are never substituted', () => {
  assert.deepEqual(englishExchangeCandidates(draft, group.key, []), []);
  assert.deepEqual(englishExchangeCandidates(draft, group.key, [group.draft]), []);
  assert.deepEqual(englishExchangeCandidates(draft, group.key, stock.map(d => ({...d, selection:{...d.selection, grade:9}}))), []);
  assert.deepEqual(englishExchangeCandidates(draft, group.key, stock.map(d => ({...d, selection:{...d.selection, paper:2}}))), []);
  assert.deepEqual(englishExchangeCandidates(draft, group.key, stock.map(d => ({...d, selection:{...d.selection, modelStyle:'hsc-first-reference-v1'}}))), []);
  assert.throws(() => englishExchangeCandidates(draft, 'forged', stock));
});

test('exchange preserves header/layout and unrelated edits; old group text/image overrides cannot contaminate replacement', () => {
  const s = defaults(); s.cfg.fontSize = 17;
  s.edits[group.key] = {englishText:{'t.0.instruction':'OLD OVERRIDE'}};
  s.edits.other = {text:'KEEP'};
  s.attachments[group.key] = {image:'https://example.test/old.png',size:200,division:'',important:false};
  const edited = {...draft, builderSettings:s};
  const next = englishExchangeCandidates(edited, group.key, stock)[0].draft;
  assert.deepEqual(next.header,draft.header); assert.deepEqual(next.layout,draft.layout);
  assert.equal(next.builderSettings.cfg.fontSize,17);
  assert.deepEqual(next.builderSettings.edits.other,s.edits.other);
  assert.equal(next.builderSettings.edits[group.key],undefined);
  assert.equal(next.builderSettings.attachments[group.key],undefined);
});

test('writing topic/word-limit metadata follows the replacement; no-answer papers remain no-answer papers', () => {
  const writing = englishItemGroups(draft).find(g => Object.keys(g.draft.selection.writing).length);
  const choices=englishExchangeCandidates(draft,writing.key,stock);
  assert.ok(choices.length);
  for (const c of choices) validateEnglishDraft(c.draft);
  const noAnswers=validateEnglishDraft({...draft,selection:{...draft.selection,includeAnswers:false},output:{...draft.output,tasks:draft.output.tasks.map(({answer,...t})=>({...t,subitems:t.subitems.map(({answer,...s})=>s)}))}});
  const id=englishItemGroups(noAnswers)[0].key;
  const next=englishExchangeCandidates(noAnswers,id,stock)[0].draft;
  assert.equal(next.selection.includeAnswers,false);
  assert.ok(next.output.tasks.every(t=>!t.answer&&t.subitems.every(s=>!s.answer)));
});

function actions(owned = true) {
  let reads=0,writes=0,saved=null;
  const control={approved:true,saveOK:true};
  const m = new Module(path.resolve('app/actions/english-exchange.ts'), module);
  m.filename=path.resolve('app/actions/english-exchange.ts');m.paths=module.paths;
  m.require = id => {
    if(id==='./english-paper') return {loadEnglishPaper:async()=>owned?draft:null,saveEnglishPaper:async(key,next)=>{writes++;if(!control.saveOK)return {ok:false,error:'Concurrent update'};saved=next;return {ok:true,updatedAt:'2026-11-20T12:00:00.000Z'}}};
    if(id==='@/lib/db') return {db:{setting:{findMany:async({where})=>{reads++;return where.key.startsWith==='english-item:v1:'?stock.slice(0,30).map((d,i)=>({key:'english-item:v1:'+i,value:JSON.stringify({status:control.approved?'APPROVED':'PENDING',draft:d})})):[];}}}};
    return require(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(m.filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,m.filename);
  return {api:m.exports,control,stats:()=>({reads,writes,saved})};
}

test('ownership failure prevents stock reads and writes; list is read-only and never sends whole drafts', async () => {
  const denied=actions(false);assert.equal((await denied.api.listEnglishExchanges('owned',group.key)).ok,false);assert.deepEqual(denied.stats(),{reads:0,writes:0,saved:null});
  const h=actions(),list=await h.api.listEnglishExchanges('owned',group.key);
  assert.equal(list.ok,true);assert.ok(list.choices.length);assert.equal(h.stats().writes,0);
  assert.ok(list.choices.every(c=>!('draft' in c)));
});

test('server rechecks candidate, version and approved stock before saving; client cannot submit replacement content', async () => {
  const h=actions(),list=await h.api.listEnglishExchanges('owned',group.key);
  assert.equal((await h.api.applyEnglishExchange('owned',group.key,'f'.repeat(64),list.updatedAt)).ok,false);
  assert.equal((await h.api.applyEnglishExchange('owned',group.key,list.choices[0].id,'2020-01-01T00:00:00.000Z')).ok,false);
  assert.equal(h.stats().writes,0);
  const applied=await h.api.applyEnglishExchange('owned',group.key,list.choices[0].id,list.updatedAt);
  assert.equal(applied.ok,true);assert.equal(h.stats().writes,1);
  assert.deepEqual(applied.paper,englishLegacyPaper(applied.draft));
});

test('only APPROVED reusable stock is eligible; pending records cannot appear as alternatives', async () => {
  const {loadEnglishStock}=require('../lib/english/stock.ts');
  const read=async(prefix)=>prefix==='english-item:v1:'?stock.slice(0,2).map((d,i)=>({key:'english-item:v1:'+i,value:JSON.stringify({status:'PENDING',draft:d})})):[];
  assert.deepEqual(await loadEnglishStock(10,read,1),[]);
});

test('approval revocation and concurrent save failure leave the existing owned draft untouched', async () => {
  const revoked=actions(),list=await revoked.api.listEnglishExchanges('owned',group.key);
  revoked.control.approved=false;
  assert.equal((await revoked.api.applyEnglishExchange('owned',group.key,list.choices[0].id,list.updatedAt)).ok,false);
  assert.equal(revoked.stats().writes,0);
  const conflict=actions(),choices=await conflict.api.listEnglishExchanges('owned',group.key);
  conflict.control.saveOK=false;
  const result=await conflict.api.applyEnglishExchange('owned',group.key,choices.choices[0].id,choices.updatedAt);
  assert.equal(result.ok,false);assert.equal(result.error,'Concurrent update');assert.equal(conflict.stats().saved,null);
  const denied=actions(false);
  assert.equal((await denied.api.applyEnglishExchange('owned',group.key,choices.choices[0].id,choices.updatedAt)).ok,false);
  assert.equal(denied.stats().reads,0);assert.equal(denied.stats().writes,0);
});
