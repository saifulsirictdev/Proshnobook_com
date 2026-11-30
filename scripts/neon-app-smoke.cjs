// Smoke the built app without live credentials or financial writes. CI only.
const {spawn}=require('node:child_process');
async function main(){
 if(process.env.GITHUB_ACTIONS!=='true')throw Error('CI_REQUIRED');
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','0.0.0.0','--port','3100'],{stdio:'ignore',env:process.env});
 try{
  let ready=false;
  for(let i=0;i<60;i++){
   try{const r=await fetch('http://127.0.0.1:3100/login');if(r.status===200){ready=true;break;}}catch{}
   if(child.exitCode!==null)break;
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(!ready)throw Error('APP_START_FAILED');
  const results=[];
  for(const route of ['/','/blog','/feed.xml','/robots.txt','/login']){
   const response=await fetch('http://127.0.0.1:3100'+route,{signal:AbortSignal.timeout(30000)});
   if(response.status!==200)throw Error('PUBLIC_ROUTE_SMOKE_FAILED');
   results.push({route,status:response.status});
  }
  const protectedResponse=await fetch('http://127.0.0.1:3100/dashboard',{redirect:'manual',signal:AbortSignal.timeout(30000)});
  if(![302,303,307,308].includes(protectedResponse.status))throw Error('PRIVATE_ROUTE_GATE_FAILED');
  const location=protectedResponse.headers.get('location')||'';
  if(!location.includes('/login'))throw Error('PRIVATE_ROUTE_LOGIN_REDIRECT_REQUIRED');
  results.push({route:'/dashboard',status:protectedResponse.status,loginRedirect:true});
  console.log('::notice title=Built app smoke::'+JSON.stringify({ok:true,code:'BUILT_APP_SMOKE_OK',results,liveCredentialsUsed:false}));
 }finally{child.kill('SIGTERM');}
}
main().catch(()=>{console.log('::error title=Built app smoke::APP_SMOKE_FAILED_NO_RAW_ERRORS');process.exitCode=1;});
