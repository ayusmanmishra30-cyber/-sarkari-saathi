// Voice commands on the results screen, in Odia, Hindi and English (native script
// or romanised). parseCommand turns a transcript into one action, or null.

import { normalize } from './parser.js';
import { odiaToDevanagari } from './transliterate.js';

const B = '\\p{L}\\p{M}\\d';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function words(list) {
  // Odia words also match their Devanagari spelling (Hindi-mode listening writes Odia that way).
  const all = [...new Set(list.flatMap((w) => (/[଀-୿]/u.test(w) ? [w, odiaToDevanagari(w)] : [w])))];
  const alts = all.map((w) => esc(w.normalize('NFC').toLowerCase()).replace(/ /g, '\\s*')).sort((a, b) => b.length - a.length).join('|');
  return new RegExp(`(?<![${B}])(?:${alts})(?![${B}])`, 'u');
}

const KW = {
  restart: words(['start over', 'start again', 'restart', 'new search', 'shuru se', 'naya shuru', 'phir se shuru', 'fir se shuru',
    'नया शुरू', 'शुरू से', 'फिर से शुरू', 'दोबारा शुरू', 'ନୂଆ ଆରମ୍ଭ', 'ପୁଣି ଆରମ୍ଭ', 'ଆରମ୍ଭରୁ', 'nua arambha']),
  summary: words(['summary', 'send', 'message', 'sms', 'whatsapp', 'saransh', 'bhejo', 'bhej do',
    'सारांश', 'भेजो', 'भेज दो', 'भेजें', 'मैसेज', 'संदेश', 'ସାରାଂଶ', 'ପଠାନ୍ତୁ', 'ପଠାଅ', 'ମେସେଜ', 'saransha']),
  reminder: words(['reminder', 'remind', 'remind me', 'yaad dilao', 'yaad', 'रिमाइंडर', 'याद', 'याद दिलाओ', 'ରିମାଇଣ୍ଡର', 'ମନେ ପକାଇ', 'ମନେ']),
  next: words(['next', 'next one', 'agla', 'agli', 'aage', 'aagla', 'अगला', 'अगली', 'आगे', 'ପରବର୍ତ୍ତୀ', 'ଆଗକୁ', 'ତା ପରେ', 'porobarti', 'agaku']),
  repeat: words(['repeat', 'again', 'once more', 'say again', 'phir se', 'fir se', 'dobara', 'dubara',
    'फिर से', 'फिरसे', 'दोबारा', 'दुबारा', 'रिपीट', 'ପୁଣି', 'ପୁଣିଥରେ', 'ଆଉଥରେ', 'ଆଉ ଥରେ', 'puni', 'au thare']),
  stop: words(['stop', 'enough', 'thats all', "that's all", 'bas', 'ruko', 'band karo', 'बस', 'रुको', 'बंद करो', 'ଥାଉ', 'ବନ୍ଦ କର', 'ରୁହ', 'hela']),
};

const ORDINALS = [
  [1, ['first', '1st', 'one', 'pehla', 'pehli', 'pahla', 'ek', 'एक', 'पहला', 'पहली', 'ପ୍ରଥମ', 'ଏକ', 'prathama']],
  [2, ['second', '2nd', 'two', 'doosra', 'dusra', 'doosri', 'do', 'दो', 'दूसरा', 'दूसरी', 'ଦ୍ୱିତୀୟ', 'ଦୁଇ', 'dui']],
  [3, ['third', '3rd', 'three', 'teesra', 'tisra', 'teen', 'तीन', 'तीसरा', 'तीसरी', 'ତୃତୀୟ', 'ତିନି', 'tini']],
  [4, ['fourth', '4th', 'four', 'chautha', 'chauthi', 'char', 'चार', 'चौथा', 'चौथी', 'ଚତୁର୍ଥ', 'ଚାରି', 'chari']],
  [5, ['fifth', '5th', 'five', 'paanchva', 'panchva', 'paanch', 'पांच', 'पाँच', 'पांचवां', 'पाँचवाँ', 'ପଞ୍ଚମ', 'ପାଞ୍ଚ', 'pancha']],
  [6, ['sixth', '6th', 'six', 'chhatha', 'chhe', 'छह', 'छठा', 'छठी', 'ଷଷ୍ଠ', 'ଛଅ']],
  [7, ['seventh', '7th', 'seven', 'saatva', 'saat', 'सात', 'सातवां', 'ସପ୍ତମ', 'ସାତ']],
  [8, ['eighth', '8th', 'eight', 'aathva', 'aath', 'आठ', 'आठवां', 'ଅଷ୍ଟମ', 'ଆଠ']],
].map(([n, list]) => [n, words(list)]);

// Name words shared by many schemes, so they cannot pick out one card.
const GENERIC = new Set(['pm', 'yojana', 'scheme', 'pension', 'the', 'for', 'and', 'odisha', 'india', 'bharat', 'pradhan', 'mantri',
  'योजना', 'पेंशन', 'ओडिशा', 'पीएम', 'ଯୋଜନା', 'ପେନସନ', 'ଓଡ଼ିଶା', 'ପିଏମ୍', 'ଭତ୍ତା']);

const tokens = (s) => normalize(s).split(/[^\p{L}\p{M}\d]+/u).filter((w) => w.length >= 3 && !GENERIC.has(w));

/**
 * Words that name exactly one of the shown schemes (in any language), e.g. "subhadra",
 * "ujjwala", "उज्ज्वला". Shared words like "kisan" (PM-KISAN and CM-KISAN) are left out.
 */
function nameKeys(matches) {
  const perScheme = matches.map((m) => new Set(Object.values(m.scheme.text).flatMap((x) => tokens(x.name))));
  return perScheme.map((set, i) => [...set].filter((w) => perScheme.every((other, j) => j === i || !other.has(w))));
}

/**
 * Turn a transcript into a results-screen command:
 *   { type: 'detail', index } | { type: 'next' } | { type: 'repeat' } | { type: 'summary' }
 *   | { type: 'reminder' } | { type: 'restart' } | { type: 'stop' } | null
 */
export function parseCommand(text, matches = []) {
  const s = normalize(text);
  if (!s) return null;
  if (KW.restart.test(s)) return { type: 'restart' };
  if (KW.summary.test(s)) return { type: 'summary' };
  if (KW.reminder.test(s)) return { type: 'reminder' };

  // A scheme picked by number ("2", "number two", "दूसरा") or by name ("Subhadra").
  const digit = s.match(/(?<!\d)(\d{1,2})(?!\d)/);
  let index = digit ? Number(digit[1]) : null;
  if (index == null) for (const [n, re] of ORDINALS) if (re.test(s)) { index = n; break; }
  if (index != null && index >= 1 && index <= matches.length) return { type: 'detail', index: index - 1 };
  const keys = nameKeys(matches);
  const byName = keys.findIndex((list) => list.some((w) => s.includes(w)));
  if (byName >= 0) return { type: 'detail', index: byName };

  if (KW.next.test(s)) return { type: 'next' };
  if (KW.repeat.test(s)) return { type: 'repeat' };
  if (KW.stop.test(s)) return { type: 'stop' };
  return null;
}
