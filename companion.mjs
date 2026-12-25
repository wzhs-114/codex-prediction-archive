import { readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { connectDesktop } from './preview.mjs';
import { openArchive } from './archive.mjs';

function startupControl(action) {
  const setup=process.env.CPA_SETUP;
  if(!setup || !path.isAbsolute(setup) || path.basename(setup)!=='Codex Predictions Setup.exe')
    return {startup:null,issue:'startupUnavailable'};
  try {
    const result=spawnSync(setup,['--panel-login',action],{
      windowsHide:true,stdio:['ignore','ignore','ignore'],timeout:9000
    });
    const code=result.error||result.signal?4:result.status;
    if(code===0||code===1)return {startup:code===0};
    if(code===2)return {startup:null,issue:'startupUnavailable'};
    if(code===3)return {startup:null,issue:'startupConflict'};
    return {startup:null,issue:'startupFailure'};
  } catch { return {startup:null,issue:'startupFailure'}; }
}

function execute(store,job) {
  if(job.action==='startup')return startupControl(job.value?'on':'off');
  const result=store.execute(job);
  if(job.action==='settings')return {...result,...startupControl('status')};
  return result;
}

export async function serve(socket, script, open, signal) {
  let sequence=0, store;
  function call(method,params) {
    return new Promise((resolve,reject)=>{
      const id=++sequence;
      const timer=setTimeout(fail,8000);
      function fail(){clearTimeout(timer);reject(Error('Desktop unavailable'))}
      socket.onerror=socket.onclose=fail;
      socket.onmessage=({data})=>{
        let message;
        try{message=JSON.parse(data)}catch{return fail()}
        if(message.id!==id)return;
        clearTimeout(timer);
        if(!message.result?.result || message.result.exceptionDetails)return fail();
        resolve(message.result.result);
      };
      const send=()=>{
        try{socket.send(JSON.stringify({id,method,params}))}catch{fail()}
      };
      if(socket.readyState===0)socket.onopen=send;
      else send();
    });
  }
  try {
    const result=await call('Runtime.evaluate',{expression:script,awaitPromise:true,silent:true});
    if(result.type!=='function'||!result.objectId)throw Error('Not installed');
    const poll=results=>call('Runtime.callFunctionOn',{
      objectId:result.objectId, functionDeclaration:'function(results){return this(results)}',
      arguments:[{value:results}],returnByValue:true,silent:true
    });
    try{
      store=open();
      let results=[], nextSweep=Date.now()+3600000;
      while(!signal.aborted){
        const {value:jobs}=await poll(results);
        if(jobs===null)return;
        if(!Array.isArray(jobs)||jobs.length>64)throw Error('Invalid batch');
        results=jobs.map(job=>{
          try{return {ok:true,data:execute(store,job)}}catch{return {ok:false}}
        });
        if(Date.now()>=nextSweep){store.sweep();nextSweep=Date.now()+3600000}
        if(!jobs.length)await pause(300);
      }
    }finally{
      if(socket.readyState===1)await poll(null);
    }
  }finally{
    socket.close();
    store?.close();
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
