import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SupabaseRest } from '../lib/supabase-rest.js';
import { handleSupabaseApi } from '../lib/supabase-api.js';

const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const HOOK = '10000000-0000-4000-8000-000000000001';

// Simula PostgREST con un solo hook y registra qué DELETE se envió.
function ctxWith(hook, { linkedEvents = 0 } = {}) {
  const calls = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    const method = init.method || 'GET';
    if (url.pathname === '/rest/v1/hooks' && method === 'GET') return new Response(JSON.stringify([hook]), { status: 200 });
    if (url.pathname === '/rest/v1/calendar_events' && method === 'GET') {
      return new Response(JSON.stringify(Array.from({ length: linkedEvents }, (_, i) => ({ id: `e${i}` }))), { status: 200 });
    }
    if (url.pathname === '/rest/v1/hooks' && method === 'DELETE') {
      calls.push(url.searchParams.toString());
      const ownerOk = url.searchParams.get('author_id') === `eq.${hook.author_id}`;
      const privateOk = url.searchParams.get('visibility') === 'eq.private' ? hook.visibility === 'private' : true;
      return new Response(JSON.stringify(ownerOk && privateOk ? [hook] : []), { status: 200 });
    }
    return new Response(JSON.stringify({ message: `Unexpected ${method} ${url.pathname}` }), { status: 404 });
  };
  const db = new SupabaseRest({ url: 'https://creatorbrain-test.supabase.co', anonKey: 'k', accessToken: 't', fetchImpl });
  return { calls, ctx: { supabase: db, user: { id: ME, displayName: 'Sophia', email: 's@example.test' } } };
}

const baseHook = { id: HOOK, body: 'Nadie te cuenta esto', category: 'Lifestyle', views: 0, is_hidden: false, created_at: '2026-11-01T00:00:00Z', source: 'personal' };

test('borra un hook privado propio y avisa cuántas publicaciones quedaron sin hook', async () => {
  const { ctx, calls } = ctxWith({ ...baseHook, author_id: ME, visibility: 'private' }, { linkedEvents: 2 });
  const r = await handleSupabaseApi('DELETE', `/api/hooks/${HOOK}`, {}, new URLSearchParams(), ctx);
  assert.deepEqual(r, { ok: true, publicacionesDesvinculadas: 2 });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /author_id=eq\./);
  assert.match(calls[0], /visibility=eq\.private/);
});

test('rechaza borrar un hook público, aunque sea propio', async () => {
  const { ctx, calls } = ctxWith({ ...baseHook, author_id: ME, visibility: 'public' });
  await assert.rejects(handleSupabaseApi('DELETE', `/api/hooks/${HOOK}`, {}, new URLSearchParams(), ctx), (e) => e.status === 409);
  assert.equal(calls.length, 0);
});

test('rechaza borrar el hook de otra persona', async () => {
  const { ctx, calls } = ctxWith({ ...baseHook, author_id: OTHER, visibility: 'public' });
  await assert.rejects(handleSupabaseApi('DELETE', `/api/hooks/${HOOK}`, {}, new URLSearchParams(), ctx), (e) => e.status === 403);
  assert.equal(calls.length, 0);
});

test('el servidor registra la ruta DELETE y la interfaz solo ofrece Eliminar en hooks privados propios', async () => {
  const server = await readFile(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /route\("DELETE", "\/api\/hooks\/:id"/);
  const view = await readFile(new URL('../public/js/views/hooks.js', import.meta.url), 'utf8');
  assert.match(view, /h\.esMio[\s\S]{0,400}privado \?[^\n]*data-act="delete"/);
  assert.match(view, /data-confirm-delete/);
});
