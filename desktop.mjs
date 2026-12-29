import {submitPredictionOnly} from './only.mjs';
import {submitInserted} from './send.mjs';
import {arrivalTracker} from './arrival.mjs';
// Private renderer contract validated at startup. Do not enumerate queries, read
// editor content or create a query observer which could start a fetch.
import { readNative } from './prediction-plan.mjs';
import { createSession } from './prediction-session.mjs';
import { resolveScope, resolveRunning, resolveWaiting, matchesUpdate } from './prediction-scope.mjs';
import { mountPanel } from './prediction-panel.mjs';

const selector = '[data-composer-input] .ProseMirror[contenteditable="true"]';
const enabledEditor = e => e?.isConnected && e.matches(selector) &&
  !e.closest('[inert],[hidden],[data-app-shell-active-page="false"]') && e.getClientRects().length;
const sameThread = (a,b) => !!a && !!b && a.threadId===b.threadId && a.hostId===b.hostId &&
  a.accountId===b.accountId && a.userId===b.userId;
const same = (a,b) => sameThread(a,b) && a.latestTurnId===b.latestTurnId &&
  a.running===b.running && a.previousTurnId===b.previousTurnId && a.waiting===b.waiting;

function composer(el, token) {
  for (let l=el;l;l=l.parentElement) {
    const key=Object.keys(l).find(k=>k.startsWith('__reactFiber$'));
    for(let f=l[key];f;f=f.return) {
      for(let d=f.dependencies?.firstContext;d;d=d.next){
        const chain=d.memoizedValue;
        const node=chain instanceof Map && chain.get(token.id);
        if(node?.token===token && node.graph && node.queryClient)
          return {node,chain};
      }
    }
    if(l.hasAttribute('data-composer-input'))break;
  }
  return null;
}

export function binding(req,editor) {
  const token=req('acXn').P;
  const binding=composer(editor,token);
  const {node,chain}=binding??{};
  const route=node?.value;
  if(route?.kind!=='local'||route.placement!=='main'||!route.conversationId||
     route.routeConversationId!==route.conversationId)return null;
  const id=route.conversationId;
  const host='local', key={hostId:host,threadId:id};
  const signals=req('ppbW'), identity=req('tIwb'), turns=req('tLJG'), thread=req('qFGj');
  const api=req('J3me').appServices.cumberbatch;
  const atom=(s,arg)=>s.resolve(node,chain,arg);
  const client=node.queryClient;
  const enabled=atom(signals.S),target=atom(signals.b),suppressed=atom(signals.u);
  const account=atom(identity.chatGptAuthenticatedAccountId$),user=atom(identity.o);
  const ready=atom(thread.C,id),connection=atom(req('Bi57').y,host);
  const list=atom(turns.q,key),history=atom(turns.f,key),pending=atom(turns.a,key),activity=atom(thread.yC,key);
  const generation=atom(req('oguo').S);
  const fixed=[enabled,account,user,generation,target,suppressed,ready,connection,list,history,pending,activity];
  const last=()=>{const row=list.get()?.at(-1);return row?atom(turns.A,row):null};
  const valid=()=>enabledEditor(editor)&&composer(editor,token)?.node===node&&
    node.value?.conversationId===id&&node.value?.routeConversationId===id&&
    node.value?.kind==='local'&&node.value?.placement==='main';
  let runningId;
  function scope(){
    try{
      if(!valid()||!enabled.get())return null;
      const state=ready.get(), turn=last()?.get();
      if(state?.status!=='ready'||state.hostId!==host||!turn||!turn.params||history.get()!=='ready')return null;
      const trigger=turn.params.turnTrigger??'';
      const input={enabled:enabled.get(),accountId:account.get(),userId:user.get(),hostId:host,threadId:id,
        connected:connection.get()==='connected',turnId:turn.turnId,status:turn.status,
        busy:activity.get()?.type==='active'||turn.status==='inProgress',target:target.get(),suppressedTurnId:suppressed.get(),
        automation:turn.automationKind!=null||/^automation_(heartbeat|cron)_/.test(trigger)};
      if(input.busy){
        // Turn completion and the activity signal are separate notifications.
        // Keep the predecessor until the activity signal also settles.
        if(turn.status!=='completed'&&turn.status!=='interrupted')runningId=turn.turnId;
        if(runningId===turn.turnId)input.status='inProgress';
        const row=list.get()?.at(-2);
        const prior=row && atom(turns.A,row).get();
        return resolveRunning(input,prior && {turnId:prior.turnId,status:prior.status,
          automation:prior.automationKind!=null||/^automation_(heartbeat|cron)_/.test(prior.params?.turnTrigger)});
      }
      const resolved=resolveScope(input);
      const loading=pending.get();
      if(resolved&&loading===false){runningId=undefined;return resolved}
      // A transient load or target removal may keep an existing same-turn
      // reader. Neither signal grants permission to start a cache read.
      if(typeof loading!=='boolean')return null;
      if(loading||input.target===null){
        const waiting=resolveWaiting(input);
        if(waiting)return waiting;
      }
      // Activity can settle before the renderer publishes this turn's target.
      // Retain only a known finishing reader, with no permission to read.
      if(runningId!==turn.turnId)return null;
      const prior=list.get()?.at(-2);
      const previousId=prior&&atom(turns.A,prior).get()?.turnId;
      return resolveWaiting(input,previousId);
    }catch{return null}
  }
  function subscribe(notify,update) {
    const off=[];
    let details,stopDetails;
    const rebind=()=>{
      const next=last();
      if(details!==next){
        stopDetails?.();details=next;
        stopDetails=details?.subscribe(()=>notify(false));
      }
    };
    const clean=()=>{stopDetails?.();for(const fn of off.splice(0))fn()};
    try {
      for(const s of fixed) off.push(s.subscribe(()=>{
        if(s===list)rebind();
        const boundary=s===account||s===user||s===generation||s===enabled;
        if(boundary)runningId=undefined;
        notify(boundary);
      }));
      rebind();
      off.push(client.getQueryCache().subscribe(update));
      return clean;
    }catch(e){clean();throw e}
  }
  async function read(s,allowHost){
    if(s.running||s.waiting||!same(s,scope()))return null;
    const target={hostId:s.hostId,threadId:s.threadId,latestTurnId:s.latestTurnId};
    const q=req('oguo').p(s.accountId,s.userId,target);
    const value=client.getQueryData(q);
    // The renderer key carries both principals. The host key alone does not.
    if(value!=null)return readNative({readCachedUserMessagePrediction:()=>value},s);
    if(allowHost && typeof api?.readCachedUserMessagePrediction==='function')
      return readNative(api,s,{requireProducer:true});
    return null;
  }
  return {scope,read,subscribe,valid,client,
    only:(text,current)=>submitPredictionOnly(req,node,editor,id,text,current),
    hasHostCache:typeof api?.readCachedUserMessagePrediction==='function'};
}

// Observe the footer stack when available. The inner composer is the fixed
// reference for all layouts, even when a status row occupies the same stack.
function composerAnchor(editor){
  const input=editor.closest('[data-composer-input]');
  const body=editor.closest('[class*="ComposerLayoutRoot-"]');
  const stack=body?.parentElement?.closest('.min-w-0');
  if(stack&&stack.contains(input)){
    const a=body.getBoundingClientRect(), b=stack.getBoundingClientRect();
    if(Math.abs(b.bottom-a.bottom)<4&&b.height-a.height<220&&Math.abs(b.width-a.width)<32)return stack;
  }
  return body??input;
}

// Resolve the existing controller only on an explicit insert. A React ancestor
// can belong to another composer, so require the exact live ProseMirror DOM.
function insertAtCaret(editor,text,send,isCopy){
  const doc=editor.ownerDocument;
  if(!doc.hasFocus()||!enabledEditor(editor)||
     [...doc.querySelectorAll(selector)].filter(enabledEditor).length!==1)return 'error';
  for(let el=editor;el;el=el.parentElement){
    const key=Object.keys(el).find(k=>k.startsWith('__reactFiber$'));
    for(let f=el[key];f;f=f.return){
      const controller=f.memoizedProps?.composerController;
      const view=controller?.view;
      if(view?.dom!==editor)continue;
      if(!controller.isInputActive||controller.pendingSubmit||view.isDestroyed||!view.editable)return 'error';
      if(view.composing)return 'composing';
      // Never overwrite a selected range, mention or attachment.
      if(!view.state.selection.$cursor)return 'caret';
      const tr=controller.createTextInsertionTransaction(view.state,text.replace(/\r\n?/g,'\n'));
      if(!tr.docChanged)return 'error';
      // Build 48034 uses ProseMirror history. Isolate this edit from typing
      // both immediately before and immediately after the button click.
      try{
        view.dispatch(tr.setMeta('closeHistory$',true).scrollIntoView());
        if(!view.isDestroyed){
          view.dispatch(view.state.tr.setMeta('closeHistory$',true));
          view.focus();
        }
      }catch{
        // A host plugin may fail after the insertion was applied.
        if(!send||view.isDestroyed||!view.state.doc.eq(tr.doc))return 'error';
        return draftResult(view,'inDraft');
      }
      if(!send)return 'success';
      return sendDraft(editor,controller,tr.doc,send,isCopy);
    }
    if(el.hasAttribute('data-composer-input'))break;
  }
  return 'error';
}

function draftResult(view,status){
  // ProseMirror documents are immutable. Check identity only, without
  // retaining a draft snapshot or inspecting text on each keystroke.
  const written=new WeakSet([view.state.doc]);
  return {status,unchanged:()=>!view.isDestroyed&&written.has(view.state.doc)};
}

async function sendDraft(editor,controller,expected,confirm,isCopy){
  const view=controller.view;
  let result;
  try{result=await submitInserted(editor,controller,expected,confirm,isCopy)}
  catch{result='unsent'}
  if(result==='submitted')return result;
  return draftResult(view,result==='unknown'?'checkDraft':'inDraft');
}

export function attach(editor,source,{
  mount=mountPanel,copy=text=>navigator.clipboard.writeText(text),request,trust={},now=Date.now
}={}){
  let live=true,panel=null,stamp=0,current=null,detach,last,epoch=0;
  const arrivals=arrivalTracker();
  let recording=true,clearRevision=0;
  let records=[],previous=null,historyRevision=0,expiredThrough=-Infinity;
  let listRevision=0,expiryTimer,retention=Infinity;
  const unexpired=row=>retention===Infinity&&expiredThrough===-Infinity||
    row.received>Math.max(expiredThrough,now()-retention);
  function setRetention(days){
    if([1,7,30,90].includes(days))retention=days*86400000;
  }
  function trackExpiry(){
    clearTimeout(expiryTimer);
    const rows=[...records,previous,panel?.pinned?.()].filter(row=>row&&Number.isFinite(row.received));
    if(!live||!rows.length||!Number.isFinite(retention))return;
    const oldest=Math.min(...rows.map(row=>row.received));
    const delay=oldest+retention-now();
    // Bound long waits to the browser's timer range. Actions also check
    // the deadline synchronously after suspension or a clock change.
    expiryTimer=setTimeout(()=>{
      const cutoff=now()-retention;
      if(oldest<=cutoff)revokeHistory(cutoff);
      else trackExpiry();
    },Math.max(0,Math.min(delay,2147483647)));
  }
  function revokeHistory(cutoff){
    const partial=Number.isFinite(cutoff);
    if(partial)expiredThrough=Math.max(expiredThrough,cutoff);
    else historyRevision++;
    const keep=partial?unexpired:()=>false;
    records=records.filter(keep);
    if(previous?.archived&&!keep(previous))previous=null;
    panel?.revokeHistory?.(keep,partial);
    trackExpiry();
  }
  const clear=(keepPanel=false)=>{
    stamp++;current=null;session.select(null);
    previous=null;
    if(!keepPanel){
      clearTimeout(expiryTimer);retention=Infinity;
      panel?.destroy();panel=null;records=[];recording=true;expiredThrough=-Infinity;
    }
  };
  const retained=next=>next?.waiting&&sameThread(current,next)&&!current.running&&!current.waiting&&
    current.latestTurnId===next.latestTurnId&&!!session.get();
  const session=createSession({
    readRevision:()=>clearRevision,
    delays:[600,2000,5000],
    watchDelays:[600,1500,2000,2000,2000,2000,3000,4000,6000,10000,15000],
    async read(s){
      const n=stamp;
      const result=await source.read(s,!trust.blocked);
      if(!live||n!==stamp||!same(s,source.scope()))return null;
      if(result==null)arrivals.empty(s);
      return result;
    },
    change(value){
      if(!live||!value||!same(current,source.scope()))return;
      const s=current, generation=epoch, revision=clearRevision;
      last={scope:s,value};
      panel?.update(value,arrivals.accept(s));
      if(request&&recording){
        // Accepted originals may finish saving as the next turn starts.
        const valid=()=>live&&epoch===generation&&revision===clearRevision&&sameThread(s,source.scope());
        request(s,valid,'save',{sourceTurnId:value.sourceTurnId,text:value.text})
          .catch(()=>{if(valid())panel?.archiveError?.()});
      }
    }
  });
  function sync(boundary=false){
    if(!live)return;
    if(boundary){trust.blocked=true;epoch++;last=null;clear()}
    const next=source.scope();
    arrivals.observe(next,boundary);
    if(!next||(next.waiting&&(!sameThread(current,next)||current.latestTurnId!==next.latestTurnId))){
      if(current){epoch++;clear()}
      return;
    }
    if(current&&!sameThread(next,current)){epoch++;last=null}
    if(same(next,current)||retained(next))return;
    if(trust.owner && (trust.owner.accountId!==next.accountId||trust.owner.userId!==next.userId)){
      trust.blocked=true;epoch++;last=null;
    }
    trust.owner=next;
    const reuse=sameThread(next,current)&&!!panel?.transition;
    // Activity may announce a new turn before its row exists. A verified
    // archive snapshot still belongs to the same predecessor after append.
    const restored=reuse&&next.running&&previous?.archived&&previous.sourceTurnId===next.previousTurnId
      ? previous : null;
    clear(reuse);current=next;
    const id=stamp;
    // The display may retain an accepted snapshot while the target is absent.
    // Cache reads above always require an exact, currently readable scope.
    const valid=()=>{
      if(!live||id!==stamp)return false;
      const observed=source.scope();
      return same(next,observed)||retained(observed);
    };
    const prior=next.running&&sameThread(next,last?.scope)&&last.value.sourceTurnId===next.previousTurnId
      ? last.value : null;
    previous=prior??restored;
    function authorizeText(text,kind){
      if(!valid()||!text)throw Error('Inactive');
      const activeRow=kind==='pinned'?panel?.pinned?.():previous??session.get();
      const allowed=kind==='history'?records.some(row=>row.text===text&&unexpired(row)):
        activeRow?.text===text&&(!activeRow.archived||unexpired(activeRow));
      if(!allowed)throw Error('Inactive');
    }
    const options={editor,waiting:!!next.waiting,anchor:composerAnchor(editor),widthAnchor:editor.closest('[class*="ComposerLayoutRoot-"]'),
      turnId:next.latestTurnId,running:!!next.running,previous,
      archive:request && (async(action,value)=>{
        if(!valid()||!['list','settings','enabled','clear','days','startup','tray'].includes(action))throw Error('Inactive');
        if(action==='enabled')recording=value;
        if(action==='clear')clearRevision++;
        if(action==='clear'||(action==='enabled'&&!value))revokeHistory();
        const generation=epoch,revision=historyRevision;
        const listing=action==='list'?++listRevision:null;
        const sameOwner=()=>live&&generation===epoch&&sameThread(next,source.scope());
        // Settings outlive a turn, never an editor or identity boundary.
        const authorizedReply=()=>revision===historyRevision&&(action==='list'?listing===listRevision&&valid():sameOwner());
        let data;
        try{
          data=await request(next,authorizedReply,action,value);
        }catch(error){
          // SQLite may already have purged rows even if the reply was lost.
          if(action==='days'&&authorizedReply())revokeHistory();
          throw error;
        }
        if(!authorizedReply())throw Error('Inactive');
        if(action==='settings'||action==='enabled')recording=data.enabled;
        if(action==='settings'&&!data.enabled)revokeHistory();
        if(action==='days'){
          setRetention(data.days);
          revokeHistory(data.enabled?data.expiredThrough:undefined);
        }
        if(action==='list'){
          setRetention(data.days);
          records=data.rows.filter(unexpired);
          trackExpiry();
          return {...data,rows:records};
        }
        return data;
      }),
      copy:async (text,kind,range)=>{
        authorizeText(text,kind);
        if(!range)return copy(text);
        const {start,end}=range;
        if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>text.length)
          throw Error('Invalid selection');
        return copy(text.slice(start,end));
      },
      insert:(text,kind,confirm,only,isCopy)=>{
        authorizeText(text,kind);
        if(!confirm)return only?'unsent':insertAtCaret(editor,text);
        const safe=()=>live&&stamp===id&&!next.running&&!next.waiting&&same(next,source.scope())&&
          enabledEditor(editor)&&[...editor.ownerDocument.querySelectorAll(selector)].filter(enabledEditor).length===1&&confirm();
        if(!safe())return 'error';
        if(only)return source.only?.(text,()=>{authorizeText(text,kind);return safe()})??'unsent';
        return insertAtCaret(editor,text,()=>{
          authorizeText(text,kind);
          return safe();
        },isCopy);
      },
      watch:active=>{
        if(!live||stamp!==id||next.running||next.waiting)return;
        if(!active)return session.setWatching(false);
        if(!valid()||session.get())return;
        if(trust.blocked||!source.hasHostCache)return session.refresh();
        return session.setWatching(true);
      }};
    if(!next.running&&!next.waiting)session.select(next);
    if(reuse)panel.transition(options);
    else panel=mount(options);
    if(previous)panel.update(previous);
    else if(request&&next.running&&next.previousTurnId){
      const revision=historyRevision;
      const readable=()=>valid()&&revision===historyRevision;
      request(next,readable,'previous').then(row=>{
        if(!row?.text||!readable())return;
        setRetention(row.days);
        if(unexpired(row)){
          previous={text:row.text,received:row.received,sourceTurnId:next.previousTurnId,archived:true};
          panel.update(previous);
          trackExpiry();
        }
      }).catch(()=>{if(readable())panel?.archiveError?.()});
    }
  }
  function close(){
    live=false;detach?.();detach=null;clear();session.dispose();
  }
  try{
    detach=source.subscribe(sync,event=>{
      if(live&&current&&matchesUpdate(event,current)&&!session.get())session.refresh();
    });
    sync();
    return {close,sync};
  }catch(err){close();throw err}
}

// Check the full batch before scheduling a scan. A restored attribute or
// reinserted subtree can look eligible again by the time the observer runs.
const hadEditorClass=value=>/(?:^|[\t\n\f\r ])ProseMirror(?:$|[\t\n\f\r ])/.test(value??'');
function lostEligibility(row,editor){
  if(row.type==='childList'){
    for(const node of row.removedNodes??[]){
      if(node===editor||node.contains?.(editor))return true;
    }
    return false;
  }
  const {target,attributeName,oldValue}=row;
  if(attributeName==='class')return target===editor&&(!hadEditorClass(oldValue)||!editor.matches(selector));
  if(row.type!=='attributes'||(target!==editor&&!target.contains?.(editor)))return false;
  switch(attributeName){
    case 'contenteditable':return target===editor&&oldValue!=='true';
    case 'data-composer-input':return oldValue===null&&target===editor.closest('[data-composer-input]');
    case 'hidden':
    case 'inert':return oldValue!=null;
    case 'data-app-shell-active-page':return oldValue==='false';
    default:return false;
  }
}

export function install(req,request){
  const trust={};
  let active,frame,closed=false;
  function drop(){
    const old=active;active=null;old?.control.close();
  }
  function scan(){
    frame=null;
    if(closed)return;
    try{
      const list=[...document.querySelectorAll(selector)].filter(enabledEditor);
      if(list.length!==1){drop();return}
      const el=list[0];
      if(active?.el===el && active.source.valid()){active.control.sync();return}
      drop();
      const source=binding(req,el);
      if(source)active={el,source,control:attach(el,source,{request,trust})};
    }catch{drop()}
  }
  const schedule=()=>{if(!frame&&!closed)frame=requestAnimationFrame(scan)};
  const route=()=>{drop();schedule()};
  // Token streaming in the conversation is not an editor change. Only
  // rescan on an actual mount, unmount or a host route/visibility change.
  const mutations=new MutationObserver(rows=>{
    if(active&&!active.el.isConnected){route();return}
    if(active&&rows.some(row=>lostEligibility(row,active.el))){route();return}
    for(const row of rows){
      if(row.type==='attributes'){
        if(row.attributeName==='class'){
          // Ignore unrelated class churn, including focus and theme changes.
          if(hadEditorClass(row.oldValue)!==row.target.matches('.ProseMirror')){schedule();return}
          continue;
        }
        if(row.attributeName!=='data-app-shell-active-page'&&row.attributeName!=='data-composer-input'&&
           !row.target.matches('[data-composer-input],.ProseMirror')&&!row.target.querySelector(selector))continue;
        if(active&&!active.source.valid())drop();
        schedule();return;
      }
      for(const nodes of [row.addedNodes,row.removedNodes])for(const n of nodes??[]){
        if(n.nodeType===1&&(n.matches('[data-composer-input],.ProseMirror')||
          n.querySelector('[data-composer-input],.ProseMirror'))){schedule();return}
      }
    }
  });
  mutations.observe(document.body,{childList:true,subtree:true,attributes:true,attributeOldValue:true,
    attributeFilter:['data-app-shell-active-page','inert','hidden','contenteditable','data-composer-input','class']});
  if(document.documentElement)mutations.observe(document.documentElement,{attributes:true,attributeOldValue:true,
    attributeFilter:['data-app-shell-active-page','inert','hidden']});
  window.navigation?.addEventListener('currententrychange',route);
  window.addEventListener('popstate',route);
  window.addEventListener('focus',schedule);
  scan();
  return ()=>{
    closed=true;mutations.disconnect();
    window.navigation?.removeEventListener('currententrychange',route);
    window.removeEventListener('popstate',route);
    window.removeEventListener('focus',schedule);
    if(frame)cancelAnimationFrame(frame);
    drop();
  };
}
