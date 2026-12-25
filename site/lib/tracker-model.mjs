export const errorTaxonomy = Object.freeze({
  K: 'Knowledge', R: 'Recognition', S: 'Setup', D: 'Dependence', C: 'Counting',
  A: 'Arithmetic', B: 'Boundary / indexing', E: 'Efficiency',
  V: 'Verbal communication', T: 'Time pressure',
})

export const assistanceOptions = ['independent', 'assisted']

export const collections = ['problems', 'attempts', 'zetamac']
export const emptyTracker = () => ({problems: [], attempts: [], zetamac: []})

export function sourceKey(raw) {
  const url = new URL(raw)
  const host = url.hostname.replace(/^www\./i, '')
  const path = url.pathname.replace(/\/$/, '')
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) {
    throw Error('Invalid question URL')
  }
  if (host === 'quantguide.io' && /^\/questions\/[^/]+$/i.test(path)) {
    return 'https://www.quantguide.io' + path.toLowerCase()
  }
  if (host === 'quantprof.org' && /^\/problems\/[\w-]+$/.test(path)) {
    return 'https://quantprof.org' + path
  }
  throw Error('Invalid question URL')
}

export const equal = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted)
function sorted(_, value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
    : value
}

const idPattern = /^[\w-]{1,128}$/
const outcomes = ['confident', 'struggled', 'hint', 'failed']
const optionalString = value => value === undefined || typeof value === 'string'
const stringList = value => value === undefined || Array.isArray(value) && value.every(item => typeof item === 'string')

export function validateRecord(collection, row) {
  if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !idPattern.test(row.id)
      || JSON.stringify(row).length > 64000) throw Error('Invalid record or ID')
  if (collection === 'problems') {
    const key = sourceKey(row.url)
    if (row.statementCapture?.method === 'quantguide-prompt-v1' &&
        (!key.startsWith('https://www.quantguide.io/') || typeof row.statement !== 'string' ||
         !row.statement.trim() || row.statement.length > 12000 ||
         row.statementCapture.provenance !== 'observed-prompt' ||
         row.statementCapture.format !== 'text-with-latex' ||
         typeof row.statementCapture.capturedAt !== 'string' ||
         !Number.isFinite(Date.parse(row.statementCapture.capturedAt)))) throw Error('Invalid prompt capture')
    if (typeof row.title !== 'string' || !row.title.trim()
        || ![row.level, row.source, row.category, row.difficulty, row.statement].every(optionalString)
        || ![row.tags, row.techniques, row.companies].every(stringList)) throw Error('Invalid question')
  }
  if (collection === 'attempts' &&
      (typeof row.problemId !== 'string' || !idPattern.test(row.problemId) ||
       typeof row.date !== 'string' || !Number.isFinite(Date.parse(row.date)) ||
       !outcomes.includes(row.result) || ![row.note, row.recognition].every(optionalString))) throw Error('Invalid attempt')
  if (collection === 'attempts' && row.diagnostics != null) {
    const {errors, assistance, provenance} = row.diagnostics
    if (provenance !== 'user-reported' ||
        !(assistance === null || assistanceOptions.includes(assistance)) ||
        !(errors === null || Array.isArray(errors) && errors.length > 0 &&
          errors.length === new Set(errors).size && errors.every(code => Object.hasOwn(errorTaxonomy, code)))) {
      throw Error('Invalid attempt diagnostics')
    }
  }
  if (collection === 'zetamac' &&
      (row.source !== 'zetamac' || row.duration !== 120 || !Number.isInteger(row.score) || row.score < 0 ||
       typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp)))) throw Error('Invalid Zetamac session')
}

export function validateTracker(value) {
  if (!Array.isArray(value?.problems) || !Array.isArray(value?.attempts) ||
      (Object.hasOwn(value, 'zetamac') && !Array.isArray(value.zetamac))) throw Error('Invalid tracker backup')
  const keys = new Set()
  const problems = new Set()
  for (const collection of collections) {
    const ids = new Set()
    for (const row of value[collection] ?? []) {
      validateRecord(collection, row)
      if (ids.has(row.id)) throw Error('Duplicate record ID')
      ids.add(row.id)
      if (collection === 'problems') {
        const key = sourceKey(row.url)
        if (keys.has(key)) throw Error('Duplicate question URL')
        keys.add(key)
        problems.add(row.id)
      }
      if (collection === 'attempts' && !problems.has(row.problemId)) throw Error('Attempt references a missing question')
    }
  }
  return value
}

export function changesBetween(previous, next) {
  return collections.flatMap(collection => {
    const before = new Map((previous[collection] ?? []).map(row => [row.id, row]))
    const after = new Map((next[collection] ?? []).map(row => [row.id, row]))
    return [...new Set([...before.keys(), ...after.keys()])].flatMap(id => {
      const oldRow = before.get(id) ?? null
      const newRow = after.get(id) ?? null
      return equal(oldRow, newRow) ? [] : [{collection, id, before: oldRow, after: newRow}]
    })
  })
}

export class TrackerConflict extends Error {}

export function applyChanges(current, changes, {mergeNewQuestions = true} = {}) {
  const records = Object.fromEntries(collections.map(key => [key, new Map((current[key] ?? []).map(row => [row.id, row]))]))
  const sources = new Map(current.problems.map(row => [sourceKey(row.url), row.id]))
  const aliases = new Map()
  const seen = new Set()
  for (const change of changes) {
    const {collection, id, before, after} = change
    if (!collections.includes(collection) || typeof id !== 'string' || !idPattern.test(id) ||
        before === undefined || after === undefined || (!before && !after)) throw Error('Invalid change')
    for (const row of [before, after]) {
      if (row === null) continue
      validateRecord(collection, row)
      if (row.id !== id) throw Error('Record ID cannot change')
    }
    const changeKey = collection + ':' + id
    if (seen.has(changeKey)) throw Error('Duplicate change')
    seen.add(changeKey)

    const row = records[collection].get(id) ?? null
    let next = after
    if (collection === 'problems' && !before && after) {
      const existing = sources.get(sourceKey(after.url))
      if (existing && mergeNewQuestions && (!row || existing === id)) {
        const saved = records.problems.get(existing)
        if (!equal(saved, {...after, id: existing, url: saved.url})) {
          throw new TrackerConflict('This question was saved on another device with different details.')
        }
        aliases.set(id, existing)
        continue
      }
    }
    if (collection === 'attempts' && !before && after && aliases.has(after.problemId)) {
      next = {...after, problemId: aliases.get(after.problemId)}
    }
    if (equal(row, next)) continue
    if (!equal(row, before)) throw new TrackerConflict('A record changed on another device.')
    if (next) records[collection].set(id, next)
    else records[collection].delete(id)
  }
  const next = {...current}
  for (const collection of collections) next[collection] = [...records[collection].values()]
  try {
    return validateTracker(next)
  } catch (error) {
    throw new TrackerConflict(error.message)
  }
}

export function mergeImport(current, incoming) {
  validateTracker(incoming)
  const next = {...current}
  for (const collection of collections) next[collection] = [...(current[collection] ?? [])]
  const sources = new Map(next.problems.map(row => [sourceKey(row.url), row.id]))
  const aliases = new Map()
  for (const problem of incoming.problems) {
    const key = sourceKey(problem.url)
    const byId = next.problems.find(row => row.id === problem.id)
    if (byId && sourceKey(byId.url) !== key) throw Error('Question ID is already in use')
    const existing = sources.get(key)
    if (existing) {
      const saved = next.problems.find(row => row.id === existing)
      if (!equal(saved, {...problem, id: existing, url: saved.url})) throw Error('Imported question metadata conflicts with a saved question')
      aliases.set(problem.id, existing)
    } else {
      next.problems.push(problem)
    }
  }
  for (const collection of ['attempts', 'zetamac']) {
    const byId = new Map(next[collection].map(row => [row.id, row]))
    for (const row of incoming[collection] ?? []) {
      const candidate = collection === 'attempts' && aliases.has(row.problemId)
        ? {...row, problemId: aliases.get(row.problemId)} : row
      if (!byId.has(row.id)) next[collection].push(candidate)
      else if (!equal(byId.get(row.id), candidate)) throw Error('Imported record conflicts with a saved record')
    }
  }
  return validateTracker(next)
}
