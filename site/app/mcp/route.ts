import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../chatgpt-auth'
import {evidenceTools, runEvidence, validateEvidenceCall} from '../../lib/tracker-evidence.mjs'
import {readAuthorizedPrompt, readEvidence} from '../../lib/tracker-evidence-store.mjs'

export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, {
  status, headers: {'Cache-Control': 'no-store'},
})

export async function POST(request: Request) {
  // Sites supplies the identity after applying Site access policy. Browser
  // credentials and identity values supplied in JSON are never accepted.
  const user = await getChatGPTUser()
  if (!user) return json({error: 'Sign in required'}, 401)
  const reader = request.body?.getReader()
  const decoder = new TextDecoder()
  let message
  try {
    if (!reader) throw Error()
    let bytes = 0
    let raw = ''
    for (;;) {
      const {value, done} = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 8192) {
        await reader.cancel()
        return json({error: 'Request too large'}, 413)
      }
      raw += decoder.decode(value, {stream: true})
    }
    message = JSON.parse(raw + decoder.decode())
  } catch {
    return json({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'Invalid JSON'}}, 400)
  }
  const id = message?.id
  if (message?.jsonrpc !== '2.0' || (typeof id !== 'string' && typeof id !== 'number')) {
    return json({jsonrpc: '2.0', id: null, error: {code: -32600, message: 'Invalid request'}}, 400)
  }
  const reply = (result: unknown) => json({jsonrpc: '2.0', id, result})
  switch (message.method) {
    case 'server/discover':
      return reply({supportedVersions: ['2026-07-28'], capabilities: {tools: {}}})
    case 'tools/list':
      return reply({tools: evidenceTools})
    case 'tools/call': {
      const name = message.params?.name
      const failure = (text: string) => reply({content: [{type: 'text', text}], isError: true})
      let args
      try {
        args = validateEvidenceCall(name, message.params?.arguments)
      } catch {
        return failure('Unknown tool or invalid arguments')
      }
      if (!env.DB) return failure('Account storage unavailable')
      let result
      try {
        const data = await readEvidence(env.DB, user.userId)
        result = runEvidence(name, args, data, user.userId)
        if (name === 'question_evidence' && 'questionId' in args && typeof args.questionId === 'string') {
          result = {...result, statement: await readAuthorizedPrompt(env.DB, user.userId, args.questionId)}
        }
      } catch (error) {
        const expected = error instanceof Error && [
          'Question not found', 'Question has no eligible difficult attempt', 'Account evidence is not initialized', 'Evidence history exceeds the supported account size',
        ].includes(error.message)
        return failure(expected ? (error as Error).message : 'Evidence unavailable')
      }
      return reply({content: [{type: 'text', text: JSON.stringify(result)}]})
    }
    default:
      return json({jsonrpc: '2.0', id, error: {code: -32601, message: 'Unknown method'}})
  }
}
