import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const day = 86400000;
const valid = s => typeof s === 'string' && s.trim() && s.length <= 1024 && !s.includes('\0') && s.isWellFormed();
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const actions = new Set(['save','enabled','days','clear','list','previous','settings']);

// Reject malformed jobs before creating preferences or touching history.
function validate(scope,action,value){
  const {accountId,userId,hostId,threadId,latestTurnId}=scope;
  if (scope.enabled !== true || hostId !== 'local' ||
      ![accountId,userId,threadId,latestTurnId].every(valid)) throw Error('Invalid scope');
  if (!actions.has(action)) throw Error('Unknown operation');
  if (action==='save' && (!value || Object.keys(value).length!==2 || !Object.hasOwn(value,'text') ||
      !Object.hasOwn(value,'sourceTurnId') || value.sourceTurnId !== latestTurnId || scope.running || scope.waiting ||
      typeof value.text !== 'string' || !value.text.trim() || !value.text.isWellFormed() ||
      value.text.includes('\0'))) throw Error('Invalid prediction');
  if (action==='enabled' && typeof value !== 'boolean') throw Error('Invalid switch');
  if (action==='days' && ![1,7,30,90].includes(value)) throw Error('Invalid retention');
  if (action==='list' && (!Number.isSafeInteger(value) || value < 0)) throw Error('Invalid cursor');
}

// Only the Node process owns the file. No path, SQL or clock comes from the page.
export function openArchive(file, now = Date.now) {
  const db = new DatabaseSync(file);
  try { return initialize(db,now) }
  catch (error) { db.close(); throw error }
}

function initialize(db,now) {
  db.exec(`
    PRAGMA secure_delete=ON;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS preferences(
      owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, days INTEGER NOT NULL DEFAULT 30
    ) STRICT;
    CREATE TABLE IF NOT EXISTS predictions(
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT REFERENCES preferences(owner),
      thread TEXT NOT NULL, turn TEXT NOT NULL, received INTEGER NOT NULL, text TEXT NOT NULL,
      UNIQUE(owner, thread, turn)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS recent ON predictions(owner,thread,id DESC);
    CREATE INDEX IF NOT EXISTS expiry ON predictions(owner,received);
    CREATE TABLE IF NOT EXISTS replay_guard(
      scope TEXT PRIMARY KEY, signature TEXT NOT NULL
    ) STRICT, WITHOUT ROWID;
  `);
  function transaction(run) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=run();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }
  // The host can replay its last cache after a clear or expiry. Keep only
  // one scoped digest for the newest deleted row, never its text or date.
  const remember = db.prepare(`INSERT INTO replay_guard(scope,signature) VALUES(?,?)
    ON CONFLICT(scope) DO UPDATE SET signature=excluded.signature`);
  const guard = db.prepare('SELECT signature FROM replay_guard WHERE scope=?');
  const forget = db.prepare('DELETE FROM replay_guard WHERE scope=?');
  function removal(source) {
    const newest = db.prepare(`SELECT r.owner,r.thread,r.turn,r.text ${source}
      AND NOT EXISTS (SELECT 1 FROM predictions newer
        WHERE newer.owner=r.owner AND newer.thread=r.thread AND newer.id>r.id)`);
    const remove = db.prepare(`DELETE FROM predictions WHERE id IN (SELECT r.id ${source})`);
    return (...args)=>{
      for(const row of newest.iterate(...args)){
        const key=digest(row.owner,row.thread);
        remember.run(key,digest(key,row.turn,row.text));
      }
      return remove.run(...args);
    };
  }
  // Start with the small set of owners and seek their expiration ranges.
  // Normal reads need no write lock and never scan the full prediction table.
  const expired = `FROM preferences p CROSS JOIN predictions r
    WHERE r.owner=p.owner AND r.received <= ? - p.days * ${day}`;
  const hasExpired = db.prepare(`SELECT 1 ${expired} LIMIT 1`);
  const purge = removal(expired);
  const sweepAt = time => transaction(()=>purge(time));
  const sweep = () => sweepAt(now());
  sweep();

  const preferences = db.prepare('SELECT enabled,days FROM preferences WHERE owner=?');
  const createOwner = db.prepare('INSERT OR IGNORE INTO preferences(owner) VALUES(?)');
  // INSERT OR IGNORE would advance sqlite_sequence on every restored cache hit.
  // Check the recording switch and the original turn in the same statement.
  const save = db.prepare(`INSERT INTO predictions(owner,thread,turn,received,text)
    SELECT owner,:thread,:turn,:received,:text FROM preferences
    WHERE owner=:owner AND enabled=1 AND NOT EXISTS (
      SELECT 1 FROM predictions WHERE owner=:owner AND thread=:thread AND turn=:turn
    )`);
  const list = db.prepare(`SELECT id,received,text FROM predictions
    WHERE owner=? AND thread=? AND id<? ORDER BY id DESC LIMIT 11`);
  const previous = db.prepare('SELECT text,received FROM predictions WHERE owner=? AND thread=? AND turn=?');
  const setEnabled = db.prepare('UPDATE preferences SET enabled=? WHERE owner=?');
  const setDays = db.prepare('UPDATE preferences SET days=? WHERE owner=?');
  const expireOwner = removal('FROM predictions r WHERE r.owner=? AND r.received<=?');
  const clear = removal('FROM predictions r WHERE r.owner=? AND r.thread=?');

  function execute({scope, action, value}) {
    validate(scope,action,value);
    const {accountId, userId, hostId, threadId, latestTurnId} = scope;
    const owner = digest(accountId,userId);
    const thread = digest(hostId,threadId);
    let prefs=preferences.get(owner);
    if (!prefs) {
      createOwner.run(owner);
      prefs=preferences.get(owner);
    }
    const checkedAt=now();
    if(hasExpired.get(checkedAt))sweepAt(checkedAt);
    switch (action) {
      case 'save':
        if (prefs.enabled) transaction(()=>{
          const key=digest(owner,thread),turn=digest(latestTurnId);
          const removed=guard.get(key);
          if(removed && removed.signature===digest(key,turn,value.text))return;
          const result=save.run({owner,thread,turn,received:checkedAt,text:value.text});
          if(removed && result.changes)forget.run(key);
        });
        break;
      case 'enabled':
        setEnabled.run(+value,owner);
        prefs=preferences.get(owner);
        break;
      case 'days': {
        // Rows may already have expired under the old policy. Extending it
        // must not resurrect them in an open reader.
        return transaction(()=>{
          const {enabled,days}=preferences.get(owner);
          const expiredThrough=checkedAt-Math.min(days,value)*day;
          setDays.run(value,owner);
          expireOwner(owner,expiredThrough);
          return {enabled:Boolean(enabled),days:value,expiredThrough};
        });
      }
      case 'clear':
        transaction(()=>clear(owner,thread));
        break;
      case 'list': {
        if (!prefs.enabled) return {rows:[]};
        const rows = list.all(owner,thread,value || Number.MAX_SAFE_INTEGER);
        return {rows:rows.slice(0,10), more:rows.length>10,days:prefs.days};
      }
      case 'previous': {
        if (!scope.running || !valid(scope.previousTurnId) || !prefs.enabled) return null;
        const row=previous.get(owner,thread,digest(scope.previousTurnId));
        return row?{...row,days:prefs.days}:null;
      }
    }
    const {enabled,days} = prefs;
    return {enabled:Boolean(enabled),days};
  }
  return {execute, sweep, close:()=>db.close()};
}
