import { getJson, setJson } from './cache.js';

// Provider-agnostic client for any OpenAI-compatible chat completions endpoint.
// Env: AI_BASE_URL (for example https://api.openai.com/v1), AI_API_KEY, AI_MODEL, optional AI_DAILY_CALLS.
export const aiConfigured = () => Boolean(process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL);

function endpoint(): string {
  const base = (process.env.AI_BASE_URL ?? '').replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

/** Counts calls per day so a bug or a busy day can't run up the bill. */
async function withinBudget(): Promise<boolean> {
  const limit = parseInt(process.env.AI_DAILY_CALLS ?? '300', 10);
  const key = `ai:calls:${new Date().toISOString().slice(0, 10)}`;
  const used = (await getJson<number>(key)) ?? 0;
  if (used >= limit) return false;
  await setJson(key, used + 1, 60 * 60 * 26);
  return true;
}

export type AiResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/** Asks for a JSON object and validates it. Never throws. */
export async function aiJson<T>(system: string, user: string, validate: (raw: unknown) => T | null): Promise<AiResult<T>> {
  if (!aiConfigured()) return { ok: false, reason: 'AI not configured' };
  if (!(await withinBudget())) return { ok: false, reason: 'Daily AI budget reached' };
  try {
    const r = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(14000),
    });
    if (!r.ok) return { ok: false, reason: `AI provider returned ${r.status}` };
    const body = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content ?? '';
    const json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    const value = validate(json);
    return value === null ? { ok: false, reason: 'AI output failed validation' } : { ok: true, value };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message.slice(0, 120) : 'AI call failed' };
  }
}
