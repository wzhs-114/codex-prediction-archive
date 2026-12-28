import test from "node:test";
import assert from "node:assert/strict";
import { readNative } from "./prediction-plan.mjs";

const target = Object.freeze({ hostId: "local", threadId: "thread", latestTurnId: "turn" });
const principal = Object.freeze({ accountId: "account", userId: "user" });
const scope = Object.freeze({ ...target, ...principal, enabled: true });
const prediction = Object.freeze({ text: "  第一行\n第二行 **原文**  ", sourceTurnId: "turn" });
const cached = value => ({ readCachedUserMessagePrediction: () => value });

test("reads once with the native receiver and two exact arguments, preserving raw text", async () => {
  const calls = [];
  const expected = { ...prediction, responseId: "id" };
  const result = Object.freeze({
    ...expected, generationTrigger: "live", model: "example", hostKind: "local",
    get unrelated() { throw new Error("unexpected metadata read"); }
  });
  const api = {
    async readCachedUserMessagePrediction(...args) {
      calls.push({ receiver: this, args });
      return result;
    }
  };
  assert.deepEqual(await readNative(api, scope), expected);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].receiver, api);
  assert.deepEqual(calls[0].args, [target, principal]);
  assert.deepEqual(await readNative(cached(prediction), scope), prediction);
});

test("invalid or disabled scopes never reach the bridge", async () => {
  let reads = 0;
  const api = { readCachedUserMessagePrediction() { reads++; return prediction; } };
  const invalid = [null, undefined, {}, Object.create(scope), { ...scope, hostId: "remote" },
    { ...scope, running: true }, { ...scope, waiting: true },
    { ...scope, hostId: " local " }, { ...scope, hostId: "LOCAL" }];
  for (const enabled of [false, 1, "true", null, undefined]) invalid.push({ ...scope, enabled });
  for (const key of Object.keys({ ...target, ...principal })) {
    for (const bad of ["", " \t\n", "x\0y", "\uD800", "x".repeat(1025), null, undefined, 1, {}, ["turn"]]) {
      invalid.push({ ...scope, [key]: bad });
    }
  }
  for (const entry of invalid) assert.equal(await readNative(api, entry), null);
  assert.equal(reads, 0);
});

test("rejects other turns, foreign identities, typed previews and malformed data", async () => {
  const bad = [
    null, undefined, false, "suggestion", {}, Object.assign([], prediction),
    Object.create(prediction), { response: prediction }, { suggestion: "x", sourceTurnId: "turn" },
    { text: "x" }, { ...prediction, sourceTurnId: "turn " },
    { ...prediction, text: "\uD800" }, { ...prediction, text: "abc\0def" },
    { ...prediction, get text() { return "x"; } },
    ...["inline-prompt", "receiver-followup", "persistent-preview", "unknown", null, undefined]
      .map(kind => ({ ...prediction, kind })),
    ...[null, false, 42, [], {}, "", " \n"].flatMap(value => [
      { ...prediction, text: value }, { ...prediction, responseId: value },
      { ...prediction, sourceTurnId: value }
    ]),
    ...["accountId", "userId", "hostId", "threadId", "sourceThreadId", "latestTurnId", "hostKind"]
      .map(key => ({ ...prediction, [key]: "other" }))
  ];
  for (const entry of bad) assert.equal(await readNative(cached(entry), scope), null);
});

test("missing, throwing and rejecting APIs fail closed without fallback", async () => {
  let requests = 0;
  for (const api of [
    undefined, null, { requestUserMessagePrediction() { requests++; } },
    { get readCachedUserMessagePrediction() { throw new Error("missing"); } },
    { readCachedUserMessagePrediction() { throw new Error("closed"); } },
    { async readCachedUserMessagePrediction() { throw new Error("disconnected"); } }
  ]) assert.equal(await readNative(api, scope), null);
  assert.equal(requests, 0);
});

test("rejects a late result if any scope field changes during the read", async () => {
  for (const key of [...Object.keys(scope), "running", "waiting"]) {
    const current = { ...scope };
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const result = readNative(cached(pending), current);
    current[key] = key === "enabled" ? false : ["running","waiting"].includes(key) ? true : "other";
    finish(prediction);
    assert.equal(await result, null);
  }
});

test("a suppressed target without prefetch stays empty even on repeated reads", async () => {
  let requests = 0;
  const api = {
    ...cached(null),
    requestUserMessagePrediction() { requests++; return prediction; }
  };
  assert.equal(await readNative(api, scope), null);
  assert.equal(await readNative(api, scope), null);
  assert.equal(requests, 0);
});

test("synthetic completed cache is independent of visibility and suppression in A and B", async () => {
  for (const scenario of ["empty", "A", "B"]) {
    let data = null;
    let displayAllowed = scenario !== "A";
    let suppressed = false;
    const visible = () => !!data && displayAllowed && !suppressed;
    const calls = [];
    const api = new Proxy({
      readCachedUserMessagePrediction(t, p) {
        if (p.accountId !== principal.accountId || p.userId !== principal.userId ||
            t.hostId !== target.hostId || t.threadId !== target.threadId ||
            t.latestTurnId !== target.latestTurnId) return null;
        return data;
      }
    }, {
      get(object, key) {
        calls.push(key);
        return object[key];
      }
    });
    const read = (changes = {}) => readNative(api, { ...scope, ...changes });
    assert.equal(await read(), null);
    data = { ...prediction, generationTrigger: "live" };
    assert.equal(visible(), scenario !== "A");
    assert.deepEqual(await read(), prediction);
    if (scenario === "B") {
      displayAllowed = false;
      assert.equal(visible(), false);
      assert.deepEqual(await read(), prediction);
      suppressed = true;
      displayAllowed = true;
      assert.equal(visible(), false);
      assert.deepEqual(await read(), prediction);
    }
    for (const key of ["accountId", "userId", "threadId", "latestTurnId"]) {
      assert.equal(await read({ [key]: "different" }), null);
    }
    assert.equal(await read({ enabled: false }), null);
    data = null;
    assert.equal(await read(), null);
    assert.deepEqual(calls, Array(scenario === "B" ? 9 : 7).fill("readCachedUserMessagePrediction"));
  }
});
