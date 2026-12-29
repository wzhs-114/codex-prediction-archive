import { readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { connectDesktop } from './preview.mjs';
import { openArchive } from './archive.mjs';

export function startupControl(action,value,setup=process.env.CPA_SETUP,spawn=spawnSync) {
  if(!setup || !path.isAbsolute(setup) || path.basename(setup)!=='Codex Predictions Setup.exe')
    return {available:false,issue:'startupUnavailable'};
  const run=command=>spawn(setup,['--startup',command],{
    windowsHide:true,stdio:['ignore','pipe','ignore'],encoding:'utf8',timeout:6500
  });
  try {
    let rejected;
    if(action!=='settings'){
      if(!['tray','startup'].includes(action)||typeof value!=='boolean')throw Error();
      const result=run((action==='tray'?'tray':'codex')+(value?'-on':'-off'));
      if(result.status===2)return {available:false,issue:'startupUnavailable'};
      if(result.status===3||result.status===5)rejected=result.status;
      else if(result.status!==0)throw Error();
    }
    const result=run('status');
    if(result.status!==0)throw Error();
    const s=JSON.parse(result.stdout);
    if(['available','tray','startup'].some(k=>typeof s[k]!=='boolean'))throw Error();
    const problem=s[action+'Blocked']?action+'Blocked':s[action+'Repair']?action+'Repair':'startupFailure';
    return {startup:s.startup,tray:s.tray,available:s.available,
      startupBlocked:s.startupBlocked===true,trayBlocked:s.trayBlocked===true,
      startupRepair:s.startupRepair===true,trayRepair:s.trayRepair===true,
      issue:!s.available?(s.pending?'startupRecovery':s.installed?'startupUpgrade':'startupUnavailable'):
        rejected===3?'startupConflict':rejected===5?problem:null,
      conflict:rejected===3||s.official||s.other,uncertain:s.unknown,
      startupDisabled:s.startup&&s.ownDisabled,trayDisabled:s.tray&&s.trayDisabled};
  } catch { return {available:false,issue:'startupFailure'}; }
}

function execute(store,job) {
  if(job.action==='startup'||job.action==='tray')return startupControl(job.action,job.value);
  const result=store.execute(job);
  if(job.action==='settings')return {...result,...startupControl('settings')};
  return result;
}

export async function serve(socket, script, open, signal) {
  let sequence=0, store;
  function call(method,params) {
    return new Promise((resolve,reject)=>{
      if(socket.readyState>1)return reject(Error('Desktop disconnected'));
      const id=++sequence;
      const mounting=method==='Runtime.evaluate';
      // Initial admission alone may wait for a previous reader's 15 s lease.
      const timer=setTimeout(fail,mounting?17500:8000);
      function cleanup(){clearTimeout(timer);signal.removeEventListener('abort',cancelOpen)}
      function cancelOpen(){cleanup();resolve(null)}
      function fail(){cleanup();reject(Error('Desktop unavailable'))}
      socket.onerror=socket.onclose=fail;
      socket.onmessage=({data})=>{
        let message;
        try{message=JSON.parse(data)}catch{return fail()}
        if(message.id!==id)return;
        cleanup();
        if(!message.result?.result || message.result.exceptionDetails)return fail();
        resolve(message.result.result);
      };
      const send=()=>{
        signal.removeEventListener('abort',cancelOpen);
        if(mounting&&signal.aborted)return cancelOpen();
        try{socket.send(JSON.stringify({id,method,params}))}catch{fail()}
      };
      if(socket.readyState===0){
        socket.onopen=send;
        signal.addEventListener('abort',cancelOpen,{once:true});
      }
      else send();
    });
  }
  try {
    if(signal.aborted)return;
    const result=await call('Runtime.evaluate',{expression:script,awaitPromise:true,silent:true});
    if(!result)return;
    if(result.type==='string'&&result.value==='already-active')throw Error('Already active');
    if(result.type==='string'&&['expired','unsupported'].includes(result.value))throw Error('Not installed');
    if(result.type!=='function'||!result.objectId)throw Error('Unexpected desktop response');
    const poll=results=>call('Runtime.callFunctionOn',{
      objectId:result.objectId, functionDeclaration:'function(results){return this(results,true)}',
      arguments:[{value:results}],awaitPromise:true,returnByValue:true,silent:true
    });
    try{
      if(signal.aborted)return;
      store=open();
      let results=[], nextSweep=Date.now()+3600000;
      while(!signal.aborted){
        const started=performance.now();
        const {value:jobs}=await poll(results);
        if(signal.aborted||jobs===null)return;
        if(!Array.isArray(jobs)||jobs.length>64)throw Error('Invalid batch');
        results=jobs.map(job=>{
          try{return {ok:true,data:execute(store,job)}}catch{return {ok:false}}
        });
        if(Date.now()>=nextSweep){store.sweep();nextSweep=Date.now()+3600000}
        if(!jobs.length){
          const remaining=300-(performance.now()-started);
          if(remaining<=0)continue;
          try{await pause(remaining,undefined,{signal})}
          catch(error){if(!signal.aborted)throw error}
        }
      }
    }finally{
      if(socket.readyState===1)await poll(null);
    }
  }finally{
    try{socket.close()}finally{store?.close()}
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==3||!/^\d{4,5}$/.test(process.argv[2]))throw Error();
    const script=readFileSync(new URL('./dist/archive.js',import.meta.url),'utf8');
    const controller=new AbortController();
    process.once('SIGINT',()=>controller.abort());
    await serve(await connectDesktop(Number(process.argv[2])),script,()=>{
      const store=openArchive(new URL('./prediction-archive.sqlite',import.meta.url));
      console.log('Archive active. Ctrl+C to detach.');
      return store;
    },controller.signal);
  }catch{
    console.error('Archive unavailable. Check build, local port, version, database and existing preview.');
    process.exitCode=1;
  }
}
