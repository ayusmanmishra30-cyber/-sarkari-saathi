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

// ---- "Almost eligible" ------------------------------------------------------
// A scheme is a near miss when every rule but one already holds, and that one can
// change: the person will reach the minimum age soon, or the family can get a BPL
// or ration card. Income, state, gender and the like are never offered as "fixes".

const OBTAINABLE = ['bpl', 'has_ration_card'];
const MAX_YEARS_AHEAD = 10;
// Above this family income a BPL or ration card is not a realistic suggestion
// (an approximation: card rules differ by state).
const MAX_INCOME_FOR_CARD = 300000;

/** For a rule that evaluates false: { type: 'age', at, years } | { type: 'get', fields } | null. */
function fixFor(rule, profile, hints) {
  if (rule.all) {
    const results = rule.all.map((r) => evalRule(r, profile, hints));
    const failed = rule.all.filter((_, i) => results[i].ok === false);
    if (failed.length !== 1 || results.some((r) => r.ok === null)) return null;
    return fixFor(failed[0], profile, hints);
  }
  if (rule.any) {
    const fixes = rule.any.map((r) => fixFor(r, profile, hints)).filter(Boolean);
    // Getting a card is quicker than waiting years, so offer that first.
    const fields = [...new Set(fixes.filter((f) => f.type === 'get').flatMap((f) => f.fields))];
    if (fields.length) return { type: 'get', fields };
    return fixes.filter((f) => f.type === 'age').sort((a, b) => a.years - b.years)[0] || null;
  }
  if (rule.field === 'age' && profile.age != null) {
    const min = rule.op === 'gte' ? rule.value : rule.op === 'between' ? rule.value[0] : null;
    const years = min != null ? min - profile.age : 0;
    return years > 0 && years <= MAX_YEARS_AHEAD ? { type: 'age', at: min, years } : null;
  }
  if (OBTAINABLE.includes(rule.field) && rule.op === 'eq' && rule.value === true && profile[rule.field] === false
    && !(profile.annual_income > MAX_INCOME_FOR_CARD)) {
    return { type: 'get', fields: [rule.field] };
  }
  return null;
}

/**
 * Schemes the person is one changeable step away from:
 * [{ scheme, fix, reasons }], at most `limit`, card fixes first, then soonest age.
 */
export function nearMisses(schemes, profile, hints = [], limit = 3) {
  const out = [];
  for (const scheme of schemes) {
    if ((scheme.skipIf || []).some((r) => evalRule(r, profile, hints).ok === true)) continue;
    const results = scheme.rules.map((r) => evalRule(r, profile, hints));
    const failed = results.map((r, i) => (r.ok === false ? i : -1)).filter((i) => i >= 0);
    if (failed.length !== 1 || results.some((r) => r.ok === null)) continue;
    const fix = fixFor(scheme.rules[failed[0]], profile, hints);
    if (fix) out.push({ scheme, fix, reasons: results.flatMap((r) => r.reasons) });
  }
  const rank = (n) => (n.fix.type === 'get' ? 0 : n.fix.years);
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}
