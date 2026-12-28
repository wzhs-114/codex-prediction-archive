const SCOPE_KEYS = ['accountId', 'userId', 'hostId', 'threadId', 'latestTurnId', 'enabled'];
const TARGET_KEYS = ['hostId', 'threadId', 'latestTurnId'];
const TUPLE_KEYS = ['hostId', 'threadId', 'latestTurnId'];

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Match the standalone archive's identifier limits before reading any cache.
export function validId(value) {
  return typeof value === 'string' && value.length <= 1024 && value.trim().length > 0 &&
    !value.includes('\0') && value.isWellFormed();
}

function hasExactKeys(value, keys) {
  if (!isRecord(value)) return false;
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => hasOwn(value, key));
}

function isSuppressionValue(value) {
  return value == null || typeof value === 'string';
}

function isValidScope(scope) {
  return (
    hasExactKeys(scope, SCOPE_KEYS) &&
    scope.enabled === true &&
    scope.hostId === 'local' &&
    validId(scope.accountId) &&
    validId(scope.userId) &&
    validId(scope.threadId) &&
    validId(scope.latestTurnId)
  );
}

// A running scope is for display only. Never pass it to the cache reader.
export function resolveRunning(input, previous) {
  if (!input || input.busy !== true || input.enabled !== true || input.connected !== true ||
      input.automation !== false || input.hostId !== 'local' ||
      ![input.accountId,input.userId,input.threadId,input.turnId].every(validId)) return null;
  const finished = row => row?.status === 'completed' || row?.status === 'interrupted';
  // Activity can change just before the new row is appended.
  const prior = finished(input) ? input : previous;
  return {
    enabled:true, running:true, accountId:input.accountId, userId:input.userId,
    hostId:input.hostId, threadId:input.threadId, latestTurnId:input.turnId,
    previousTurnId:finished(prior) && !prior.automation && validId(prior.turnId)
      ? prior.turnId : null
  };
}

export function resolveScope(input) {
  return resolveFinished(input,false);
}

// Only keeps an existing same-turn reader during out-of-order notifications.
// It is never a prediction target, even on a matching cache update.
export function resolveWaiting(input, previousId) {
  return resolveFinished(input,true,previousId);
}

function resolveFinished(input, waiting, previousId) {
  try {
    if (!isRecord(input)) return null;

    if (
      input.enabled !== true ||
      input.connected !== true ||
      input.automation !== false ||
      input.busy !== false ||
      (input.status !== 'completed' && input.status !== 'interrupted') ||
      input.hostId !== 'local' ||
      !validId(input.accountId) ||
      !validId(input.userId) ||
      !validId(input.threadId) ||
      !validId(input.turnId) ||
      !isSuppressionValue(input.suppressedTurnId)
    ) {
      return null;
    }

    if (input.target == null) {
      // Reading without a target requires explicit suppression of this turn.
      if (!waiting && (input.target !== null || input.suppressedTurnId !== input.turnId)) return null;
    } else {
      if (
        !hasExactKeys(input.target, TARGET_KEYS) ||
        input.target.hostId !== input.hostId ||
        input.target.threadId !== input.threadId ||
        (input.target.latestTurnId !== input.turnId &&
          !(waiting && validId(previousId) && input.target.latestTurnId === previousId))
      ) {
        return null;
      }
    }

    return {
      accountId: input.accountId,
      userId: input.userId,
      hostId: input.hostId,
      threadId: input.threadId,
      latestTurnId: input.turnId,
      enabled: true,
      ...(waiting ? {waiting:true} : {}),
    };
  } catch {
    return null;
  }
}

export function matchesUpdate(event, scope) {
  try {
    if (!isValidScope(scope) || !isRecord(event)) return false;
    if (event.type !== 'updated') return false;

    if (!isRecord(event.action) || event.action.type !== 'success') return false;
    if (!isRecord(event.query)) return false;

    const queryKey = event.query.queryKey;
    if (!Array.isArray(queryKey) || queryKey.length !== 4 || queryKey[0] !== 'cumberbatch') {
      return false;
    }
    if (queryKey[1] !== scope.accountId || queryKey[2] !== scope.userId) return false;

    const tuple = queryKey[3];
    if (!hasExactKeys(tuple, TUPLE_KEYS)) return false;

    return (
      tuple.hostId === scope.hostId &&
      tuple.threadId === scope.threadId &&
      tuple.latestTurnId === scope.latestTurnId
    );
  } catch {
    return false;
  }
}
