import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveScope, resolveRunning, resolveWaiting, matchesUpdate } from './prediction-scope.mjs';

function baseInput() {
  return {
    enabled: true,
    accountId: 'acct-1',
    userId: 'user-1',
    hostId: 'local',
    threadId: 'thread-A',
    turnId: 'turn-1',
    status: 'completed',
    connected: true,
    automation: false,
    busy: false,
    target: { hostId: 'local', threadId: 'thread-A', latestTurnId: 'turn-1' },
    suppressedTurnId: null,
  };
}

function expectedScope() {
  return {
    accountId: 'acct-1',
    userId: 'user-1',
    hostId: 'local',
    threadId: 'thread-A',
    latestTurnId: 'turn-1',
    enabled: true,
  };
}

function eventFor(scope) {
  return {
    type: 'updated',
    action: { type: 'success' },
    query: {
      queryKey: [
        'cumberbatch',
        scope.accountId,
        scope.userId,
        {
          hostId: scope.hostId,
          threadId: scope.threadId,
          latestTurnId: scope.latestTurnId,
        },
      ],
    },
  };
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

test('resolveScope returns exactly the enabled scope for a matching completed turn', () => {
  const input = deepFreeze(baseInput());
  const scope = resolveScope(input);

  assert.deepEqual(scope, expectedScope());
  assert.deepEqual(Object.keys(scope).sort(), [
    'accountId',
    'enabled',
    'hostId',
    'latestTurnId',
    'threadId',
    'userId',
  ]);
});

test('resolveScope accepts interrupted turns and ignores unrelated input metadata', () => {
  const input = baseInput();
  input.status = 'interrupted';
  input.suppressedTurnId = 'turn-1';
  input.metadata = { requestId: 'req-1' };

  assert.deepEqual(resolveScope(input), expectedScope());
});

test('resolveScope allows a null target only when that exact turn is suppressed', () => {
  const suppressed = baseInput();
  suppressed.target = null;
  suppressed.suppressedTurnId = suppressed.turnId;
  assert.deepEqual(resolveScope(suppressed), expectedScope());

  for (const suppressedTurnId of [null, undefined, '', 'other-turn', 'turn-10']) {
    const input = baseInput();
    input.target = null;
    input.suppressedTurnId = suppressedTurnId;
    assert.equal(resolveScope(input), null, `suppressedTurnId=${String(suppressedTurnId)}`);
  }
});

test('resolveScope rejects target mismatches even when the current turn is suppressed', () => {
  const mismatches = [
    { hostId: 'remote', threadId: 'thread-A', latestTurnId: 'turn-1' },
    { hostId: 'local', threadId: 'thread-B', latestTurnId: 'turn-1' },
    { hostId: 'local', threadId: 'thread-A', latestTurnId: 'turn-0' },
    { hostId: 'local', threadId: 'thread-A' },
    { hostId: 'local', threadId: 'thread-A', latestTurnId: 'turn-1', extra: true },
    undefined,
  ];

  for (const target of mismatches) {
    const input = baseInput();
    input.target = target;
    input.suppressedTurnId = input.turnId;
    assert.equal(resolveScope(input), null);
  }
});

test('resolveScope gates invalid flags, status, host, IDs, and malformed inputs', () => {
  const rejected = [
    { enabled: false },
    { connected: false },
    { automation: true },
    { busy: true },
    { status: 'running' },
    { status: undefined },
    { hostId: 'remote' },
    { accountId: '' },
    { userId: '   ' },
    { threadId: 42 },
    { turnId: null },
    { suppressedTurnId: 7 },
    { suppressedTurnId: {} },
  ];

  for (const change of rejected) {
    assert.equal(resolveScope({ ...baseInput(), ...change }), null, JSON.stringify(change));
  }

  for (const malformed of [null, undefined, true, 'scope', 12, []]) {
    assert.equal(resolveScope(malformed), null);
  }
});

test('idle, waiting and running identities all meet archive ID requirements', () => {
  for (const field of ['accountId','userId','threadId','turnId']) {
    for (const bad of ['user\0id','\uDFFF','x'.repeat(1025)]) {
      const input = {...baseInput(),[field]:bad};
      if (field === 'threadId') input.target.threadId = bad;
      if (field === 'turnId') input.target.latestTurnId = bad;
      assert.equal(resolveScope(input), null);
      assert.equal(resolveWaiting(input), null);
      assert.equal(resolveRunning({...input,busy:true}), null);
    }
  }
});

test('matchesUpdate accepts the exact matching update and ignores extra metadata', () => {
  const scope = resolveScope(baseInput());
  const event = eventFor(scope);
  event.metadata = { delivery: 3 };
  event.action.metadata = 'ignored';
  event.query.metadata = { source: 'socket' };

  const eventSnapshot = JSON.parse(JSON.stringify(event));
  const scopeSnapshot = { ...scope };

  assert.equal(matchesUpdate(deepFreeze(event), deepFreeze(scope)), true);
  assert.deepEqual(event, eventSnapshot);
  assert.deepEqual(scope, scopeSnapshot);
});

test('matchesUpdate rejects stale cross-thread and cross-account updates', () => {
  const scope = resolveScope(baseInput());
  const mutations = [
    (event) => { event.query.queryKey[3].threadId = 'thread-B'; },
    (event) => { event.query.queryKey[3].latestTurnId = 'turn-0'; },
    (event) => { event.query.queryKey[3].hostId = 'remote'; },
    (event) => { event.query.queryKey[1] = 'acct-2'; },
    (event) => { event.query.queryKey[2] = 'user-2'; },
    (event) => { event.query.queryKey[0] = 'other-cache'; },
  ];

  for (const mutate of mutations) {
    const event = eventFor(scope);
    mutate(event);
    assert.equal(matchesUpdate(event, scope), false, mutate.toString());
  }
});

test('matchesUpdate enforces strict tuple keys, query key arity, and event envelope', () => {
  const scope = resolveScope(baseInput());

  const withTuple = (tuple) => {
    const event = eventFor(scope);
    event.query.queryKey[3] = tuple;
    return event;
  };

  assert.equal(matchesUpdate(withTuple({ hostId: 'local', threadId: 'thread-A', latestTurnId: 'turn-1', extra: true }), scope), false);
  assert.equal(matchesUpdate(withTuple({ hostId: 'local', threadId: 'thread-A' }), scope), false);
  assert.equal(matchesUpdate(withTuple(['local', 'thread-A', 'turn-1']), scope), false);

  const shortKey = eventFor(scope);
  shortKey.query.queryKey.pop();
  assert.equal(matchesUpdate(shortKey, scope), false);

  const longKey = eventFor(scope);
  longKey.query.queryKey.push('extra');
  assert.equal(matchesUpdate(longKey, scope), false);

  const wrongType = eventFor(scope);
  wrongType.type = 'created';
  assert.equal(matchesUpdate(wrongType, scope), false);

  const failedAction = eventFor(scope);
  failedAction.action.type = 'error';
  assert.equal(matchesUpdate(failedAction, scope), false);

  const missingQueryKey = eventFor(scope);
  delete missingQueryKey.query.queryKey;
  assert.equal(matchesUpdate(missingQueryKey, scope), false);
});

test('matchesUpdate rejects disabled or malformed scopes and never throws on malformed input', () => {
  const scope = resolveScope(baseInput());
  const event = eventFor(scope);

  assert.equal(matchesUpdate(event, { ...scope, enabled: false }), false);
  assert.equal(matchesUpdate(event, { ...scope, threadId: ' ' }), false);
  assert.equal(matchesUpdate(event, { ...scope, extra: true }), false);
  assert.equal(matchesUpdate(event, null), false);
  assert.equal(matchesUpdate(null, scope), false);
  assert.equal(matchesUpdate({ ...event, action: null }, scope), false);

  const hostileInput = Object.defineProperty({}, 'enabled', {
    enumerable: true,
    get() { throw new Error('boom'); },
  });
  assert.equal(resolveScope(hostileInput), null);

  const hostileEvent = Object.defineProperty({}, 'type', {
    enumerable: true,
    get() { throw new Error('boom'); },
  });
  assert.equal(matchesUpdate(hostileEvent, scope), false);
});
