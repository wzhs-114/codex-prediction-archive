import { validId } from "./prediction-scope.mjs";

function nonblank(value) {
  return typeof value === "string" && value.trim().length > 0 &&
    !value.includes("\0") && value.isWellFormed();
}

function record(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Only accept data properties from the bridge, never inherited values or accessors.
function field(object, key) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (!descriptor && !(key in object)) return undefined;
  if (!descriptor || !Object.hasOwn(descriptor, "value")) throw new TypeError();
  return descriptor.value;
}

// Both the native bridge and the session must reject display-only states.
// Dropping the running/waiting flags before checking them grants an idle read.
export function readableScope(scope) {
  try {
    if (!record(scope) || field(scope, "enabled") !== true ||
        field(scope, "running") || field(scope, "waiting")) return null;
    const hostId = field(scope, "hostId");
    const threadId = field(scope, "threadId");
    const latestTurnId = field(scope, "latestTurnId");
    const accountId = field(scope, "accountId");
    const userId = field(scope, "userId");
    if (hostId !== "local" || ![threadId, latestTurnId, accountId, userId].every(validId)) {
      return null;
    }
    return Object.freeze({ accountId, userId, hostId, threadId, latestTurnId, enabled:true });
  } catch {
    return null;
  }
}

export function sanitizePrediction(value, scope, requireProducer = false) {
  try {
    const { accountId, userId, hostId, threadId, latestTurnId } = scope;
    if (!record(value) || "kind" in value) return null;
    const text = field(value, "text");
    const sourceTurnId = field(value, "sourceTurnId");
    const responseId = field(value, "responseId");
    if (!nonblank(text) || sourceTurnId !== latestTurnId) return null;
    if (responseId !== undefined && !nonblank(responseId)) return null;

    // Only renderer keys already bind both principals. The host lookup's
    // caller credentials alone cannot identify the producer of a cached row.
    if (requireProducer && (field(value, "accountId") !== accountId ||
        field(value, "userId") !== userId)) return null;
    const identity = { accountId, userId, hostId, threadId, latestTurnId };
    for (const [key, expected] of Object.entries({ ...identity, sourceThreadId: threadId, hostKind: hostId })) {
      if (key in value && field(value, key) !== expected) return null;
    }
    return responseId === undefined ? { text, sourceTurnId } : { text, sourceTurnId, responseId };
  } catch {
    return null;
  }
}

export async function readNative(api, scope, { requireProducer = false } = {}) {
  const initial = readableScope(scope);
  if (!initial) return null;
  const { accountId, userId, hostId, threadId, latestTurnId } = initial;
  try {
    const value = await api.readCachedUserMessagePrediction(
      { hostId, threadId, latestTurnId },
      { accountId, userId }
    );
    const clean = sanitizePrediction(value, initial, requireProducer);
    if (!clean) return null;
    const current = readableScope(scope);
    return current && Object.keys(initial).every(key => initial[key] === current[key]) ? clean : null;
  } catch {
    return null;
  }
}
