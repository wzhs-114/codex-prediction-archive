import test from 'node:test';
import assert from 'node:assert/strict';
import {arrivalTracker} from './arrival.mjs';

const first={accountId:'a',userId:'u',hostId:'local',threadId:'thread',latestTurnId:'a'};
const next={...first,latestTurnId:'b'};
test('idle cache, reattach and repeat notifications do not reopen the reader',()=>{
  const tracker=arrivalTracker();
  tracker.observe(first);
  assert.equal(tracker.accept(first),false);
  tracker.empty(first);
  assert.equal(tracker.accept(first),false);
  tracker.observe(null);
  tracker.observe(first);
  assert.equal(tracker.accept(first),false);
});
test('an observed empty slot can deliver once, including after a wait',()=>{
  const tracker=arrivalTracker();
  tracker.observe(first);
  tracker.empty(first);
  tracker.observe({...first,waiting:true});
  tracker.observe(first);
  assert.equal(tracker.accept(first),true);
  tracker.observe(first);
  assert.equal(tracker.accept(first),false);
});
test('first cache hit after a running turn counts as arrival even when the target is late',()=>{
  for(const intermediate of [true,false]){
    const tracker=arrivalTracker();
    tracker.observe({...first,running:true,previousTurnId:'a'});
    if(intermediate)tracker.observe({...next,running:true,previousTurnId:'a'});
    tracker.observe({...next,waiting:true});
    tracker.observe(next);
    assert.equal(tracker.accept(next),true);
    assert.equal(tracker.accept(next),false);
  }
});
test('a stale account, thread, prior turn or explicit boundary cannot trigger auto-open',()=>{
  for(const key of ['accountId','userId','threadId','hostId']){
    const tracker=arrivalTracker();
    tracker.observe({...first,running:true});
    const other={...first,[key]:'other'};
    tracker.observe(other);
    assert.equal(tracker.accept(other),false);
    tracker.observe({...next,running:true});
    tracker.observe(next,true);
    assert.equal(tracker.accept(next),false);
    tracker.observe({...first,running:true,previousTurnId:'a'});
    tracker.observe(first);
    assert.equal(tracker.accept(first),false);
  }
});
