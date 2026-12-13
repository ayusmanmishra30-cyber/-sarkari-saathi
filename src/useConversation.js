import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES, t } from '../shared/languages.js';
import { isEcho, isLatinOnly, parseField, parseNumberLoose, parseText, parseYesNo, ENUMS, BOOLEAN_FIELDS, NUMBER_FIELDS } from '../shared/parser.js';
import { matchSchemes, nearMisses, nextMissingField } from '../shared/match.js';
import { fixLine, reasonLines, spokenSummary, spokenValue } from '../shared/format.js';
import schemeData from '../shared/schemes.json';
import * as voice from './lib/voice.js';
import { odiaToDevanagari } from '../shared/transliterate.js';
import { parseCommand, parseConversationCommand } from '../shared/commands.js';
import { extractProfile } from './lib/api.js';

export const SCHEMES = schemeData.schemes;
// Languages this browser turned out not to recognise (remembered until the page reloads).
const unsupportedRecognition = new Set();
// Letter converters a language's `voiceFallback.script` can name.
const SCRIPT_CONVERTERS = { devanagari: odiaToDevanagari };
const MAX_FOLLOW_UPS = 3;
// Asked when missing (within MAX_FOLLOW_UPS) even if no scheme needs them yet,
// so every summary covers the basics.
const CORE_FIELDS = ['annual_income', 'age'];
// Plausible ranges; answers outside them are refused with an explanation.
const RANGE_LIMITS = {
  age: { min: 1, max: 110, message: 'say.ageOutOfRange' },
  class12_percentage: { min: 0, max: 100, message: 'say.percentOutOfRange' },
};
const CANCELLED = Symbol('cancelled');

export const schemeText = (scheme, lang) => scheme.text[lang] || scheme.text.en;

export function cardSpeech(match, profile, lang) {
  const txt = schemeText(match.scheme, lang);
  return t(lang, 'say.cardSpeech', {
    name: txt.name,
    benefit: txt.benefit,
    why: reasonLines(match, profile, lang).join(', '),
    where: txt.where,
  });
}

/** One line per scheme for the first read-out: number, name and the main benefit. */
export function cardShortSpeech(match, index, lang) {
  const txt = schemeText(match.scheme, lang);
  return t(lang, 'say.cardShort', { n: index + 1, name: txt.name, short: txt.short || txt.benefit });
}

function choicesFor(field) {
  if (BOOLEAN_FIELDS.includes(field)) return { type: 'yesno', dontKnow: true };
  if (field === 'occupation') return { type: 'options', field, options: ENUMS.occupation, dontKnow: false };
  if (ENUMS[field]) return { type: 'options', field, options: ENUMS[field], dontKnow: true };
  return { type: 'none', dontKnow: true };
}

export function useConversation() {
  const [lang, setLangState] = useState('or');
  const [screen, setScreen] = useState('home'); // home | talk | results
  const [status, setStatus] = useState('idle'); // idle | speaking | listening | thinking
  const [assistantText, setAssistantText] = useState('');
  const [transcript, setTranscript] = useState('');
  const [showTextBox, setShowTextBox] = useState(!voice.canRecognise);
  const [notices, setNotices] = useState([]);
  const [choices, setChoices] = useState(null);
  const [profile, setProfile] = useState({});
  const [showSummary, setShowSummary] = useState(false);
  const [results, setResults] = useState(null);
  const [activeCard, setActiveCard] = useState(null);
  const [resultsModal, setResultsModal] = useState(null); // 'summary' | 'reminder'
  const [llm, setLlm] = useState(null);

  const runRef = useRef(0);
  const inputRef = useRef(null);
  const awaitingRef = useRef(false); // inside askLoop, waiting for an answer to the current prompt
  const earlyRef = useRef(null);
  const lastSpokenRef = useRef(''); // what the app last said, to recognise its own echo // a tap/typed answer that arrived while a prompt was still being spoken
  const langRef = useRef(lang);
  const speakWithRef = useRef({ speech: LANGUAGES[lang].speech, convert: null });
  const recLangRef = useRef(LANGUAGES[lang].speech);
  const micBlockedRef = useRef(false);

  useEffect(() => {
    fetch('/api/health').then((r) => r.json()).then((d) => setLlm(d.llm || null)).catch(() => setLlm(null));
  }, []);

  const setLang = useCallback((code) => { langRef.current = code; setLangState(code); }, []);
  const addNotice = useCallback((key) => setNotices((n) => (n.includes(key) ? n : [...n, key])), []);

  // ---- low-level helpers -------------------------------------------------

  const live = (id) => { if (id !== runRef.current) throw CANCELLED; };
  const step = async (id, promise) => { const v = await promise; live(id); return v; };

  /**
   * Show a line in the UI language and speak it. With no Odia voice on the device,
   * the same Odia sentence is converted to Devanagari letters and read by a Hindi voice.
   */
  const say = async (id, build) => {
    live(id);
    const text = build(langRef.current);
    setAssistantText(text);
    setStatus('speaking');
    const { speech, convert } = speakWithRef.current;
    const spoken = convert ? convert(text) : text;
    lastSpokenRef.current = `${text} ${spoken}`;
    await voice.speak(spoken, speech);
    live(id);
    setStatus('idle');
  };

  const deliver = (payload, request) => {
    const cur = inputRef.current;
    if (!cur || (request && cur !== request)) return;
    inputRef.current = null;
    cur.resolve(payload);
  };

  const startListening = () => {
    const request = inputRef.current;
    if (!request || !voice.canRecognise || voice.isListening()) return;
    setStatus('listening');
    setTranscript('');
    voice.listen({ lang: recLangRef.current, onInterim: setTranscript }).then((r) => {
      setStatus((s) => (s === 'listening' ? 'idle' : s));
      deliver({ kind: 'voice', ...r }, request);
    });
  };

  const getInput = (auto) => new Promise((resolve) => {
    if (earlyRef.current) { const early = earlyRef.current; earlyRef.current = null; resolve(early); return; }
    inputRef.current = { resolve };
    if (auto) startListening();
  });

  /** Typed text and button taps count even while a prompt is still being spoken. */
  const answer = (payload) => {
    if (inputRef.current) deliver(payload);
    else if (awaitingRef.current) earlyRef.current = payload;
  };

  /** The browser cannot recognise the chosen language: listen in its fallback (Hindi) from now on. */
  const switchToFallbackRecognition = () => {
    recLangRef.current = LANGUAGES[LANGUAGES[langRef.current].speechFallback || 'hi'].speech;
    unsupportedRecognition.add(langRef.current);
    addNotice('odiaRecognitionMissing');
    setShowTextBox(true);
  };

  /** Ask (optionally speaking a prompt) and wait for an answer by voice, typing or button. */
  const askLoop = async (id, { prompt, choices: ch = null }) => {
    let failures = 0;
    let speakNext = prompt;
    earlyRef.current = null;
    awaitingRef.current = true;
    setChoices(ch); // show buttons straight away; tapping one interrupts the prompt
    for (;;) {
      if (speakNext && !earlyRef.current) await say(id, speakNext);
      speakNext = null;
      const auto = voice.canRecognise && failures < 2 && !micBlockedRef.current;
      const r = await step(id, getInput(auto));
      // "Say that again" / "start over" work at every question, by voice or typed.
      const said = r.kind === 'text' || (r.kind === 'voice' && r.status === 'ok') ? r.text : null;
      const conv = said && !(r.kind === 'voice' && isEcho(said, lastSpokenRef.current, { shortFragments: false })) ? parseConversationCommand(said) : null;
      if (conv === 'restart') { start(); throw CANCELLED; }
      if (conv === 'repeat') {
        setTranscript(said);
        speakNext = prompt || ((L) => t(L, 'say.askAgain'));
        continue;
      }
      if (r.kind === 'text' || r.kind === 'choice') { setChoices(null); awaitingRef.current = false; return r; }
      switch (r.status) {
        case 'ok':
          // The mic caught the app's own voice: ignore it and keep listening.
          if (isEcho(r.text, lastSpokenRef.current)) { setTranscript(''); break; }
          // Odia selected but the transcript came back in English letters: the browser
          // could not recognise Odia and silently used English. Switch to Hindi-mode
          // listening (which writes Odia speech in Devanagari) and ask again.
          if (recLangRef.current === LANGUAGES.or.speech && langRef.current === 'or' && isLatinOnly(r.text)) {
            switchToFallbackRecognition();
            speakNext = (L) => `${t(L, 'say.odiaRecognitionMissing')} ${prompt ? prompt(L) : ''}`.trim();
            setTranscript('');
            break;
          }
          setChoices(null);
          awaitingRef.current = false;
          return { kind: 'text', text: r.text };
        case 'silence':
        case 'error':
          if (!auto) break; // manual mic tap with nothing said: just wait again
          failures += 1;
          if (failures >= 2) {
            setShowTextBox(true);
            speakNext = (L) => t(L, 'say.offerTyping');
          } else {
            speakNext = (L) => `${t(L, 'say.didntHear')} ${prompt ? prompt(L) : t(L, 'say.askAgain')}`;
          }
          break;
        case 'lang-unsupported':
          switchToFallbackRecognition();
          speakNext = (L) => t(L, 'say.odiaRecognitionMissing');
          break;
        case 'denied':
          micBlockedRef.current = true;
          addNotice('micBlocked');
          setShowTextBox(true);
          speakNext = (L) => t(L, 'say.micBlocked');
          break;
        case 'unsupported':
          addNotice('noSpeechSupport');
          setShowTextBox(true);
          break;
        default:
          break; // cancelled
      }
    }
  };

  // ---- conversation steps --------------------------------------------------

  const confirmProfile = async (id, ctx) => {
    setProfile({ ...ctx.profile });
    setShowSummary(true);
    const summaryPrompt = (L) => `${t(L, 'say.summaryIntro')} ${spokenSummary(ctx.profile, L)}. ${t(L, 'say.confirm')}`;
    let prompt = summaryPrompt;
    for (;;) {
      const r = await askLoop(id, { prompt, choices: { type: 'yesno' } });
      const yn = r.kind === 'choice' ? r.value : parseYesNo(r.text);
      if (r.kind === 'text') {
        // "No, my age is 45" — take the correction and read back again.
        const fix = parseText(r.text).profile;
        if (yn !== true && Object.keys(fix).length) {
          ctx.profile = { ...ctx.profile, ...fix };
          setProfile({ ...ctx.profile });
          prompt = summaryPrompt;
          continue;
        }
      }
      if (yn === true) return true;
      if (yn === false) return false;
      prompt = (L) => t(L, 'say.yesNoUnclear');
    }
  };

  const askField = async (id, field) => {
    const ch = choicesFor(field);
    const question = (L) => t(L, `questions.${field}`);
    const label = (L) => t(L, `fields.${field}`);
    const valid = (v) => v !== undefined && v !== null;
    let prompt = question;
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await askLoop(id, { prompt, choices: ch });
      if (r.kind === 'choice' && r.value === '__dontknow') return null;
      let value = r.kind === 'choice' ? r.value : parseField(field, r.text);
      if (value === null) return null;
      if (value === undefined) {
        // A number was heard but it is impossible for this field: say why.
        const heard = r.kind === 'text' ? parseNumberLoose(r.text) : null;
        const limit = RANGE_LIMITS[field];
        const outOfRange = heard != null && limit && (heard < limit.min || heard > limit.max);
        prompt = outOfRange
          ? (L) => `${t(L, limit.message, { value: heard, min: limit.min, max: limit.max })} ${question(L)}`
          : (L) => `${t(L, 'say.fieldNotUnderstood')} ${question(L)}`;
        continue;
      }
      // A tapped button, or a yes/no answer, cannot be misheard as something else:
      // just say what was noted. Anything else spoken is read back to confirm.
      if (r.kind === 'choice' || BOOLEAN_FIELDS.includes(field)) {
        const v = value;
        await say(id, (L) => t(L, 'say.fieldNoted', { label: label(L), value: spokenValue(field, v, L) }));
        return value;
      }
      let rejected = false;
      for (let check = 0; check < 3; check++) {
        const v = value;
        const c = await askLoop(id, { prompt: (L) => t(L, 'say.fieldConfirm', { label: label(L), value: spokenValue(field, v, L) }), choices: { type: 'yesno' } });
        const yn = c.kind === 'choice' ? c.value : parseYesNo(c.text);
        // "No, I am a farmer" / "no, 45": take the corrected value and read it back.
        // (Any unrecognised reply parses as occupation "other", so that never counts.)
        const parsed = c.kind === 'text' ? parseField(field, c.text) : undefined;
        const again = valid(parsed) && !(field === 'occupation' && parsed === 'other') ? parsed : undefined;
        if (yn !== true && again !== undefined && again !== value) { value = again; continue; }
        if (yn === true) return value;
        if (yn === false) { rejected = true; break; }
        if (again !== undefined) return again; // a bare repeat of the value counts as yes
      }
      if (!rejected) return value;
      prompt = question;
    }
    return undefined;
  };

  const showResults = async (id, ctx) => {
    const matches = matchSchemes(SCHEMES, ctx.profile, ctx.hints);
    const almost = nearMisses(SCHEMES, ctx.profile, ctx.hints);
    setProfile({ ...ctx.profile });
    setResults({ matches, almost, profile: { ...ctx.profile } });
    setScreen('results');
    setChoices(null);
    setTranscript(''); // the last answer belongs to the conversation, not the command panel
    if (!matches.length) {
      await readNoMatch(id, almost);
      // Still listen, so "start over" / "repeat" work here too.
      if (voice.canRecognise && !micBlockedRef.current) await say(id, (L) => t(L, 'say.noMatchCommands'));
      await commandLoop(id, [], ctx.profile, false, null, () => readNoMatch(id, almost));
      return;
    }
    await say(id, (L) => (matches.length === 1 ? t(L, 'say.resultsIntroOne') : t(L, 'say.resultsIntro', { n: matches.length })));
    currentCardRef.current = -1;
    await readShortList(id, matches);
    if (almost.length) {
      await say(id, (L) => t(L, 'almost.intro'));
      await readAlmost(id, almost);
    }
    await commandLoop(id, matches, ctx.profile, true);
  };

  /** Nothing matched: say which schemes are close, or which situations the prototype covers. */
  const readNoMatch = async (id, almost) => {
    if (almost.length) {
      await say(id, (L) => t(L, 'almost.noneYet'));
      await readAlmost(id, almost);
    } else {
      await say(id, (L) => t(L, 'say.noMatch', {
        situations: Object.values(t(L, 'situations')).join(', '),
      }));
    }
  };

  /** "Old Age Pension. You can apply from age 60, in 5 years." for each near miss. */
  const readAlmost = async (id, almost) => {
    for (const n of almost) {
      setActiveCard(`almost:${n.scheme.id}`);
      await say(id, (L) => t(L, 'almost.spoken', { name: schemeText(n.scheme, L).name, fix: fixLine(n.fix, L) }));
    }
    setActiveCard(null);
  };

  const readShortList = async (id, matches) => {
    for (const [i, m] of matches.entries()) {
      setActiveCard(m.scheme.id);
      await say(id, (L) => cardShortSpeech(m, i, L));
    }
    setActiveCard(null);
  };

  // Card last read in full on the results screen (for "next" / "repeat"), kept across
  // command sessions so a tapped "next" continues where the voice left off.
  const currentCardRef = useRef(-1);

  /**
   * Results screen by voice: "2" / "Subhadra" reads that card in full, plus "next",
   * "repeat", "summary", "reminder", "start over" and "stop". The command chips on the
   * screen send the same commands (`first`). Ends quietly after three silences; the
   * "Speak a command" button starts it again.
   */
  const commandLoop = async (id, matches, profile, withHelp, first = null, readList = null) => {
    const listening = voice.canRecognise && !micBlockedRef.current;
    if (withHelp && listening) await say(id, (L) => t(L, 'say.commandsHelp'));
    const readCard = async (i) => {
      currentCardRef.current = i;
      setActiveCard(matches[i].scheme.id);
      await say(id, (L) => cardSpeech(matches[i], profile, L));
      setActiveCard(null);
    };
    /** Carry out one command; false means leave command mode. */
    const act = async (cmd) => {
      const current = currentCardRef.current;
      switch (cmd.type) {
        case 'detail': await readCard(cmd.index); return true;
        case 'next':
          if (current + 1 < matches.length) await readCard(current + 1);
          else await say(id, (L) => t(L, 'say.noMoreCards'));
          return true;
        case 'repeat':
          if (current >= 0 && matches[current]) await readCard(current);
          else if (readList) await readList();
          else await readShortList(id, matches);
          return true;
        case 'summary': setResultsModal('summary'); await say(id, (L) => t(L, 'say.summaryShown')); return true;
        case 'reminder': setResultsModal('reminder'); await say(id, (L) => t(L, 'say.reminderShown')); return true;
        case 'restart': start(); return false;
        case 'stop': default: setTranscript(''); return false;
      }
    };
    if (first && !(await act(first))) return;
    if (!listening) return;
    let misses = 0;
    while (misses < 3) {
      const r = await step(id, getInput(true));
      if (r.kind === 'voice' && r.status !== 'ok') {
        if (r.status === 'silence' || r.status === 'error') { misses += 1; continue; }
        if (r.status === 'lang-unsupported') { switchToFallbackRecognition(); continue; }
        if (r.status === 'denied') { micBlockedRef.current = true; addNotice('micBlocked'); }
        return;
      }
      const text = r.text ?? '';
      if (r.kind === 'voice' && isEcho(text, lastSpokenRef.current, { shortFragments: false })) continue;
      setTranscript(text);
      const cmd = parseCommand(text, matches);
      if (!cmd) {
        // Odia selected but the browser wrote English letters it could not make sense
        // of: listen in Hindi mode (which writes Odia speech in Devanagari) from now on.
        if (r.kind === 'voice' && recLangRef.current === LANGUAGES.or.speech && langRef.current === 'or' && isLatinOnly(text)) {
          switchToFallbackRecognition();
        }
        misses += 1;
        await say(id, (L) => t(L, 'say.commandNotUnderstood'));
        continue;
      }
      misses = 0;
      if (!(await act(cmd))) return;
    }
    setTranscript('');
    await say(id, (L) => t(L, 'say.commandsIdle'));
  };

  const run = async (id) => {
    await step(id, voice.voicesReady());
    const code = langRef.current;
    const fallback = LANGUAGES[code].voiceFallback;
    if (fallback && voice.canSpeak && !voice.hasVoice(LANGUAGES[code].speech)) {
      speakWithRef.current = { speech: fallback.speech, convert: SCRIPT_CONVERTERS[fallback.script] || null };
      addNotice('odiaVoiceMissing');
    } else {
      speakWithRef.current = { speech: LANGUAGES[code].speech, convert: null };
    }
    if (!voice.canRecognise) addNotice('noSpeechSupport');

    const ctx = { profile: {}, hints: [] };
    let opening = (L) => t(L, 'say.greeting');
    let emptyRounds = 0;

    for (;;) {
      const r = await askLoop(id, { prompt: opening });
      if (r.kind !== 'text') continue;
      setStatus('thinking');
      setShowSummary(false);
      const res = await step(id, extractProfile(r.text));
      setStatus('idle');
      if (!Object.keys(res.profile).length) {
        emptyRounds += 1;
        if (emptyRounds >= 3) return showResults(id, ctx);
        opening = res.in_scope
          ? (L) => `${t(L, 'say.notUnderstood')} ${t(L, 'say.askAgain')}`
          : (L) => `${t(L, 'say.outOfScope')} ${t(L, 'say.askAgain')}`;
        continue;
      }
      ctx.profile = { ...ctx.profile, ...res.profile };
      ctx.hints = [...new Set([...ctx.hints, ...res.hints])];
      if (await confirmProfile(id, ctx)) break;
      ctx.profile = {};
      ctx.hints = [];
      setProfile({});
      setShowSummary(false);
      opening = (L) => t(L, 'say.sayAgainFull');
    }

    const asked = [];
    for (let i = 0; i < MAX_FOLLOW_UPS; i++) {
      // Scheme-deciding questions first; then the core facts every profile should have.
      const field = nextMissingField(SCHEMES, ctx.profile, ctx.hints, asked)
        ?? CORE_FIELDS.find((f) => ctx.profile[f] == null && !asked.includes(f))
        ?? null;
      if (!field) break;
      asked.push(field);
      const value = await askField(id, field);
      if (value !== undefined && value !== null) {
        ctx.profile = { ...ctx.profile, [field]: value };
        setProfile({ ...ctx.profile });
      }
    }
    if (asked.length) await say(id, (L) => t(L, 'say.checking'));
    await showResults(id, ctx);
  };

  // ---- public actions --------------------------------------------------------

  const reset = () => {
    runRef.current += 1;
    voice.cancelSpeech();
    voice.stopListening(true);
    inputRef.current = null;
    earlyRef.current = null;
    awaitingRef.current = false;
    setStatus('idle');
    setTranscript('');
    setAssistantText('');
    setChoices(null);
    setActiveCard(null);
  };

  const start = () => {
    reset();
    const id = runRef.current;
    micBlockedRef.current = false;
    setNotices([]);
    recLangRef.current = LANGUAGES[langRef.current].speech;
    if (unsupportedRecognition.has(langRef.current)) switchToFallbackRecognition();
    setProfile({});
    setShowSummary(false);
    setResults(null);
    setResultsModal(null);
    setShowTextBox(!voice.canRecognise);
    setScreen('talk');
    run(id).catch((err) => { if (err !== CANCELLED) console.error(err); });
  };

  const goHome = () => { reset(); setScreen('home'); setResults(null); };

  const micTap = () => {
    if (status === 'speaking') { voice.cancelSpeech(); return; }
    if (voice.isListening()) { voice.stopListening(false); return; }
    startListening();
  };

  const submitText = (text) => {
    const clean = text.trim();
    if (!clean) return;
    voice.stopListening(true);
    voice.cancelSpeech();
    setTranscript(clean);
    answer({ kind: 'text', text: clean });
  };

  const choose = (value) => {
    voice.stopListening(true);
    voice.cancelSpeech();
    answer({ kind: 'choice', value });
  };

  /** Read one result card aloud again (stops any other speech). */
  const replay = (match) => {
    reset(); // also stops any command listening
    const id = runRef.current;
    setActiveCard(match.scheme.id);
    currentCardRef.current = results.matches.indexOf(match);
    say(id, (L) => cardSpeech(match, results.profile, L))
      .then(() => setActiveCard(null))
      .catch(() => {});
  };

  /**
   * "Speak a command" button on the results screen, and the command chips
   * (`type` = 'next' | 'repeat' | 'summary' | 'restart'), which run that command
   * and then keep listening for the next one.
   */
  const listenCommands = (type = null) => {
    if (!results) return;
    if (type === 'restart') { start(); return; }
    const readList = results.matches.length ? null : () => readNoMatch(runRef.current, results.almost || []);
    reset();
    micBlockedRef.current = false;
    const id = runRef.current;
    const first = typeof type === 'string' ? { type } : null;
    commandLoop(id, results.matches, results.profile, false, first, readList).catch((err) => { if (err !== CANCELLED) console.error(err); });
  };

  const stopSpeaking = () => { runRef.current += 1; voice.cancelSpeech(); voice.stopListening(true); setStatus('idle'); setActiveCard(null); };

  return {
    lang, setLang, screen, status, assistantText, transcript, showTextBox, notices, choices,
    profile, showSummary, results, activeCard, llm, resultsModal, setResultsModal,
    start, goHome, micTap, submitText, choose, replay, stopSpeaking, listenCommands,
    canRecognise: voice.canRecognise,
  };
}
