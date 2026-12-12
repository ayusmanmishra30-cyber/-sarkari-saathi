// Rule-based eligibility matching. Runs in code only; the LLM never decides eligibility.
// Each rule evaluates to true, false, or null (unknown because a field is missing).

function evalRule(rule, profile, hints = []) {
  if (rule.always) return { ok: true, reasons: [], missing: [] };
  if (rule.all) {
    const results = rule.all.map((r) => evalRule(r, profile, hints));
    if (results.some((r) => r.ok === false)) return { ok: false, reasons: [], missing: [] };
    if (results.some((r) => r.ok === null)) return { ok: null, reasons: [], missing: results.flatMap((r) => r.missing) };
    return { ok: true, reasons: results.flatMap((r) => r.reasons), missing: [] };
  }
  if (rule.any) {
    const results = rule.any.map((r) => evalRule(r, profile, hints));
    const hit = results.find((r) => r.ok === true);
    if (hit) return hit;
    if (results.every((r) => r.ok === false)) return { ok: false, reasons: [], missing: [] };
    return { ok: null, reasons: [], missing: results.flatMap((r) => r.missing) };
  }
  const value = rule.field === '_hint' ? (hints.includes(rule.value) ? rule.value : undefined) : profile[rule.field];
  if (value === undefined || value === null) return { ok: null, reasons: [], missing: rule.field === '_hint' ? [] : [rule.field] };
  let ok;
  switch (rule.op) {
    case 'eq': ok = value === rule.value; break;
    case 'in': ok = rule.value.includes(value); break;
    case 'lte': ok = Number(value) <= rule.value; break;
    case 'gte': ok = Number(value) >= rule.value; break;
    case 'between': ok = Number(value) >= rule.value[0] && Number(value) <= rule.value[1]; break;
    default: ok = false;
  }
  return { ok, reasons: ok && rule.reason ? [{ id: rule.reason, rule }] : [], missing: [] };
}

/** Evaluate one scheme: { status: true|false|null, reasons, missing, trueCount }. */
export function evaluateScheme(scheme, profile, hints = []) {
  const results = scheme.rules.map((r) => evalRule(r, profile, hints));
  const trueCount = results.filter((r) => r.ok === true).length;
  let status = true;
  if (results.some((r) => r.ok === false)) status = false;
  else if (results.some((r) => r.ok === null)) status = null;
  return {
    status,
    trueCount,
    reasons: results.flatMap((r) => r.reasons),
    missing: [...new Set(results.flatMap((r) => r.missing))],
  };
}

export function matchSchemes(schemes, profile, hints = []) {
  return schemes
    .map((scheme) => ({ scheme, ...evaluateScheme(scheme, profile, hints) }))
    .filter((r) => r.status === true);
}

/**
 * Which field should we ask about next? Only schemes that are still undecided
 * and look relevant (some rule already holds, or a hint matches) are considered.
 */
export function nextMissingField(schemes, profile, hints = [], alreadyAsked = []) {
  const candidates = [];
  schemes.forEach((scheme, order) => {
    const ev = evaluateScheme(scheme, profile, hints);
    if (ev.status !== null) return;
    if ((scheme.skipIf || []).some((r) => evalRule(r, profile, hints).ok === true)) return;
    // A specific hint (e.g. "farmer") outranks the generic "always relevant" one.
    const hintScore = Math.max(0, ...(scheme.hints || [])
      .filter((h) => evalRule(h, profile, hints).ok === true)
      .map((h) => (h.always ? 0.5 : 1)));
    // Share of the scheme's rules already satisfied, so one generic match (e.g. an
    // age range) on a three-rule scheme ranks below a direct hint like "farmer".
    const score = (ev.trueCount / scheme.rules.length) * 2 + hintScore;
    if (score === 0) return;
    const fields = ev.missing.filter((f) => !alreadyAsked.includes(f));
    if (!fields.length) return;
    candidates.push({ score, order, field: fields[0] });
  });
  candidates.sort((a, b) => b.score - a.score || a.order - b.order);
  return candidates[0]?.field ?? null;
}
