// No secret values or raw errors may leave this preflight.
const {targetURL}=require('../lib/question-read-model-core.cjs');
const VERIFIED_BACKUP='18Xax7VqO3mxLJnhXex2hTY9L-kDoJFIi';
function preflight(env){
 const issues=[];
 if(env.VERIFIED_BACKUP_DRIVE_FILE_ID!==VERIFIED_BACKUP)issues.push('VERIFIED_BACKUP_REFERENCE_REQUIRED');
 if(!env.DATABASE_URL)issues.push('DATABASE_URL_MISSING');
 else try{require('./site-data-backup.cjs').databaseEnv(env.DATABASE_URL);}catch{issues.push('NEON_SOURCE_URL_INVALID');}
 if(!env.QUESTION_DATABASE_URL)issues.push('QUESTION_DATABASE_URL_MISSING');
 else try{targetURL(env.QUESTION_DATABASE_URL,env.DATABASE_URL);}catch{issues.push('PRISMA_POSTGRES_TARGET_URL_INVALID');}
 return {ok:issues.length===0,issues};
}
module.exports={preflight,VERIFIED_BACKUP};
if(require.main===module){
 const result=preflight(process.env);console.log(JSON.stringify(result));
 if(!result.ok){for(const code of result.issues)if(process.env.GITHUB_ACTIONS==='true')console.error(`::error::Read-model sync prerequisite: ${code}`);process.exitCode=1;}
}
