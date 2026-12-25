import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const day = 86400000;
const valid = s => typeof s === 'string' && s.trim() && s.length <= 1024 && !s.includes('\0') && s.isWellFormed();
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// Only the Node process owns the file. No path, SQL or clock comes from the page.
export function openArchive(file, now = Date.now) {
  const db = new DatabaseSync(file);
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
  `);
  const purge = db.prepare(`DELETE FROM predictions WHERE received <= ? -
    (SELECT days FROM preferences WHERE owner=predictions.owner) * ${day}`);
  const sweep = () => purge.run(now());
  sweep();

  function execute({scope, action, value}) {
    const {accountId, userId, hostId, threadId, latestTurnId} = scope;
    if (scope.enabled !== true || hostId !== 'local' ||
        ![accountId,userId,threadId,latestTurnId].every(valid)) throw Error('Invalid scope');
    const owner = digest(accountId,userId);
    const thread = digest(hostId,threadId);
    db.prepare('INSERT OR IGNORE INTO preferences(owner) VALUES(?)').run(owner);
    const prefs = () => db.prepare('SELECT enabled,days FROM preferences WHERE owner=?').get(owner);
    const checkedAt=now();
    purge.run(checkedAt);
    switch (action) {
      case 'save':
        if (!value || Object.keys(value).length!==2 || !Object.hasOwn(value,'text') ||
            !Object.hasOwn(value,'sourceTurnId') || value.sourceTurnId !== latestTurnId || scope.running || scope.waiting ||
            typeof value.text !== 'string' || !value.text.trim() || !value.text.isWellFormed() ||
            value.text.includes('\0')) throw Error('Invalid prediction');
        if (prefs().enabled) db.prepare(`INSERT OR IGNORE INTO predictions(owner,thread,turn,received,text)
          VALUES(?,?,?,?,?)`).run(owner,thread,digest(latestTurnId),now(),value.text);
        break;
      case 'enabled':
        if (typeof value !== 'boolean') throw Error('Invalid switch');
        db.prepare('UPDATE preferences SET enabled=? WHERE owner=?').run(+value,owner);
        break;
      case 'days': {
        if (![1,7,30,90].includes(value)) throw Error('Invalid retention');
        // Rows may already have expired under the old policy. Extending it
        // must not resurrect them in an open reader.
        const expiredThrough=checkedAt-Math.min(prefs().days,value)*day;
        db.prepare('UPDATE preferences SET days=? WHERE owner=?').run(value,owner);
        purge.run(checkedAt);
        return {enabled:Boolean(prefs().enabled),days:value,expiredThrough};
      }
      case 'clear':
        db.prepare('DELETE FROM predictions WHERE owner=? AND thread=?').run(owner,thread);
        break;
      case 'list': {
        if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid cursor');
        if (!prefs().enabled) return {rows:[]};
        const rows = db.prepare(`SELECT id,received,text FROM predictions
          WHERE owner=? AND thread=? AND id<? ORDER BY id DESC LIMIT 11`)
          .all(owner,thread,value || Number.MAX_SAFE_INTEGER);
        return {rows:rows.slice(0,10), more:rows.length>10};
      }
      case 'previous':
        if (!scope.running || !valid(scope.previousTurnId) || !prefs().enabled) return null;
        return db.prepare('SELECT text,received FROM predictions WHERE owner=? AND thread=? AND turn=?')
          .get(owner,thread,digest(scope.previousTurnId)) ?? null;
      case 'settings': break;
      default: throw Error('Unknown operation');
    }
    const {enabled,days} = prefs();
    return {enabled:Boolean(enabled),days};
  }
  return {execute, sweep, close:()=>db.close()};
}
