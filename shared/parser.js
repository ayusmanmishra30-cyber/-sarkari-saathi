import { odiaToDevanagari } from './transliterate.js';
// Rule-based understanding for Odia, Hindi and English (native script and
// romanised), used when no LLM key is configured and for follow-up answers.
// Runs in both the browser and the Node server.

export const FIELDS = [
  'age', 'gender', 'state', 'category', 'annual_income', 'marital_status', 'occupation',
  'bpl', 'has_ration_card', 'owns_land', 'student_level', 'class12_percentage',
  'has_lpg', 'house_type',
];

export const ENUMS = {
  gender: ['male', 'female', 'other'],
  category: ['general', 'obc', 'sc', 'st'],
  marital_status: ['single', 'married', 'widow'],
  occupation: ['student', 'farmer', 'labourer', 'homemaker', 'unemployed', 'retired', 'other'],
  student_level: ['school', 'class11_12', 'college', 'none'],
  house_type: ['kutcha', 'pucca', 'none'],
};
export const BOOLEAN_FIELDS = ['bpl', 'has_ration_card', 'owns_land', 'has_lpg'];
export const NUMBER_FIELDS = ['age', 'annual_income', 'class12_percentage'];

// ---------------------------------------------------------------------------
// Text helpers

const L = '\\p{L}\\p{M}\\d'; // characters that make up a "word"
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Regex matching any of the words as whole words. `prefix` allows suffixes (inflections). */
// Every Odia keyword also matches its Devanagari spelling, because when the
// browser cannot recognise Odia we listen in Hindi mode, and the Hindi recogniser
// writes Odia speech in Devanagari (ବୟସ → बयस).
const withDevanagari = (list) => [...new Set(list.flatMap((w) => (/[଀-୿]/u.test(w) ? [w, odiaToDevanagari(w)] : [w])))];

function words(list, { prefix = false } = {}) {
  const alts = withDevanagari(list).map((w) => esc(w.normalize('NFC').toLowerCase()).replace(/ /g, '\\s*'))
    .sort((a, b) => b.length - a.length).join('|');
  return new RegExp(`(?<![${L}])(?:${alts})${prefix ? '' : `(?![${L}])`}`, 'gu');
}

const ODIA_DIGITS = '୦୧୨୩୪୫୬୭୮୯';
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

export function normalize(text) {
  let s = String(text || '').normalize('NFC').toLowerCase();
  s = s.replace(/[୦-୯]/g, (d) => String(ODIA_DIGITS.indexOf(d)))
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  s = s.replace(/(\d),(?=\d)/g, '$1'); // 2,00,000 -> 200000
  s = s.replace(/₹\s*/g, ' rs ');
  s = s.replace(/[’']/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

// ---------------------------------------------------------------------------
// Numbers

const UNIT_WORDS = {
  lakh: ['लक्ख', 'लख', 'lakh', 'lakhs', 'lac', 'lacs', 'laakh', 'lakha', 'lakh rupees', 'लाख', 'ଲକ୍ଷ', 'ଲକ୍ଷେ', 'ଲାଖ'],
  thousand: ['thousand', 'hazar', 'hazaar', 'hajar', 'hajaar', 'hazār', 'हज़ार', 'हजार', 'ହଜାର'],
  years: ['ईयर्स', 'ईयर', 'इयर्स', 'इयर', 'ୟିଅର୍ସ', 'ଇୟର୍ସ', 'ଇୟର', 'years', 'year', 'yrs', 'yr', 'saal', 'sal', 'baras', 'baras', 'barsa', 'barsha', 'barsh', 'varsh', 'varsha',
    'साल', 'वर्ष', 'बरस', 'ବର୍ଷ', 'ବରଷ', 'ବର୍ଷର'],
  percent: ['पर्सेंट', 'पर्सेंटेज', 'परसेंटेज', 'परसेंट', 'ପର୍ସେଣ୍ଟେଜ', 'ପରସେଣ୍ଟ', '%', 'percent', 'per cent', 'percentage', 'pratishat', 'pratisat', 'pratishata', 'प्रतिशत', 'परसेंट', 'ପ୍ରତିଶତ', 'ପର୍ସେଣ୍ଟ'],
};

// Words that only count as numbers when a unit (lakh / thousand / years) follows,
// because many of them are ordinary words too ("do", "na", "sat").
const NUMBER_WORDS = {
  1: ['one', 'ek', 'eka', 'एक', 'ଏକ'],
  1.5: ['dedh', 'derh', 'dedha', 'deda', 'डेढ़', 'डेढ', 'ଦେଢ଼', 'ଦେଢ'],
  2: ['two', 'do', 'dui', 'दो', 'ଦୁଇ'],
  2.5: ['dhai', 'dhaai', 'adhai', 'arhai', 'adhei', 'adhe', 'ढाई', 'अढ़ाई', 'ଅଢ଼େଇ', 'ଅଢେଇ'],
  3: ['three', 'teen', 'tin', 'tini', 'तीन', 'ତିନି'],
  4: ['four', 'char', 'chaar', 'chari', 'चार', 'ଚାରି'],
  5: ['five', 'paanch', 'panch', 'pancha', 'पांच', 'पाँच', 'ପାଞ୍ଚ'],
  6: ['six', 'chhah', 'chhe', 'chha', 'chhaa', 'chhaw', 'छह', 'छः', 'ଛଅ'],
  7: ['seven', 'saat', 'sat', 'sata', 'सात', 'ସାତ'],
  8: ['eight', 'aath', 'ath', 'atha', 'आठ', 'ଆଠ'],
  9: ['nine', 'nau', 'naw', 'naa', 'नौ', 'ନଅ'],
  10: ['ten', 'das', 'dus', 'dasa', 'दस', 'ଦଶ'],
  20: ['twenty', 'bees', 'bis', 'kodie', 'kodi', 'बीस', 'କୋଡ଼ିଏ', 'କୋଡିଏ'],
  25: ['pachees', 'pachchis', 'pachis', 'पच्चीस', 'ପଚିଶି'],
  30: ['thirty', 'tees', 'tis', 'tirisi', 'tiris', 'तीस', 'ତିରିଶି', 'ତିରିଶ'],
  40: ['forty', 'chalis', 'chaalis', 'chalisa', 'चालीस', 'ଚାଳିଶି', 'ଚାଳିଶ'],
  50: ['fifty', 'pachas', 'pachaas', 'pachasa', 'पचास', 'ପଚାଶ'],
  60: ['sixty', 'saath', 'sathie', 'shathi', 'साठ', 'ଷାଠିଏ', 'ଷାଠି'],
  70: ['seventy', 'sattar', 'satar', 'saturi', 'सत्तर', 'ସତୁରୀ', 'ସତୁରି'],
  80: ['eighty', 'assi', 'asi', 'ashi', 'अस्सी', 'ଅଶୀ'],
  90: ['ninety', 'nabbe', 'nabe', 'नब्बे', 'ନବେ'],
};
// Hindi 11-99 are irregular ("बाईस" = 22, "पचासी" = 85); speech recognition
// usually writes digits, but not always, and people type them too.
const HINDI_NUMBERS = {
  11: 'ग्यारह', 12: 'बारह', 13: 'तेरह', 14: 'चौदह', 15: 'पंद्रह पन्द्रह', 16: 'सोलह', 17: 'सत्रह', 18: 'अठारह', 19: 'उन्नीस',
  21: 'इक्कीस', 22: 'बाईस बाइस', 23: 'तेईस तेइस', 24: 'चौबीस', 26: 'छब्बीस', 27: 'सत्ताईस सत्ताइस', 28: 'अट्ठाईस अट्ठाइस अठाईस', 29: 'उनतीस उन्तीस',
  31: 'इकतीस इकत्तीस', 32: 'बत्तीस', 33: 'तैंतीस तेंतीस', 34: 'चौंतीस', 35: 'पैंतीस', 36: 'छत्तीस', 37: 'सैंतीस', 38: 'अड़तीस अडतीस', 39: 'उनतालीस उनचालीस',
  41: 'इकतालीस', 42: 'बयालीस', 43: 'तैंतालीस', 44: 'चवालीस चौवालीस', 45: 'पैंतालीस', 46: 'छियालीस', 47: 'सैंतालीस', 48: 'अड़तालीस अडतालीस', 49: 'उनचास',
  51: 'इक्यावन', 52: 'बावन', 53: 'तिरपन', 54: 'चौवन', 55: 'पचपन', 56: 'छप्पन', 57: 'सत्तावन', 58: 'अट्ठावन', 59: 'उनसठ',
  61: 'इकसठ', 62: 'बासठ', 63: 'तिरसठ', 64: 'चौंसठ', 65: 'पैंसठ', 66: 'छियासठ', 67: 'सड़सठ सडसठ', 68: 'अड़सठ अडसठ', 69: 'उनहत्तर',
  71: 'इकहत्तर', 72: 'बहत्तर', 73: 'तिहत्तर', 74: 'चौहत्तर', 75: 'पचहत्तर', 76: 'छिहत्तर', 77: 'सतहत्तर', 78: 'अठहत्तर', 79: 'उन्यासी उनासी',
  81: 'इक्यासी', 82: 'बयासी', 83: 'तिरासी', 84: 'चौरासी', 85: 'पचासी', 86: 'छियासी', 87: 'सत्तासी', 88: 'अट्ठासी अठासी', 89: 'नवासी',
  91: 'इक्यानवे', 92: 'बानवे', 93: 'तिरानवे', 94: 'चौरानवे', 95: 'पचानवे पंचानवे', 96: 'छियानवे', 97: 'सत्तानवे', 98: 'अट्ठानवे', 99: 'निन्यानवे',
};
for (const [n, list] of Object.entries(HINDI_NUMBERS)) NUMBER_WORDS[n] = [...(NUMBER_WORDS[n] || []), ...list.split(' ')];
const HALF_PLUS = ['sadhe', 'saadhe', 'sare', 'saade', 'साढ़े', 'साढे', 'ସାଢ଼େ', 'ସାଢେ'];
// Odia number and unit words also match their Devanagari spelling (see withDevanagari).
for (const k of Object.keys(UNIT_WORDS)) UNIT_WORDS[k] = withDevanagari(UNIT_WORDS[k]);
for (const k of Object.keys(NUMBER_WORDS)) NUMBER_WORDS[k] = withDevanagari(NUMBER_WORDS[k]);
HALF_PLUS.splice(0, HALF_PLUS.length, ...withDevanagari(HALF_PLUS));
const ENGLISH_UNITS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

const WORD_TO_NUM = new Map();
for (const [n, list] of Object.entries(NUMBER_WORDS)) for (const w of list) WORD_TO_NUM.set(w.normalize('NFC'), Number(n));

const unitAlt = Object.values(UNIT_WORDS).flat().filter((w) => w !== '%');
const numWordAlt = [...WORD_TO_NUM.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
const unitAltRe = unitAlt.map((w) => esc(w.normalize('NFC'))).sort((a, b) => b.length - a.length).join('|');

/** Turn number words that sit in front of a unit into digits: "dui lakh" -> "2 lakh". */
function numberWordsToDigits(s) {
  // English compounds such as "sixty five years"
  s = s.replace(/(?<![\p{L}])(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-](one|two|three|four|five|six|seven|eight|nine)(?![\p{L}])/gu,
    (_, tens, unit) => String(WORD_TO_NUM.get(tens) + ENGLISH_UNITS[unit]));
  const re = new RegExp(`(?<![${L}])(${HALF_PLUS.map(esc).join('|')}\\s*)?(${numWordAlt})(?=\\s*(?:${unitAltRe})(?![\\p{L}\\p{M}]))`, 'gu');
  s = s.replace(re, (_, half, word) => String(WORD_TO_NUM.get(word) + (half ? 0.5 : 0)));
  // "sadhe 3 lakh"
  s = s.replace(new RegExp(`(?<![${L}])(?:${HALF_PLUS.map(esc).join('|')})\\s*(\\d+)`, 'gu'), (_, n) => String(Number(n) + 0.5));
  return s;
}

/** For short follow-up answers: first number in the text, digits or words. */
export function parseNumberLoose(text) {
  const s = numberWordsToDigits(normalize(text));
  const m = s.match(/\d+(?:\.\d+)?/);
  if (m) return Number(m[0]);
  for (const [word, n] of WORD_TO_NUM) {
    if (new RegExp(`(?<![${L}])${esc(word)}(?![${L}])`, 'u').test(s) && !['do', 'na', 'naa', 'sat', 'tin', 'ath', 'chha', 'das', 'bis', 'tis', 'asi', 'sal'].includes(word)) return n;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Keyword tables

const KW = {
  female: words(['लेडी', 'फीमेल', 'गर्ल', 'ଲେଡି', 'ଫିମେଲ', 'woman', 'women', 'female', 'lady', 'girl', 'daughter', 'mahila', 'aurat', 'beti', 'ladki', 'jhia', 'jhiya', 'stri',
    'chhatri', 'महिला', 'औरत', 'बेटी', 'लड़की', 'लडकी', 'स्त्री', 'छात्रा', 'ମହିଳା', 'ଝିଅ', 'ସ୍ତ୍ରୀ', 'ଛାତ୍ରୀ']),
  male: words(['man', 'men', 'male', 'boy', 'son', 'purush', 'ladka', 'beta', 'pua', 'पुरुष', 'लड़का', 'लडका', 'बेटा', 'ପୁରୁଷ', 'ପୁଅ', 'aadmi', 'admi', 'mard', 'आदमी', 'मर्द', 'मैन', 'ମରଦ']),
  widow: words(['विडो', 'विधवा महिला', 'ୱିଡୋ', 'ଉଇଡୋ', 'ବିଧବା ମହିଳା', 'widow', 'widowed', 'vidhwa', 'vidhva', 'vidhava', 'bidhaba', 'bidhava', 'bidhwa', 'bidhoba', 'विधवा', 'ବିଧବା',
    'husband died', 'husband passed away', 'husband is no more', 'husband expired', 'pati ki maut', 'pati nahi rahe', 'pati guzar', 'swami mari',
    'पति की मृत्यु', 'पति नहीं रहे', 'पति गुजर', 'ସ୍ୱାମୀ ମରି', 'ସ୍ୱାମୀ ନାହାନ୍ତି', 'ସ୍ବାମୀ ମରି'], { prefix: true }),
  married: words(['मैरिड', 'शादी हो गई', 'ମ୍ୟାରିଡ', 'married', 'shaadi shuda', 'shadishuda', 'vivahit', 'bibahita', 'bibahit', 'विवाहित', 'शादीशुदा', 'ବିବାହିତ', 'ବିବାହିତା']),
  single: words(['अनमैरिड', 'सिंगल', 'ଅନମ୍ୟାରିଡ', 'ସିଙ୍ଗଲ', 'unmarried', 'single', 'avivahit', 'abibahita', 'abibahit', 'अविवाहित', 'कुंवारा', 'कुंवारी', 'ଅବିବାହିତ', 'ଅବିବାହିତା']),
  st: words(['st', 's.t', 's t', 'scheduled tribe', 'adivasi', 'adibasi', 'tribal', 'anusuchit janjati', 'एसटी', 'एस टी', 'अनुसूचित जनजाति', 'आदिवासी',
    'ଅନୁସୂଚିତ ଜନଜାତି', 'ଆଦିବାସୀ', 'ଏସଟି', 'ଏସ୍ଟି', 'ଏସ୍‌ଟି']),
  sc: words(['sc', 's.c', 's c', 'scheduled caste', 'dalit', 'harijan', 'anusuchit jati', 'एससी', 'एस सी', 'अनुसूचित जाति', 'दलित',
    'ଅନୁସୂଚିତ ଜାତି', 'ଏସସି', 'ଏସ୍ସି', 'ଏସ୍‌ସି', 'ହରିଜନ']),
  obc: words(['obc', 'o.b.c', 'other backward', 'pichhda varg', 'ओबीसी', 'पिछड़ा वर्ग', 'ଓବିସି', 'ପଛୁଆ ବର୍ଗ', 'sebc']),
  general: words(['general category', 'general', 'samanya', 'sadharan', 'सामान्य', 'जनरल', 'ସାଧାରଣ ବର୍ଗ', 'ଜେନେରାଲ']),
  bpl: words(['bpl', 'b.p.l', 'b p l', 'below poverty', 'garibi rekha', 'gareebi rekha', 'बीपीएल', 'बी पी एल', 'गरीबी रेखा', 'ବିପିଏଲ', 'ବି ପି ଏଲ',
    'ଦାରିଦ୍ର୍ୟ ସୀମା', 'antyodaya', 'अंत्योदय', 'ଅନ୍ତ୍ୟୋଦୟ'], { prefix: true }),
  apl: words(['apl', 'above poverty', 'एपीएल', 'ଏପିଏଲ']),
  lpg: words(['lpg', 'gas connection', 'gas cylinder', 'cylinder', 'silinder', 'cooking gas', 'gas chulha', 'ujjwala', 'एलपीजी', 'गैस कनेक्शन', 'गैस सिलेंडर', 'सिलेंडर', 'सिलिंडर', 'रसोई गैस', 'उज्ज्वला',
    'ଗ୍ୟାସ', 'ଗ୍ୟାସ କନେକ୍ସନ', 'ସିଲିଣ୍ଡର', 'ଉଜ୍ଜ୍ୱଳା']),
  // Cooking on wood or a mud stove means no LPG connection.
  woodFire: words(['wood fire', 'firewood', 'chulha', 'chulhe', 'lakdi', 'lakri', 'kath', 'chuli', 'चूल्हा', 'चूल्हे', 'लकड़ी', 'लकडी', 'ଚୁଲି', 'ଚୁଲିରେ', 'କାଠ', 'କାଠରେ']),
  kutcha: words(['kutcha', 'kuccha', 'kachcha', 'kacha', 'kaccha', 'mud house', 'thatched', 'hut', 'jhopdi', 'jhopri', 'kuchha ghar', 'mati ghar', 'kudia',
    'कच्चा', 'कच्चे', 'मिट्टी का घर', 'झोपड़ी', 'झोपडी', 'ଝାଟିମାଟି', 'କଞ୍ଚା', 'କଚ୍ଚା', 'ମାଟି ଘର', 'କୁଡ଼ିଆ']),
  pucca: words(['pucca', 'pakka', 'pakka ghar', 'brick house', 'cement house', 'पक्का', 'पक्के', 'ପକ୍କା', 'ପକ୍କା ଘର']),
  homeless: words(['homeless', 'no house', 'ghar nahi', 'ghar nahin', 'beghar', 'बेघर', 'घर नहीं', 'ଘର ନାହିଁ', 'ଘରହୀନ']),
  ration: words(['ration', 'rashan', 'raashan', 'राशन', 'ରାସନ', 'ରାଶନ', 'ରାସନ୍'], { prefix: true }),
  land: words(['लैंड', 'एकर', 'ଲ୍ୟାଣ୍ଡ', 'ଲାଣ୍ଡ', 'ଏକର୍', 'land', 'farmland', 'jami', 'jamin', 'jameen', 'zameen', 'zamin', 'acre', 'acres', 'ekad', 'ekar', 'guntha', 'bigha', 'khet',
    'जमीन', 'ज़मीन', 'खेत', 'एकड़', 'एकड', 'बीघा', 'ଜମି', 'ଏକର', 'ଗୁଣ୍ଠ', 'ବିଘା'], { prefix: true }),
  farmer: words(['चासी', 'चासा', 'फार्मर', 'फॉर्मर', 'फार्मिंग', 'ଫାର୍ମର', 'ଚାଷବାସ', 'farmer', 'farming', 'kisan', 'kishan', 'krishak', 'chasi', 'chasa', 'chaasi', 'chaasa', 'kheti', 'agriculture',
    'किसान', 'खेती', 'कृषक', 'ଚାଷୀ', 'ଚାଷ', 'କୃଷକ', 'କୃଷି'], { prefix: true }),
  student: words(['स्टूडेंट', 'स्टुडेंट', 'ଷ୍ଟୁଡେଣ୍ଟ', 'ଷ୍ଟୁଡେଣ୍ଟ', 'student', 'studying', 'study', 'chhatra', 'chatra', 'padhai', 'padhta', 'padhti', 'padh raha', 'padh rahi', 'padhuchi', 'padhuchhi',
    'padhuchhu', 'पढ़', 'पढ', 'छात्र', 'ଛାତ୍ର', 'ପଢ଼', 'ପଢୁ', 'ପଢ଼ୁ', 'ପାଠ'], { prefix: true }),
  college: words(['कोलेज', 'ग्रेजुएशन', 'डिग्री', 'यूनिवर्सिटी', 'ଗ୍ରାଜୁଏସନ', 'ୟୁନିଭର୍ସିଟି', 'college', 'graduation', 'graduate', 'university', 'degree', 'b.a', 'b.sc', 'bsc', 'b.com', 'bcom', 'btech', 'b.tech',
    'engineering', 'mbbs', 'diploma', 'iti', 'polytechnic', 'nursing', 'm.a', 'msc', 'm.sc', 'कॉलेज', 'कालेज', 'स्नातक', 'विश्वविद्यालय',
    'ଡିଗ୍ରୀ', 'କଲେଜ', 'ବିଶ୍ୱବିଦ୍ୟାଳୟ', 'ସ୍ନାତକ'], { prefix: true }),
  class1112: words(['class 11', 'class 12', '11th', '12th', '11 th', '12 th', 'plus two', 'plus 2', '+2', 'intermediate',
    'gyarahvi', 'barahvi', 'ग्यारहवीं', 'बारहवीं', '11वीं', '12वीं', 'ଯୁକ୍ତ ଦୁଇ', 'ଦ୍ୱାଦଶ', 'ଏକାଦଶ', 'ଇଣ୍ଟର', 'ପ୍ଲସ ଟୁ']),
  school: words(['school', 'class 9', 'class 10', 'class 8', '9th', '10th', 'matric', 'स्कूल', 'दसवीं', '10वीं', 'ସ୍କୁଲ', 'ଦଶମ', 'ମାଟ୍ରିକ'], { prefix: true }),
  passed: words(['pass', 'passed', 'paas', 'pas', 'पास', 'उत्तीर्ण', 'ପାସ', 'ପାସ୍'], { prefix: true }),
  labourer: words(['लेबर', 'दिहाड़ी', 'ଲେବର', 'ଦିନମଜୁରିଆ', 'labour', 'labor', 'labourer', 'mazdoor', 'majdoor', 'mazdur', 'majduri', 'daily wage', 'mistri', 'mulia', 'मजदूर', 'मज़दूर', 'मजदूरी',
    'ଶ୍ରମିକ', 'ମୂଲିଆ', 'ମଜୁରୀ'], { prefix: true }),
  homemaker: words(['हाउसवाइफ', 'ହାଉସୱାଇଫ', 'housewife', 'homemaker', 'grihini', 'gruhini', 'गृहिणी', 'ଗୃହିଣୀ']),
  unemployed: words(['जॉबलेस', 'नौकरी नहीं', 'ବେକାର', 'unemployed', 'no job', 'berozgar', 'berojgar', 'बेरोजगार', 'बेरोज़गार', 'ବେରୋଜଗାର']),
  retired: words(['रिटायर्ड', 'ରିଟାୟାର୍ଡ', 'retired', 'pensioner', 'सेवानिवृत्त', 'रिटायर', 'ଅବସରପ୍ରାପ୍ତ', 'ଅବସର'], { prefix: true }),
  elderly: words(['old', 'elderly', 'senior citizen', 'old age', 'budha', 'buddha', 'budhi', 'vriddh', 'briddha', 'बुजुर्ग', 'बुज़ुर्ग', 'बूढ़ा',
    'बूढ़ी', 'वृद्ध', 'ବୃଦ୍ଧ', 'ବୁଢ଼ା', 'ବୁଢ଼ୀ', 'ବୟସ୍କ']),
  income: words(['इनकम', 'सैलरी', 'सेलरी', 'वेतन', 'पगार', 'कमा', 'ଇନକମ', 'ସାଲାରି', 'ଦରମା', 'ପଇସା ରୋଜଗାର', 'income', 'earn', 'earning', 'earns', 'salary', 'kamai', 'kamaai', 'kamata', 'kamate', 'aay', 'rojgar', 'rozgar',
    'tankha', 'आय', 'आमदनी', 'कमाई', 'कमाता', 'कमाते', 'तनख्वाह', 'ଆୟ', 'ରୋଜଗାର', 'ଉପାର୍ଜନ', 'ରୋଜଗାର'], { prefix: true }),
  monthly: words(['मंथली', 'मंथ', 'पर मंथ', 'माहवार', 'ମନ୍ଥଲି', 'ମାସରେ', 'month', 'monthly', 'per month', 'mahina', 'mahine', 'mahiney', 'masik', 'masika', 'maasik', 'mahina', 'महीना', 'महीने', 'मासिक',
    'प्रति माह', 'ମାସ', 'ମାସିକ', 'ମାସକୁ'], { prefix: true }),
  salary: words(['salary', 'tankha', 'tankhwa', 'pagar', 'सैलरी', 'सेलरी', 'वेतन', 'पगार', 'तनख्वाह', 'तनख़्वाह', 'ସାଲାରି', 'ଦରମା', 'ବେତନ']),
  // Only unambiguous "per year" words: "saal ki" also means "years old".
  yearly: words(['yearly', 'annual', 'annually', 'per year', 'a year', 'per annum', 'salana', 'saalana', 'barshika',
    'सालाना', 'वार्षिक', 'ईयरली', 'प्रति वर्ष', 'ବାର୍ଷିକ', 'ବର୍ଷକୁ', 'ବର୍ଷକର'], { prefix: true }),
  ageWord: words(['एज', 'ଏଜ୍', 'ଏଜ', 'age', 'aged', 'umar', 'umra', 'umr', 'bayas', 'bayasa', 'vayas', 'उम्र', 'आयु', 'ବୟସ'], { prefix: true }),
  marks: words(['marks', 'mark', 'number', 'nambar', 'numbers', 'anka', 'अंक', 'नंबर', 'ନମ୍ବର', 'ମାର୍କ'], { prefix: true }),
  topic: words(['हॉस्पिटल', 'अस्पताल', 'ଇଲାଜ', 'ହସପିଟାଲ', 'ସ୍କିମ', 'स्कीम', 'स्कॉलरशिप', 'ସ୍କଲାରସିପ୍', 'scheme', 'yojana', 'yojna', 'scholarship', 'pension', 'bhatta', 'vritti', 'chhatravritti', 'subsidy', 'benefit', 'government',
    'sarkari', 'help', 'madad', 'sahayata', 'hospital', 'treatment', 'ilaj', 'health', 'insurance', 'bima', 'doctor',
    'योजना', 'छात्रवृत्ति', 'पेंशन', 'भत्ता', 'सरकारी', 'मदद', 'सहायता', 'अस्पताल', 'इलाज', 'बीमा', 'बीमारी',
    'ଯୋଜନା', 'ବୃତ୍ତି', 'ପେନସନ', 'ଭତ୍ତା', 'ସରକାରୀ', 'ସାହାଯ୍ୟ', 'ଡାକ୍ତରଖାନା', 'ଚିକିତ୍ସା', 'ବୀମା', 'ରୋଗ'], { prefix: true }),
};

const NEG_AFTER = words(['nahi', 'nahin', 'nahee', 'nai', 'nei', 'nahi hai', 'nahin hai', 'nahi he', 'na hai', 'none', 'नहीं', 'नही', 'ନାହିଁ', 'ନାହି', 'ନାଇଁ', 'ନାଇ', 'ନାହାଁନ୍ତି']);
const NEG_BEFORE = words(['no', 'not', 'dont', 'don’t', 'do not', 'does not', 'doesnt', 'without', 'never', 'bina', 'koi', 'बिना', 'कोई', 'ବିନା', 'କୌଣସି']);
const CLAUSE_BREAK = /[,.;!?।|]|\s(?:and|but|aur|lekin|par|ebam|au|aau|और|लेकिन|पर|ଏବଂ|ଆଉ|କିନ୍ତୁ)\s/u;

/** Is the keyword at [start,end) negated in its own clause? */
function negatedAt(s, start, end) {
  let after = s.slice(end, end + 30);
  const cut = after.search(CLAUSE_BREAK);
  if (cut >= 0) after = after.slice(0, cut);
  let before = s.slice(Math.max(0, start - 22), start);
  const parts = before.split(CLAUSE_BREAK);
  before = parts[parts.length - 1];
  NEG_AFTER.lastIndex = 0; NEG_BEFORE.lastIndex = 0;
  return NEG_AFTER.test(after) || NEG_BEFORE.test(before);
}

/** First match of a keyword table: { index, end, negated } or null. */
function find(s, re) {
  re.lastIndex = 0;
  const m = re.exec(s);
  if (!m) return null;
  return { index: m.index, end: m.index + m[0].length, negated: negatedAt(s, m.index, m.index + m[0].length) };
}
const has = (s, re) => { re.lastIndex = 0; return re.test(s); };
/** "12th pass" — a pass word straight after a class mention. */
const passedAfter = (s, hit) => has(s.slice(hit.end, hit.end + 12), KW.passed);

const STATES = [
  ['Odisha', ['odisha', 'orissa', 'odisa', 'orisa', 'ओडिशा', 'उड़ीसा', 'ओड़िशा', 'ଓଡ଼ିଶା', 'ଓଡିଶା',
    // Odia case endings: from / in / of Odisha
    'ଓଡ଼ିଶାରୁ', 'ଓଡ଼ିଶାରେ', 'ଓଡ଼ିଶାର', 'ଓଡିଶାରୁ', 'ଓଡିଶାରେ', 'ଓଡିଶାର', 'ओडिशा से', 'ओडिशा में', 'ओडिशा का', 'ओडिशा की']],
  ['Bihar', ['bihar', 'बिहार', 'ବିହାର']],
  ['Jharkhand', ['jharkhand', 'झारखंड', 'झारखण्ड', 'ଝାଡ଼ଖଣ୍ଡ']],
  ['West Bengal', ['west bengal', 'bengal', 'पश्चिम बंगाल', 'बंगाल', 'ପଶ୍ଚିମବଙ୍ଗ']],
  ['Uttar Pradesh', ['uttar pradesh', 'उत्तर प्रदेश', 'ଉତ୍ତର ପ୍ରଦେଶ']],
  ['Madhya Pradesh', ['madhya pradesh', 'मध्य प्रदेश']],
  ['Chhattisgarh', ['chhattisgarh', 'chattisgarh', 'छत्तीसगढ़', 'ଛତିଶଗଡ଼']],
  ['Andhra Pradesh', ['andhra pradesh', 'andhra', 'आंध्र प्रदेश', 'ଆନ୍ଧ୍ର']],
  ['Rajasthan', ['rajasthan', 'राजस्थान']],
  ['Maharashtra', ['maharashtra', 'महाराष्ट्र']],
  ['Delhi', ['delhi', 'दिल्ली']],
  ['Assam', ['assam', 'असम', 'ଆସାମ']],
].map(([name, list]) => [name, words(list)]);

// ---------------------------------------------------------------------------
// Amount / age / percentage extraction

const LAKH_RE = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${UNIT_WORDS.lakh.map(esc).join('|')})(?![\\p{L}\\p{M}])(?:\\s*(?:and\\s*|aur\\s*)?(\\d+)\\s*(?:${UNIT_WORDS.thousand.map(esc).join('|')})(?![\\p{L}\\p{M}]))?`, 'gu');
const THOUSAND_RE = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${UNIT_WORDS.thousand.map(esc).join('|')})(?![\\p{L}\\p{M}])`, 'gu');
const YEARS_RE = new RegExp(`(\\d{1,3})\\s*(?:${UNIT_WORDS.years.map(esc).join('|')})(?![\\p{L}\\p{M}])`, 'gu');
const PERCENT_RE = new RegExp(`(\\d{1,3}(?:\\.\\d+)?)\\s*(?:${UNIT_WORDS.percent.map(esc).join('|')})`, 'gu');
const RUPEE_RE = /(?:rs\.?|rupees?|rupaye|rupaiya|taka|tanka|रुपये|रुपए|रुपया|टका|ଟଙ୍କା)\s*(\d{4,8})|(\d{4,8})\s*(?:rs\.?|rupees?|rupaye|rupaiya|taka|tanka|रुपये|रुपए|रुपया|ଟଙ୍କା)/gu;

function clauseAround(s, index) {
  const left = s.slice(0, index).split(/[,.;!?।|]/u).pop();
  const right = s.slice(index).split(/[,.;!?।|]/u)[0];
  return { text: left + right, start: index - left.length };
}

/**
 * Convert an amount to a yearly figure using the words right around it:
 * "per month" multiplies by 12; a salary is taken as monthly unless a
 * "per year" word is there, because salaries in India are quoted per month.
 */
function toYearly(value, near) {
  if (has(near, KW.yearly)) return value;
  if (has(near, KW.monthly)) return value * 12;
  if (has(near, KW.salary) && value < 100000) return value * 12;
  return value;
}

function findIncome(s) {
  const candidates = [];
  for (const m of s.matchAll(LAKH_RE)) candidates.push({ value: Number(m[1]) * 100000 + (m[2] ? Number(m[2]) * 1000 : 0), index: m.index, len: m[0].length });
  for (const m of s.matchAll(THOUSAND_RE)) {
    if (candidates.some((c) => m.index >= c.index && m.index < c.index + c.len)) continue;
    candidates.push({ value: Number(m[1]) * 1000, index: m.index, len: m[0].length });
  }
  for (const m of s.matchAll(RUPEE_RE)) candidates.push({ value: Number(m[1] || m[2]), index: m.index, len: m[0].length });
  if (!candidates.length) {
    // Bare big number next to an income word: "income 120000"
    for (const m of s.matchAll(/\d{4,8}/g)) {
      const clause = clauseAround(s, m.index).text;
      if (has(clause, KW.income)) candidates.push({ value: Number(m[0]), index: m.index, len: m[0].length });
    }
  }
  if (!candidates.length) return null;
  // Prefer the amount whose clause mentions income; else the first one.
  const scored = candidates.map((c) => ({ ...c, clause: clauseAround(s, c.index).text }));
  const best = scored.find((c) => has(c.clause, KW.income)) || scored[0];
  return Math.round(toYearly(best.value, s.slice(Math.max(0, best.index - 30), best.index + best.len + 30)));
}

// A number straight after a word for a person ("woman, 40"), unless a money/land/time unit follows.
const PERSON_AGE_RE = new RegExp('(?<![\\p{L}\\p{M}])(?:woman|man|lady|female|male|widow|mahila|aurat|purush|vidhwa|bidhaba'
  + '|महिला|पुरुष|औरत|आदमी|विधवा|ମହିଳା|ପୁରୁଷ|ବିଧବା)[\\s,]+(?:aged\\s+|age\\s+)?(\\d{1,3})(?!\\d)'
  + '(?!\\s*(?:%|percent|lakh|lac|hazar|hajar|thousand|rupees?|rs|₹|acres?|ekad|month|mahina|लाख|हजार|हज़ार|रुपये|रुपए|एकड़|महीने|ଲକ୍ଷ|ହଜାର|ଟଙ୍କା|ଏକର))', 'u');

function findAge(s) {
  for (const m of s.matchAll(YEARS_RE)) {
    const n = Number(m[1]);
    const clause = clauseAround(s, m.index).text;
    // "2 saal se kheti" is a duration, not an age: skip when "since/for" words follow
    if (/(?:se|sei|ru|dhari|since|for)\s/u.test(s.slice(m.index + m[0].length, m.index + m[0].length + 6)) && !has(clause, KW.ageWord)) continue;
    if (n >= 1 && n <= 110) return n;
  }
  KW.ageWord.lastIndex = 0;
  let m;
  while ((m = KW.ageWord.exec(s))) {
    const after = s.slice(m.index, m.index + 28);
    const num = after.match(/(\d{1,3})(?!\d)/);
    if (num && Number(num[1]) >= 1 && Number(num[1]) <= 110) return Number(num[1]);
  }
  // "I am 67" / "main 67 ka hoon"
  const iam = s.match(/(?:i am|i'm|im|main|mai|मैं|ମୁଁ|mu)\s+(\d{2})(?!\d)(?!\s*(?:%|percent|lakh|hazar|thousand))/u);
  if (iam) return Number(iam[1]);
  // "a woman, 40" / "विधवा, 52": a number right after a person word, with no unit after it
  const person = s.match(PERSON_AGE_RE);
  if (person && Number(person[1]) >= 1 && Number(person[1]) <= 110) return Number(person[1]);
  // "40 ki hoon" / "40 का हूँ"
  const kaHoon = s.match(/(?<!\d)(\d{1,3})\s*(?:saal\s*|साल\s*)?(?:ka|ki|का|की)\s*(?:hoon|hun|hu|हूँ|हूं|हू)(?![\p{L}\p{M}])/u);
  if (kaHoon && Number(kaHoon[1]) >= 1 && Number(kaHoon[1]) <= 110) return Number(kaHoon[1]);
  return null;
}

function findPercentage(s) {
  for (const m of s.matchAll(PERCENT_RE)) {
    const n = Number(m[1]);
    if (n > 0 && n <= 100) return n;
  }
  // "88 marks" / "88 number"
  KW.marks.lastIndex = 0;
  const mk = KW.marks.exec(s);
  if (mk) {
    const before = s.slice(Math.max(0, mk.index - 8), mk.index).match(/(\d{2,3}(?:\.\d+)?)\s*$/);
    if (before && Number(before[1]) <= 100) return Number(before[1]);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public API

/**
 * Extract a partial profile from free speech/text.
 * Returns { profile, hints, inScope }. `profile` contains only the fields found.
 */
// "Farmland" ("खेती की ज़मीन", "kheti ki zameen", "ଚାଷ ଜମି") talks about land, not about
// working as a farmer: "गृहिणी हूँ, खेती की ज़मीन नहीं है" is a homemaker without land.
const FARMLAND_PHRASE = new RegExp(
  '(?<![\\p{L}\\p{M}])(?:खेती|कृषि|kheti|krishi|ଚାଷ|କୃଷି|चास)\\s*(?:की|के|का|ki|ke|ka|ର|ରେ)?\\s*(?:ज़मीन|जमीन|भूमि|zameen|zamin|jamin|jameen|ଜମି|ଜମିନ)'.normalize('NFC'),
  'gu',
);

export function parseText(text) {
  const s = numberWordsToDigits(normalize(text));
  const p = {};
  const hints = [];

  const age = findAge(s);
  if (age != null) p.age = age;

  const pct = findPercentage(s);
  if (pct != null) p.class12_percentage = pct;

  const income = findIncome(s);
  if (income != null) p.annual_income = income;

  // Marital status and gender
  if (has(s, KW.widow)) { p.marital_status = 'widow'; p.gender = 'female'; }
  else if (has(s, KW.single)) p.marital_status = 'single';
  else if (has(s, KW.married)) p.marital_status = 'married';
  if (!p.gender) {
    const f = find(s, KW.female); const m = find(s, KW.male);
    if (f && (!m || f.index <= m.index)) p.gender = 'female';
    else if (m) p.gender = 'male';
  }

  // Category (ST checked before SC; "anusuchit janjati" contains "jati")
  const st = find(s, KW.st); const sc = find(s, KW.sc);
  if (st && !st.negated && (!sc || st.index <= sc.index)) p.category = 'st';
  else if (sc && !sc.negated) p.category = 'sc';
  else if (has(s, KW.obc)) p.category = 'obc';
  else if (has(s, KW.general)) p.category = 'general';

  // BPL / ration card / land
  const bpl = find(s, KW.bpl);
  if (bpl) p.bpl = !bpl.negated;
  else if (has(s, KW.apl)) p.bpl = false;
  const ration = find(s, KW.ration);
  if (ration) p.has_ration_card = !ration.negated;
  if (/antyodaya|अंत्योदय|ଅନ୍ତ୍ୟୋଦୟ/u.test(s)) { p.bpl = true; p.has_ration_card = true; }
  const land = find(s, KW.land);
  if (land) p.owns_land = !land.negated;

  // Cooking gas and housing
  const lpg = find(s, KW.lpg);
  if (lpg) p.has_lpg = !lpg.negated;
  else if (has(s, KW.woodFire)) p.has_lpg = false;
  if (has(s, KW.homeless)) p.house_type = 'none';
  else if (has(s, KW.kutcha)) p.house_type = 'kutcha';
  else if (has(s, KW.pucca)) p.house_type = 'pucca';

  // Occupation and studies
  const college = find(s, KW.college);
  const c1112 = find(s, KW.class1112);
  const school = find(s, KW.school);
  const student = find(s, KW.student);
  if (college && !college.negated) p.student_level = 'college';
  else if (c1112 && !passedAfter(s, c1112)) p.student_level = 'class11_12';
  else if (school && !passedAfter(s, school)) p.student_level = 'school';
  if ((student && !student.negated) || p.student_level) p.occupation = 'student';
  else if (has(s.replace(FARMLAND_PHRASE, ' '), KW.farmer)) p.occupation = 'farmer';
  else if (has(s, KW.labourer)) p.occupation = 'labourer';
  else if (has(s, KW.homemaker)) p.occupation = 'homemaker';
  else if (has(s, KW.unemployed)) p.occupation = 'unemployed';
  else if (has(s, KW.retired)) p.occupation = 'retired';
  // A Class 12 percentage implies the person finished Class 12
  if (p.class12_percentage != null && !p.student_level && (student || c1112)) p.occupation = 'student';

  for (const [name, re] of STATES) if (has(s, re)) { p.state = name; break; }

  if (has(s, KW.elderly)) hints.push('elderly');
  if (has(s, KW.farmer)) hints.push('farmer');
  if (has(s, KW.student) || has(s, KW.college)) hints.push('student');

  const found = Object.keys(p).length > 0;
  return { profile: p, hints, inScope: found || hints.length > 0 || has(s, KW.topic) };
}

// Speech recognisers write English words in the chosen script ("yes" -> "यस" / "ୟେସ"),
// so each word appears in Latin, Devanagari and Odia spellings.
const YES = words(['हं', 'yes', 'yeah', 'yep', 'yup', 'ya', 'yah', 'ha', 'haa', 'haan', 'han', 'hn', 'ji', 'ji haan', 'correct', 'right', 'true', 'sahi', 'thik', 'theek',
  'thik hai', 'ok', 'okay', 'bilkul', 'achha', 'hau', 'hoo', 'thik achhi', 'sure',
  'हाँ', 'हां', 'हा', 'हान', 'जी', 'जी हाँ', 'ठीक', 'सही', 'बिल्कुल', 'यस', 'येस', 'यस्', 'ओके', 'ओक', 'करेक्ट', 'राइट', 'हम्म',
  'ହଁ', 'ହାଁ', 'ହାଁ', 'ହାଂ', 'ହଉ', 'ହଉ', 'ଠିକ୍', 'ଠିକ', 'ହଁ ଠିକ୍', 'ସଠିକ୍', 'ୟେସ', 'ୟେସ୍', 'ୟେସ', 'ଏସ୍', 'ଓକେ', 'ଓକେ', 'କରେକ୍ଟ', 'ଜି']);
const NO = words(['no', 'nope', 'nahi', 'nahin', 'nai', 'na', 'naa', 'nei', 'galat', 'wrong', 'incorrect', 'not',
  'नहीं', 'नही', 'नहि', 'ना', 'गलत', 'ग़लत', 'नो', 'रॉन्ग', 'नॉट',
  'ନା', 'ନାଁ', 'ନାହିଁ', 'ନାହି', 'ନାଇଁ', 'ନାଇ', 'ଭୁଲ', 'ଭୁଲ୍', 'ନୋ', 'ରଙ୍ଗ୍']);
const HAVE = words(['have', 'has', 'got', 'hai', 'he', 'achhi', 'achi', 'ache', 'है', 'हैं', 'ଅଛି', 'ଅଛନ୍ତି']);
const DONT_KNOW = words(["don't know", 'dont know', 'do not know', 'not sure', 'pata nahi', 'pata nahin', 'nahi pata', 'maloom nahi', 'malum nahi',
  'jani nahi', 'jani nahin', 'jaani nahi', 'jane na', 'पता नहीं', 'नहीं पता', 'मालूम नहीं', 'ଜାଣି ନାହିଁ', 'ଜାଣିନାହିଁ', 'ଜାଣେନା', 'skip']);

/** true / false / null */
export function parseYesNo(text) {
  const s = normalize(text);
  NO.lastIndex = 0; YES.lastIndex = 0;
  const no = NO.exec(s); const yes = YES.exec(s);
  if (no && yes) return no.index < yes.index ? false : true;
  if (no) return false;
  if (yes) return true;
  return null;
}

/**
 * True when a transcript is just the app's own prompt picked up by the mic:
 * at least 4 words, nearly all of which appear in what the app last said.
 * Short replies such as "yes" are never treated as echo.
 */
const CLASS_NAME = /(?:1[0-2]|१[०-२]|୧[୦-୨])\s*(?:वीं|वी|th|ଶ|ଦଶ)|(?:class|कक्षा|କ୍ଲାସ|ଶ୍ରେଣୀ)\s*\d+|बारहवीं|ग्यारहवीं|दसवीं|plus\s*(?:two|2)|\+\s*2/giu;

/** `shortFragments: false` for commands, whose words also appear in the spoken help. */
export function isEcho(heard, lastSpoken, { shortFragments = true } = {}) {
  const tokens = (s) => normalize(s).split(/[^\p{L}\p{M}\d]+/u).filter(Boolean);
  const heardWords = tokens(heard);
  if (!lastSpoken) return false;
  // A short fragment (2-3 words) that appears word for word in what the app just
  // said is the tail of its own voice. One word ("हाँ") is never treated as echo.
  if (shortFragments && heardWords.length >= 2 && heardWords.length < 4) {
    return ` ${tokens(lastSpoken).join(' ')} `.includes(` ${heardWords.join(' ')} `);
  }
  if (heardWords.length < 4) return false;
  const said = new Set(tokens(lastSpoken));
  const overlap = heardWords.filter((w) => said.has(w)).length / heardWords.length;
  return overlap >= 0.8;
}

export function isDontKnow(text) { return has(normalize(text), DONT_KNOW); }

/**
 * Interpret a short answer to a specific question.
 * Returns the value, null for "don't know", or undefined if not understood.
 */
export function parseField(field, text) {
  if (isDontKnow(text)) return null;
  const s = numberWordsToDigits(normalize(text));
  const full = parseText(text).profile;
  switch (field) {
    case 'age': {
      if (full.age != null) return full.age;
      const n = parseNumberLoose(text);
      return n != null && n >= 1 && n <= 110 ? Math.round(n) : undefined;
    }
    case 'annual_income': {
      if (full.annual_income != null) return full.annual_income;
      if (/(?<![\p{L}\p{M}\d])(?:zero|0|kuch nahi|kuchh nahi|कुछ नहीं|କିଛି ନାହିଁ|no income)(?![\p{L}\p{M}\d])/u.test(s)) return 0;
      const n = parseNumberLoose(text);
      if (n == null) return undefined;
      // A bare small number answering an income question is almost always lakh.
      const v = n <= 20 ? n * 100000 : n < 1000 ? n * 1000 : n;
      return Math.round(toYearly(v, s));
    }
    case 'class12_percentage': {
      if (full.class12_percentage != null) return full.class12_percentage;
      // "12वीं" / "12th" names the class, not the marks (it is also how the question
      // starts, so the mic catching the app's own voice must not read as 12%).
      const n = parseNumberLoose(normalize(text).replace(CLASS_NAME, ' '));
      return n != null && n > 0 && n <= 100 ? n : undefined;
    }
    case 'bpl': case 'has_ration_card': case 'owns_land': case 'has_lpg': {
      const yn = parseYesNo(text);
      if (yn != null) return yn;
      if (full[field] != null) return full[field];
      if (has(s, HAVE)) return true;
      return undefined;
    }
    case 'category': {
      if (full.category) return full.category;
      if (/(?<![\p{L}])(?:open|unreserved|samanya|सामान्य|ସାଧାରଣ|general)(?![\p{L}])/u.test(s)) return 'general';
      return undefined;
    }
    case 'gender':
      if (full.gender) return full.gender;
      return undefined;
    case 'marital_status': {
      if (full.marital_status) return full.marital_status;
      if (parseYesNo(text) === false) return 'single';
      return undefined;
    }
    case 'student_level': {
      if (full.student_level) return full.student_level;
      const c = find(s, KW.class1112);
      if (c && passedAfter(s, c)) return 'none';
      if (parseYesNo(text) === false) return 'none';
      return undefined;
    }
    case 'occupation':
      return full.occupation || (s.length > 1 ? 'other' : undefined);
    case 'state':
      return full.state || undefined;
    case 'house_type':
      return full.house_type || undefined;
    default:
      return undefined;
  }
}

/** True when a transcript is in Latin letters only (no Odia or Devanagari script). */
export function isLatinOnly(text) {
  const t = String(text);
  return (t.match(/[a-z]/giu) || []).length >= 3 && !/[ऀ-ॿ଀-୿]/u.test(t);
}
