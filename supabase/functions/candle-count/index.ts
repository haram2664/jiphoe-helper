import { timingSafeEqual } from 'node:crypto';

Deno.serve(async request => {
  const expected = Deno.env.get('CANDLE_COUNT_KEY');
  const supplied = request.headers.get('x-count-key') || '';
  const encoder = new TextEncoder();
  const bytes = encoder.encode(supplied);
  if (!expected || request.method !== 'POST' || bytes.length !== expected.length ||
      !timingSafeEqual(bytes, encoder.encode(expected))) return new Response(null, {status: 403});

  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const users = new Set<string>();
  for (let page = 1; ; page++) {
    const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users?page=${page}&per_page=200`, {
      headers: {apikey: key, Authorization: `Bearer ${key}`},
    });
    if (!response.ok) return new Response(null, {status: 502});
    const batch = (await response.json()).users;
    if (!Array.isArray(batch)) return new Response(null, {status: 502});
    for (const user of batch) {
      if (!user.deleted_at && user.email_confirmed_at && user.email?.endsWith('@accounts.jiphoe-helper.baze.cloud')) users.add(user.id);
    }
    if (batch.length < 200) break;
  }
  return Response.json({count: users.size}, {headers: {'Cache-Control':'no-store'}});
});
