import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { commitOperation, initializeTracker, readTracker, TrackerInputError } from '../../../../lib/tracker-store.mjs';
import { TrackerConflict } from '../../../../lib/tracker-model.mjs';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => Response.json(body, {
  status, headers: {'Cache-Control': 'no-store'},
});

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({error: 'Sign in required'}, 401);
  if (!env.DB) return json({error: 'Account storage unavailable'}, 503);
  if (request.headers.get('x-tracker-account') !== encodeURIComponent(user.userId)) return json({error: 'Account changed'}, 403);
  const state = await readTracker(env.DB, user.userId);
  return json({data: state?.data ?? null});
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({error: 'Sign in required'}, 401);
  if (!env.DB) return json({error: 'Account storage unavailable'}, 503);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({error: 'Invalid origin'}, 403);
  let operation;
  try {
    const raw = await request.text();
    if (raw.length > 2000000) return json({error: 'Operation too large'}, 413);
    operation = JSON.parse(raw);
  } catch {
    return json({error: 'Invalid operation'}, 400);
  }
  if (!operation || operation.account !== encodeURIComponent(user.userId)) return json({error: 'Account changed'}, 403);
  if (operation.initialize === true) {
    try {
      const state = await initializeTracker(env.DB, user.userId);
      return json({data: state?.data});
    } catch {
      return json({error: 'Migration could not be verified. Legacy account data is retained.'}, 503);
    }
  }
  if (typeof operation.id !== 'string' || !/^[\w-]{1,128}$/.test(operation.id) ||
      !['save', 'import'].includes(operation.kind) || !Array.isArray(operation.changes) ||
      !operation.changes.length || operation.changes.length > 5000) return json({error: 'Invalid operation'}, 400);
  try {
    await commitOperation(env.DB, user.userId, operation);
    return json({committed: true, data: (await readTracker(env.DB, user.userId))?.data});
  } catch (error) {
    if (error instanceof TrackerConflict) return json({error: error.message}, 409);
    if (error instanceof TrackerInputError) return json({error: 'Invalid record changes'}, 400);
    return json({error: 'Account storage unavailable. Retry the pending operation.'}, 503);
  }
}
