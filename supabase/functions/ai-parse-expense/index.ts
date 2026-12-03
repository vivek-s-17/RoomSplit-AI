// Edge Function: turn a voice transcript into suggested expense fields.
// Secrets (GROQ_API_KEY) live only here. The app never sees them. Output is validated and only prefills a form.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { groqProvider, MAX_INPUT, parseWithProvider } from '../_shared/llm.ts';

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

  // Authenticate the caller with their own JWT. verify_jwt also gates this at the gateway.
  const auth = req.headers.get('authorization');
  if (!auth) return json({ error: 'unauthorized' }, 401);
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) return json({ error: 'unauthorized' }, 401);

  let transcript: unknown;
  try {
    transcript = (await req.json()).transcript;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > MAX_INPUT) return json({ error: 'bad_request' }, 400);

  // AI is optional: with no key the app keeps working on its on-device parser.
  const apiKey = Deno.env.get('GROQ_API_KEY');
  if (!apiKey) return json({ available: false, reason: 'not_configured' });

  const { data: allowed, error: rateError } = await supabase.rpc('ai_rate_check', { p_limit: 30 });
  if (rateError) return json({ available: false, reason: 'error' });
  if (!allowed) return json({ available: false, reason: 'rate_limited' }, 429);

  try {
    const provider = groqProvider({
      apiKey,
      model: Deno.env.get('GROQ_MODEL') ?? 'llama-3.3-70b-versatile',
      baseUrl: Deno.env.get('GROQ_BASE_URL') ?? 'https://api.groq.com/openai/v1',
      timeoutMs: 8000,
    });
    const result = await parseWithProvider(provider, transcript, new Date().toISOString().slice(0, 10));
    return result ? json({ available: true, result }) : json({ available: false, reason: 'invalid_output' });
  } catch (e) {
    console.error('ai-parse-expense failed:', e instanceof Error ? e.message : 'unknown'); // never log the transcript
    return json({ available: false, reason: 'provider_error' });
  }
});
