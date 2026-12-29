import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {startupControl} from './companion.mjs';

const setup=path.resolve('fixture','Codex Predictions Setup.exe');
function fixture(changes={},exit=0){
  const calls=[];
  const state={available:true,installed:true,startup:false,tray:false,...changes};
  function spawn(target,args,options){
    assert.equal(target,setup);
    assert.equal(options.windowsHide,true);
    assert.equal(args[0],'--startup');
    calls.push(args[1]);
    if(args[1]==='status')return {status:0,stdout:JSON.stringify(state)};
    if(!exit)state[args[1].startsWith('tray-')?'tray':'startup']=args[1].endsWith('-on');
    return {status:exit};
  }
  return {calls,run:(op,v)=>startupControl(op,v,setup,spawn)};
}

test('panel maps two boolean switches to separate Setup commands and confirms state',()=>{
  const {run,calls}=fixture();
  assert.equal(run('tray',true).tray,true);
  assert.equal(run('startup',true).tray,true);
  assert.equal(run('tray',false).startup,true);
  assert.equal(run('startup',false).startup,false);
  assert.deepEqual(calls,['tray-on','status','codex-on','status','tray-off','status','codex-off','status']);
});
test('no arbitrary commands, truthy strings or missing setting values reach Setup',()=>{
  const {run,calls}=fixture();
  for(const [action,value] of [['tray','false'],['startup',null],['tray'],['cmd',true]]){
    assert.equal(run(action,value).issue,'startupFailure');
  }
  assert.deepEqual(calls,[]);
});
test('startup status distinguishes fresh install, mixed build, recovery, conflict and Windows approval',()=>{
  for(const [flags,issue] of [[{installed:false},'startupUnavailable'],[{},'startupUpgrade'],[{pending:true},'startupRecovery']]){
    assert.equal(fixture({available:false,...flags}).run('settings').issue,issue);
  }
  assert.equal(fixture({},3).run('startup',true).issue,'startupConflict');
  const state=fixture({tray:true,trayDisabled:true,official:true,startup:false,ownDisabled:true}).run('settings');
  assert.ok(state.trayDisabled && state.conflict && !state.startupDisabled);
});
test('no Setup or untrusted startup results never become a confirmed off switch',()=>{
  assert.equal(startupControl('tray',true,'').issue,'startupUnavailable');
  for(const result of [{status:0,stdout:'{}'},{status:0,stdout:'error'},{status:null},{status:4}]){
    const status=startupControl('settings',null,setup,()=>result);
    assert.equal(status.available,false);
    assert.equal(status.tray,undefined);
  }
});

test('a blocked or incomplete sign-in entry does not hide the other switch',()=>{
  for(const key of ['startup','tray']){
    for(const flag of ['Blocked','Repair']){
      const other=key==='tray'?'startup':'tray';
      const f=fixture({[key+flag]:true,[other]:true},5);
      const state=f.run(key,true);
      assert.equal(state[key+flag],true);
      assert.equal(state[other],true);
      assert.equal(state.available,true);
      assert.equal(state.issue,key+flag);
      assert.equal(f.calls.at(-1),'status');
    }
  }
});
