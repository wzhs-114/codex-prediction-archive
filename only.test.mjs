import {test} from 'node:test';
import assert from 'node:assert/strict';
import {submitPredictionOnly} from './only.mjs';

// Stop at the local submission boundary. No live account or desktop needed.
function fixture(){
  const calls=[],locks=[];
  const editor={isConnected:true,ownerDocument:{hasFocus:()=>true}};
  const route={kind:'local',placement:'main',conversationId:'A',routeConversationId:'A'};
  const node={token:{id:1},value:route};
  const scope={node,value:route,chain:new Map([[1,node]]),get:()=>false,
    resolve:()=>({set:value=>locks.push(value)})};
  const controller={view:{dom:editor,editable:true},isInputActive:true};
  const controls={handleSubmit(){},composerController:controller,submitBlockReason:'empty-message',
    composerMode:'local',executionTargetHostId:'local',interactionsEnabled:true};
  const target={type:'local',executionOptions:{hostId:'local'},submit(){}};
  const config={scope,target,submitBlockState:{followUp:{type:'local',localConversationId:'A'}},
    settings:{prompt:'unsent draft',fileAttachments:['sample.jpg'],selectedTextAttachments:['local selection']}};
  const root={stateNode:{}};
  root.stateNode.current=root;
  const parent=root.child={return:root,memoizedProps:{onSubmitLocal:target.submit},
    updateQueue:{memoCache:{data:[[config,config]]}}};
  editor.__reactFiber$fixture=parent.child={return:parent,memoizedProps:controls};
  const modules={XXLg:{},YbCW:{a:()=>null},Bzit:{N:()=>null,h:async(s,t,message,options)=>{
    calls.push({message,options});
    return {threadId:'A',turnId:'B'};
  }}};
  const send=(valid=()=>true)=>submitPredictionOnly(key=>modules[key],node,editor,'A','test prediction',valid);
  return {calls,locks,route,controls,controller,config,modules,send};
}

test('standalone action sends one plain prediction with no editable draft state',async()=>{
  const f=fixture();
  assert.deepEqual(await Promise.all([f.send(),f.send()]),['submitted','unsent']);
  assert.equal(f.calls.length,1);
  const [{message,options}]=f.calls;
  assert.equal(message.prompt,'test prediction');
  assert.equal(message.preserveComposerDraft,true);
  for(const key of ['fileAttachments','imageAttachments','selectedTextAttachments',
      'pastedTextAttachments','commentAttachments','addedFiles','uploadedFileAttachments'])
    assert.deepEqual(message[key],[]);
  assert.deepEqual(Object.keys(options),['messagePolicy']);
  assert.deepEqual(f.locks,[true,false]);
});

test('wrong scope, composing, disabled and blocked submissions never reach the target',async()=>{
  for(const block of [
    f=>f.route.routeConversationId='other',
    f=>f.config.submitBlockState.followUp.localConversationId='other',
    f=>f.config.target.executionOptions.hostId='other',
    f=>f.config.scope.chain.clear(),
    f=>f.controller.view.composing=true,
    f=>f.controls.submitDisabled=true,
    f=>f.modules.YbCW.a=()=>'blocked',
    f=>f.modules.Bzit.N=()=>'blocked'
  ]){
    const f=fixture();
    block(f);
    assert.equal(await f.send(),'unsent');
    assert.equal(f.calls.length,0);
    assert.deepEqual(f.locks,[]);
  }
});

test('recheck after locking, unlock on ambiguous delivery and never retry',async()=>{
  const f=fixture();
  assert.equal(await f.send(()=>!f.locks.length),'unsent');
  assert.equal(f.calls.length,0);
  let attempts=0;
  f.modules.Bzit.h=()=>{attempts++;throw Error('Offline')};
  assert.equal(await f.send(),'unknown');
  assert.equal(attempts,1);
  assert.deepEqual(f.locks,[true,false,true,false]);
});
