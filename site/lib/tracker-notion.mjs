import {createHash} from 'node:crypto'

export const evidenceDestination = 'collection://441567c2-99ee-81af-9da7-000bb4582db8'

export function notionProperties(candidate) {
  const last = candidate.lastDifficulty
  const latest = candidate.latestAttempt
  const describe = attempt => [attempt.outcome, attempt.assistance ?? 'assistance unknown', attempt.exposure].join(', ')
  const properties = {
    Question: candidate.title,
    'Tracker key': candidate.externalKey,
    Source: candidate.sourceUrl,
    'date:Last difficulty:start': new Date(last.date).toISOString(),
    'date:Last difficulty:is_datetime': 1,
    Techniques: candidate.techniques.join(', ').slice(0, 1800),
    'Error codes': last.errors?.join(', ') ?? 'Unknown',
    'Curriculum references': candidate.curriculumReferences.map(ref => ref.module + ' · ' + ref.url).join('\n'),
    'Tracker evidence': [
      'Most recent difficulty: ' + describe(last) + '. Attempt ' + last.attemptId + '.',
      'Latest recorded: ' + describe(latest) + ' on ' + latest.date + '. Attempt ' + latest.attemptId + '.',
      'Recorded attempts: ' + candidate.attempts + '. Same-question repeats: ' + candidate.repeats + '.',
      ...['independent', 'assisted', 'unknown'].map(group =>
        group + ' passes: ' + candidate[group].passed + '/' + candidate[group].attempts + '.'),
      'Outcome provenance: ' + last.outcomeProvenance + '. Error provenance: ' + (last.errorProvenance ?? 'unknown') + '.',
    ].join('\n').slice(0, 1800),
  }
  return {...properties, 'Evidence version': createHash('sha256').update(JSON.stringify(properties)).digest('hex')}
}

export function planNotionWrite(properties, {matches, existingVersion, uncertainCreate}) {
  const key = properties['Tracker key']
  if (matches > 1) return {key, action: 'stop', reason: 'Duplicate Tracker keys require HQ review'}
  if (matches === 0 && uncertainCreate) {
    return {key, action: 'stop', reason: 'Prior create is unconfirmed. Recheck Notion before any new create.'}
  }
  if (matches === 0) return {key, action: 'create', properties}
  if (existingVersion === properties['Evidence version']) return {key, action: 'skip'}
  return {key, action: 'update', properties}
}
