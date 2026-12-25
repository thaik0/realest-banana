// Exclude unrelated collections and fields. Fail closed if the evidence history
// exceeds the range this full-history aggregation supports.
export async function readEvidence(db, user) {
  const [account, questions, attempts] = await db.batch([
    db.prepare('SELECT 1 AS active FROM tracker_accounts WHERE user_id=?').bind(user),
    db.prepare(`SELECT json_object(
      'id',id,'url',json_extract(payload,'$.url'),'title',substr(json_extract(payload,'$.title'),1,160),
      'category',substr(json_extract(payload,'$.category'),1,160),
      'difficulty',substr(json_extract(payload,'$.difficulty'),1,160),
      'techniques',json_extract(payload,'$.techniques')
      ) AS evidence FROM tracker_questions WHERE user_id=? LIMIT 5001`).bind(user),
    db.prepare(`SELECT json_object(
      'id',id,'problemId',question_id,'date',attempted_at,'result',json_extract(payload,'$.result'),
      'activeTimeMs',json_extract(payload,'$.activeTimeMs'),
      'outcomeProvenance',json_extract(payload,'$.outcomeProvenance'),
      'diagnostics',json_extract(payload,'$.diagnostics')
      ) AS evidence FROM tracker_attempts WHERE user_id=? LIMIT 5001`).bind(user),
  ])
  if (!account.results.length) throw Error('Account evidence is not initialized')
  if (questions.results.length > 5000 || attempts.results.length > 5000) {
    throw Error('Evidence history exceeds the supported account size')
  }
  const decode = ({results}) => results.map(row => JSON.parse(row.evidence))
  return {problems: decode(questions), attempts: decode(attempts)}
}

export async function readAuthorizedPrompt(db, user, questionId) {
  const row = await db.prepare(`
    SELECT json_extract(payload,'$.statement') AS statement,
           json_extract(payload,'$.statementCapture.capturedAt') AS capturedAt
    FROM tracker_questions
    WHERE user_id=? AND id=? AND source_key LIKE 'https://www.quantguide.io/questions/%'
      AND json_extract(payload,'$.statementCapture.method')='quantguide-prompt-v1'
      AND json_extract(payload,'$.statementCapture.provenance')='observed-prompt'
      AND json_extract(payload,'$.statementCapture.format')='text-with-latex'
      AND length(json_extract(payload,'$.statement')) BETWEEN 1 AND 12000
  `).bind(user, questionId).first()
  return row ? {text: row.statement, capturedAt: row.capturedAt,
    method: 'quantguide-prompt-v1', format: 'text-with-latex', provenance: 'observed-prompt'} : null
}
