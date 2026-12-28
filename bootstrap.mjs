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

export async function start(archive=false){
  const entry=desktopEntry(window);
  if(!entry)return 'unsupported';
  if(window[handle])return 'already-active';
  let req;
  try {req=(await import(/* @vite-ignore */ entry)).__webpack_require__}
  catch{return 'unsupported'}
  if(desktopEntry(window)!==entry||!compatibleRenderer(req))return 'unsupported';
  if(window[handle])return 'already-active';
  const channel=archive && createChannel();
  const close=archive ? install(req,channel.request) : install(req);
  let timer;
  const detach=()=>{
    if(window[handle]!==detach)return;
    delete window[handle];
    clearTimeout(timer);
    if(channel)channel.close();
    close();
  };
  window[handle]=detach;
  if(channel){
    const renew=()=>{clearTimeout(timer);timer=setTimeout(detach,15000)};
    renew();
    return results=>{
      if(results===null)detach();
      if(window[handle]!==detach)return null;
      renew();
      return channel.poll(results);
    };
  }
  return 'installed';
}
