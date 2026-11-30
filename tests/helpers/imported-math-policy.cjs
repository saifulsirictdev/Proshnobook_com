const assert=require('node:assert/strict');
// Imported questions remain printable/saved even when today's AutoModel policy
// excludes their figures or historical marks. Never edit source records to pass.
module.exports=function assertImportedPolicy(auto,row,type,topic){
 const q={...row,topic},before=JSON.stringify(q);
 let expected=type==='SQ'?'SHORT':type;
 if(type==='SQ'&&auto.mathWrittenHasFigure(q))expected=null;
 if(type==='CQ'){
  const marks=q.options?.marks||{};
  if(Object.keys(marks).length&&['k','kh','g'].some((k,i)=>marks[k]!==[2,4,4][i]))expected=null;
  if(auto.mathDivision(topic)?.id==='geometry'&&(auto.mathWrittenHasFigure(q)||!auto.mathGeometryKind(q)))expected=null;
 }
 assert.equal(auto.autoModelRowKind(q),expected);
 assert.equal(JSON.stringify(q),before,'AutoModel eligibility must never mutate saved diagrams, marks or content');
};
