import test from 'node:test';
import assert from 'node:assert/strict';

import { createSession } from './prediction-session.mjs';

const scopeA = Object.freeze({
  accountId: 'acct-1',
  userId: 'user-1',
  hostId: 'local',
  threadId: 'thread-1',
  latestTurnId: 'turn-1',
  enabled: true,
});

const scopeB = Object.freeze({
  ...scopeA,
  threadId: 'thread-2',
  latestTurnId: 'turn-2',
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, timeoutMs = 500) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('timed out waiting for condition');
    }
    await sleep(5);
  }
}

test('select auto-reads a new valid scope and returns a sanitized snapshot', async () => {
  const reads = [];
  const changes = [];
  const session = createSession({
    read: async (scope) => {
      reads.push(scope);
      return {
        text: 'hello world',
        sourceTurnId: 'turn-1',
        responseId: 'resp-1',
        extra: 'must not leak',
      };
    },
    change: (value) => changes.push(value),
  });

  const selected = await session.select(scopeA);
  assert.equal(reads.length, 1);
  assert.deepEqual(reads[0], { ...scopeA });
  assert.deepEqual(selected, {
    text: 'hello world',
    sourceTurnId: 'turn-1',
    responseId: 'resp-1',
  });
  assert.deepEqual(changes, [selected]);
  assert.notEqual(session.get(), selected);

  const snapshot = session.get();
  snapshot.text = 'mutated';
  snapshot.responseId = 'changed';
  snapshot.injected = true;
  assert.deepEqual(session.get(), {
    text: 'hello world',
    sourceTurnId: 'turn-1',
    responseId: 'resp-1',
  });

  changes[0].text = 'mutated observer copy';
  assert.equal(session.get().text, 'hello world');
});

test('same scope is idempotent while invalid scopes clear without reading', async () => {
  let reads = 0;
  const changes = [];
  const session = createSession({
    read: async () => {
      reads += 1;
      return { text: 'prediction', sourceTurnId: 'turn-1' };
    },
    change: (value) => changes.push(value),
  });

  await session.select(scopeA);
  await session.select({ ...scopeA });
  assert.equal(reads, 1);

  const invalidScopes = [
    null,
    { ...scopeA, accountId: '   ' },
    { ...scopeA, userId: '' },
    { ...scopeA, threadId: '\t' },
    { ...scopeA, latestTurnId: '  ' },
    { ...scopeA, hostId: 'remote' },
    { ...scopeA, enabled: false },
    { ...scopeA, running: true },
    { ...scopeA, waiting: true },
    { ...scopeA, userId: 'user\0a' },
    { ...scopeA, accountId: 'x'.repeat(1025) },
  ];
  for (const invalid of invalidScopes) {
    const result = await session.select(invalid);
    assert.equal(result, null);
    assert.equal(session.get(), null);
  }

  assert.equal(reads, 1);
  assert.deepEqual(changes, [
    { text: 'prediction', sourceTurnId: 'turn-1' },
    null,
  ]);
  assert.deepEqual(Object.keys(changes[0]).sort(), ['sourceTurnId', 'text']);
});

test('rejects typed drafts, blank fields, wrong turns, and invalid containers', async () => {
  const badResults = [
    null,
    'text',
    [],
    { kind: 'draft', text: 'x', sourceTurnId: 'turn-1' },
    { text: '   ', sourceTurnId: 'turn-1' },
    { text: 'x', sourceTurnId: 'turn-2' },
    { text: 'x', sourceTurnId: '' },
    { text: 'x' },
    { text: 'invalid\0text', sourceTurnId: 'turn-1' },
    { text: '\uD800', sourceTurnId: 'turn-1' },
    { text: 'x', sourceTurnId: 'turn-1', accountId: 'other' },
    { text: 'x', sourceTurnId: 'turn-1', userId: 'other' },
    { text: 'x', sourceTurnId: 'turn-1', sourceThreadId: 'other' },
    { get text(){return 'x'}, sourceTurnId: 'turn-1' },
  ];
  let reads = 0;
  const session = createSession({
    read: async () => badResults[reads++],
    delays: [],
  });

  await session.select(scopeA);
  assert.equal(session.get(), null);
  assert.equal(reads, 1);

  for (let i = 0; i < badResults.length; i += 1) {
    await session.refresh();
    assert.equal(session.get(), null);
  }
  assert.equal(reads, 1 + badResults.length);
});

test('first valid result for a turn is retained despite nulls, errors, and later results', async () => {
  const outcomes = [
    { text: 'original', sourceTurnId: 'turn-1', responseId: 'r1' },
    null,
    new Error('read failed'),
    { text: 'replacement', sourceTurnId: 'turn-1', responseId: 'r2' },
  ];
  let index = 0;
  const changes = [];
  const session = createSession({
    read: async () => {
      index += 1;
      const outcome = outcomes[index - 1];
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
    change: (value) => changes.push(value),
  });

  await session.select(scopeA);
  assert.equal(session.get().text, 'original');

  for (let i = 1; i < outcomes.length; i += 1) {
    const result = await session.refresh();
    assert.deepEqual(result, {
      text: 'original',
      sourceTurnId: 'turn-1',
      responseId: 'r1',
    });
    assert.equal(session.get().text, 'original');
  }

  assert.deepEqual(changes, [
    { text: 'original', sourceTurnId: 'turn-1', responseId: 'r1' },
  ]);
});

test('stale promises from an earlier scope or ABA activation cannot overwrite current state', async () => {
  const pending = [];
  const session = createSession({
    read: (scope) => {
      const gate = deferred();
      pending.push({ scope, gate });
      return gate.promise;
    },
    delays: [],
  });

  const firstA = session.select(scopeA);
  const firstGate = pending[0].gate;
  const b = session.select(scopeB);
  const bGate = pending[1].gate;
  const secondA = session.select(scopeA);
  const secondGate = pending[2].gate;
  assert.equal(pending.length, 3);

  firstGate.resolve({ text: 'old A', sourceTurnId: 'turn-1' });
  bGate.resolve({ text: 'old B', sourceTurnId: 'turn-2' });
  await Promise.all([firstA, b]);
  assert.equal(session.get(), null);

  secondGate.resolve({ text: 'new A', sourceTurnId: 'turn-1' });
  await secondA;
  await sleep(0);
  assert.deepEqual(session.get(), { text: 'new A', sourceTurnId: 'turn-1' });
});

test('stale select and refresh callers cannot receive a newer activation snapshot', async () => {
  for (const key of ['accountId','userId','threadId','latestTurnId','ABA']) {
    const gate = deferred();
    const next = key === 'ABA' ? scopeA : {...scopeA,[key]:'next'};
    let reads = 0;
    const changes = [];
    const session = createSession({
      read: s => ++reads <= 2 ? gate.promise : {text:'current', sourceTurnId:s.latestTurnId},
      change: value => changes.push(value),
    });
    const first = session.select(scopeA);
    const extra = session.refresh();
    if (key === 'ABA') await session.select(null);
    const fresh = await session.select(next);
    assert.equal(fresh.text, 'current');
    gate.resolve({text:'old',sourceTurnId:scopeA.latestTurnId});
    assert.deepEqual(await Promise.all([first,extra]), [null,null], key);
    assert.deepEqual(session.get(), fresh);
    assert.deepEqual(changes, [fresh]);
    session.dispose();
  }
});

test('refresh performs one additional awaitable read only while active', async () => {
  let reads = 0;
  let gate = null;
  const session = createSession({
    read: () => {
      reads += 1;
      if (gate === null) {
        return null;
      }
      return gate.promise;
    },
  });

  assert.deepEqual(await session.refresh(), null);
  assert.equal(reads, 0);

  await session.select(scopeA);
  assert.equal(reads, 1);
  assert.equal(session.get(), null);

  gate = deferred();
  const refreshed = session.refresh();
  assert.equal(reads, 2);
  gate.resolve({ text: 'refreshed', sourceTurnId: 'turn-1' });
  assert.deepEqual(await refreshed, {
    text: 'refreshed',
    sourceTurnId: 'turn-1',
  });
  assert.deepEqual(session.get(), {
    text: 'refreshed',
    sourceTurnId: 'turn-1',
  });
});

test('dispose clears state, notifies once, and blocks future reads', async () => {
  let pending = null;
  let reads = 0;
  const changes = [];
  const session = createSession({
    read: () => {
      reads += 1;
      if (pending === null) {
        return { text: 'live', sourceTurnId: 'turn-1' };
      }
      return pending.promise;
    },
    change: (value) => changes.push(value),
  });

  await session.select(scopeA);
  pending = deferred();
  const refreshed = session.refresh();
  session.dispose();
  session.dispose();

  assert.equal(session.get(), null);
  assert.deepEqual(await session.select(scopeA), null);
  assert.deepEqual(await session.refresh(), null);
  pending.resolve({ text: 'late', sourceTurnId: 'turn-1' });
  assert.deepEqual(await refreshed, null);
  await sleep(0);

  assert.equal(session.get(), null);
  assert.equal(reads, 2);
  assert.deepEqual(changes, [
    { text: 'live', sourceTurnId: 'turn-1' },
    null,
  ]);
});

test('retry delays are bounded and empty delays disable timers', async () => {
  let reads = 0;
  const noRetry = createSession({
    read: async () => {
      reads += 1;
      return null;
    },
    delays: [],
  });
  await noRetry.select(scopeA);
  await sleep(20);
  assert.equal(reads, 1);
  noRetry.dispose();

  let attempts = 0;
  const changes = [];
  const retrying = createSession({
    read: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary failure');
      if (attempts === 2) return null;
      return { text: 'recovered', sourceTurnId: 'turn-1' };
    },
    change: (value) => changes.push(value),
    delays: [0, 0, 20],
  });

  await retrying.select(scopeA);
  assert.equal(attempts, 1);
  await waitFor(() => retrying.get() !== null);
  assert.equal(attempts, 3);
  await sleep(30);
  assert.equal(attempts, 3);
  assert.deepEqual(retrying.get(), { text: 'recovered', sourceTurnId: 'turn-1' });
  assert.deepEqual(changes, [{ text: 'recovered', sourceTurnId: 'turn-1' }]);
  retrying.dispose();
});

test('watching backs off, repeats only the last interval and stops on the first hit', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const tick = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate); };
  let reads = 0, available = false;
  const session = createSession({
    delays: [1], watchDelays: [2, 5, 10],
    read() {
      reads++;
      return available ? {text: 'late', sourceTurnId: 'turn-1'} : null;
    },
  });
  await session.select(scopeA);
  await session.setWatching(true);
  await session.setWatching(true);
  assert.equal(reads, 2);
  for (const ms of [2, 5, 10, 10, 10]) {
    const before = reads;
    await tick(ms - 1);
    assert.equal(reads, before);
    await tick(1);
    assert.equal(reads, before + 1);
  }
  available = true;
  await tick(10);
  assert.equal(session.get().text, 'late');
  await tick(60000);
  assert.equal(reads, 8);
  session.dispose();
});

test('opening during an active read never duplicates it and closing cancels further retries', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const gate = deferred();
  let reads = 0;
  const session = createSession({
    delays: [1, 2], watchDelays: [3],
    read: () => ++reads === 1 ? gate.promise : null,
  });
  const first = session.select(scopeA);
  session.setWatching(true);
  t.mock.timers.tick(50000);
  assert.equal(reads, 1);
  session.setWatching(false);
  gate.resolve(null);
  await first;
  t.mock.timers.tick(50000);
  assert.equal(reads, 1);
  await session.setWatching(true);
  assert.equal(reads, 2);
  session.setWatching(false);
  t.mock.timers.tick(50000);
  assert.equal(reads, 2);
  await session.setWatching(true);
  session.dispose();
  t.mock.timers.tick(50000);
  assert.equal(reads, 3);
});
