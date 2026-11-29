const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),Module=require('node:module');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(id,parent,...rest){return resolve.call(this,id.startsWith('@/')?path.join(root,id.slice(2)):id,parent,...rest)};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const a=require('../lib/auto-model.ts'),p=require('../lib/auto-model-paper.ts'),s=require('../lib/auto-model-syllabus.ts'),b=require('../lib/paper-builder.ts');
const topics=s.autoModelTopics('SSC','গণিত');
const provenance=[{kind:'board',board:'dhaka',examYear:2024,sourceFile:'actual-board.pdf',pdfPage:1,questionNumber:'1'}];
function row(id,ch,kind='CQ',task='theorem',board=false){return {id,text:`স্বতন্ত্র উপাত্ত ${id}`,topic:topics[ch-1],correct:kind==='MCQ'?'A':'',explanation:'পূর্ণ সমাধান',options:{...(kind==='MCQ'?{A:'এক',B:'দুই',C:'তিন',D:'চার'}:kind==='CQ'?{stimulus:`স্বতন্ত্র উপাত্ত ${id}`,subQuestions:{k:'ক নির্ণয় কর',kh:'খ নির্ণয় কর',g:task==='construction'?'নির্মাণ কর এবং নির্মাণ সঠিক প্রমাণ কর।':'সম্পর্কটি প্রমাণ কর।'},marks:{k:2,kh:4,g:4}}:{}),...(board?{_provenance:provenance}:{})}}}
function pool(n=1,board=false){return Array.from({length:n},(_,j)=>[...[1,9,17].flatMap(ch=>[row(`${j}-${ch}-a-${board}`,ch,'CQ','theorem',board),row(`${j}-${ch}-b-${board}`,ch,'CQ','theorem',board)]),row(`${j}-construction-${board}`,7,'CQ','construction',board),row(`${j}-theorem-${board}`,6,'CQ','theorem',board),...Array.from({length:15},(_,i)=>row(`${j}-short-${i}-${board}`,i%2?6:1,'SHORT','theorem',board))]).flat()}
function paper(q){return {...q,category:'SSC',subject:'গণিত',type:q.correct?'MCQ':q.options.subQuestions?'CQ':'SHORT',stimulus:q.options.stimulus,subQuestions:q.options.subQuestions,options:q.options}}
function rng(seed){return ()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)}
const image=' ![চিত্র](https://example.test/figure.svg)';
test('geometry short rejects question-side images/HTML/missing figure references, not answer illustrations or draw requests',()=>{
 for(const text of [image,'<img src="/figure.png">','চিত্রে ABC দেখানো আছে।','প্রদত্ত চিত্র অনুসারে উত্তর দাও।']){const q=row('bad',6,'SHORT');q.text+=text;assert.equal(a.autoModelRowKind(q),null)}
 const q=row('safe',6,'SHORT');q.explanation+=image;assert.equal(a.autoModelRowKind(q),'SHORT');q.text+=' একটি ত্রিভুজ আঁকো।';assert.equal(a.autoModelRowKind(q),'SHORT');
 const algebra=row('algebra',1,'SHORT');algebra.text+=image;assert.equal(a.autoModelRowKind(algebra),null,'all math SHORT questions must be figure-free');
});
test('exactly one construction and one theorem, no diagrams anywhere in question-side geometry CQ',()=>{
 const rows=pool(3),r=a.assembleAutoModel(rows,'CQ',rng(4));assert.equal(r.ok,true);
 const selected=r.ids.map(id=>rows.find(q=>q.id===id));assert.equal(a.autoModelRowKind(selected[0]),'SHORT');assert.equal(selected.slice(0,15).every(q=>a.autoModelRowKind(q)==='SHORT'),true);
 const geo=selected.filter(q=>a.autoModelRowKind(q)==='CQ'&&a.mathDivision(q.topic).id==='geometry');assert.deepEqual(geo.map(a.mathGeometryKind),['construction','theorem']);
 for(const field of ['text','stimulus','part']){const q=row('diagram-'+field,7,'CQ','construction');if(field==='text')q.text+=image;else if(field==='stimulus')q.options.stimulus+=image;else q.options.subQuestions.k+='<svg></svg>';assert.equal(a.autoModelRowKind(q),null)}
 assert.equal(a.mathGeometryKind(row('construct-proof',7,'CQ','construction')),'construction');
 const unclear=row('not-proof',6);unclear.options.subQuestions.g='উপপাদ্য ব্যবহার করে দৈর্ঘ্য নির্ণয় কর।';assert.equal(a.autoModelRowKind(unclear),null,'calculation is not a theorem proof');
});
test('missing construction/theorem or plain geometry stock fails explicitly, never strips or reuses figures',()=>{
 for(const task of ['construction','theorem']){
 const rows=pool().filter(q=>!q.id.includes(task));const r=a.assembleAutoModel(rows,'CQ');assert.equal(r.ok,false);assert.ok(r.gaps.some(g=>g.section.includes(task==='construction'?'সম্পাদ্য':'উপপাদ্য')));assert.equal(r.ids,undefined);
 }
 const rows=pool().map(q=>q.id.includes('construction')?{...q,text:q.text+image}:q);assert.equal(a.assembleAutoModel(rows,'CQ').ok,false);
});
test('validated board provenance wins over practice/board-like labels; random rotation within that tier',()=>{
 const rows=[...pool(3,true),...pool(3,false)];const first=a.assembleAutoModel(rows,'CQ',rng(1));assert.equal(first.ok,true);assert.equal(first.ids.every(id=>id.endsWith('-true')),true);
 const second=a.assembleAutoModel(rows,'CQ',rng(2),new Set(first.ids));assert.equal(second.ok,true);assert.equal(second.ids.every(id=>id.endsWith('-true')),true);assert.equal(second.ids.some(id=>first.ids.includes(id)),false);
 const plan=s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics,avoidQuestionIds:first.ids});const result=s.planSyllabusModel(rows,plan,rng(3));assert.equal(result.ok,true);assert.equal(result.ids.every(id=>id.endsWith('-true')),true);assert.equal(result.ids.some(id=>first.ids.includes(id)),false);
 const fake=row('fake-board',1,'SHORT');fake.options._provenance=[{kind:'board'}];assert.equal(a.assembleAutoModel([...pool(),fake],'CQ',rng(4)).ok,true);
});
test('board priority stays primary when only practice alternatives are fresh, without claiming guaranteed novelty from exhausted stock',()=>{
 const boards=pool(1,true),first=a.assembleAutoModel(boards,'CQ',rng(1));const next=a.assembleAutoModel([...boards,...pool(3,false)],'CQ',rng(2),new Set(first.ids));assert.equal(next.ok,true);assert.deepEqual(new Set(next.ids),new Set(first.ids));
 const model=s.planSyllabusModel([...boards,...pool(3,false)],s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics,avoidQuestionIds:first.ids}),rng(2));assert.equal(model.ok,true);assert.equal(model.ids.every(id=>id.endsWith('-true')),true);
});
test('preview/save restore show SHORT first, keep CQ numbering 1–8, total70, 2/4/4 and existing quotas',()=>{
 assert.equal(s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics}).sections[0].kind,'SHORT');
 const rows=pool(),cfg=p.autoModelSettings('SSC','গণিত','CQ'),items=rows.map(paper),parts=p.autoModelSections(items,cfg);assert.deepEqual(parts.map(x=>x.type),['SHORT','CQ','CQ','CQ','CQ']);assert.deepEqual(parts.map(x=>x.startNumber),[0,0,2,4,6]);assert.deepEqual(parts.map(x=>x.questions.length),[15,2,2,2,2]);assert.deepEqual(p.autoModelIssues(items,cfg),[]);assert.equal(cfg.info.marks,'70');assert.equal(cfg.cfg.shortAnswer,10);assert.equal(cfg.cfg.cqAnswer,5);assert.deepEqual([0,1,2].map(i=>p.autoModelPartMarks(cfg,i)),[2,4,4]);assert.equal(p.autoModelSections(items,b.restoreSettings(JSON.parse(JSON.stringify(cfg))))[0].type,'SHORT');
 const bad=items.map(q=>q.id.includes('construction')?{...q,stimulus:q.stimulus+image}:q);assert.ok(p.autoModelIssues(bad,cfg).some(x=>x.includes('চিত্রবিহীন')));
 const badShort=items.map(q=>q.type==='SHORT'&&a.mathDivision(q.topic).id==='geometry'?{...q,text:q.text+image}:q);assert.ok(p.autoModelIssues(badShort,cfg).some(x=>x.includes('ছবিনির্ভর')));
});
test('gap planner asks for the missing geometry task, not an untyped or unsafe replacement',()=>{
 const plan=s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics});const rows=pool().filter(q=>!q.id.includes('construction'));const result=s.planSyllabusModel(rows,plan,rng(4));assert.equal(result.ok,false);assert.equal(result.missing.length,1);assert.equal(a.mathGeometryKind(result.missing[0]),'construction');assert.equal(result.stockIds.length,22);
});

test('board provenance is retained when practice and board records share a stem before syllabus deduplication',()=>{
 const rows=pool(1,true),practice={...rows[0],id:'practice-duplicate',options:{...rows[0].options}};delete practice.options._provenance;
 const plan=s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics});
 const r=s.planSyllabusModel([practice,...rows],plan,rng(4));assert.equal(r.ok,true);assert.ok(r.ids.includes(rows[0].id));assert.ok(!r.ids.includes(practice.id));
});
test('provider preserves requested geometry task and refuses a different task without saving it',async()=>{
 const provider=require('../lib/auto-model-provider.ts'),plan=s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics}),slot=row('__auto_slot:0',6,'CQ','theorem');
 const old=global.fetch;let request;
 try {
  global.fetch=async(_url,init)=>{request=JSON.parse(init.body);return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({questions:[{type:'CQ',stimulus:'স্বয়ংসম্পূর্ণ নতুন উপাত্ত',subQuestions:{k:'নির্ণয় কর।',kh:'মান নির্ণয় কর।',g:'ত্রিভুজ নির্মাণ কর।'},answers:{k:'এক',kh:'দুই',g:'তিন'}}]})}}]})}};
  await assert.rejects(provider.requestAutoModelGap(plan,[slot],[],'test-only-key'),/সম্পূর্ণ প্রশ্ন/);
  const data=JSON.parse(request.messages[1].content);assert.deepEqual(data.geometryTasks,['theorem']);assert.match(data.geometryRule,/no supplied images/);
 } finally {global.fetch=old;}
});

test('all SSC math SHORT chapters reject figures, including trigonometry/mensuration/statistics; CQ figures stay intact outside geometry',()=>{
 for(let ch=1;ch<=17;ch++){
  for(const extra of [image,'<img src="https://example.test/f.svg">','চিত্রে দেখানো কোণ নির্ণয় কর।']){
   const q=row(`short-${ch}`,ch,'SHORT');q.text+=extra;
   assert.equal(a.autoModelRowKind(q),null,`chapter ${ch}`);
  }
  const q=row(`answer-${ch}`,ch,'SHORT');q.explanation+=image;
  assert.equal(a.autoModelRowKind(q),'SHORT','solution figures are not question figures');
 }
 const q=row('trig-cq',9);q.options.stimulus+=image;
 assert.equal(a.autoModelRowKind(q),'CQ');
 const rows=[...pool(),...Array.from({length:17},(_,i)=>({...row(`illustrated-${i}`,i+1,'SHORT'),text:'সংক্ষিপ্ত প্রশ্ন: নতুন স্বতন্ত্র প্রশ্ন '+i+image}))];
 const selected=a.assembleAutoModel(rows,'CQ',rng(8));assert.equal(selected.ok,true);
 assert.equal(selected.ids.some(id=>id.startsWith('illustrated-')),false);
 const planned=s.planSyllabusModel(rows,s.resolveSyllabusSelection({category:'SSC',subject:'গণিত',variant:'CQ',topics}),rng(9));assert.equal(planned.ok,true);assert.equal(planned.ids.some(id=>id.startsWith('illustrated-')),false);
});

test('SHORT preview removes only redundant leading labels without mutating source or the section heading',()=>{
 const cfg=p.autoModelSettings('SSC','গণিত','CQ');
 for(const prefix of ['সংক্ষিপ্ত প্রশ্ন: ','সংক্ষিপ্ত প্রশ্নঃ ','সংক্ষিপ্ত: ','সংক্ষিপ্ত উত্তর প্রশ্ন — ','Short question: ']){
  const q=paper(row('prefix',1,'SHORT'));q.text=prefix+'প্রথম ১২টি সংখ্যার যোগফল কত?';
  const part=p.autoModelSections([q],cfg)[0];assert.equal(part.questions[0].q.text,'প্রথম ১২টি সংখ্যার যোগফল কত?');assert.match(part.title,/সংক্ষিপ্ত উত্তর প্রশ্ন/);assert.equal(q.text.startsWith(prefix),true);
 }
 const q=paper(row('normal',1,'SHORT'));q.text='সংক্ষিপ্ত প্রশ্নের সংজ্ঞা কী?';assert.equal(p.autoModelSections([q],cfg)[0].questions[0].q.text,q.text);
 const old=paper(row('old-image',9,'SHORT'));old.text+=image;
 assert.ok(p.autoModelIssues([old],cfg).some(x=>x.includes('নতুন Auto Model')));
 assert.match(p.autoModelSections([old],cfg)[0].questions[0].q.text,/!\[/,'never silently destroy a figure dependency in an existing saved draft');
});
