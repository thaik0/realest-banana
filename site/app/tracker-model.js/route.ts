import model from '../../lib/tracker-model.mjs?raw';

export function GET() {
  return new Response(model, {headers: {'Content-Type': 'text/javascript; charset=utf-8'}});
}
