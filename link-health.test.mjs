import test from 'node:test';
import assert from 'node:assert/strict';
import {createChannel} from './channel.mjs';
import {serve} from './companion.mjs';
import {readerLease} from './bootstrap.mjs';

test('a second reader observes the next heartbeat or normal exit without evicting the first',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let expired=0;
  const lease=readerLease(()=>expired++);
  lease.renew();
  const alive=lease.check();
  assert.equal(lease.check(),alive);
  t.mock.timers.tick(14999);
  lease.renew();
  const closing=lease.check();
  lease.close();
  t.mock.timers.tick(15001);
  assert.equal(expired,0);
  return Promise.all([alive,closing]).then(x=>assert.deepEqual(x,['already-active','already-active']));
});

test('only a lost heartbeat permits a fresh, identity-checked attempt',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let expired=0;
  const lease=readerLease(()=>expired++);
  lease.renew();
  const pending=lease.check();
  t.mock.timers.tick(15000);
  assert.equal(expired,1);
  assert.equal(await pending,'expired');
});

test('stopping before a socket opens sends no mount and opens no history',async()=>{
  const controller=new AbortController();
  let sends=0,closed=0;
  const socket={readyState:0,close(){closed++},send(){sends++;this.onclose()}};
  const run=serve(socket,'offline',()=>assert.fail(),controller.signal);
  controller.abort();
  socket.readyState=1;
  socket.onopen?.();
  await run;
  assert.equal(sends,0);
  assert.equal(closed,1);
});

test('an idle reader wakes for a save before navigation, rechecks scope and closes immediately',async()=>{
  const channel=createChannel();
  let active=true;
  const requests=channel.poll([],true);
  const job=channel.request({threadId:'one'},()=>active,'save','first');
  assert.deepEqual(await requests,[{scope:{threadId:'one'},action:'save',value:'first'}]);
  active=false;
  const next=channel.poll([{ok:true}],true);
  await assert.rejects(job);
  channel.close();
  assert.equal(await next,null);
});

test('idle polls stay bounded and synchronous callers retain the original interface',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const channel=createChannel();
  assert.deepEqual(channel.poll([]),[]);
  const jobs=channel.poll([],true);
  assert.equal(typeof jobs.then,'function');
  t.mock.timers.tick(300);
  assert.deepEqual(await jobs,[]);
  channel.close();
});
