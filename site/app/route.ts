import html from './tracker.html?raw';
import { getChatGPTUser } from './chatgpt-auth';

export const dynamic = 'force-dynamic';
export async function GET() {
  const user = await getChatGPTUser();
  const page = html.replace('TRACKER_ACCOUNT_PLACEHOLDER', user ? encodeURIComponent(user.userId) : '');
  return new Response(page, {headers: {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'}});
}
