import {applyChanges, changesBetween, collections, emptyTracker, sourceKey, TrackerConflict, validateTracker} from './tracker-model.mjs'

const tables = {problems: 'tracker_questions', attempts: 'tracker_attempts', zetamac: 'tracker_zetamac'}
const columns = {problems: ['source_key'], attempts: ['question_id', 'attempted_at'], zetamac: ['played_at']}
const values = {
  problems: row => [sourceKey(row.url)],
  attempts: row => [row.problemId, row.date],
  zetamac: row => [row.timestamp],
}

function writeRows(db, user, collection, rows) {
  const table = tables[collection]
  const names = columns[collection]
  const statements = []
  let batch = []
  let size = 0
  function flush() {
    if (!batch.length) return
    statements.push(db.prepare(`
      INSERT INTO ${table} (user_id, id, ${names.join(', ')}, payload)
      SELECT ?, json_extract(value, '$[0]'), ${names.map((_, i) => `json_extract(value, '$[${i + 1}]')`).join(', ')},
        json_extract(value, '$[${names.length + 1}]')
      FROM json_each(?) WHERE true
      ON CONFLICT (user_id, id) DO UPDATE SET
        ${[...names, 'payload'].map(name => `${name}=excluded.${name}`).join(', ')}
    `).bind(user, '[' + batch.join(',') + ']'))
    batch = []
    size = 0
  }
  for (const row of rows) {
    const encoded = JSON.stringify([row.id, ...values[collection](row), JSON.stringify(row)])
    if (size + encoded.length > 60000) flush()
    batch.push(encoded)
    size += encoded.length + 1
  }
  flush()
  return statements
}

export async function readTracker(db, user) {
  const [account, ...lists] = await db.batch([
    db.prepare('SELECT generation, envelope FROM tracker_accounts WHERE user_id=?').bind(user),
    ...collections.map(key => db.prepare(`SELECT payload FROM ${tables[key]} WHERE user_id=? ORDER BY rowid`).bind(user)),
  ])
  const meta = account.results[0]
  if (!meta) return null
  const data = JSON.parse(meta.envelope)
  collections.forEach((key, i) => { data[key] = lists[i].results.map(row => JSON.parse(row.payload)) })
  return {data, generation: meta.generation}
}

export async function initializeTracker(db, user) {
  const active = await readTracker(db, user)
  if (active) return active
  const legacy = await db.prepare('SELECT payload, revision FROM tracker_data WHERE user_id=?').bind(user).first()
  const data = validateTracker(legacy ? JSON.parse(legacy.payload) : emptyTracker())
  const envelope = Object.fromEntries(Object.entries(data).filter(([key]) => !collections.includes(key)))
  try {
    await db.batch([
      // A revision change makes the NOT NULL assertion fail and rolls back the entire batch.
      db.prepare(`INSERT INTO tracker_accounts (user_id, legacy_revision, envelope)
        VALUES (?, CASE WHEN COALESCE((SELECT revision FROM tracker_data WHERE user_id=?), 0)=?
          THEN ? END, ?)`).bind(user, user, legacy?.revision ?? 0, legacy?.revision ?? 0, JSON.stringify(envelope)),
      ...collections.flatMap(key => writeRows(db, user, key, data[key] ?? [])),
      // Verify membership by checking expected counts before the transaction commits.
      db.prepare(`UPDATE tracker_accounts SET generation=CASE WHEN
        (SELECT count(*) FROM tracker_questions WHERE user_id=?1)=?2 AND
        (SELECT count(*) FROM tracker_attempts WHERE user_id=?1)=?3 AND
        (SELECT count(*) FROM tracker_zetamac WHERE user_id=?1)=?4 THEN 0 END WHERE user_id=?1`)
        .bind(user, data.problems.length, data.attempts.length, data.zetamac?.length ?? 0),
    ])
  } catch (error) {
    const concurrent = await readTracker(db, user)
    if (concurrent) return concurrent
    throw error
  }
  return readTracker(db, user)
}

export class TrackerInputError extends Error {}

export async function commitOperation(db, user, operation) {
  const bytes = new TextEncoder().encode(JSON.stringify(operation))
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    byte => byte.toString(16).padStart(2, '0')).join('')
  for (let retry = 0; retry < 5; retry++) {
    const current = await readTracker(db, user)
    if (!current) throw new TrackerConflict('Account migration must finish before saving.')
    const receipt = await db.prepare('SELECT fingerprint FROM tracker_receipts WHERE user_id=? AND operation_id=?')
      .bind(user, operation.id).first()
    if (receipt) {
      if (receipt.fingerprint !== fingerprint) throw new TrackerConflict('Operation ID has already been used.')
      return
    }
    let next
    try {
      next = applyChanges(current.data, operation.changes, {mergeNewQuestions: operation.kind !== 'import'})
    } catch (error) {
      if (error instanceof TrackerConflict) throw error
      throw new TrackerInputError('Invalid record changes')
    }
    const changes = changesBetween(current.data, next)
    const deletes = [...collections].reverse().flatMap(key => {
      const ids = changes.filter(change => change.collection === key && !change.after).map(change => change.id)
      return ids.length ? [db.prepare(`DELETE FROM ${tables[key]} WHERE user_id=? AND id IN (SELECT value FROM json_each(?))`)
        .bind(user, JSON.stringify(ids))] : []
    })
    const writes = collections.flatMap(key => writeRows(db, user, key,
      changes.filter(change => change.collection === key && change.after).map(change => change.after)))
    try {
      await db.batch([
        db.prepare(`UPDATE tracker_accounts SET generation=CASE WHEN generation=? THEN generation+1 END WHERE user_id=?`)
          .bind(current.generation, user),
        ...deletes,
        ...writes,
        db.prepare('INSERT INTO tracker_receipts (user_id, operation_id, fingerprint) VALUES (?, ?, ?)')
          .bind(user, operation.id, fingerprint),
      ])
      return
    } catch (error) {
      const latest = await readTracker(db, user)
      if (latest?.generation === current.generation) throw error
    }
  }
  throw new TrackerConflict('The account is busy. Retry the pending operation.')
}
