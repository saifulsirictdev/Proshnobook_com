// Server-only callers. A target must be Neon and distinct from the canonical endpoint.
function neonTargetURL(raw,source){
 const u=new URL(raw||'invalid:');
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.hostname.endsWith('.neon.tech')||!u.username||!u.password||u.pathname.length<2||u.hash)throw Error('NEON_TARGET_REQUIRED');
 const identity=x=>x.hostname.replace(/-pooler(?=\.)/,'')+x.pathname;
 if(source&&identity(u)===identity(new URL(source)))throw Error('SEPARATE_TARGET_REQUIRED');
 if(u.searchParams.has('sslmode')&&!['require','verify-ca','verify-full'].includes(u.searchParams.get('sslmode')))throw Error('ENCRYPTED_NEON_CONNECTION_REQUIRED');
 if(!u.searchParams.has('sslmode'))u.searchParams.set('sslmode','require');
 u.searchParams.set('connection_limit','2');u.searchParams.set('connect_timeout','10');u.searchParams.set('pool_timeout','10');
 return u.toString();
}
function neonReadMode(env,key,modeKey){
 if(!env[key]||!['shadow','read'].includes(env[modeKey]))return 'off';
 if(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='arena/25610643-proshnobook-com')return env[modeKey];
 // No production enablement until an explicit separate release gate is configured.
 if(env.VERCEL_ENV==='production'&&env.NEON_READ_MODELS_PRODUCTION_APPROVED==='1')return env[modeKey];
 return 'off';
}
module.exports={neonTargetURL,neonReadMode};
