import { install, entry } from './desktop.mjs';
import { createChannel } from './channel.mjs';
const handle = Symbol.for('cpa.local.48034.detach');
export function supportsDesktop(win){
  const {location}=win;
  return win===win.top && location.origin==='app://-' && location.pathname==='/index.html' &&
    win.electronBridge?.sentryInitOptions?.appVersion==='26.1218.51550' &&
    [...win.document.scripts].some(s=>s.type==='module'&&s.src===location.origin+entry);
}

export async function start(archive=false){
  if(!supportsDesktop(window))return 'unsupported';
  if(window[handle])return 'already-active';
  // Reuse only the entry module the current top-level document already loaded.
  const req=(await import(/* @vite-ignore */ location.origin+entry)).__webpack_require__;
  if(typeof req!=='function'||!supportsDesktop(window))return 'unsupported';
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
