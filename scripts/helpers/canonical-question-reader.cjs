// Exercise the actual adapter's default-off branch with the caller's DB mock.
// No real Prisma client is constructed and no host environment/secret is used.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../../lib/question-read-model.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
module.exports=function(db){
 const exports={};vm.runInNewContext(code,{exports,globalThis:{},process:{env:{}},require:name=>{
  if(name==='server-only')return {};
  if(name==='./read-route-telemetry.cjs')return require('../../lib/read-route-telemetry.cjs');
  if(name==='@/lib/db')return {db};
  if(name==='@prisma/client')return require('@prisma/client');
  if(name==='./verified-question-cache.cjs')return require('../../lib/verified-question-cache.cjs');
  if(name==='./neon-database-url.cjs')return require('../../lib/neon-database-url.cjs');
  if(name==='./question-read-model-core.cjs')return require('../../lib/question-read-model-core.cjs');
  throw Error('Unexpected question reader import');
 }});return exports;
};
