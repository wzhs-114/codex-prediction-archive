const FAILED = Symbol('failed read');

const SCOPE_FIELDS = ['accountId', 'userId', 'hostId', 'threadId', 'latestTurnId'];

function nonblankString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeScope(scope) {
  if (scope === null || typeof scope !== 'object' || Array.isArray(scope)) {
    return null;
  }

  let accountId;
  let userId;
  let hostId;
  let threadId;
  let latestTurnId;
  let enabled;

  try {
    accountId = scope.accountId;
    userId = scope.userId;
    hostId = scope.hostId;
    threadId = scope.threadId;
    latestTurnId = scope.latestTurnId;
    enabled = scope.enabled;
  } catch {
    return null;
  }

  if (enabled !== true || hostId !== 'local') return null;
  if (
    !nonblankString(accountId) ||
    !nonblankString(userId) ||
    !nonblankString(threadId) ||
    !nonblankString(latestTurnId)
  ) {
    return null;
  }

  return Object.freeze({
    accountId,
    userId,
    hostId,
    threadId,
    latestTurnId,
    enabled: true,
  });
}

function cloneScope(scope) {
  return {
    accountId: scope.accountId,
    userId: scope.userId,
    hostId: scope.hostId,
    threadId: scope.threadId,
    latestTurnId: scope.latestTurnId,
    enabled: true,
  };
}

function sameScope(left, right) {
  return SCOPE_FIELDS.every((field) => left[field] === right[field]) &&
    left.hostId === right.hostId &&
    left.enabled === right.enabled;
}

function normalizeDelays(delays) {
  if (!Array.isArray(delays)) return [];
  const result = [];
  for (const delay of delays) {
    if (typeof delay === 'number' && Number.isFinite(delay) && delay >= 0) {
      result.push(delay);
    }
  }
  return result;
}

function sanitizePrediction(value, latestTurnId) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  let text;
  let sourceTurnId;
  let responseId;

  try {
    // A kind-bearing entry is a draft/user entry, not a native prediction.
    if ('kind' in value) return null;

    text = value.text;
    sourceTurnId = value.sourceTurnId;
    responseId = value.responseId;
  } catch {
    return null;
  }

  if (!nonblankString(text)) return null;
  if (!nonblankString(sourceTurnId)) return null;
  if (sourceTurnId !== latestTurnId) return null;

  const snapshot = { text, sourceTurnId };
  if (nonblankString(responseId)) {
    snapshot.responseId = responseId;
  }
  return snapshot;
}

function copySnapshot(snapshot) {
  if (snapshot === null) return null;
  const copy = {
    text: snapshot.text,
    sourceTurnId: snapshot.sourceTurnId,
  };
  if (Object.prototype.hasOwnProperty.call(snapshot, 'responseId')) {
    copy.responseId = snapshot.responseId;
  }
  return copy;
}

/**
 * Create a passive, in-memory prediction session.
 *
 * `change(value)` is an optional observer for visible suggestion changes. It
 * receives either a fresh snapshot or null; it never receives draft text.
 * `delays` is the finite initial schedule. While explicitly watching an empty
 * panel, `watchDelays` replaces it and repeats its final positive interval.
 * A change in `readRevision()` invalidates pending results without discarding
 * an already accepted original or blocking future reads of the same turn.
 */
export function createSession(options) {
  if (options === null || typeof options !== 'object') {
    throw new TypeError('createSession expects an options object');
  }
  if (typeof options.read !== 'function') {
    throw new TypeError('createSession expects a read(scope) function');
  }

  const read = options.read;
  const readRevision = typeof options.readRevision === 'function' ? options.readRevision : () => 0;
  const change = typeof options.change === 'function' ? options.change : null;
  const retryDelays = normalizeDelays(options.delays);
  const watchDelays = normalizeDelays(options.watchDelays).filter(ms => ms > 0);

  let current = null;
  let disposed = false;

  function emit(value) {
    if (change === null) return;
    try {
      change(value);
    } catch {
      // A host observer must not be able to corrupt the session.
    }
  }

  function getSnapshot() {
    return current === null ? null : copySnapshot(current.suggestion);
  }

  function cancelRetry(context) {
    if (context.retryTimer !== null) {
      globalThis.clearTimeout(context.retryTimer);
      context.retryTimer = null;
    }
  }

  function invalidateCurrent() {
    const old = current;
    current = null;
    if (old === null) return;
    cancelRetry(old);
    old.suggestion = null;
  }

  function scheduleRetry(context) {
    if (context !== current || disposed) return;
    if (context.suggestion !== null) return;
    if (context.autoPending > 0 || context.retryTimer !== null) return;
    const schedule = context.watching ? watchDelays : retryDelays;
    const delay = schedule[context.retryIndex];
    if (delay === undefined) return;
    if (!context.watching || context.retryIndex < schedule.length - 1) context.retryIndex++;

    let timer;
    try {
      timer = globalThis.setTimeout(() => {
        if (context.retryTimer !== timer) return;
        context.retryTimer = null;
        if (context !== current || disposed) return;
        if (context.suggestion !== null) return;
        beginRead(context, true);
      }, delay);
    } catch {
      return;
    }
    context.retryTimer = timer;
  }

  function finishRead(context, isAuto, outcome) {
    if (isAuto) {
      context.autoPending -= 1;
    }

    // Every read belongs to one activation. A scope switch, disable, invalid
    // selection, ABA return, or disposal makes this context permanently stale.
    if (context !== current || disposed) {
      return getSnapshot();
    }

    // The first valid result for a turn is the original suggestion. Later
    // results, including valid-looking stale ones, cannot replace it.
    if (context.suggestion === null && outcome !== FAILED) {
      const clean = sanitizePrediction(outcome, context.scope.latestTurnId);
      if (clean !== null) {
        context.suggestion = Object.freeze(clean);
        cancelRetry(context);
        emit(copySnapshot(context.suggestion));
        return getSnapshot();
      }
    }

    if (context.suggestion === null) {
      scheduleRetry(context);
    }
    return getSnapshot();
  }

  function beginRead(context, isAuto) {
    if (context !== current || disposed) {
      return Promise.resolve(getSnapshot());
    }

    if (isAuto) {
      context.autoPending += 1;
    }

    const readScope = cloneScope(context.scope);
    const revision = readRevision();
    let pending;
    try {
      pending = read(readScope);
    } catch {
      return Promise.resolve(finishRead(context, isAuto, FAILED));
    }

    return Promise.resolve(pending).then(
      (value) => finishRead(context, isAuto, revision === readRevision() ? value : FAILED),
      () => finishRead(context, isAuto, FAILED),
    );
  }

  function select(scope) {
    if (disposed) return Promise.resolve(null);

    const nextScope = normalizeScope(scope);
    if (nextScope !== null && current !== null && sameScope(current.scope, nextScope)) {
      return Promise.resolve(getSnapshot());
    }

    const hadSuggestion = current !== null && current.suggestion !== null;
    invalidateCurrent();

    if (nextScope === null) {
      if (hadSuggestion) emit(null);
      return Promise.resolve(null);
    }

    const context = {
      scope: nextScope,
      suggestion: null,
      watching: false,
      retryIndex: 0,
      retryTimer: null,
      autoPending: 0,
    };
    current = context;

    const pending = beginRead(context, true);
    if (hadSuggestion) emit(null);
    return pending;
  }

  function refresh() {
    if (disposed || current === null) {
      return Promise.resolve(getSnapshot());
    }
    return beginRead(current, false);
  }

  function setWatching(active) {
    if (!current || current.suggestion || current.watching === active) return;
    // One timer per turn. Collapse/visibility loss also ends the initial retries.
    cancelRetry(current);
    current.watching = active;
    current.retryIndex = active ? 0 : retryDelays.length;
    if (active && !current.autoPending) return beginRead(current, true);
  }

  function get() {
    return getSnapshot();
  }

  function dispose() {
    if (disposed) return;
    const hadSuggestion = current !== null && current.suggestion !== null;
    invalidateCurrent();
    disposed = true;
    if (hadSuggestion) emit(null);
  }

  return { select, refresh, setWatching, get, dispose };
}
