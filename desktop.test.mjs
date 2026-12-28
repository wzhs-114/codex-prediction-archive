import test from 'node:test';
import assert from 'node:assert/strict';
import {attach} from './desktop.mjs';
import {selectDesktop} from './preview.mjs';
import {supportsDesktop,compatibleRenderer,desktopEntry} from './bootstrap.mjs';

test('preload version, top-level app page and loaded entry must all match',()=>{
  const version='26.1218.51550';
  const location={origin:'app://-',pathname:'/index.html'};
  const script={type:'module',src:'app://-/assets/348410.ae13680dc4.js'};
  const matches=(electronBridge,overrides={})=>{
    const win={location,document:{scripts:[script]},electronBridge,...overrides};
    win.top??=win;
    return supportsDesktop(win);
  };
  const bridge={sentryInitOptions:{appVersion:version}};
  assert.equal(matches(bridge),true);
  const next={sentryInitOptions:{appVersion:'26.1218.102019'}};
  const fresh={type:'module',src:'app://-/assets/348410.b2dfa1a12d.js'};
  const win={location,electronBridge:next,document:{scripts:[fresh]}};
  win.top=win;
  assert.equal(desktopEntry(win),fresh.src);
  for(const scripts of [[script,fresh],[],[{...fresh,type:'text/javascript'}],
    ...['?query','#fragment','/more'].map(suffix=>[{...fresh,src:fresh.src+suffix}]),
    ...['https://example.org','app://other'].map(origin=>[{...fresh,src:fresh.src.replace('app://-',origin)}])])
    assert.equal(matches(next,{document:{scripts}}),false);
  for(const bad of [null,{}, {getAppVersion:()=>version},
    {getAppVersion:()=>version,sentryInitOptions:{appVersion:'different'}}]){
    assert.equal(matches(bad),false);
  }
  for(const overrides of [{top:{}},{location:{...location,pathname:'/detached-window.html'}},
    {location:{...location,origin:'https://example.invalid'}},
    {document:{scripts:[{...script,src:'app://-/assets/old.js'}]}}]){
    assert.equal(matches(bridge,overrides),false);
  }
});

test('capability probe checks the required read interfaces without resolving or reading anything',()=>{
  let reads=0;
  const read=()=>{reads++};
  const a={resolve:read};
  const modules={acXn:{P:{id:Symbol()}},ppbW:{S:a,b:a,u:a},tIwb:{chatGptAuthenticatedAccountId$:a,o:a},
    tLJG:{q:a,f:a,a,A:a},qFGj:{C:a,yC:a},Bi57:{y:a},oguo:{S:a,p:read},
    J3me:{appServices:{cumberbatch:{readCachedUserMessagePrediction:read}}}};
  assert.equal(compatibleRenderer(id=>modules[id]),true);
  for(const id of Object.keys(modules))
    assert.equal(compatibleRenderer(key=>key===id?{}:modules[key]),false);
  assert.equal(compatibleRenderer(()=>{throw Error()}),false);
  assert.equal(reads,0);
});

test('only a unique app main page on the supplied loopback endpoint is eligible',()=>{
  const id='a'.repeat(32);
  const good={type:'page',url:'app://-/index.html?route=local',id,webSocketDebuggerUrl:'ws://127.0.0.1:8111/devtools/page/'+id};
  assert.equal(selectDesktop([good],8111),good.webSocketDebuggerUrl);
  for(const list of [[],[good,good],[{...good,type:'worker'}],[{...good,url:'https://example.org/index.html'}],
   [{...good,webSocketDebuggerUrl:good.webSocketDebuggerUrl.replace('127.0.0.1','example.org')}],
   [{...good,webSocketDebuggerUrl:good.webSocketDebuggerUrl+'?anything'}]])assert.throws(()=>selectDesktop(list,8111));
  assert.throws(()=>selectDesktop([good],8112));
});

test('late events and stale clipboard requests are discarded across scope switches',async()=>{
 const A={enabled:true,accountId:'a',userId:'u',hostId:'local',threadId:'t',latestTurnId:'r'};
 let scope=A,notify,callbacks,closed=0,display=null,copied=[];
 const jobs=[];
 const reader={scope:()=>scope,subscribe(f){notify=f;return ()=>{}},
   read:()=>new Promise(resolve=>jobs.push(resolve))};
 const control=attach({closest:()=>null},reader,{copy:x=>copied.push(x),mount:c=>{
   callbacks=c;
   return {update:v=>display=v.text,destroy(){display=null;closed++}};
 }});
 try{
   const row={sourceTurnId:'r',text:'old'};
   scope={...A,accountId:'another'};notify(true);scope=A;notify(true);
   jobs[0](row);await new Promise(setImmediate);assert.equal(display,null);
   jobs[2]({...row,text:'new'});await new Promise(setImmediate);assert.equal(display,'new');
   assert.throws(()=>callbacks.insert('unsaved','history'),/Inactive/);
   assert.throws(()=>callbacks.insert('modified','current'),/Inactive/);
   await callbacks.copy('new','current',{start:1,end:3});
   assert.deepEqual(copied.splice(0),['ew']);
   for(const range of [{start:-1,end:1},{start:1,end:1},{start:0,end:4},{start:0.5,end:3}])
     await assert.rejects(callbacks.copy('new','current',range),/Invalid selection/);
   const stale=callbacks;
   scope=null;notify(false);
   assert.throws(()=>stale.insert('new','current'),/Inactive/);
   await assert.rejects(stale.copy('new','current',{start:0,end:1}),/Inactive/);
   await assert.rejects(stale.copy('new'));assert.deepEqual(copied,[]);
   assert.equal(display,null);assert.equal(closed,3);
 }finally{control.close()}
});

test('a late history page cannot take permission from the visible page',async()=>{
  const scope={enabled:true,accountId:'a',userId:'u',hostId:'local',threadId:'t',latestTurnId:'r'};
  let ui;
  const pending=[],copies=[];
  const control=attach({closest:()=>null},{scope:()=>scope,subscribe:()=>()=>{},read:()=>null},{
    copy:t=>copies.push(t),request:()=>new Promise(done=>pending.push(done)),
    mount:options=>{ui=options;return {destroy(){}}}
  });
  try{
    const first=ui.archive('list',11),second=ui.archive('list',0);
    pending[1]({rows:[{text:'visible'}]});await second;
    pending[0]({rows:[{text:'stale'}]});await assert.rejects(first,/Inactive/);
    await ui.copy('visible','history');
    await assert.rejects(ui.copy('stale','history'),/Inactive/);
    assert.deepEqual(copies,['visible']);
  }finally{control.close()}
});

test('a visible panel notices a host-only result after 15 s; a renderer event can still win',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const tick=async ms=>{t.mock.timers.tick(ms);await new Promise(setImmediate)};
  let scope={enabled:true,accountId:'a',userId:'u',hostId:'local',threadId:'t',latestTurnId:'r'};
  let notify,update,panel,display,hostValue,rendererValue;
  let hostReads=0;
  const reader={hasHostCache:true,scope:()=>scope,subscribe(f,g){notify=f;update=g;return ()=>{}},
    read(s,allowHost){
      if(rendererValue)return rendererValue;
      if(allowHost){hostReads++;return hostValue}
      return null;
    }};
  const control=attach({closest:()=>null},reader,{mount:callbacks=>{
    panel=callbacks;
    return {update:v=>display=v.text,destroy:()=>{display=null}};
  }});
  try{
    await tick(0);
    await panel.watch(true);
    for(let i=0;i<150;i++)await tick(100);
    assert.ok(!display&&hostReads<=12);
    hostValue={text:'late',sourceTurnId:'r'};
    for(let i=0;i<50;i++)await tick(100);
    assert.equal(display,'late');
    const count=hostReads;
    await tick(60000);
    assert.equal(hostReads,count);

    const old=panel;
    scope={...scope,latestTurnId:'s'};
    notify(false);
    await tick(0);
    await panel.watch(true);
    old.watch(false);
    assert.equal(display,null);
    const afterSwitch=hostReads;
    await tick(700);
    assert.equal(hostReads,afterSwitch+1);
    rendererValue={text:'renderer',sourceTurnId:'s'};
    update({type:'updated',action:{type:'success'},query:{queryKey:[
      'cumberbatch','a','u',{hostId:'local',threadId:'t',latestTurnId:'s'}
    ]}});
    await tick(0);
    assert.equal(display,'renderer');
    rendererValue=null;
    scope={...scope,accountId:'b'};
    notify(true);
    await tick(0);
    await panel.watch(true);
    for(let i=0;i<10;i++)await tick(15000);
    assert.equal(display,null);
    assert.equal(hostReads,afterSwitch+1);
  }finally{control.close()}
});
