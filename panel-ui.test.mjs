import test from 'node:test';
import assert from 'node:assert/strict';
import { mountPanel,preferences,layouts,timings } from './prediction-panel.mjs';
import { binding,attach,install } from './desktop.mjs';
import { openArchive } from './archive.mjs';
import { createChannel } from './channel.mjs';

const tick=()=>new Promise(setImmediate);

// Exercises real panel handlers and layout inputs. Browser hit testing
// belongs to tests/panel.mjs. Only install tests temporarily supply globals.
class Element extends EventTarget {
  constructor(tag){
    super();
    this.tag=tag;this.children=[];this.dataset={};this.attrs={};
    this.style={setProperty(k,v){this[k]=v}};
    this.classList={toggle(){}};
    this.scrollHeight=300;this.clientHeight=100;
  }
  setAttribute(k,v){this.attrs[k]=v}
  append(node){this.children.push(node);node.parent=this}
  remove(){this.parent.children=this.parent.children.filter(c=>c!==this)}
  replaceChildren(){this.children=[]}
  attachShadow(){return this.shadowRoot=new Element('shadow')}
  get firstChild(){return this.children[0]}
  find(key){
    if(this.attrs['data-action']===key||(key==='body'&&'data-content' in this.attrs)||
      this.className?.split(' ').includes(key)||this.attrs.class===key)return this;
    for(const child of this.children){const found=child.find(key);if(found)return found}
  }
  querySelector(){return this.children[0]}
  fire(type,props={}){this.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props))}
  click(){assert.ok(!this.disabled&&!this.hidden);this.fire('click',{detail:1})}
}
function fixture(){
  const values=new Map();
  const localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const win=Object.assign(new EventTarget(),{innerWidth:960,innerHeight:760,localStorage,setTimeout,clearTimeout});
  const doc=Object.assign(new EventTarget(),{defaultView:win,body:new Element('body'),
    documentElement:{lang:'zh-CN'},
    createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)});
  const anchor={ownerDocument:doc,getBoundingClientRect:()=>({left:120,right:780,width:660,top:600,bottom:740})};
  const get=k=>doc.body.firstChild.shadowRoot.find(k);
  const click=k=>get(k).click();
  return {doc,anchor,get,click,localStorage};
}

test('mounted 3×3 settings survive remount, run/idle, expand, button copy, drag, failure, stable reading',async()=>{
  const {anchor,click,get,localStorage,doc}=fixture();
  const copies=[];
  const widthAnchor={getBoundingClientRect:()=>({left:130,right:770,width:640,top:635})};
  const options={anchor,widthAnchor,copy:t=>{copies.push(t);if(copies.length===2)throw Error()}};
  let panel=mountPanel(options);
  try{
    const original='  <b>纯文本</b>\r\n第二行  ';
    for(const timing in timings)for(const layout in layouts){
      click('toggle');click('settings');click('timing-'+timing);click('layout-'+layout);
      assert.deepEqual(preferences(localStorage),{timing,layout,language:'auto'});
      assert.ok(!get('surface').className.includes('concealed'));
      click('back');click('toggle');
      panel.destroy();panel=mountPanel(options);
      assert.equal(get('surface').className.includes('concealed'),timing==='hidden');
      panel.update({text:original});
      panel.transition({...options,running:true,previous:{text:original}});
      assert.equal(get('surface').className.includes('concealed'),timing!=='always');
      click('toggle');
      assert.equal(get('body').textContent,original);
      assert.equal(get('current').textContent,'上轮');
      if(layout==='wide'){
        assert.equal(get('sheet').style.width,'640px');
        assert.equal(panel.host.style.left,'608px');
        assert.equal(get('sheet').style.left,'-478px');
        assert.ok(parseInt(panel.host.style.top)+34<600);
        const before=parseInt(get('sheet').style.height);
        click('expand');
        assert.ok(parseInt(get('sheet').style.height)>before);
      }
      click('toggle');panel.transition(options);
    }
    click('toggle');
    panel.update({text:original});
    const body=get('body');
    body.fire('pointerdown',{button:0,clientX:3,clientY:8});
    body.fire('pointermove',{buttons:1,clientX:9,clientY:9});
    body.click();
    assert.deepEqual(copies,[]);
    body.fire('pointerup');body.click();await tick();
    assert.deepEqual(copies,[]);
    click('copy');await tick();
    assert.equal(get('copy').dataset.status,'success');
    click('copy');await tick();
    assert.equal(get('copy').dataset.status,'error');
    assert.deepEqual(copies,[original,original]);
    panel.transition({...options,running:true,previous:{text:original}});
    body.scrollTop=54;
    panel.transition(options);
    panel.update({text:'new'});
    assert.equal(body.textContent,original);
    assert.equal(body.scrollTop,54);
    click('current');
    assert.equal(body.textContent,'new');
    panel.transition({...options,turnId:'second',running:true,previous:{text:original}});
    panel.transition({...options,turnId:'fifth'});
    panel.update({text:'latest'});
    assert.equal(body.textContent,'latest');
  }finally{panel.destroy()}
  assert.equal(doc.body.children.length,0);
});

function renderer(now){
  const {anchor,doc,get,click}=fixture();
  const signal=value=>{
    const listeners=new Set();
    const atom={get:()=>value,subscribe:f=>{listeners.add(f);return ()=>listeners.delete(f)}};
    return {resolve:()=>atom,set(next){value=next;for(const fn of listeners)fn()}};
  };
  const token={id:'token'};
  const target={hostId:'local',threadId:'t',latestTurnId:'r'};
  const meta={turnId:'r',status:'completed',params:{}};
  const native={text:'  hello\n  ',sourceTurnId:'r'};
  const draft={text:'草稿',selection:[2,1],scrollTop:28,focused:true};
  const account=signal('a'),activity=signal({type:'idle'}),list=signal([signal(meta)]);
  const modules={
    acXn:{P:token},ppbW:{S:signal(true),b:signal(target),u:signal(null)},
    tIwb:{chatGptAuthenticatedAccountId$:account,o:signal('u')},
    tLJG:{q:list,f:signal('ready'),a:signal(false),A:{resolve:(_,__,row)=>row.resolve()}},
    qFGj:{C:signal({status:'ready',hostId:'local'}),yC:activity},
    Bi57:{y:signal('connected')},oguo:{S:signal(1),p:()=>target},J3me:{appServices:{}}
  };
  const node={graph:{},token,value:{kind:'local',placement:'main',conversationId:'t',routeConversationId:'t'},
    queryClient:{getQueryData:()=>native,getQueryCache:()=>({subscribe:()=>()=>{}})}};
  const chain=new Map([[token.id,node]]);
  const editor={isConnected:true,editable:true,prose:true,getClientRects:()=>[1],closest:s=>s==='[data-composer-input]'?anchor:null,
    matches:s=>editor.prose&&(!s.includes('contenteditable')||editor.editable),
    __reactFiber$fake:{dependencies:{firstContext:{memoizedValue:chain}}},
    get innerText(){throw Error('draft read')},get textContent(){throw Error('draft read')},
    focus(){draft.focused=false}};
  const req=id=>modules[id];
  const source=binding(req,editor);
  const db=openArchive(':memory:',now),channel=createChannel(),copies=[];
  const pump=async()=>{
    await tick();
    const jobs=channel.poll([]);
    channel.poll(jobs.map(job=>({ok:true,data:db.execute(job)})));
    await tick();
  };
  const start=()=>attach(editor,source,{request:channel.request,copy:t=>copies.push(t),now});
  return {signal,anchor,doc,get,click,meta,target,account,activity,list,native,draft,modules,node,
    req,source,editor,db,channel,copies,pump,start};
}

test('synthetic renderer atoms → real binding, session, panel, channel and SQLite → history copy and cleanup',async()=>{
  const {signal,doc,get,click,meta,account,activity,list,native,draft,db,channel,copies,pump,start}=renderer();
  const control=start();
  try{
    await pump();
    click('toggle');click('history');await pump();
    click('record');
    assert.equal(get('body').textContent,native.text);
    click('copy');await tick();
    assert.deepEqual(copies,[native.text]);
    activity.set({type:'active'});
    const next=signal({turnId:'next',status:'inProgress',params:{}});
    list.set([signal(meta),next]);
    assert.equal(get('body').textContent,native.text);
    click('current');
    assert.equal(get('current').textContent,'上轮');
    assert.equal(get('body').textContent,native.text);
    next.set({...meta,turnId:'next'});
    assert.equal(get('body').textContent,native.text,'activity still active when new turn completes');
    click('settings');await pump();
    click('clear');click('clear');await pump();
    click('enabled');await pump();
    click('history');await pump();
    assert.equal(get('record'),undefined);
    account.set(null);
    assert.equal(doc.body.children.length,0);
    assert.deepEqual(draft,{text:'草稿',selection:[2,1],scrollTop:28,focused:true});
  }finally{control.close();channel.close();db.close()}
})

function desktopEnvironment(t,r){
  const editors=[r.editor];
  let observe,frame,filter;
  const env={
    window:r.doc.defaultView,document:r.doc,
    MutationObserver:class {
      constructor(fn){observe=fn}
      observe(target,options){if(target===r.doc.body)filter=options.attributeFilter}
      disconnect(){observe=null}
    },
    requestAnimationFrame:fn=>{frame=fn;return 1},
    cancelAnimationFrame:()=>{frame=null}
  };
  r.doc.querySelectorAll=s=>editors.filter(editor=>editor.matches(s));
  r.attributesChanged=(target,attributeName,...oldValues)=>{
    if(filter.includes(attributeName))observe(oldValues.map(oldValue=>({
      type:'attributes',attributeName,target,oldValue
    })));
    const run=frame;frame=null;run?.();
  };
  r.editableChanged=(...oldValues)=>r.attributesChanged(r.editor,'contenteditable',
    ...(oldValues.length?oldValues:[String(!r.editor.editable)]));
  for(const [key,value] of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return (addedNodes,removedNodes)=>{
    editors.splice(1,1,...addedNodes);
    observe([{type:'childList',addedNodes,removedNodes}]);
    const run=frame;frame=null;run?.();
  };
}

test('reinstall must not display or archive a host result lacking producer identity',async t=>{
  const r=renderer();
  desktopEnvironment(t,r);
  r.node.queryClient.getQueryData=()=>null;
  const original={text:'A_only',sourceTurnId:'r'};
  let value={...original,accountId:'a',userId:'u'};
  r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>value};
  let close=install(r.req,r.channel.request);
  try{
    await r.pump();
    r.click('toggle');
    assert.equal(r.get('body').textContent,'A_only');
    r.account.set('b');
    close();
    value=original;
    close=install(r.req,r.channel.request);
    await r.pump();
    r.click('toggle');
    const rows=r.db.execute({scope:r.source.scope(),action:'list',value:0}).rows;
    assert.deepEqual([r.get('body').textContent,rows],['',[]]);
    for(value of [{...original,accountId:'b'},{...original,userId:'u'},
      {...original,accountId:'a',userId:'u'}]){
      r.click('toggle');r.click('toggle');await r.pump();
      assert.equal(r.get('body').textContent,'');
    }
    value={accountId:'b',userId:'u',text:'B_only',sourceTurnId:'r'};
    r.click('toggle');r.click('toggle');await r.pump();
    assert.equal(r.get('body').textContent,'B_only');
  }finally{close();r.channel.close();r.db.close()}
});

test('editor ambiguity resolves immediately on removal without focus or navigation',async t=>{
  const r=renderer(),mutate=desktopEnvironment(t,r);
  const close=install(r.req);
  try{
    await tick();
    const other=Object.assign(Object.create(r.editor),{nodeType:1,matches:()=>true});
    assert.equal(r.doc.body.children.length,1);
    mutate([other],[]);
    assert.equal(r.doc.body.children.length,0);
    mutate([],[other]);
    assert.equal(r.doc.body.children.length,1);
  }finally{close();r.channel.close();r.db.close()}
});

test('visible real binding retries anonymous host misses until a verified original arrives after 15s',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const r=renderer();
  let value={text:'anonymous',sourceTurnId:'r'},reads=0;
  r.node.queryClient.getQueryData=()=>null;
  r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>{reads++;return value}};
  const source=binding(r.req,r.editor);
  const control=attach(r.editor,source,{request:r.channel.request});
  const advance=async count=>{
    for(let i=0;i<count;i++){t.mock.timers.tick(100);await tick()}
    await r.pump();
  };
  try{
    r.click('toggle');await tick();
    await advance(155);
    assert.ok(reads>1&&reads<=12);
    const list=()=>r.db.execute({action:'list',scope:source.scope(),value:0}).rows;
    assert.deepEqual([r.get('body').textContent,list()],['',[]]);
    value={accountId:'a',userId:'u',sourceTurnId:'r',text:'verified'};
    await advance(50);
    assert.equal(r.get('body').textContent,'verified');
    assert.deepEqual(list().map(row=>row.text),['verified']);
    const before=reads;
    await advance(160);
    assert.equal(reads,before);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const initial of [false,true])test('pending history toggle from '+initial+' follows SQLite across turns',async()=>{
  const r=renderer(),scope=r.source.scope();
  r.db.execute({scope,action:'enabled',value:initial});
  r.node.queryClient.getQueryData=()=>null;
  const control=r.start();
  try{
    await r.pump();
    r.click('toggle');r.click('settings');await r.pump();
    r.click('enabled');r.click('back');
    const finish=runNext(r);
    r.modules.ppbW.b.set({...r.target,latestTurnId:'next'});
    r.node.queryClient.getQueryData=()=>({text:'after',sourceTurnId:'next'});
    finish();
    await r.pump();
    r.click('settings');await r.pump();
    assert.equal(r.db.execute({scope,action:'settings'}).enabled,!initial);
    assert.equal(r.get('enabled').textContent,initial?'已关闭 · 开启':'已开启 · 关闭');
    // Re-enable directly for inspection so disabled listing cannot conceal writes.
    r.db.execute({scope,action:'enabled',value:true});
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),initial?[]:['after']);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const changedOwner of [false,true])test('committed toggle reply respects ownership after '+(changedOwner?'account switch':'turn switch'),async()=>{
  const r=renderer(),scope=r.source.scope();
  r.node.queryClient.getQueryData=()=>null;
  const control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('settings');await r.pump();
    r.click('enabled');r.click('back');
    const replies=r.channel.poll([]).map(job=>({ok:true,data:r.db.execute(job)}));
    assert.equal(r.db.execute({scope,action:'settings'}).enabled,false);
    if(changedOwner){
      r.account.set('b');r.click('toggle');
    }else runNext(r);
    r.click('settings');
    assert.equal(r.get('enabled').disabled,true);
    assert.equal(r.get('enabled').textContent,'同步中…');
    const jobs=r.channel.poll(replies);
    r.channel.poll(jobs.map(job=>({ok:true,data:r.db.execute(job)})));
    await tick();
    assert.equal(r.get('enabled').disabled,false);
    assert.equal(r.get('enabled').textContent,changedOwner?'已开启 · 关闭':'已关闭 · 开启');
    assert.equal(r.db.execute({scope:r.source.scope(),action:'settings'}).enabled,changedOwner);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('missing toggle confirmation shows unknown until settings are read again',async()=>{
  const r=renderer(),scope=r.source.scope(),control=r.start();
  try{
    await r.pump();
    r.click('toggle');r.click('settings');await r.pump();
    r.click('enabled');
    const [job]=r.channel.poll([]);
    r.db.execute(job);
    r.channel.poll([{ok:false}]);
    await tick();
    assert.equal(r.get('enabled').textContent,'状态未知');
    assert.equal(r.get('enabled').disabled,true);
    r.click('back');r.click('settings');await r.pump();
    assert.equal(r.db.execute({scope,action:'settings'}).enabled,false);
    assert.equal(r.get('enabled').textContent,'已关闭 · 开启');
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const confirmed of [true,false])test('renderer arrival after same-turn off/on, confirmed = '+confirmed,async()=>{
  const r=renderer(),scope=r.source.scope();
  let update,value;
  r.node.queryClient.getQueryCache=()=>({subscribe(fn){update=fn;return ()=>{}}});
  r.node.queryClient.getQueryData=()=>value;
  const control=r.start();
  try{
    r.click('toggle');r.click('settings');await r.pump();
    r.click('enabled');await r.pump();
    r.click('enabled');
    if(confirmed)await r.pump();
    assert.equal(r.db.execute({scope,action:'settings'}).enabled,confirmed);
    r.click('back');
    value=r.native;
    update({type:'updated',action:{type:'success'},query:{queryKey:['cumberbatch','a','u',r.target]}});
    await r.pump();
    assert.equal(r.get('body').textContent,r.native.text);
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),[r.native.text]);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('SQL reader survives the running signal followed by row append for the same source',async()=>{
  const r=renderer(),scope=r.source.scope();
  r.db.execute({scope,action:'save',value:{text:'SQL_ONLY',sourceTurnId:'r'}});
  r.activity.set({type:'active'});
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    const body=r.get('body');
    assert.equal(body.textContent,'SQL_ONLY');
    body.scrollTop=51;
    body.fire('pointerdown',{button:0,clientX:3,clientY:8});
    body.fire('pointermove',{buttons:1,clientX:23,clientY:8});
    r.list.set([r.signal(r.meta),r.signal({...r.meta,turnId:'next',status:'inProgress'})]);
    assert.deepEqual([body.textContent,body.scrollTop],['SQL_ONLY',51]);
    body.fire('pointerup');body.click();await tick();
    assert.deepEqual(r.copies,[]);
    assert.equal(r.get('current').textContent,'上轮');
    r.click('copy');await r.pump();
    assert.deepEqual([body.textContent,body.scrollTop,r.copies],['SQL_ONLY',51,['SQL_ONLY']]);
    r.click('settings');await r.pump();r.click('clear');r.click('clear');await r.pump();r.click('back');
    assert.equal(body.textContent,'');
    assert.equal(r.get('copy').disabled,true);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const queued of [false,true])test('editor loses contenteditable before '+(queued?'queued save':'host reply'),async t=>{
  const r=renderer(),scope=r.source.scope();
  desktopEnvironment(t,r);
  let resolve;
  r.node.queryClient.getQueryData=()=>null;
  r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>new Promise(done=>resolve=done)};
  const close=install(r.req,r.channel.request);
  try{
    r.click('toggle');
    const body=r.get('body');
    const reply=()=>resolve({...r.native,accountId:'a',userId:'u'});
    if(queued){reply();await tick();assert.equal(body.textContent,r.native.text)}
    r.editor.editable=false;
    if(!queued)reply();
    // Simulate delivery before the DOM observer runs.
    await r.pump();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    if(!queued)assert.equal(body.textContent,'');
    assert.ok(!r.source.valid());
    r.editableChanged();
    assert.equal(r.doc.body.children.length,0);
    r.editor.editable=true;
    r.editableChanged();
    assert.equal(r.doc.body.children.length,1);
  }finally{close();r.channel.close();r.db.close()}
});

test('false then true in one observer batch invalidates the old editor activation',async t=>{
  const r=renderer(),scope=r.source.scope();
  desktopEnvironment(t,r);
  const close=install(r.req,r.channel.request);
  try{
    await tick();
    const old=r.doc.body.firstChild;
    r.node.queryClient.getQueryData=()=>null;
    r.editableChanged('true','false');
    assert.notEqual(old,r.doc.body.firstChild);
    await r.pump();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
  }finally{close();r.channel.close();r.db.close()}
});

for(const change of ['reattach','marker'])test('discard queued save across transient editor '+change,async t=>{
  const r=renderer(),scope=r.source.scope();
  const mutate=desktopEnvironment(t,r);
  Object.assign(r.anchor,{nodeType:1,contains:el=>el===r.editor,matches:()=>true,querySelector:()=>r.editor});
  const close=install(r.req,r.channel.request);
  try{
    await tick();
    const oldHost=r.doc.body.firstChild;
    r.node.queryClient.getQueryData=()=>null;
    if(change==='reattach')mutate([],[r.anchor]);
    else r.attributesChanged(r.anchor,'data-composer-input','',null);
    await r.pump();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    assert.ok(r.doc.body.firstChild&&r.doc.body.firstChild!==oldHost);
  }finally{close();r.channel.close();r.db.close()}
});

for(const name of ['inert','hidden','data-app-shell-active-page']){
  for(const queued of [false,true])test(name+' ancestor ABA cancels '+(queued?'queued write':'late read'),async t=>{
    const r=renderer(),scope=r.source.scope();
    desktopEnvironment(t,r);
    const ancestor={contains:el=>el===r.editor,matches:()=>false,querySelector:()=>r.editor};
    const values=name==='data-app-shell-active-page'?['true','false']:[null,''];
    let reply;
    r.node.queryClient.getQueryData=()=>null;
    r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>
      new Promise(done=>{reply=text=>done({...r.native,text,accountId:'a',userId:'u'})})};
    const close=install(r.req,r.channel.request);
    try{
      const oldHost=r.doc.body.firstChild,oldReply=reply;
      r.click('toggle');
      if(queued){oldReply('OLD');await tick();assert.equal(r.get('body').textContent,'OLD')}
      r.attributesChanged({...ancestor,contains:()=>false,querySelector:()=>null},name,...values);
      assert.ok(oldHost===r.doc.body.firstChild);
      r.attributesChanged(ancestor,name,...values);
      if(!queued)oldReply('OLD');
      await r.pump();
      assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
      assert.ok(oldHost!==r.doc.body.firstChild);
      r.click('toggle');
      assert.equal(r.get('body').textContent,'');
      reply('NEW');await r.pump();
      assert.equal(r.get('body').textContent,'NEW');
      assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),['NEW']);
    }finally{close();r.channel.close();r.db.close()}
  });
}

test('clearing before the first renderer arrival keeps same-turn recording enabled',async()=>{
  const r=renderer(),scope=r.source.scope();
  let update,value;
  r.node.queryClient.getQueryData=()=>value;
  r.node.queryClient.getQueryCache=()=>({subscribe(fn){update=fn;return ()=>{}}});
  const control=r.start();
  try{
    r.click('toggle');r.click('settings');await r.pump();
    r.click('clear');r.click('clear');await r.pump();r.click('back');
    value={text:'fresh',sourceTurnId:'r'};
    update({type:'updated',action:{type:'success'},query:{queryKey:['cumberbatch','a','u',r.target]}});
    await r.pump();
    assert.equal(r.get('body').textContent,'fresh');
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),['fresh']);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('a pre-clear host read cannot undo deletion after history off/on',async()=>{
  const r=renderer(),scope=r.source.scope();
  const stored={text:'stored',sourceTurnId:'r'};
  r.db.execute({scope,action:'save',value:stored});
  let reply,update;
  r.node.queryClient.getQueryCache=()=>({subscribe(fn){update=fn;return ()=>{}}});
  r.node.queryClient.getQueryData=()=>null;
  r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>
    new Promise(done=>{reply=done})};
  const control=attach(r.editor,binding(r.req,r.editor),{request:r.channel.request});
  try{
    const oldReply=reply;
    r.click('toggle');r.click('settings');await r.pump();
    r.click('clear');r.click('clear');await r.pump();
    r.click('enabled');await r.pump();r.click('enabled');await r.pump();
    assert.equal(r.db.execute({scope,action:'settings'}).enabled,true);
    r.click('back');
    update({type:'updated',action:{type:'success'},query:{queryKey:['cumberbatch','a','u',r.target]}});
    const freshReply=reply;
    assert.notEqual(freshReply,oldReply);
    oldReply({...stored,accountId:'a',userId:'u'});await r.pump();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    assert.equal(r.get('body').textContent,'');
    freshReply({...stored,text:'fresh',accountId:'a',userId:'u'});await r.pump();
    assert.equal(r.get('body').textContent,'fresh');
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),['fresh']);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('clear cancels an unsent save without erasing the verified live reader',async()=>{
  const r=renderer(),scope=r.source.scope();
  let update,value;
  r.node.queryClient.getQueryData=()=>value;
  r.node.queryClient.getQueryCache=()=>({subscribe(fn){update=fn;return ()=>{}}});
  const control=r.start();
  try{
    r.click('toggle');r.click('settings');await r.pump();
    value=r.native;
    update({type:'updated',action:{type:'success'},query:{queryKey:['cumberbatch','a','u',r.target]}});
    await tick();
    r.click('clear');r.click('clear');
    const jobs=r.channel.poll([]);
    assert.deepEqual(jobs.map(job=>job.action),['clear']);
    r.channel.poll(jobs.map(job=>({ok:true,data:r.db.execute(job)})));
    await tick();r.click('back');
    assert.equal(r.get('body').textContent,r.native.text);
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('an absent target cannot start a reader or fetch during a suppression gap',async()=>{
  const r=renderer();
  let reads=0,update;
  r.modules.ppbW.b.set(null);
  r.node.queryClient.getQueryData=()=>{reads++;return null};
  r.node.queryClient.getQueryCache=()=>({subscribe(fn){update=fn;return ()=>{}}});
  const control=r.start();
  try{
    assert.equal(r.doc.body.children.length,0);
    assert.equal(reads,0);
    r.modules.ppbW.b.set(r.target);await tick();
    r.click('toggle');await tick();
    const before=reads;
    r.modules.ppbW.b.set(null);
    update({type:'updated',action:{type:'success'},query:{queryKey:['cumberbatch','a','u',r.target]}});
    r.click('toggle');r.click('toggle');await tick();
    assert.equal(reads,before);
    r.account.set(null);
    assert.equal(r.doc.body.children.length,0);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const targetFirst of [true,false])test('verified reader survives suppression, target first = '+targetFirst,async()=>{
  const r=renderer();
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    const host=r.doc.body.firstChild,body=r.get('body');
    body.scrollTop=57;
    let reads=0;
    r.node.queryClient.getQueryData=()=>{reads++;return null};
    const target=()=>r.modules.ppbW.b.set(null);
    const suppress=()=>r.modules.ppbW.u.set('r');
    (targetFirst?target:suppress)();
    await r.pump();
    assert.equal(reads,0);
    assert.ok(host===r.doc.body.firstChild);
    assert.deepEqual([body.textContent,body.scrollTop],[r.native.text,57]);
    (targetFirst?suppress:target)();
    await r.pump();
    assert.equal(reads,0);
    assert.ok(host===r.doc.body.firstChild);
    assert.deepEqual([body.textContent,body.scrollTop,r.get('toggle').attrs['aria-expanded']],[r.native.text,57,'true']);
    r.click('copy');await tick();assert.deepEqual(r.copies,[r.native.text]);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const action of ['enabled','clear'])test('queued '+action+' survives same-turn pending then next turn',async()=>{
  const r=renderer(),scope=r.source.scope(),control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('settings');await r.pump();
    assert.equal(r.db.execute({scope,action:'list',value:0}).rows.length,1);
    r.click(action);
    if(action==='clear')r.click('clear');
    r.click('back');
    r.modules.tLJG.a.set(true);
    runNext(r);
    r.modules.tLJG.a.set(false);
    await r.pump();
    const settings=r.db.execute({scope,action:'settings'});
    assert.equal(settings.enabled,action!=='enabled');
    if(action==='clear')assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    r.click('settings');await r.pump();
    assert.equal(r.get('enabled').textContent,settings.enabled?'已开启 · 关闭':'已关闭 · 开启');
  }finally{control.close();r.channel.close();r.db.close()}
});

test('pending preserves the verified current reader and scroll without reading again',async()=>{
  const r=renderer(),control=r.start();
  try{
    await r.pump();r.click('toggle');
    const host=r.doc.body.firstChild,body=r.get('body');
    body.scrollTop=57;
    let reads=0;
    r.node.queryClient.getQueryData=()=>{reads++;return null};
    for(const pending of [true,false]){
      r.modules.tLJG.a.set(pending);await tick();
      assert.ok(host===r.doc.body.firstChild);
      assert.deepEqual([body.textContent,body.scrollTop,r.get('toggle').attrs['aria-expanded'],reads],
        [r.native.text,57,'true',0]);
    }
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const queued of [false,true])test('ProseMirror class loss and restoration cancels '+(queued?'queued save':'late host read'),async t=>{
  const r=renderer(),scope=r.source.scope();
  desktopEnvironment(t,r);
  let reply;
  r.node.queryClient.getQueryData=()=>null;
  r.modules.J3me.appServices.cumberbatch={readCachedUserMessagePrediction:()=>
    new Promise(done=>{reply=text=>done({...r.native,text,accountId:'a',userId:'u'})})};
  const close=install(r.req,r.channel.request);
  try{
    const oldHost=r.doc.body.firstChild,oldReply=reply;
    r.click('toggle');
    if(queued){oldReply('OLD');await tick();assert.equal(r.get('body').textContent,'OLD')}
    r.attributesChanged(r.editor,'class','a ProseMirror focused','ProseMirror\tb');
    assert.ok(oldHost===r.doc.body.firstChild);
    r.editor.prose=false;
    assert.ok(!r.source.valid());
    r.editor.prose=true;
    r.attributesChanged(r.editor,'class','a ProseMirror','a ProseMirror-fake');
    if(!queued)oldReply('OLD');
    await r.pump();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    assert.ok(r.doc.body.firstChild!==oldHost);
    r.click('toggle');assert.equal(r.get('body').textContent,'');
    reply('NEW');await r.pump();
    assert.equal(r.get('body').textContent,'NEW');
  }finally{close();r.channel.close();r.db.close()}
});

for(const days of [90,30,7,1])test('retention '+days+' days keeps only a surviving SQL predecessor',async()=>{
  const day=86400000;
  let time=day;
  const r=renderer(()=>time),scope=r.source.scope();
  r.db.execute({scope,action:'save',value:{text:'SQL_ONLY',sourceTurnId:'r'}});
  runNext(r);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    const body=r.get('body');
    body.scrollTop=87;
    time+=day;
    r.click('settings');await r.pump();
    body.scrollTop=0; // Simulate a hidden scroll container losing its offset.
    r.click('days-'+days);await r.pump();r.click('back');
    const expected=days===1?[]:['SQL_ONLY'];
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows.map(row=>row.text),expected);
    assert.equal(body.textContent,expected[0]??'');
    assert.equal(r.get('copy').disabled,!expected.length);
    if(expected.length){assert.equal(body.scrollTop,87);r.click('copy');await tick()}
    assert.deepEqual(r.copies,expected);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('pending neither starts cache reads nor lets a queued clear cross an identity change',async()=>{
  const r=renderer(),scope=r.source.scope();
  let reads=0;
  r.node.queryClient.getQueryData=()=>{reads++;return r.native};
  r.modules.tLJG.a.set(true);
  const control=r.start();
  try{
    assert.equal(reads,0);
    assert.equal(r.doc.body.children.length,0);
    r.modules.tLJG.a.set(false);await r.pump();
    r.click('toggle');r.click('settings');await r.pump();
    r.click('clear');r.click('clear');r.modules.tLJG.a.set(true);
    assert.equal(await r.source.read(scope,true),null);
    assert.equal(reads,1);
    r.account.set('b');r.account.set('a');
    await r.pump();
    assert.equal(r.db.execute({scope,action:'list',value:0}).rows.length,1);
    assert.equal(r.doc.body.children.length,0);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('class removal detaches immediately and restoring the exact token permits a fresh mount',async t=>{
  const r=renderer();
  desktopEnvironment(t,r);
  const close=install(r.req);
  try{
    await tick();
    r.editor.prose=false;r.attributesChanged(r.editor,'class','x ProseMirror y');
    assert.equal(r.doc.body.children.length,0);
    r.editor.prose=true;r.attributesChanged(r.editor,'class','x ProseMirror-other y');
    assert.equal(r.doc.body.children.length,1);
  }finally{close();r.channel.close();r.db.close()}
});

for(const view of ['pinned','detail'])for(const expire of [false,true]){
  test(view+' after retention change, expired = '+expire,async()=>{
    const day=86400000;
    let time=day;
    const r=renderer(()=>time),scope=r.source.scope();
    r.db.execute({scope,action:'save',value:{text:'old',sourceTurnId:'r'}});
    const finish=runNext(r),control=r.start();
    try{
      await r.pump();r.click('toggle');
      if(view==='detail'){
        r.click('history');await r.pump();r.click('record');
      }else{
        r.node.queryClient.getQueryData=()=>({text:'live',sourceTurnId:'next'});
        r.modules.ppbW.b.set({...r.target,latestTurnId:'next'});
        finish();await r.pump();
      }
      const body=r.get('body');
      assert.equal(body.textContent,'old');
      body.scrollTop=45;
      r.click('settings');await r.pump();
      // A record already past the original deadline cannot be revived by extension.
      time+=(expire?30:2)*day;
      r.click('days-90');r.click('back');await r.pump();
      const expected=expire?(view==='pinned'?'live':''):'old';
      assert.equal(body.textContent,expected);
      if(!expire)assert.equal(body.scrollTop,45);
      if(!r.get('copy').disabled)r.click('copy');
      await tick();
      assert.deepEqual(r.copies,expected?[expected]:[]);
    }finally{control.close();r.channel.close();r.db.close()}
  });
}

for(const view of ['detail','previous','pinned'])test('open '+view+' loses expired SQL without another click',async t=>{
  const day=86400000;
  t.mock.timers.enable({apis:['setTimeout','Date'],now:day});
  const r=renderer(),scope=r.source.scope();
  r.db.execute({scope,action:'days',value:1});
  r.db.execute({scope,action:'save',value:{text:'old',sourceTurnId:'r'}});
  t.mock.timers.tick(day-1);
  const finish=view==='detail'?null:runNext(r);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    if(view==='detail'){r.click('history');await r.pump();r.click('record')}
    if(view==='pinned'){
      r.node.queryClient.getQueryData=()=>({text:'live',sourceTurnId:'next'});
      r.modules.ppbW.b.set({...r.target,latestTurnId:'next'});
      finish();await r.pump();
    }
    assert.equal(r.get('body').textContent,'old');
    t.mock.timers.tick(1);await r.pump();
    assert.equal(r.get('body').textContent,view==='pinned'?'live':'');
    if(!r.get('copy').disabled)r.click('copy');
    await tick();
    assert.deepEqual(r.copies,view==='pinned'?['live']:[]);
  }finally{control.close();r.db.close();r.channel.close()}
});

test('lost retention acknowledgement cannot leave deleted archive text copyable',async()=>{
  let time=0;
  const r=renderer(()=>time),scope=r.source.scope();
  r.db.execute({scope,action:'save',value:{text:'expired',sourceTurnId:'r'}});
  runNext(r);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('settings');await r.pump();
    time=86400000;
    r.click('days-1');
    const [job]=r.channel.poll([]);
    r.db.execute(job);
    r.click('back');
    assert.equal(r.get('copy').disabled,true);
    r.get('body').click();await tick();
    assert.deepEqual(r.copies,[]);
    r.channel.poll([{ok:false}]);await tick();
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
    assert.equal(r.get('body').textContent,'');
    assert.equal(r.get('copy').disabled,true);
  }finally{control.close();r.channel.close();r.db.close()}
});

function runNext(r){
  const next=r.signal({...r.meta,turnId:'next',status:'inProgress'});
  r.activity.set({type:'active'});
  r.list.set([r.signal(r.meta),next]);
  return ()=>{next.set({...r.meta,turnId:'next'});r.activity.set({type:'idle'})};
}

for(const action of ['enabled','clear'])test('SQL-only previous is revoked by '+action,async()=>{
  const r=renderer(),scope=r.source.scope();
  r.db.execute({action:'save',scope,value:{text:'SQL_ONLY',sourceTurnId:'r'}});
  runNext(r);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    assert.equal(r.get('body').textContent,'SQL_ONLY');
    r.click('settings');await r.pump();r.click(action);
    if(action==='clear')r.click(action);
    await r.pump();r.click('back');
    if(!r.get('copy').disabled)r.click('copy');
    await tick();
    assert.deepEqual(r.db.execute({action:'list',scope,value:0}).rows,[]);
    assert.deepEqual([r.get('body').textContent,r.copies],['',[]]);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('a drag across another running turn keeps the pinned reader and never copies replacement',async()=>{
  const {anchor,get,click}=fixture(),copies=[];
  const opts={anchor,copy:t=>copies.push(t),turnId:'second'};
  const panel=mountPanel({...opts,running:true});
  try{
    panel.update({text:'old'});click('toggle');panel.transition(opts);panel.update({text:'new'});
    const body=get('body');body.scrollTop=42;
    body.fire('pointerdown',{button:0,clientX:3,clientY:8});
    body.fire('pointermove',{buttons:1,clientX:18,clientY:8});
    panel.transition({...opts,running:true,turnId:'third',previous:{text:'new'}});
    body.fire('pointerup');body.click();await tick();
    assert.deepEqual([body.textContent,body.scrollTop,copies],['old',42,[]]);
    assert.equal(get('toggle').attrs['aria-label'],'较早预测');
    click('current');
    assert.equal(body.textContent,'new');
  }finally{panel.destroy()}
});

test('idle before target preserves reader and scroll without reading unauthorized cache',async()=>{
  const r=renderer(),control=r.start();
  try{
    await r.pump();r.click('toggle');
    const finish=runNext(r);
    const host=r.doc.body.firstChild,body=r.get('body');
    body.scrollTop=57;
    let reads=0;
    r.node.queryClient.getQueryData=()=>{reads++;return {text:'second',sourceTurnId:'next'}};
    finish();await r.pump();
    assert.equal(reads,0);
    assert.ok(host===r.doc.body.firstChild);
    r.modules.ppbW.b.set({...r.target,latestTurnId:'next'});await r.pump();
    assert.ok(host===r.doc.body.firstChild);
    assert.deepEqual([body.textContent,body.scrollTop,r.get('toggle').attrs['aria-expanded']],[r.native.text,57,'true']);
    r.click('current');
    assert.equal(body.textContent,'second');
    r.account.set(null);
    assert.equal(r.doc.body.children.length,0);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('missing target never grants cache access and genuine boundaries still destroy the reader',async()=>{
  for(const boundary of ['account','user','thread','connection']){
    const r=renderer(),control=r.start();
    try{
      await r.pump();r.click('toggle');
      const finish=runNext(r);
      r.modules.ppbW.b.set(null);
      finish();
      const waiting=r.source.scope();
      assert.equal(waiting.waiting,true);
      assert.equal(await r.source.read(waiting,true),null);
      assert.equal(r.get('body').textContent,r.native.text);
      if(boundary==='account')r.account.set(null);
      if(boundary==='user')r.modules.tIwb.o.set(null);
      if(boundary==='connection')r.modules.Bi57.y.set('disconnected');
      if(boundary==='thread')r.modules.ppbW.b.set({...r.target,threadId:'other'});
      assert.equal(r.doc.body.children.length,0,boundary);
    }finally{control.close();r.channel.close();r.db.close()}
  }
});

test('clearing history rejects delayed previous and stale copy authorization',async()=>{
  const r=renderer();
  runNext(r);
  let resolve,ui;
  const control=attach(r.editor,r.source,{
    copy:text=>r.copies.push(text),
    request:(scope,valid,action,value)=>action==='previous'?new Promise(done=>resolve=done):
      Promise.resolve(r.db.execute({scope,action,value})),
    mount:options=>{ui=options;return mountPanel(options)}
  });
  try{
    r.click('toggle');r.click('settings');await tick();
    r.click('clear');r.click('clear');await tick();
    resolve({text:'late'});await tick();
    r.click('back');
    assert.equal(r.get('body').textContent,'');
    for(const kind of ['current','history','pinned']){
      await assert.rejects(ui.copy('late',kind));
      assert.throws(()=>ui.insert('late',kind),/Inactive/);
    }
    assert.deepEqual(r.copies,[]);
  }finally{control.close();r.db.close();r.channel.close()}
});

test('revoking pinned SQL reveals the live original and leaves its copy permission intact',async()=>{
  const r=renderer();
  r.db.execute({action:'save',scope:r.source.scope(),value:{text:'SQL_ONLY',sourceTurnId:'r'}});
  const finish=runNext(r);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');
    r.node.queryClient.getQueryData=()=>({text:'live',sourceTurnId:'next'});
    r.modules.ppbW.b.set({...r.target,latestTurnId:'next'});
    finish();await r.pump();
    assert.equal(r.get('body').textContent,'SQL_ONLY');
    r.click('copy');await tick();
    r.click('settings');await r.pump();r.click('enabled');await r.pump();
    r.click('back');
    assert.equal(r.get('body').textContent,'live');
    r.click('copy');await tick();
    assert.deepEqual(r.copies,['SQL_ONLY','live']);
  }finally{control.close();r.channel.close();r.db.close()}
});

test('invalidated pointer sequence cannot copy even after text is cleared and replaced',async()=>{
  const {anchor,click,get}=fixture(),copies=[];
  const panel=mountPanel({anchor,copy:s=>copies.push(s)});
  try{
    panel.update({text:'old'});click('toggle');
    const body=get('body');
    body.fire('pointerdown',{button:0,clientX:2,clientY:2});
    body.fire('pointermove',{buttons:1,clientX:25,clientY:2});
    panel.update(null);panel.update({text:'new'});
    body.fire('pointerup');body.click();await tick();
    assert.deepEqual(copies,[]);
    body.fire('pointerdown',{button:0,clientX:5,clientY:5});
    body.click();await tick();
    assert.deepEqual(copies,[]);
    click('copy');await tick();
    assert.deepEqual(copies,['new']);
  }finally{panel.destroy()}
});

test('a cleared cache remains available in the current reader without restoring its history',async()=>{
  const r=renderer(),scope=r.source.scope();
  let control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('settings');await r.pump();
    r.click('enabled');await r.pump();r.click('clear');r.click('clear');await r.pump();
    r.click('enabled');await r.pump();control.close();
    control=r.start();await r.pump();r.click('toggle');
    assert.equal(r.get('body').textContent,r.native.text);
    r.click('copy');await tick();assert.deepEqual(r.copies,[r.native.text]);
    r.click('history');await r.pump();
    assert.equal(r.get('record'),undefined);
    assert.deepEqual(r.db.execute({scope,action:'list',value:0}).rows,[]);
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const change of ['extend','expire','expire in detail','empty page'])test(
  'retention preserves the older page while it has surviving rows: '+change,async t=>{
  const day=86400000;
  t.mock.timers.enable({apis:['Date','setTimeout'],now:day});
  const r=renderer(),scope=r.source.scope();
  r.node.queryClient.getQueryData=()=>null;
  r.db.execute({scope,action:'days',value:1});
  for(let i=1;i<=20;i++){
    if(i===(change==='empty page'?11:2))t.mock.timers.tick(1000);
    const key=String(i);
    r.db.execute({scope:{...scope,latestTurnId:key},action:'save',value:{sourceTurnId:key,text:'item'+key}});
  }
  t.mock.timers.tick(day-1001);
  const control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('history');await r.pump();r.click('older');await r.pump();
    assert.match(r.get('record').textContent,/item10$/);
    r.get('records').scrollTop=37;
    if(change==='extend'||change==='expire in detail')r.click('record');
    if(change==='extend'){
      r.click('settings');await r.pump();r.click('days-7');await r.pump();r.click('back');
    }else{
      t.mock.timers.tick(1);
      const visible=r.get('records').children.filter(b=>b.attrs['data-action']==='record');
      assert.equal(visible.length,change==='empty page'?0:9,'expired rows revoked before a reply');
      await r.pump();
    }
    if(change==='extend'||change==='expire in detail'){
      assert.equal(r.get('body').textContent,'item10');
      r.click('back');await r.pump();
    }
    if(change==='empty page'){
      await r.pump();
      assert.match(r.get('record').textContent,/item20$/);
      assert.equal(r.get('records').scrollTop,0);
    }else{
      assert.match(r.get('record').textContent,/item10$/);
      assert.equal(r.get('records').scrollTop,37);
    }
  }finally{control.close();r.channel.close();r.db.close()}
});

for(const vanished of ['current','next'])test('a concurrently removed '+vanished+' page never exposes stale rows',async()=>{
  const day=86400000;
  let now=0;
  const r=renderer(()=>now),scope=r.source.scope();
  r.node.queryClient.getQueryData=()=>null;
  r.db.execute({scope,action:'days',value:1});
  function add(i){
    const key=String(i);
    r.db.execute({scope:{...scope,latestTurnId:key},action:'save',value:{sourceTurnId:key,text:'item'+key}});
  }
  for(let i=1;i<=30;i++){
    if(i===11)now=1000;
    add(i);
  }
  const control=r.start();
  try{
    await r.pump();r.click('toggle');r.click('history');await r.pump();r.click('older');await r.pump();
    assert.match(r.get('record').textContent,/item20$/);
    r.get('records').scrollTop=37;
    if(vanished==='current'){
      r.click('record');
      r.db.execute({scope,action:'clear'});add(31);
      r.click('back');await r.pump();
      assert.ok(!r.get('record'),'confirmed deleted text remained while refreshing');
      await r.pump();
      assert.match(r.get('record').textContent,/item31$/);
    }else{
      now=day;r.click('older');await r.pump();
      assert.match(r.get('record').textContent,/item20$/);
      await r.pump();
      assert.match(r.get('record').textContent,/item20$/);
      assert.equal(r.get('records').scrollTop,37);
      assert.ok(!r.get('older'));
    }
  }finally{control.close();r.channel.close();r.db.close()}
});
