import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,existsSync,rmdirSync,unlinkSync} from 'node:fs';
import path from 'node:path';
import {waitForDesktop,startArchive} from './attach.mjs';

const port=55123, browserId='ad8dbdaa-e058-4f27-b645-c507ab7b69f0';
const root='ws://127.0.0.1:'+port+'/devtools/';
const browser={webSocketDebuggerUrl:root+'browser/'+browserId};
const id='a'.repeat(32);
const page={type:'page',id,url:'app://-/index.html?initialRoute=local',webSocketDebuggerUrl:root+'page/'+id};
const signal=()=>AbortSignal.timeout(5000);

test('launcher waits for the desktop and rechecks the same browser after target selection',async()=>{
  const calls=[];
  let first=true;
  const found=await waitForDesktop(port,browserId,async k=>{
    calls.push(k);
    if(k==='version')return browser;
    if(first){first=false;return [{type:'page',url:'about:blank'}]}
    return [page];
  },signal());
  assert.equal(found,page.webSocketDebuggerUrl);
  assert.deepEqual(calls,['version','list','version','list','version']);
});

test('reject an exchanged browser, duplicate pages, cross-port or non-loopback endpoints',async()=>{
  const bad={webSocketDebuggerUrl:browser.webSocketDebuggerUrl+'1'};
  for(const steps of [[bad],[browser,[page],bad],[browser,[page,page]],
    [browser,[{...page,webSocketDebuggerUrl:root.replace('127.0.0.1','localhost')+'page/'+id}]],
    [browser,[{...page,webSocketDebuggerUrl:root.replace('55123','55124')+'page/'+id}]]]){
    await assert.rejects(waitForDesktop(port,browserId,async()=>steps.shift(),signal()));
  }
  await assert.rejects(waitForDesktop(80,browserId,()=>assert.fail(),signal()),/Invalid/);
  await assert.rejects(waitForDesktop(port,'x',()=>assert.fail(),signal()),/Invalid/);
  await assert.rejects(waitForDesktop(port,browserId,()=>assert.fail(),AbortSignal.abort()),{name:'AbortError'});
});

test('an existing reader is not a loading page and never starts another retry loop',async()=>{
  let attempts=0;
  await assert.rejects(startArchive({port,browserId,storage:'unused',script:'fixture',signal:signal(),
    read:async k=>k==='version'?browser:[page],ready(){assert.fail()},
    createSocket(){
      assert.equal(++attempts,1,'second attachment to an already active page');
      return {readyState:1,close(){},send(encoded){
        const {id}=JSON.parse(encoded);
        const result={type:'string',value:'already-active'};
        this.onmessage({data:JSON.stringify({id,result:{result}})});
      }};
    }}),/Already active/);
});

test('stop during the last identity check prevents opening the socket',async()=>{
  const stop=new AbortController();
  let checks=0;
  await assert.rejects(startArchive({port,browserId,storage:'unused',script:'fixture',signal:stop.signal,
    read:async key=>{
      if(key==='list')return [page];
      if(++checks===2)stop.abort();
      return browser;
    },ready:()=>assert.fail('ready after stop'),createSocket:()=>assert.fail('socket after stop')
  }),{name:'AbortError'});
  assert.equal(checks,2);
});

test('early page is retried, one ready acknowledgment follows successful attachment only',async()=>{
  const storage=mkdtempSync('./cpa-test-'), db=path.join(storage,'prediction-archive.sqlite');
  let attempts=0,ready=0,closed=0;
  try {
    await startArchive({port,browserId,storage,script:'fixture',signal:signal(),
      read:async k=>k==='version'?browser:[page],
      ready(){assert.equal(attempts,2);assert.ok(existsSync(db));ready++},
      createSocket(url){
        assert.equal(url,page.webSocketDebuggerUrl);
        assert.equal(existsSync(db),false);
        attempts++;
        return {readyState:1,close(){closed++},send(encoded){
          const {id,method}=JSON.parse(encoded);
          const result=method==='Runtime.evaluate'
            ? attempts===1?{type:'string',value:'unsupported'}:{type:'function',objectId:'fixture'}
            : {type:'object',value:null};
          this.onmessage({data:JSON.stringify({id,result:{result}})});
        }};
      }});
    assert.equal(closed,2);assert.equal(ready,1);
  } finally {
    if(existsSync(db))unlinkSync(db);
    rmdirSync(storage);
  }
});
