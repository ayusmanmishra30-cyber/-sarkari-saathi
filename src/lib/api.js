import { parseText } from '../../shared/parser.js';

/** Ask the server to extract a profile; fall back to the in-browser parser if it is unreachable. */
export async function extractProfile(text) {
  const local = parseText(text);
  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { ...data, hints: [...new Set([...(data.hints || []), ...local.hints])] };
  } catch {
    return { profile: local.profile, in_scope: local.inScope, hints: local.hints, source: 'rules' };
  }
}
