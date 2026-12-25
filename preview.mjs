// Explicit local one-shot only. No discovery across ports, launch, storage,
// persistent hooks, navigation or retrieval of the prediction itself.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

export function selectDesktop(list,port) {
  if(!Array.isArray(list)||!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid endpoint');
  const matches=list.filter(p=>{
    try{
      const u=new URL(p.url);
      return p.type==='page'&&u.protocol==='app:'&&u.host==='-'&&u.pathname==='/index.html'&&
        !u.username&&!u.password&&/^[a-f0-9]{32}$/i.test(p.id)&&
        p.webSocketDebuggerUrl==='ws://127.0.0.1:'+port+'/devtools/page/'+p.id;
    }catch{return false}
  });
  if(matches.length!==1)throw Error('Expected exactly one supported local desktop page');
  return matches[0].webSocketDebuggerUrl;
}

export async function connectDesktop(port){
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid endpoint');
  const reply=await fetch('http://127.0.0.1:'+port+'/json/list',{redirect:'error',signal:AbortSignal.timeout(3000)});
  if(!reply.ok)throw Error('Desktop unavailable');
  return new WebSocket(selectDesktop(await reply.json(),port));
}

export async function preview(action,port){
  if(!['preview','detach'].includes(action)||!Number.isInteger(port)||port<1024||port>65535)
    throw Error('Specify preview or detach, then the trusted local Codex debugging port');
  const script=fs.readFileSync(new URL('./dist/'+action+'.js',import.meta.url),'utf8');
  const socket=await connectDesktop(port);
  try{
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Check timed out')),8000);
      const fail=()=>{clearTimeout(timer);reject(Error('No verified desktop response'))};
      socket.onerror=socket.onclose=fail;
      socket.onopen=()=>socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{
        expression:script,awaitPromise:true,returnByValue:true,silent:true
      }}));
      socket.onmessage=({data})=>{
        let msg;try{msg=JSON.parse(data)}catch{return fail()}
        if(msg.id!==1)return;
        clearTimeout(timer);
        const value=msg.result?.result?.value;
        if(!['unsupported','installed','already-active','inactive','detached'].includes(value))return fail();
        resolve(value);
      };
    });
  }finally{socket.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4)throw Error('Invalid arguments');
    const status=await preview(process.argv[2],Number(process.argv[3]));
    console.log(status);
    if(status==='unsupported')process.exitCode=1;
  }catch{
    console.error('Preview unavailable. Check the build and explicit loopback port. No launch or restart attempted.');
    process.exitCode=1;
  }
}
