import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseText, parseField, parseYesNo, isEcho } from '../shared/parser.js';
import { matchSchemes, nextMissingField } from '../shared/match.js';

const { schemes } = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8'));
const ids = (profile, hints = []) => matchSchemes(schemes, profile, hints).map((m) => m.scheme.id);
const p = (text) => parseText(text).profile;

test('income in many forms', () => {
  assert.equal(p('ama ghara aaya dui lakh').annual_income, 200000);
  assert.equal(p('ghar ki kamai do lakh hai').annual_income, 200000);
  assert.equal(p('family income is 2 lakh').annual_income, 200000);
  assert.equal(p('income 2.5 lakh').annual_income, 250000);
  assert.equal(p('dhai lakh income').annual_income, 250000);
  assert.equal(p('ढाई लाख आय है').annual_income, 250000);
  assert.equal(p('ଆୟ ଦୁଇ ଲକ୍ଷ').annual_income, 200000);
  assert.equal(p('ଆୟ ୨ ଲକ୍ଷ ଟଙ୍କା').annual_income, 200000);
  assert.equal(p('income ₹1,80,000').annual_income, 180000);
  assert.equal(p('mahine ka das hazar kamata hoon').annual_income, 120000);
  assert.equal(p('do lakh pachas hazar').annual_income, 250000);
  assert.equal(p('sadhe teen lakh').annual_income, 350000);
});

test('student example in Odia (romanised and script)', () => {
  const a = p('Mo jhia 19 barsha, college re padhuchi, 12 re 88 percent, ama ghara aaya dui lakh, ame SC');
  assert.deepEqual(
    { age: a.age, gender: a.gender, student_level: a.student_level, pct: a.class12_percentage, inc: a.annual_income, cat: a.category },
    { age: 19, gender: 'female', student_level: 'college', pct: 88, inc: 200000, cat: 'sc' },
  );
  const b = p('ମୋ ଝିଅ 19 ବର୍ଷ, କଲେଜରେ ପଢ଼ୁଛି, +2ରେ 88 ପ୍ରତିଶତ ରଖିଥିଲା। ଘରର ଆୟ ଦୁଇ ଲକ୍ଷ। ଆମେ SC।');
  assert.equal(b.age, 19); assert.equal(b.gender, 'female'); assert.equal(b.student_level, 'college');
  assert.equal(b.class12_percentage, 88); assert.equal(b.annual_income, 200000); assert.equal(b.category, 'sc');
  assert.deepEqual(ids(b).sort(), ['central_sector_scholarship', 'post_matric_sc_st']);
});

test('Hindi student in Devanagari', () => {
  const a = p('मेरी बेटी 19 साल की है, कॉलेज में पढ़ती है, 12वीं में 88 प्रतिशत आए। घर की आय दो लाख है। हम एससी हैं।');
  assert.equal(a.age, 19); assert.equal(a.gender, 'female'); assert.equal(a.student_level, 'college');
  assert.equal(a.class12_percentage, 88); assert.equal(a.annual_income, 200000); assert.equal(a.category, 'sc');
});

test('widow, elderly, farmer, health', () => {
  const w = p('main vidhwa hoon, umar 52 saal, BPL card hai');
  assert.equal(w.marital_status, 'widow'); assert.equal(w.age, 52); assert.equal(w.bpl, true); assert.equal(w.gender, 'female');
  assert.ok(ids(w).includes('widow_pension'));
  assert.ok(ids(w).includes('pm_jay'));

  const o = p('ମୋ ବୟସ 67 ବର୍ଷ, ଆମେ BPL ପରିବାର।');
  assert.equal(o.age, 67); assert.equal(o.bpl, true);
  assert.ok(ids(o).includes('old_age_pension'));

  const f = p('mu chasa, mora 2 acre jami achhi');
  assert.equal(f.occupation, 'farmer'); assert.equal(f.owns_land, true);
  assert.deepEqual(ids(f), ['pm_kisan']);

  const h = p('हमारे पास राशन कार्ड है, अस्पताल के खर्च में मदद चाहिए');
  assert.equal(h.has_ration_card, true);
  assert.deepEqual(ids(h), ['pm_jay']);
});

test('negation', () => {
  assert.equal(p('ration card nahi hai').has_ration_card, false);
  assert.equal(p('I do not have a ration card').has_ration_card, false);
  assert.equal(p('ରାସନ କାର୍ଡ ନାହିଁ').has_ration_card, false);
  assert.equal(p('jameen nahi hai, main mazdoor hoon').owns_land, false);
  assert.equal(p('मेरे पास ज़मीन नहीं है लेकिन राशन कार्ड है').owns_land, false);
  assert.equal(p('मेरे पास ज़मीन नहीं है लेकिन राशन कार्ड है').has_ration_card, true);
});

test('category ST vs SC', () => {
  assert.equal(p('हम अनुसूचित जनजाति से हैं').category, 'st');
  assert.equal(p('हम अनुसूचित जाति से हैं').category, 'sc');
  assert.equal(p('ame adivasi').category, 'st');
  assert.equal(p('I am ST').category, 'st');
});

test('out of scope', () => {
  assert.equal(parseText('what is the weather today').inScope, false);
  assert.equal(parseText('cricket score batao').inScope, false);
  assert.equal(parseText('mujhe pension chahiye').inScope, true);
});

test('yes / no', () => {
  for (const y of ['haan', 'yes', 'हाँ', 'ହଁ', 'thik achhi', 'ji haan sahi hai', 'ठीक है']) assert.equal(parseYesNo(y), true, y);
  for (const n of ['nahi', 'no', 'नहीं', 'ନା', 'ନାହିଁ', 'galat hai']) assert.equal(parseYesNo(n), false, n);
  assert.equal(parseYesNo('hmm banana'), null);
});

test('follow-up field answers', () => {
  assert.equal(parseField('age', '65'), 65);
  assert.equal(parseField('age', 'sixty five'), 65);
  assert.equal(parseField('age', 'पैंसठ साल'), 65); // Hindi 11-99 number words
  assert.equal(parseField('class12_percentage', 'पचासी प्रतिशत'), 85);
  assert.equal(parseText('मैं बाईस साल का हूँ').profile.age, 22);
  assert.equal(parseField('age', '65 साल'), 65);
  assert.equal(parseField('annual_income', 'dui lakh'), 200000);
  assert.equal(parseField('annual_income', '2'), 200000);
  assert.equal(parseField('annual_income', '80000'), 80000);
  assert.equal(parseField('has_ration_card', 'ହଁ ଅଛି'), true);
  assert.equal(parseField('has_ration_card', 'nahi hai'), false);
  assert.equal(parseField('owns_land', 'ଅଛି'), true);
  assert.equal(parseField('category', 'OBC'), 'obc');
  assert.equal(parseField('category', 'general'), 'general');
  assert.equal(parseField('student_level', 'college'), 'college');
  assert.equal(parseField('class12_percentage', '82'), 82);
  assert.equal(parseField('bpl', 'pata nahi'), null);
});

test('matching boundaries', () => {
  assert.ok(!ids({ student_level: 'college', annual_income: 460000, class12_percentage: 90 }).includes('central_sector_scholarship'));
  assert.ok(ids({ student_level: 'college', annual_income: 450000, class12_percentage: 80 }).includes('central_sector_scholarship'));
  assert.ok(!ids({ category: 'obc', student_level: 'college', annual_income: 100000 }).includes('post_matric_sc_st'));
  assert.ok(!ids({ category: 'st', student_level: 'school', annual_income: 100000 }).includes('post_matric_sc_st'));
  assert.ok(ids({ marital_status: 'widow', age: 40, bpl: true }).includes('widow_pension'));
  assert.ok(!ids({ marital_status: 'widow', age: 80, bpl: true }).includes('widow_pension'));
  assert.ok(!ids({ age: 59, bpl: true }).includes('old_age_pension'));
  assert.deepEqual(ids({ bpl: false, has_ration_card: false }), []);
});

test('missing-field questions focus on relevant schemes', () => {
  // A farmer: ask about land first, then state (CM-KISAN), then ration card for PM-JAY
  const farmer = { occupation: 'farmer' };
  assert.equal(nextMissingField(schemes, farmer, ['farmer']), 'owns_land');
  assert.equal(nextMissingField(schemes, farmer, ['farmer'], ['owns_land']), 'state'); // for CM-KISAN (Odisha)
  assert.equal(nextMissingField(schemes, farmer, ['farmer'], ['owns_land', 'state']), 'age'); // for the PM-SYM pension
  // A 45-year-old farmer: land first, not marital status
  assert.equal(nextMissingField(schemes, { occupation: 'farmer', age: 45 }, ['farmer']), 'owns_land');
  // A widow: state first (Madhu Babu Pension covers widows of any age), then age
  assert.equal(nextMissingField(schemes, { marital_status: 'widow', bpl: true }), 'state');
  assert.equal(nextMissingField(schemes, { marital_status: 'widow', bpl: true }, [], ['state']), 'age');
  // A 70-year-old BPL person is asked about widowhood (unless male), then state; never about college
  const old = { age: 70, bpl: true, has_ration_card: true };
  assert.equal(nextMissingField(schemes, old), 'marital_status');
  assert.equal(nextMissingField(schemes, { ...old, gender: 'male' }), 'state');
  assert.equal(nextMissingField(schemes, old, [], ['marital_status']), 'state');
  assert.notEqual(nextMissingField(schemes, old, [], ['marital_status', 'state']), 'student_level');
});

test('yes/no as written by Hindi and Odia speech recognisers', async () => {
  // English "yes"/"no"/"ok" spoken into a hi-IN or or-IN recogniser comes back in that script.
  for (const y of ['यस', 'येस', 'ओके', 'ୟେସ', 'ଓକେ', 'ହାଁ', 'हान']) assert.equal(parseYesNo(y), true, y);
  for (const n of ['नो', 'ନୋ', 'ନାଁ', 'नहि']) assert.equal(parseYesNo(n), false, n);
  assert.equal(parseField('has_ration_card', 'यस'), true);
  assert.equal(parseField('owns_land', 'ନୋ'), false);
});

test('the app ignores its own voice picked up by the mic', async () => {
  const { isEcho } = await import('../shared/parser.js');
  const prompt = 'I understood: Age: 19 years. Gender: Female. Is this correct? Please say yes or no.';
  assert.equal(isEcho('is this correct please say yes or no', prompt), true);
  assert.equal(isEcho('yes', prompt), false);
  assert.equal(isEcho('haan sahi hai', prompt), false);
  assert.equal(isEcho('no my age is 45 years', prompt), false);
});

test('English words written in Devanagari / Odia by the recogniser', () => {
  // The tester's sentence: salary used to be dropped.
  const a = p('मेरी उम्र 65 साल है मैं बीपीएल हूं राशन कार्ड है मेरी सैलरी 8000');
  assert.deepEqual(a, { age: 65, annual_income: 96000, bpl: true, has_ration_card: true });
  assert.equal(p('मंथली इनकम 10000').annual_income, 120000);
  assert.equal(p('मेरी एज 65 ईयर्स है').age, 65);
  assert.equal(p('मैं विडो हूं').marital_status, 'widow');
  assert.equal(p('मैं स्टूडेंट हूं').occupation, 'student');
  assert.equal(p('मैं फार्मर हूं 2 एकड़ लैंड है').owns_land, true);
  assert.equal(p('ମୋ ଦରମା 9000').annual_income, 108000);
});

test('salary is monthly unless a yearly word is next to it', () => {
  assert.equal(p('my salary is 20000').annual_income, 240000);
  assert.equal(p('सालाना इनकम 90000').annual_income, 90000);
  assert.equal(p('family income 1.5 lakh per year').annual_income, 150000);
  // "65 साल की" is an age, not "per year"
  assert.equal(p('मैं 65 साल की हूं मेरी सैलरी 8000').annual_income, 96000);
  assert.equal(parseField('annual_income', 'मेरी सैलरी 15000'), 180000);
});

test('impossible ages and percentages are refused', () => {
  assert.equal(parseField('age', '150'), undefined);
  assert.equal(p('मेरी उम्र 150 साल है').age, undefined);
  assert.equal(parseField('class12_percentage', '120'), undefined);
  assert.equal(parseField('age', '72 साल'), 72);
});

test('Odia text is converted letter by letter for a Hindi voice', async () => {
  const { odiaToDevanagari } = await import('../shared/transliterate.js');
  assert.equal(odiaToDevanagari('ଆପଣଙ୍କ ବୟସ କେତେ?'), 'आपणङ्क बयस केते?');
  assert.equal(odiaToDevanagari('ନମସ୍କାର! ମୁଁ ସରକାରୀ ସାଥୀ।'), 'नमस्कार! मुँ सरकारी साथी।');
  assert.equal(odiaToDevanagari('PM-JAY ₹5'), 'PM-JAY ₹5');
});

test('Odia speech written in Devanagari by the Hindi recogniser', () => {
  assert.equal(p('मो बयस 67 बर्ष').age, 67);
  assert.equal(p('मो बयस सतुरी बर्ष').age, 70);
  assert.equal(p('मुँ बिधबा, मोर रासन कार्ड अछि').marital_status, 'widow');
  assert.equal(p('आम घर आय दुइ लक्ष').annual_income, 200000);
  assert.equal(p('मुँ चासी, मोर जमि अछि').occupation, 'farmer');
  assert.equal(parseYesNo('हँ'), true);
  assert.equal(parseYesNo('हं'), true);
});

test('English-letter transcripts are spotted (Odia not recognised)', async () => {
  const { isLatinOnly } = await import('../shared/parser.js');
  assert.equal(isLatinOnly('more boys are sixty five'), true);
  assert.equal(isLatinOnly('65'), false);
  assert.equal(isLatinOnly('ମୋ ବୟସ 65'), false);
});

test('new schemes: Subhadra, CM-KISAN, PM-SYM', () => {
  const S = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8')).schemes;
  const ids = (txt) => { const { profile, hints } = parseText(txt); return matchSchemes(S, profile, hints).map((m) => m.scheme.id); };
  assert.ok(ids('I am a woman, 34 years old, from Odisha. We have a ration card.').includes('subhadra'));
  assert.ok(ids('ମୁଁ ୩୪ ବର୍ଷର ମହିଳା, ଓଡ଼ିଶାରୁ। ଆମର ରାସନ କାର୍ଡ ଅଛି।').includes('subhadra'));
  assert.ok(!ids('I am a woman, 34 years old, from Bihar. We have a ration card.').includes('subhadra'));
  assert.ok(!ids('I am a woman, 65 years old, from Odisha, ration card').includes('subhadra'));
  assert.ok(ids('I am a farmer from Odisha and I have 2 acres of land.').includes('cm_kisan'));
  assert.ok(ids('I am a daily wage labourer, 28 years old. I earn 9000 a month.').includes('pm_sym'));
  assert.ok(!ids('I am a labourer, 45 years old, earning 9000 a month').includes('pm_sym'));
});

test('a 34-year-old homemaker is not asked about studies', () => {
  const p = { age: 34, gender: 'female', state: 'Odisha', annual_income: 100000, has_ration_card: true, occupation: 'homemaker' };
  assert.notEqual(nextMissingField(schemes, p, [], ['owns_land']), 'student_level');
});

test('Madhu Babu Pension, PM Ujjwala and PMAY-G', () => {
  const S = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8')).schemes;
  const ids = (txt) => { const { profile, hints } = parseText(txt); return matchSchemes(S, profile, hints).map((m) => m.scheme.id); };
  // MBPY Rules 2026: 60+ with income up to ₹60,000, or a widow of any age; Odisha only
  assert.ok(ids('I am 67 years old from Odisha, family income 40000').includes('madhu_babu_pension'));
  assert.ok(!ids('I am 67 years old from Odisha, family income 2 lakh').includes('madhu_babu_pension'));
  assert.ok(ids('मैं विधवा हूँ, ओडिशा से, उम्र 35').includes('madhu_babu_pension'));
  assert.ok(!ids('I am a widow from Bihar, 35 years old').includes('madhu_babu_pension'));
  // Ujjwala: adult woman, poor household, no LPG yet
  assert.ok(ids('ମୁଁ ୪୦ ବର୍ଷର ମହିଳା। ଆମେ କଚ୍ଚା ଘରେ ରହୁ ଓ କାଠ ଚୁଲିରେ ରାନ୍ଧୁ। ଆମର BPL କାର୍ଡ ଅଛି।').includes('pm_ujjwala'));
  assert.ok(!ids('I am a woman, 40 years old, we have a gas cylinder, BPL card').includes('pm_ujjwala'));
  // PMAY-G: kutcha house or homeless, income within limit
  assert.ok(ids('We live in a kutcha house, income 1 lakh').includes('pmay_gramin'));
  assert.ok(!ids('We live in a pucca house, income 1 lakh').includes('pmay_gramin'));
  assert.equal(parseField('has_lpg', 'nahi'), false);
  assert.equal(parseField('house_type', 'ଘର ନାହିଁ'), 'none');
});

test('bare ages are understood, but not amounts', () => {
  assert.equal(p('I am a woman, 40').age, 40);
  assert.equal(p('विधवा, 52').age, 52);
  assert.equal(p('मैं 40 की हूँ').age, 40);
  assert.equal(p('ମୁଁ ମହିଳା, 38').age, 38);
  assert.equal(p('a woman, 40000 income').age, undefined);
  assert.equal(p('woman, 5 lakh income').age, undefined);
  assert.equal(p('a man, 2 acres land').age, undefined);
});

test('state names are shown in the chosen language', async () => {
  const { displayValue } = await import('../shared/format.js');
  assert.equal(displayValue('state', 'Odisha', 'hi'), 'ओडिशा');
  assert.equal(displayValue('state', 'Odisha', 'or'), 'ଓଡ଼ିଶା');
  assert.equal(displayValue('state', 'Goa', 'hi'), 'Goa');
});

test('every scheme has a one-line spoken summary in all languages', () => {
  const S = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8')).schemes;
  for (const s of S) for (const L of ['en', 'hi', 'or']) {
    assert.ok(s.text[L].short, `${s.id} ${L} short`);
    assert.ok(s.text[L].short.length < 60, `${s.id} ${L} short is short`);
  }
});

test('results voice commands in three languages', async () => {
  const { parseCommand } = await import('../shared/commands.js');
  const S = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8')).schemes;
  const ms = ['pm_jay', 'subhadra', 'pm_ujjwala', 'pm_kisan', 'cm_kisan'].map((id) => ({ scheme: S.find((s) => s.id === id) }));
  assert.deepEqual(parseCommand('two', ms), { type: 'detail', index: 1 });
  assert.deepEqual(parseCommand('दूसरा', ms), { type: 'detail', index: 1 });
  assert.deepEqual(parseCommand('ଦ୍ୱିତୀୟ', ms), { type: 'detail', index: 1 });
  assert.deepEqual(parseCommand('उज्ज्वला के बारे में बताओ', ms), { type: 'detail', index: 2 });
  assert.deepEqual(parseCommand('अगला', ms), { type: 'next' });
  assert.deepEqual(parseCommand('ପୁଣି', ms), { type: 'repeat' });
  assert.deepEqual(parseCommand('फिर से शुरू करो', ms), { type: 'restart' });
  assert.deepEqual(parseCommand('सारांश भेजो', ms), { type: 'summary' });
  assert.equal(parseCommand('kisan', ms), null); // two KISAN schemes: ambiguous
  assert.equal(parseCommand('9', ms), null);
  assert.equal(parseCommand('what is the weather', ms), null);
});

test('voice commands: English words as Chrome writes them in Hindi or Odia letters', async () => {
  const { parseCommand } = await import('../shared/commands.js');
  const ms = [1, 2, 3].map((i) => ({ scheme: { text: { en: { name: `Scheme ${i}` } } } }));
  for (const w of ['नेक्स्ट', 'ନେକ୍ସଟ', 'next please']) assert.deepEqual(parseCommand(w, ms), { type: 'next' }, w);
  for (const w of ['रिपीट करो', 'ରିପିଟ୍', 'एक बार और']) assert.deepEqual(parseCommand(w, ms), { type: 'repeat' }, w);
  for (const w of ['समरी भेजो', 'व्हाट्सएप पर भेजो', 'ସମାରୀ']) assert.deepEqual(parseCommand(w, ms), { type: 'summary' }, w);
  for (const w of ['स्टॉप', 'ଷ୍ଟପ୍']) assert.deepEqual(parseCommand(w, ms), { type: 'stop' }, w);
  for (const w of ['रीस्टार्ट', 'ରିଷ୍ଟାର୍ଟ']) assert.deepEqual(parseCommand(w, ms), { type: 'restart' }, w);
  for (const w of ['सेकंड', 'टू', 'ଦୁଇଟି', 'ସେକେଣ୍ଡ']) assert.deepEqual(parseCommand(w, ms), { type: 'detail', index: 1 }, w);
  assert.deepEqual(parseCommand('थर्ड वाली', ms), { type: 'detail', index: 2 });
  assert.equal(parseCommand('जीवन', ms), null); // "वन" (one) only as a whole word
});

test('"farmland" alone does not make someone a farmer', () => {
  assert.deepEqual(parseText('गृहिणी हूँ, खेती की ज़मीन नहीं है').profile, { owns_land: false, occupation: 'homemaker' });
  assert.equal(parseText('ମୋର ଚାଷ ଜମି ନାହିଁ').profile.occupation, undefined);
  assert.equal(parseText('kheti ki zameen nahi hai').profile.occupation, undefined);
  assert.equal(parseText('मैं किसान हूँ, खेती की ज़मीन है').profile.occupation, 'farmer');
  assert.equal(parseText('main kheti karta hoon, 2 acre zameen').profile.occupation, 'farmer');
});

test('"almost eligible": one changeable rule away (age soon, or a card to get)', async () => {
  const { nearMisses } = await import('../shared/match.js');
  const { fixLine } = await import('../shared/format.js');
  const S = JSON.parse(readFileSync(new URL('../shared/schemes.json', import.meta.url), 'utf8')).schemes;
  const ids = (p) => nearMisses(S, p).map((n) => n.scheme.id);

  // Age: Old Age Pension at 60; Madhu Babu (age 60 + income, or widow) too once marital status is known.
  const man55 = { age: 55, gender: 'male', state: 'Odisha', bpl: true, annual_income: 40000, marital_status: 'married' };
  const [first] = nearMisses(S, man55);
  assert.deepEqual(first.fix, { type: 'age', at: 60, years: 5 });
  assert.ok(ids(man55).includes('old_age_pension') && ids(man55).includes('madhu_babu_pension'));
  assert.ok(!ids({ ...man55, marital_status: undefined }).includes('madhu_babu_pension')); // could be a widow: not guessed
  assert.equal(fixLine(first.fix, 'en'), 'You can apply from age 60, in 5 years.');
  assert.match(fixLine(first.fix, 'hi'), /60 साल की उम्र से/);

  // A card to get: listed before waiting for an age.
  const woman65 = { age: 65, gender: 'female', bpl: false, has_ration_card: false, annual_income: 50000, state: 'Bihar' };
  assert.deepEqual(ids(woman65), ['pm_jay', 'old_age_pension']);
  assert.match(fixLine(nearMisses(S, woman65)[0].fix, 'en'), /ration card or a BPL card/);

  // No card suggestions for a well-off family.
  assert.deepEqual(ids({ ...woman65, annual_income: 1000000 }), []);
  // Within 10 years only; never for income, state or gender; unknowns are not guessed.
  assert.deepEqual(ids({ age: 45, gender: 'male', bpl: true }), []);
  assert.deepEqual(ids({ age: 30, gender: 'male', annual_income: 900000, bpl: false, state: 'Odisha', house_type: 'pucca' }).filter((x) => x !== 'pm_jay'), []);
  assert.deepEqual(ids({ age: 35, gender: 'female', marital_status: 'widow' }), []); // BPL unknown
  assert.deepEqual(ids({ age: 19, gender: 'female', state: 'Odisha', annual_income: 100000 }), ['subhadra']);
  // Homemakers are not offered scholarships even when "almost" there.
  assert.ok(!ids({ age: 20, occupation: 'homemaker', student_level: 'college', annual_income: 100000, class12_percentage: 70 }).includes('central_sector_scholarship'));
});

test('"आदमी" / "mard" / "ମରଦ" mean male', () => {
  assert.equal(parseText('मैं 55 साल का आदमी हूँ').profile.gender, 'male');
  assert.equal(parseText('main ek mard hoon').profile.gender, 'male');
  assert.equal(parseText('ମୁଁ ଜଣେ ମରଦ').profile.gender, 'male');
});

test('"say that again" / "start over" while a question is being asked', async () => {
  const { parseConversationCommand: cc } = await import('../shared/commands.js');
  for (const x of ['क्या आप दोबारा बोल सकते हैं', 'दोबारा बोलिए', 'फिर से बोलो', 'समझ नहीं आया', 'say that again', 'repeat', 'ପୁଣି କୁହନ୍ତୁ', 'ବୁଝିପାରିଲି ନାହିଁ', 'एक बार फिर बोलिए']) assert.equal(cc(x), 'repeat', x);
  for (const x of ['फिर से शुरू करो', 'नया शुरू', 'start over', 'restart', 'ନୂଆ ଆରମ୍ଭ', 'नए सिरे से']) assert.equal(cc(x), 'restart', x);
  // Answers stay answers.
  for (const x of ['45', 'हाँ', 'नहीं', 'मेरी उम्र फिर से बताऊँ तो 45 है', 'I am a farmer', 'पता नहीं']) assert.equal(cc(x), null, x);
});

test('the app hearing its own question is not an answer', () => {
  const q = '12वीं में आपके कितने प्रतिशत अंक आए थे?';
  assert.equal(parseField('class12_percentage', '12वीं में'), undefined); // the class, not the marks
  assert.equal(parseField('class12_percentage', '12वीं में 85 प्रतिशत'), 85);
  assert.equal(isEcho('सही है', 'क्या यह सही है? हाँ या नहीं बोलिए।'), false); // short replies are answers
  assert.equal(isEcho('यह सही है', 'क्या यह सही है? हाँ या नहीं बोलिए।'), false);
  assert.equal(isEcho('85 प्रतिशत', q), false);
  assert.equal(isEcho('हाँ', 'हाँ या नहीं बोलिए।'), false); // one word is always an answer
  assert.equal(isEcho('नया शुरू', 'आप “नया शुरू” भी बोल सकते हैं।'), false); // commands
});
