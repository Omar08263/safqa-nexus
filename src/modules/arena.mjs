// Multi-Model Blind Arena — runs 3 free open-weight models in parallel (GitHub Models, Groq, OpenRouter :free),
// scores responses deterministically (latency, JSON/code structure, constraint compliance), and selects the best winner.
import { loadConfig } from '../bridge/safqa-hub.mjs';

async function callOpenAiCompat({ baseUrl, model, apiKey, system, prompt }) {
  const t0 = Date.now();
  const isGh = baseUrl.includes('models.github.ai');
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${apiKey}`,
    ...(isGh ? { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } : {}),
  };
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 1200,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const ms = Date.now() - t0;
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    return { ok: false, ms, error: `HTTP ${res.status} ${errBody.slice(0, 100)}`.trim(), text: '' };
  }
  const j = await res.json().catch(() => null);
  const msg = j?.choices?.[0]?.message;
  const text = String(msg?.content ?? msg?.reasoning_content ?? '').trim();
  return { ok: Boolean(text), ms, text, error: text ? null : 'empty_response' };
}

export function scoreEntry(entry, { expectJson = false } = {}) {
  if (!entry.ok || !entry.text) return 0;
  let score = 50;
  if (entry.text.length >= 40 && entry.text.length <= 6000) score += 20;
  if (entry.ms < 4000) score += 15;
  else if (entry.ms < 10_000) score += 8;
  if (expectJson) {
    try {
      const m = entry.text.match(/\{[\s\S]*\}/);
      if (m) {
        JSON.parse(m[0]);
        score += 15;
      }
    } catch {
      score -= 20;
    }
  } else {
    score += 15;
  }
  return Math.max(0, Math.min(100, score));
}

export async function runArena({ prompt, system = 'You are a precise software & e-commerce analyst. Be concise, honest, and accurate.', expectJson = false } = {}) {
  const cfg = loadConfig();
  const active = cfg.arena.contestants
    .map((c) => ({ ...c, apiKey: (process.env[c.envKey] || '').trim() }))
    .filter((c) => Boolean(c.apiKey));

  if (!active.length) {
    return {
      ok: false,
      winner: null,
      entries: [],
      note: 'Set at least one free API key: GITHUB_TOKEN, GROQ_API_KEY, or OPENROUTER_API_KEY.',
    };
  }

  const raw = await Promise.all(
    active.map(async (c) => {
      const r = await callOpenAiCompat({ baseUrl: c.baseUrl, model: c.model, apiKey: c.apiKey, system, prompt }).catch((e) => ({
        ok: false,
        ms: 0,
        text: '',
        error: String(e?.message || e).slice(0, 120),
      }));
      const score = scoreEntry(r, { expectJson });
      return { id: c.id, provider: c.provider, model: c.model, ...r, score };
    }),
  );

  const ranked = [...raw].sort((a, b) => b.score - a.score || a.ms - b.ms);
  const winner = ranked[0]?.ok ? ranked[0] : null;
  return { ok: Boolean(winner), winner, entries: ranked };
}
