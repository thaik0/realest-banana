import {createHash} from 'node:crypto'
import {errorTaxonomy, sourceKey} from './tracker-model.mjs'
import {evidenceDestination, notionProperties, planNotionWrite} from './tracker-notion.mjs'

const id = {type: 'string', minLength: 1, maxLength: 128, pattern: '^[\\w-]+$'}
const text = {type: 'string', minLength: 1, maxLength: 120}
const pageFields = {offset: {type: 'integer', minimum: 0, maximum: 5000}, limit: {type: 'integer', minimum: 1, maximum: 20}}

function tool(name, description, properties = {}, required = []) {
  return {name, description, annotations: {readOnlyHint: true},
    inputSchema: {type: 'object', properties, required, additionalProperties: false}}
}

export const evidenceTools = [
  tool('practice_summary', 'Account practice counts, separated by assistance and exposure.'),
  tool('difficult_attempts', 'List struggles, hint-assisted and failed attempts, newest first.', pageFields),
  tool('question_evidence', 'Source reference, authorized prompt if available, and attempt history for one saved question.', {questionId: id, ...pageFields}, ['questionId']),
  tool('technique_performance', 'Counts by explicitly tagged question technique, with unknown assistance retained.', {technique: text, ...pageFields}),
  tool('retest_evidence', 'Elapsed time and outcomes for repeats of the same question.', pageFields),
  tool('curriculum_coverage', 'Tracker evidence for selected HQ curriculum priorities.'),
  tool('notion_candidates', 'One curated record per difficult question for the on-demand HQ Notion review.', pageFields),
  tool('notion_sync_plan', 'Plan a Notion write after HQ has checked the exact Tracker key. This tool performs no writes.', {
    questionId: id, matches: {type: 'integer', minimum: 0, maximum: 2},
    existingVersion: text, uncertainCreate: {type: 'boolean'},
  }, ['questionId', 'matches']),
]

export function validateEvidenceCall(name, args = {}) {
  const schema = evidenceTools.find(entry => entry.name === name)?.inputSchema
  if (!schema || !args || typeof args !== 'object' || Array.isArray(args)) throw Error('Invalid tool or arguments')
  for (const key of schema.required) {
    if (!Object.hasOwn(args, key)) throw Error('Missing required argument')
  }
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, key)) throw Error('Unexpected argument')
    const field = schema.properties[key]
    const valid = field.type === 'integer'
      ? Number.isInteger(value) && value >= field.minimum && value <= field.maximum
      : field.type === 'boolean' ? typeof value === 'boolean'
      : typeof value === 'string' && value.trim() && value.length <= field.maxLength &&
        (!field.pattern || new RegExp(field.pattern).test(value))
    if (!valid) throw Error('Invalid argument value')
  }
  return args
}

const clipped = (value, length = 160) => typeof value === 'string' ? value.slice(0, length) : null
const techniqueTags = question => [...new Set((question.techniques ?? [])
  .map(tag => tag.trim().toLowerCase()).filter(Boolean))]
const isDifficult = attempt => ['struggled', 'hint', 'failed'].includes(attempt.result)
const compare = (a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id)

function questionEvidence(question) {
  return {
    questionId: question.id, title: clipped(question.title), sourceUrl: sourceKey(question.url),
    category: clipped(question.category), difficulty: clipped(question.difficulty),
    techniques: techniqueTags(question).slice(0, 20).map(tag => clipped(tag, 120)),
    techniqueProvenance: techniqueTags(question).length ? 'saved question tags' : null,
  }
}

function attemptEvidence(attempt, first) {
  const explicit = attempt.diagnostics?.assistance
  const hint = attempt.result === 'hint'
  const assistance = hint ? 'assisted' : explicit ?? null
  return {
    attemptId: attempt.id, questionId: attempt.problemId, date: attempt.date, outcome: attempt.result,
    outcomeProvenance: attempt.outcomeProvenance ?? 'legacy tracker outcome',
    passed: ['confident', 'struggled', 'hint'].includes(attempt.result),
    exposure: attempt.id === first.id ? 'first-recorded' : 'repeat',
    assistance, assistanceProvenance: hint ? 'recorded hint outcome' : explicit ? 'user-reported' : null,
    errors: attempt.diagnostics?.errors ?? null, errorProvenance: attempt.diagnostics?.errors ? 'user-reported' : null,
    activeTimeMs: Number.isFinite(attempt.activeTimeMs) ? attempt.activeTimeMs : null,
  }
}

function counts(rows) {
  const result = {attempts: rows.length, firstRecorded: 0, repeats: 0,
    distinctQuestions: new Set(rows.map(row => row.questionId)).size,
    independent: {attempts: 0, passed: 0, firstRecordedPassed: 0},
    assisted: {attempts: 0, passed: 0, firstRecordedPassed: 0},
    unknown: {attempts: 0, passed: 0, firstRecordedPassed: 0}}
  for (const row of rows) {
    const first = row.exposure === 'first-recorded'
    result[first ? 'firstRecorded' : 'repeats']++
    const group = result[row.assistance ?? 'unknown']
    group.attempts++
    if (row.passed) {
      group.passed++
      if (first) group.firstRecordedPassed++
    }
  }
  return result
}

function paginate(rows, {offset = 0, limit = 10}) {
  return {total: rows.length, offset, nextOffset: offset + limit < rows.length ? offset + limit : null,
    items: rows.slice(offset, offset + limit)}
}

const curriculumPage = 'https://app.notion.com/p/42a567c299ee8008b73adddf857db06a'
const coverage = [
  ['Core 5A–C · Geometric waiting times, coupon collection and occupancy', ['geometric waiting times', 'coupon collector', 'occupancy']],
  ['Core 8B · Informative selection', ['informative selection', 'size-biased sampling', 'adverse selection']],
  ['Core 12 extension · Indicator second moments', ['indicator second moments', 'covariance']],
]

export function runEvidence(name, args, {problems, attempts}, scope) {
  const questions = new Map(problems.map(question => [question.id, question]))
  const history = new Map()
  const rows = attempts.filter(attempt => questions.has(attempt.problemId)).sort(compare).map(attempt => {
    let group = history.get(attempt.problemId)
    if (!group) {
      group = []
      history.set(attempt.problemId, group)
    }
    const row = attemptEvidence(attempt, group.length ? {id: group[0].attemptId} : attempt)
    group.push(row)
    return row
  })

  switch (name) {
    case 'practice_summary':
      return {savedQuestions: questions.size, ...counts(rows),
        difficultAttempts: rows.filter(row => isDifficult({result: row.outcome})).length,
        unknownErrors: rows.filter(row => row.errors === null).length, errorTaxonomy}
    case 'difficult_attempts':
      return paginate(rows.filter(row => isDifficult({result: row.outcome})).reverse()
        .map(row => ({...row, question: questionEvidence(questions.get(row.questionId))})), args)
    case 'question_evidence': {
      const question = questions.get(args.questionId)
      if (!question) throw Error('Question not found')
      return {...questionEvidence(question), attempts: paginate([...(history.get(question.id) ?? [])].reverse(), args)}
    }
    case 'technique_performance': {
      const groups = new Map()
      for (const row of rows) {
        for (const tag of techniqueTags(questions.get(row.questionId))) {
          if (!groups.has(tag)) groups.set(tag, [])
          groups.get(tag).push(row)
        }
      }
      const tags = args.technique ? [args.technique.trim().toLowerCase()] : [...groups.keys()].sort()
      return {...paginate(tags.map(technique => ({technique, ...counts(groups.get(technique) ?? [])})), args),
        untaggedAttempts: rows.filter(row => !techniqueTags(questions.get(row.questionId)).length).length}
    }
    case 'retest_evidence':
      return paginate(rows.filter(row => row.exposure === 'repeat').reverse().map(row => {
        const first = history.get(row.questionId)[0]
        return {...row, firstAttempt: first, elapsedHoursFromFirst: (Date.parse(row.date) - Date.parse(first.date)) / 3600000,
          retestType: 'same-question'}
      }), args)
    case 'curriculum_coverage':
      return {curriculumPage, scope: 'Exact question-tag matches for selected HQ priorities as of 2026-12-25',
        modules: coverage.map(([module, tags]) => ({module, matchedTags: tags,
          ...counts(rows.filter(row => techniqueTags(questions.get(row.questionId)).some(tag => tags.includes(tag))))}))}
    case 'notion_sync_plan':
    case 'notion_candidates': {
      const difficult = new Map()
      for (const row of rows) {
        if (isDifficult({result: row.outcome})) difficult.set(row.questionId, row)
      }
      const toCandidate = row => {
        const group = history.get(row.questionId)
        const question = questionEvidence(questions.get(row.questionId))
        const key = createHash('sha256').update(JSON.stringify([scope, row.questionId])).digest('hex')
        const candidate = {externalKey: 'tracker-v1-' + key, ...question, lastDifficulty: row,
          latestAttempt: group.at(-1), curriculumReferences: coverage
            .filter(([, tags]) => question.techniques.some(tag => tags.includes(tag)))
            .map(([module]) => ({module, url: curriculumPage})),
          ...counts(group)}
        return {questionId: candidate.questionId, properties: notionProperties(candidate)}
      }
      if (name === 'notion_sync_plan') {
        const row = difficult.get(args.questionId)
        if (!row) throw Error('Question has no eligible difficult attempt')
        return {destination: evidenceDestination, ...planNotionWrite(toCandidate(row).properties, args)}
      }
      const sorted = [...difficult.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date) ||
        a.questionId.localeCompare(b.questionId))
      const page = paginate(sorted, args)
      return {destination: evidenceDestination, ...page, items: page.items.map(toCandidate)}
    }
    default:
      throw Error('Unknown tool')
  }
}
