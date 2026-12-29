import { install } from './desktop.mjs';
import { createChannel } from './channel.mjs';
const handle = Symbol.for('cpa.local.48034.detach');
export function desktopEntry(win){
  const location=win?.location;
  if(!location || win!==win.top || location.origin!=='app://-' || location.pathname!=='/index.html' ||
     !/^\d{1,5}\.\d{1,5}\.\d{1,9}(?:\.\d{1,5})?$/.test(win.electronBridge?.sentryInitOptions?.appVersion??''))return null;
  // Follow the content hash on the already loaded main module only.
  const scripts=[...(win.document?.scripts??[])].filter(s=>s.type==='module' &&
    /^app:\/\/-\/assets\/348410\.[a-f0-9]{8,64}\.js$/.test(s.src));
  return scripts.length===1?scripts[0].src:null;
}
export const supportsDesktop=win=>desktopEntry(win)!==null;

export function compatibleRenderer(req){
  try {
    if(typeof req!=='function'||typeof req('acXn').P.id!=='symbol'||
       typeof req('oguo').p!=='function'||
       typeof req('J3me').appServices.cumberbatch.readCachedUserMessagePrediction!=='function')return false;
    // Inspect exports only. Never resolve account or conversation data in this probe.
    for(const [module,keys] of Object.entries({ppbW:['S','b','u'],tIwb:['chatGptAuthenticatedAccountId$','o'],
      tLJG:['q','f','a','A'],qFGj:['C','yC'],Bi57:['y'],oguo:['S']})){
      const exports=req(module);
      if(keys.some(key=>typeof exports[key]?.resolve!=='function'))return false;
    }
    return true;
  }catch{return false}
}

// A duplicate connection may have found a healthy reader or the last UI of
// a companion that just exited. Reuse the existing watchdog to tell them apart.
// Only a missed heartbeat can admit a retry. An explicit detach stays final.
export function readerLease(onExpire){
  let timer,waiting,reply;
  function finish(value){
    clearTimeout(timer);
    reply?.(value);
    waiting=reply=null;
  }
  function close(){finish('already-active')}
  function renew(){
    close();
    timer=setTimeout(()=>{finish('expired');onExpire()},15000);
  }
  function check(){return waiting??=new Promise(resolve=>{reply=resolve})}
  return {check,renew,close};
}

export async function start(archive=false){
  const entry=desktopEntry(window);
  if(!entry)return 'unsupported';
  const existing=()=>archive&&window[handle].check?window[handle].check():'already-active';
  if(window[handle])return existing();
  let req;
  try {req=(await import(/* @vite-ignore */ entry)).__webpack_require__}
  catch{return 'unsupported'}
  if(desktopEntry(window)!==entry||!compatibleRenderer(req))return 'unsupported';
  if(window[handle])return existing();
  const channel=archive && createChannel();
  const close=archive ? install(req,channel.request) : install(req);
  let lease;
  const detach=()=>{
    if(window[handle]!==detach)return;
    delete window[handle];
    lease?.close();
    if(channel)channel.close();
    close();
  };
  window[handle]=detach;
  if(channel){
    lease=readerLease(detach);
    // The socket can disappear between mounting and the very first poll.
    detach.check=lease.check;
    lease.renew();
    return (results,wait=false)=>{
      if(results===null)detach();
      if(window[handle]!==detach)return null;
      lease.renew();
      return channel.poll(results,wait&&!document.hidden);
    };
  }
  return 'installed';
}
