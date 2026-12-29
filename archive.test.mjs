import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { openArchive } from './archive.mjs';
import { createChannel } from './channel.mjs';
import { serve } from './companion.mjs';
import { attach } from './desktop.mjs';
import { resolveRunning } from './prediction-scope.mjs';

const scope={enabled:true,accountId:'a',userId:'u',hostId:'local',threadId:'thread',latestTurnId:'r'};
const original='  <script>never()</script>\r\n\n🐣  ';
const message=(action,value,s=scope)=>({scope:s,action,value});
const save=(s=scope,text=original)=>message('save',{sourceTurnId:s.latestTurnId,text},s);
const rows=(db,s=scope)=>db.execute(message('list',0,s)).rows;
const tick=()=>new Promise(setImmediate);

test('stale archive replies, queued operations and requests after detach are rejected',async()=>{
  const channel=createChannel();
  let current=true;
  const valid=()=>current;
  const read=channel.request(scope,valid,'list',0);
  assert.equal(channel.poll([]).length,1);
  const clear=channel.request(scope,valid,'clear');
  current=false;
  assert.deepEqual(channel.poll([{ok:true,data:{rows:[original]}}]),[]);
  await Promise.all([assert.rejects(read),assert.rejects(clear)]);
  channel.close();
  await assert.rejects(channel.request(scope,()=>true,'save',save().value));
  assert.equal(channel.poll([]),null);
});

test('a failing scope check cancels only its own queued or in-flight operation',async()=>{
  const channel=createChannel();
  let gone=false;
  const broken=()=>{if(gone)throw Error('unmounted');return true};
  const first=channel.request(scope,broken,'list',0);
  const good=channel.request(scope,()=>true,'settings');
  assert.equal(channel.poll([]).length,2);
  const next=channel.request(scope,broken,'clear');
  const last=channel.request(scope,()=>true,'list',0);
  const rejected=Promise.all([assert.rejects(first),assert.rejects(next)]);
  gone=true;
  try{
    assert.deepEqual(channel.poll([{ok:true},{ok:true,data:1}]).map(j=>j.action),['list']);
    channel.poll([{ok:true,data:2}]);
    await rejected;
    assert.deepEqual(await Promise.all([good,last]),[1,2]);
  }finally{channel.close()}
});

test('do not execute a batch delivered after the companion was stopped',async()=>{
  const stop=new AbortController();
  let writes=0,closed=0,detached=0;
  const socket={readyState:1,close(){closed++},send(encoded){
    const {id,method,params}=JSON.parse(encoded);
    let result;
    if(method==='Runtime.evaluate')result={type:'function',objectId:'fixture'};
    else if(params.arguments[0].value===null){detached++;result={value:null}}
    else {stop.abort();result={value:[message('clear')]}}
    this.onmessage({data:JSON.stringify({id,result:{result}})});
  }};
  await serve(socket,'fixture',()=>({execute:()=>writes++,close(){closed++}}),stop.signal);
  assert.deepEqual({writes,closed,detached},{writes:0,closed:2,detached:1});
});

for(const phase of ['before','during'])test('stop '+phase+' installation never opens storage',async()=>{
  const stop=new AbortController(),events=[];
  if(phase==='before')stop.abort();
  const socket={readyState:1,close(){events.push('close')},send(encoded){
    const {id,method,params}=JSON.parse(encoded);
    let result;
    if(method==='Runtime.evaluate'){
      events.push('mount');
      stop.abort();
      result={type:'function',objectId:'fixture'};
    }else{
      events.push(params.arguments[0].value===null?'detach':'unexpected poll');
      result={value:null};
    }
    this.onmessage({data:JSON.stringify({id,result:{result}})});
  }};
  await serve(socket,'fixture',()=>assert.fail('opened storage'),stop.signal);
  assert.deepEqual(events,phase==='before'?['close']:['mount','detach','close']);
});

test('a closed transport rejects without sending or waiting for a response',async()=>{
  let closed=false;
  await assert.rejects(serve({readyState:3,close(){closed=true},send(){assert.fail()}},
    'fixture',()=>assert.fail(),new AbortController().signal),/disconnected/);
  assert.ok(closed);
});

test('unsupported or already active page never opens a database',async()=>{
  for(const value of ['unsupported','already-active']){
    let opened=false,closed=false;
    const socket={readyState:1,send(encoded){
      const {id}=JSON.parse(encoded);
      socket.onmessage({data:JSON.stringify({id,result:{result:{type:'string',value}}})});
    },close(){closed=true}};
    await assert.rejects(serve(socket,'fixture',()=>{opened=true},new AbortController().signal));
    assert.ok(closed&&!opened);
  }
});

test('on-disk reopen, exact originals, principal/thread isolation, switch, expiry and clear',()=>{
  const dir=mkdtempSync('./cpa-test-'), file=dir+'/test.sqlite';
  let time=1,db;
  try{
    db=openArchive(file,()=>time);
    db.execute(save());
    db.execute(save(scope,'replacement'));
    const other={...scope,threadId:'other'};
    for(const s of [other,{...scope,userId:'x'},{...scope,accountId:'b'}]){
      assert.deepEqual(rows(db,s),[]);
      db.execute(save(s,'other'));
    }
    db.execute(message('days',1));
    db.execute(message('enabled',false));
    db.execute(save({...scope,latestTurnId:'off'}));
    db.close();
    db=openArchive(file,()=>time);
    assert.deepEqual(db.execute(message('settings')),{enabled:false,days:1});
    assert.deepEqual(rows(db),[]);
    db.execute(message('enabled',true));
    assert.deepEqual(rows(db).map(r=>r.text),[original]);
    time+=86400000;
    assert.deepEqual(rows(db),[]);
    assert.deepEqual(rows(db,other),[]);
    const b={...scope,accountId:'b'};
    assert.equal(rows(db,b).length,1);
    db.execute(save());
    db.execute(message('clear'));
    assert.deepEqual(rows(db),[]);
    assert.equal(rows(db,b).length,1);
  }finally{
    db?.close();
    try{unlinkSync(file)}finally{rmdirSync(dir)}
  }
});

test('predictions received within a minute keep millisecond timestamps and separate IDs',()=>{
  const start=Date.UTC(2026,11,25,10,47);
  let time=start+1001;
  const db=openArchive(':memory:',()=>time);
  try{
    db.execute(save(scope,'first'));
    time=start+59999;
    db.execute(save({...scope,latestTurnId:'second'},'second'));
    const [latest,earlier]=rows(db);
    assert.ok(latest.id>earlier.id);
    assert.deepEqual([latest.received,earlier.received],[start+59999,start+1001]);
    assert.deepEqual([latest.text,earlier.text],['second','first']);
  }finally{db.close()}
});

function withStore(run){
  const dir=mkdtempSync('./cpa-test-'),file=dir+'/test.sqlite';
  let db,inspect,now=1;
  try{
    db=openArchive(file,()=>now);
    inspect=new DatabaseSync(file);
    run(db,inspect,ms=>{now+=ms});
  }finally{
    inspect?.close();
    db?.close();
    try{unlinkSync(file)}finally{rmdirSync(dir)}
  }
}

test('reopening the same turn keeps its original and does not rewrite SQLite',()=>{
  withStore((db,inspect,advance)=>{
    db.execute(save());
    const first=rows(db);
    const version=()=>inspect.prepare('PRAGMA data_version').get().data_version;
    const before=version();
    advance(1000);
    for(let i=0;i<5;i++)db.execute(save(scope,'replacement'));
    assert.deepEqual(rows(db),first);
    assert.equal(version(),before);
    db.execute(save({...scope,latestTurnId:'new'}));
    assert.equal(rows(db)[0].id,first[0].id+1);
  });
});

test('invalid actions and malformed saves leave no new preferences on disk',()=>{
  withStore((db,inspect)=>{
    for(const job of [message('unknown'),message('days',2),message('enabled',1),
        message('list',-1),save(scope,'bad\0text'),save(scope,'\uD800'),save({...scope,waiting:true})])
      assert.throws(()=>db.execute(job));
    assert.equal(inspect.prepare('SELECT count(*) AS n FROM preferences').get().n,0);
  });
});

test('failed retention change rolls back the policy and the deletion together',()=>{
  withStore((db,inspect,advance)=>{
    db.execute(save());
    advance(2*86400000);
    inspect.exec(`CREATE TRIGGER blocked BEFORE DELETE ON predictions
      BEGIN SELECT RAISE(ABORT, 'test interruption'); END;`);
    assert.throws(()=>db.execute(message('days',1)),/test interruption/);
    inspect.exec('DROP TRIGGER blocked');
    assert.deepEqual(db.execute(message('settings')),{enabled:true,days:30});
    assert.deepEqual(rows(db).map(r=>r.text),[original]);
    db.execute(message('days',1));
    assert.deepEqual(rows(db),[]);
  });
});

test('an extension cannot revive expired rows, including when recording is off',()=>{
  const day=86400000,other={...scope,userId:'other'};
  let time=123;
  const db=openArchive(':memory:',()=>time);
  try{
    db.execute(message('days',1));
    db.execute(save());
    db.execute(save(other));
    db.execute(message('enabled',false));
    time+=day;
    assert.deepEqual(db.execute(message('days',90)),{enabled:false,days:90,expiredThrough:123});
    db.execute(message('enabled',true));
    assert.deepEqual(rows(db),[]);
    assert.equal(rows(db,other).length,1);
    time+=29*day;
    db.sweep();
    assert.deepEqual(rows(db,other),[]);
  }finally{db.close()}
});

test('reject bad principals, remote hosts, drafts, running and mismatched turns, paginate by id',()=>{
  const db=openArchive(':memory:');
  try{
    for(const bad of [{accountId:' '},{userId:null},{hostId:'remote'},{enabled:false},{threadId:''},{running:true},{waiting:true}]){
      assert.throws(()=>db.execute(save({...scope,...bad})));
    }
    for(const extra of [{kind:'draft'},{accountId:'other'},{sourceTurnId:'wrong'},{text:' '}])
      assert.throws(()=>db.execute(message('save',{...save().value,...extra})));
    assert.deepEqual(rows(db),[]);
    for(let i=0;i<12;i++)db.execute(save({...scope,latestTurnId:String(i)},String(i)));
    const page=db.execute(message('list',0));
    assert.ok(page.more);
    assert.equal(page.rows.length,10);
    assert.deepEqual(db.execute(message('list',page.rows.at(-1).id)).rows.map(r=>r.text),['1','0']);
    const running={...scope,running:true,previousTurnId:'3'};
    assert.equal(db.execute(message('previous',null,running)).text,'3');
    assert.equal(db.execute(message('previous',null,{...running,previousTurnId:'x'})),null);
  }finally{db.close()}
});

test('synthetic CDP loop transports data by value, opens once, detaches and closes database',async()=>{
  const channel=createChannel(),db=openArchive(':memory:');
  const stop=new AbortController();
  let closed=false,detached=false;
  const socket={readyState:1,close(){closed=true},send(encoded){
    const {id,method,params}=JSON.parse(encoded);
    let result;
    if(method==='Runtime.evaluate'){
      assert.equal(params.expression,'fixture');
      result={type:'function',objectId:'only-this-session'};
    }else{
      assert.equal(method,'Runtime.callFunctionOn');
      assert.equal(params.objectId,'only-this-session');
      assert.ok(!params.functionDeclaration.includes(original));
      const input=params.arguments[0].value;
      if(input===null){detached=true;channel.close();result={value:null}}
      else result={value:channel.poll(input)};
    }
    queueMicrotask(()=>socket.onmessage({data:JSON.stringify({id,result:{result}})}));
  }};
  const write=channel.request(scope,()=>true,'save',save().value);
  const read=channel.request(scope,()=>true,'list',0);
  const serving=serve(socket,'fixture',()=>db,stop.signal);
  await write;
  const page=await read;
  stop.abort();
  await serving;
  assert.equal(page.rows[0].text,original);
  assert.ok(closed&&detached);
  assert.throws(()=>rows(db));
});

test('running uses immediate predecessor only, never reads, late new scope cannot cross ABA or queue',async()=>{
  const running=resolveRunning({...scope,turnId:'new',status:'inProgress',busy:true,
    automation:false,connected:true},{turnId:'r',status:'completed'});
  assert.equal(running.previousTurnId,'r');
  const channel=createChannel(),db=openArchive(':memory:');
  const flush=async()=>{
    const jobs=channel.poll([]);
    channel.poll(jobs.map(job=>({ok:true,data:db.execute(job)})));
    await tick();
  };
  let active=scope,notify,ui,display=null;
  const jobs=[],copies=[];
  const source={scope:()=>active,subscribe(f){notify=f;return ()=>{}},
    read:()=>new Promise(resolve=>jobs.push(resolve))};
  const control=attach({closest:()=>null},source,{request:channel.request,copy:t=>copies.push(t),
    mount:opts=>{
      ui=opts;
      return {update:v=>display=v.text,destroy:()=>display=null,
        transition:opts=>{ui=opts;display=null}};
    }});
  try{
    jobs[0](save().value);await tick();
    active=running;notify();
    assert.equal(display,original);
    assert.equal(jobs.length,1);
    await ui.copy(original);
    assert.deepEqual(copies,[original]);
    await flush();
    assert.equal(rows(db).length,1);
    active={...running,latestTurnId:'newer',previousTurnId:'new'};notify();
    await flush();
    assert.equal(display,null);
    const old=ui;
    active={...scope,latestTurnId:'new'};notify();
    await assert.rejects(old.copy(original));
    active=scope;notify();
    jobs[1]({text:'wrong',sourceTurnId:'new'});await tick();
    assert.equal(display,null);
    jobs[2](save().value);await tick();
    active=null;notify();
    active=scope;notify();
    assert.deepEqual(channel.poll([]),[]);
    jobs[3](save().value);await tick();
    active={...scope,userId:'u2'};notify(true);
    assert.deepEqual(channel.poll([]),[]);
    assert.equal(display,null);
    assert.deepEqual(rows(db,active),[]);
  }finally{control.close();channel.close();db.close()}
})

for(const action of ['clear','sweep','on open','shorten','extend'])test(
  'a removed prediction cannot return from the same cache after '+action,()=>{
  const dir=mkdtempSync('./cpa-test-'),file=dir+'/history.sqlite',day=86400000;
  let time=500,db;
  try{
    db=openArchive(file,()=>time);
    db.execute(message('days',action==='shorten'?30:1));
    db.execute(save({...scope,latestTurnId:'older'},'older'));
    db.execute(save());
    db.execute(message('enabled',false));
    if(action==='clear'){
      db.execute(message('clear',null,{...scope,running:true,previousTurnId:'r',latestTurnId:'next'}));
    }else{
      time+=day;
      if(action==='shorten')db.execute(message('days',1));
      if(action==='extend')db.execute(message('days',90));
      if(action==='sweep')db.sweep();
    }
    db.close();db=openArchive(file,()=>time);
    db.execute(message('enabled',true));
    assert.deepEqual(rows(db),[]);
    db.execute(message('clear')); // Clearing an already empty page must not reset suppression.
    db.execute(save());
    assert.deepEqual(rows(db),[]);
    const running={...scope,running:true,previousTurnId:'r',latestTurnId:'next'};
    assert.equal(db.execute(message('previous',null,running)),null);
    for(const other of [{...scope,accountId:'b'},{...scope,userId:'v'},{...scope,threadId:'t'}]){
      db.execute(save(other));
      assert.equal(rows(db,other)[0].text,original);
    }
    db.execute(save());
    assert.deepEqual(rows(db),[]);
    db.execute(save(scope,'new prediction for the same turn'));
    assert.equal(rows(db)[0].text,'new prediction for the same turn');
    db.execute(save({...scope,latestTurnId:'next'},original));
    assert.equal(rows(db)[0].text,original);
  }finally{
    db?.close();
    try{unlinkSync(file)}finally{rmdirSync(dir)}
  }
});

test('only the latest deleted row leaves a single digest pair, retired on the next insert',()=>{
  withStore((db,inspect,advance)=>{
    const guards=()=>inspect.prepare('SELECT * FROM replay_guard').all();
    db.execute(message('clear'));
    db.execute(message('enabled',false));
    db.execute(save());
    db.execute(message('clear'));
    assert.deepEqual(guards(),[]);
    db.execute(message('enabled',true));
    db.execute(message('days',1));
    db.execute(save({...scope,latestTurnId:'past'},'old'));
    advance(1);db.execute(save());
    advance(86400000-1);
    assert.equal(db.sweep().changes,1);
    assert.equal(db.sweep().changes,0);
    assert.deepEqual(guards(),[],'a newer row still belongs to this thread');
    db.execute(message('clear'));
    assert.equal(guards().length,1);
    const [marker]=guards();
    assert.equal(Object.keys(marker).length,2);
    for(const digest of Object.values(marker))assert.match(digest,/^[0-9a-f]{64}$/);
    const before=inspect.prepare('PRAGMA data_version').get().data_version;
    db.execute(save());db.execute(save());
    assert.equal(inspect.prepare('PRAGMA data_version').get().data_version,before);
    assert.deepEqual(rows(db),[]);
    db.execute(save({...scope,latestTurnId:'next'}));
    assert.equal(rows(db)[0].text,original);
    assert.deepEqual(guards(),[]);
  });
});

test('removal and replay protection are atomic in both directions',()=>{
  withStore((db,inspect)=>{
    const n=()=>inspect.prepare('SELECT count(*) AS n FROM replay_guard').get().n;
    db.execute(save());
    inspect.exec("CREATE TRIGGER fail_clear BEFORE DELETE ON predictions BEGIN SELECT RAISE(ABORT,'blocked'); END;");
    assert.throws(()=>db.execute(message('clear')),/blocked/);
    assert.equal(rows(db).length,1);assert.equal(n(),0);
    inspect.exec('DROP TRIGGER fail_clear');
    db.execute(message('clear'));
    inspect.exec("CREATE TRIGGER fail_save BEFORE DELETE ON replay_guard BEGIN SELECT RAISE(ABORT,'blocked'); END;");
    assert.throws(()=>db.execute(save(scope,'changed')),/blocked/);
    assert.equal(rows(db).length,0);assert.equal(n(),1);
    inspect.exec('DROP TRIGGER fail_save');
    db.execute(save(scope,'changed'));
    assert.equal(rows(db)[0].text,'changed');assert.equal(n(),0);
  });
});
