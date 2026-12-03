// Edge Function: hands-free expense entry. Auth is the caller's own JWT, so row level security and the
// save_expense_auto RPC apply exactly as for the app. The service role is never used here.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { groqProvider } from '../_shared/llm.ts';
import { handleQuickExpense, parseRequest, type QuickDeps, type SaveAutoResult } from '../_shared/quickExpense.ts';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const auth = req.headers.get('authorization');
  if (!auth) return json({ error: 'unauthorized' }, 401);
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) return json({ error: 'unauthorized' }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const request = parseRequest(body);
  if (!request) return json({ error: 'bad_request' }, 400);

  const apiKey = Deno.env.get('GROQ_API_KEY');
  const deps: QuickDeps = {
    userId: user.user.id,
    serverDate: new Date().toISOString().slice(0, 10),
    llm: apiKey
      ? groqProvider({
          apiKey,
          model: Deno.env.get('GROQ_MODEL') ?? 'llama-3.3-70b-versatile',
          baseUrl: Deno.env.get('GROQ_BASE_URL') ?? 'https://api.groq.com/openai/v1',
          timeoutMs: 8000,
        })
      : null,
    async llmAllowed() {
      const { data, error } = await supabase.rpc('ai_rate_check', { p_limit: 30 });
      return !error && data === true;
    },
    async listRooms() {
      const { data, error } = await supabase
        .from('room_members')
        .select('room_id, rooms(name)')
        .eq('user_id', user.user.id)
        .eq('status', 'active');
      if (error) throw error;
      return (data ?? []).map((r: { room_id: string; rooms: { name: string } | { name: string }[] | null }) => ({
        id: r.room_id,
        name: (Array.isArray(r.rooms) ? r.rooms[0]?.name : r.rooms?.name) ?? 'Room',
      }));
    },
    async loadRoom(roomId) {
      const [room, members, aliases] = await Promise.all([
        supabase.from('rooms').select('auto_save_limit_paise').eq('id', roomId).maybeSingle(),
        supabase.from('room_members').select('user_id, profiles(full_name)').eq('room_id', roomId).eq('status', 'active'),
        supabase.from('member_aliases').select('user_id, alias').eq('room_id', roomId),
      ]);
      if (room.error || members.error || aliases.error || !room.data) return null;
      const byUser = new Map<string, string[]>();
      for (const a of (aliases.data ?? []) as { user_id: string; alias: string }[]) byUser.set(a.user_id, [...(byUser.get(a.user_id) ?? []), a.alias]);
      return {
        id: roomId,
        autoLimitPaise: Number(room.data.auto_save_limit_paise),
        members: (members.data ?? []).map((m: { user_id: string; profiles: { full_name: string } | { full_name: string }[] | null }) => ({
          id: m.user_id,
          name: (Array.isArray(m.profiles) ? m.profiles[0]?.full_name : m.profiles?.full_name) ?? 'Member',
          aliases: byUser.get(m.user_id) ?? [],
        })),
      };
    },
    async saveAuto(a) {
      const { data, error } = await supabase.rpc('save_expense_auto', {
        p_room: a.roomId,
        p_idempotency_key: a.idempotencyKey,
        p_name: a.name,
        p_amount_paise: a.amountPaise,
        p_category: a.category,
        p_merchant: a.merchant as string,
        p_date: a.date,
        p_paid_by: a.paidBy,
        p_notes: null as unknown as string,
        p_source: a.source,
        p_participants: a.participants,
        p_image_hash: a.imageHash as unknown as number,
        p_force_duplicate: a.forceDuplicate,
        p_confirmed_large: a.confirmedLarge,
      });
      if (error) throw error;
      return data as SaveAutoResult;
    },
  };

  try {
    return json(await handleQuickExpense(request, deps));
  } catch (e) {
    const code = (e as { code?: string }).code;
    console.error('quick-expense failed:', code ?? (e instanceof Error ? e.message : 'unknown')); // never log the transcript
    if (code === '42501') return json({ error: 'forbidden' }, 403);
    if (code === '22023') return json({ error: 'bad_request' }, 400);
    if (code === 'P0001') return json({ error: 'month_finalized' }, 409);
    return json({ error: 'server_error' }, 500);
  }
});
