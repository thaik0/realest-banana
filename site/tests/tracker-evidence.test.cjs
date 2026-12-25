const assert = require('node:assert/strict')
const test = require('node:test')

const problem = {id: 'q1', title: 'Fixture', url: 'https://www.quantguide.io/questions/fixture?tracking=private',
  techniques: ['Occupancy', 'Complement Counting', 'occupancy'], statement: 'excluded statement'}
const first = {id: 'a1', problemId: 'q1', date: '2026-12-01', result: 'failed', note: 'excluded note'}
const repeat = {id: 'a2', problemId: 'q1', date: '2026-12-08', result: 'struggled',
  diagnostics: {assistance: 'independent', errors: ['C', 'S'], provenance: 'user-reported'}}
const assisted = {id: 'a3', problemId: 'q1', date: '2026-12-09', result: 'hint'}
const fixture = {problems: [problem], attempts: [assisted, first, repeat]}

test('evidence separates unknown assistance, distinct questions, and same-question retests', async () => {
  const {runEvidence} = await import('../lib/tracker-evidence.mjs')
  const summary = runEvidence('practice_summary', {}, fixture)
  assert.deepEqual(summary.independent, {attempts: 1, passed: 1, firstRecordedPassed: 0})
  assert.deepEqual(summary.assisted, {attempts: 1, passed: 1, firstRecordedPassed: 0})
  assert.deepEqual(summary.unknown, {attempts: 1, passed: 0, firstRecordedPassed: 0})
  assert.equal(summary.firstRecorded, 1)
  assert.equal(summary.unknownErrors, 2)
  const techniques = runEvidence('technique_performance', {}, fixture)
  assert.equal(techniques.total, 2)
  assert.equal(techniques.items[1].attempts, 3)
  const retests = runEvidence('retest_evidence', {offset: 1, limit: 1}, fixture)
  assert.equal(retests.items[0].elapsedHoursFromFirst, 168)
  assert.deepEqual(retests.items[0].errors, ['C', 'S'])
  assert.equal(retests.items[0].retestType, 'same-question')
  const coverage = runEvidence('curriculum_coverage', {}, fixture)
  assert.equal(coverage.modules[0].distinctQuestions, 1)
  assert.equal(coverage.modules[1].attempts, 0)
})

test('curated Notion payload is stable, account scoped, and excludes free text and manual fields', async () => {
  const {runEvidence} = await import('../lib/tracker-evidence.mjs')
  const candidate = (data, account) => runEvidence('notion_candidates', {}, data, account)
  const original = candidate(fixture, 'owner')
  assert.equal(original.total, 1)
  const properties = original.items[0].properties
  assert.deepEqual(properties, candidate(fixture, 'owner').items[0].properties)
  assert.notEqual(properties['Tracker key'], candidate(fixture, 'other').items[0].properties['Tracker key'])
  assert.equal(properties.Source, 'https://www.quantguide.io/questions/fixture')
  assert.ok(!Object.hasOwn(properties, 'Manual notes'))
  assert.doesNotMatch(JSON.stringify(properties), /excluded (statement|note)/)
  const updated = candidate({...fixture, attempts: [...fixture.attempts, {
    ...repeat, id: 'a4', date: '2026-12-10', result: 'confident',
  }]}, 'owner').items[0].properties
  assert.equal(updated['Tracker key'], properties['Tracker key'])
  assert.notEqual(updated['Evidence version'], properties['Evidence version'])
  assert.equal(candidate({...fixture, attempts: []}, 'owner').total, 0)
})

test('validated diagnostics support multiple causes and legacy nulls', async () => {
  const {validateRecord} = await import('../lib/tracker-model.mjs')
  assert.doesNotThrow(() => validateRecord('attempts', first))
  assert.doesNotThrow(() => validateRecord('attempts', repeat))
  assert.throws(() => validateRecord('attempts', {...repeat, diagnostics:{...repeat.diagnostics, errors:['X']}}))
  assert.throws(() => validateRecord('attempts', {...repeat, diagnostics:{...repeat.diagnostics, errors:['C','C']}}))
})

test('Notion write planning reconciles a lost acknowledgement and stops on duplicate keys', async () => {
  const {runEvidence, validateEvidenceCall} = await import('../lib/tracker-evidence.mjs')
  const plan = args => runEvidence('notion_sync_plan',
    validateEvidenceCall('notion_sync_plan', {questionId: 'q1', ...args}), fixture, 'owner')
  const create = plan({matches: 0})
  assert.equal(create.action, 'create')
  assert.equal(plan({matches: 0, uncertainCreate: true}).action, 'stop')
  assert.equal(plan({matches: 1, uncertainCreate: true, existingVersion: create.properties['Evidence version']}).action, 'skip')
  assert.equal(plan({matches: 2}).action, 'stop')
  const update = plan({matches: 1, existingVersion: 'older'})
  assert.equal(update.action, 'update')
  assert.ok(!Object.hasOwn(update.properties, 'Manual notes'))
})
