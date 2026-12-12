import { t } from './languages.js';
import { BOOLEAN_FIELDS, ENUMS, FIELDS } from './parser.js';

/** ₹2,00,000 */
export function formatRupees(n) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

/** "2 lakh rupees" / "50 thousand rupees" in the chosen language, easy to hear. */
export function spokenRupees(n, lang) {
  const u = (k) => t(lang, `units.${k}`);
  if (n >= 100000) {
    const lakh = Math.round((n / 100000) * 100) / 100;
    return `${lakh} ${u('lakh')} ${u('rupees')}`;
  }
  if (n >= 1000 && n % 1000 === 0) return `${n / 1000} ${u('thousand')} ${u('rupees')}`;
  return `${Math.round(n)} ${u('rupees')}`;
}

/** Display value of a profile field. */
export function displayValue(field, value, lang) {
  if (value === undefined || value === null) return '';
  if (field === 'annual_income') return formatRupees(value);
  if (field === 'age') return `${value} ${t(lang, 'units.years')}`;
  if (field === 'class12_percentage') return `${value}%`;
  if (BOOLEAN_FIELDS.includes(field)) return t(lang, `values.boolean.${value}`);
  if (ENUMS[field]) return t(lang, `values.${field}.${value}`);
  if (field === 'state') { const name = t(lang, `values.state.${value}`); return name.startsWith('values.') ? String(value) : name; }
  return String(value);
}

/** Value as it should be spoken (numbers read out in words-friendly form). */
export function spokenValue(field, value, lang) {
  if (field === 'annual_income') return spokenRupees(value, lang);
  if (field === 'class12_percentage') return `${value} ${t(lang, 'units.percent')}`;
  return displayValue(field, value, lang);
}

/** [{ field, label, value }] for the fields we know, in a stable order. */
export function profileRows(profile, lang) {
  return FIELDS.filter((f) => profile[f] !== undefined && profile[f] !== null)
    .map((f) => ({ field: f, label: t(lang, `fields.${f}`), value: displayValue(f, profile[f], lang) }));
}

export function spokenSummary(profile, lang) {
  return FIELDS.filter((f) => profile[f] !== undefined && profile[f] !== null)
    .map((f) => `${t(lang, `fields.${f}`)}: ${spokenValue(f, profile[f], lang)}`)
    .join('. ');
}

/** Human "why you qualify" lines for a matched scheme. */
export function reasonLines(match, profile, lang) {
  return match.reasons.map(({ id, rule }) => {
    const params = {
      income: profile.annual_income != null ? formatRupees(profile.annual_income) : '',
      limit: typeof rule.value === 'number' ? formatRupees(rule.value) : '',
      pct: profile.class12_percentage,
      category: profile.category ? t(lang, `values.category.${profile.category}`) : '',
      age: profile.age,
      min: Array.isArray(rule.value) ? rule.value[0] : rule.value,
      max: Array.isArray(rule.value) ? rule.value[1] : '',
    };
    return t(lang, `reasons.${id}`, params);
  });
}

/** "From age 60, in 5 years" / "If your family gets a BPL card or a ration card". */
export function fixLine(fix, lang) {
  if (fix.type === 'age') return t(lang, fix.years === 1 ? 'almost.ageOne' : 'almost.age', { at: fix.at, years: fix.years });
  const docs = fix.fields.map((x) => t(lang, `almost.docs.${x}`)).join(` ${t(lang, 'almost.or')} `);
  return t(lang, 'almost.get', { docs });
}
