// Thin wrapper around the browser Web Speech API (speech-to-text and text-to-speech).

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;

export const canRecognise = Boolean(SR);
export const canSpeak = Boolean(synth);

let voices = [];
function loadVoices() { voices = synth ? synth.getVoices() : []; }
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
}

/** Wait (briefly) until the browser has reported its voices. */
export function voicesReady(timeoutMs = 1500) {
  if (!synth || voices.length) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { loadVoices(); resolve(); };
    synth.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

const tag = (v) => v.lang.toLowerCase().replace('_', '-');
function voiceFor(bcp47) {
  const want = bcp47.toLowerCase();
  const base = want.split('-')[0];
  return voices.find((v) => tag(v) === want)
    || voices.find((v) => tag(v).startsWith(`${base}-`) || tag(v) === base)
    || null;
}

/** Does the device have a voice for this language (e.g. "or-IN")? */
export function hasVoice(bcp47) { return Boolean(voiceFor(bcp47)); }

// Chrome cuts long utterances off, so speak sentence by sentence.
function chunks(text) {
  return text.split(/(?<=[.!?।])\s+/u).map((s) => s.trim()).filter(Boolean);
}

let speakToken = 0;

/** Speak text; resolves when finished or cancelled. */
export function speak(text, bcp47) {
  if (!synth || !text) return Promise.resolve();
  const my = ++speakToken;
  synth.cancel();
  const voice = voiceFor(bcp47);
  const parts = chunks(text);
  return parts.reduce((prev, part) => prev.then(() => new Promise((resolve) => {
    if (my !== speakToken) return resolve();
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice?.lang || bcp47;
    if (voice) u.voice = voice;
    u.rate = 0.95;
    let done = false;
    let poll;
    const finish = () => { if (done) return; done = true; clearTimeout(guard); clearInterval(poll); resolve(); };
    // Safety net: some browsers never fire `end`. After the estimated time, keep
    // waiting while the browser still reports it is speaking (hard cap 30 s), so the
    // mic never opens while the app's own voice is still playing.
    const startedAt = Date.now();
    const guard = setTimeout(() => {
      poll = setInterval(() => {
        if (my !== speakToken || !synth.speaking || Date.now() - startedAt > 30000) finish();
      }, 200);
    }, 1500 + part.length * 80);
    u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  })), Promise.resolve()).then(() => afterSpeech(my));
}

/** Short pause after speaking so the tail of the app's voice is not picked up by the mic. */
function afterSpeech(my) {
  if (my !== speakToken) return undefined;
  return new Promise((resolve) => setTimeout(resolve, 300));
}

export function cancelSpeech() {
  speakToken++;
  synth?.cancel();
}

let active = null;

/**
 * Listen once. Resolves with:
 *   { status: 'ok', text } | { status: 'silence' } | { status: 'lang-unsupported' }
 *   | { status: 'denied' } | { status: 'unsupported' } | { status: 'error', error } | { status: 'cancelled' }
 */
export function listen({ lang, silenceMs = 6000, maxMs = 20000, onInterim } = {}) {
  if (!SR) return Promise.resolve({ status: 'unsupported' });
  stopListening(true);
  return new Promise((resolve) => {
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    const startedAt = Date.now();
    let finalText = '';
    let interimText = '';
    let heard = false;
    let settled = false;
    let aborted = false;

    const settle = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(silenceTimer);
      clearTimeout(maxTimer);
      if (active?.rec === rec) active = null;
      resolve(result);
    };
    const silenceTimer = setTimeout(() => { if (!heard) { aborted = true; try { rec.abort(); } catch { /* ignore */ } settle({ status: 'silence' }); } }, silenceMs);
    const maxTimer = setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, maxMs);

    rec.onspeechstart = () => { heard = true; };
    rec.onresult = (e) => {
      heard = true;
      interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interimText += r[0].transcript;
      }
      onInterim?.((finalText + ' ' + interimText).trim());
    };
    rec.onerror = (e) => {
      const quick = Date.now() - startedAt < 1500;
      switch (e.error) {
        case 'no-speech': return settle({ status: 'silence' });
        case 'aborted': return settle({ status: aborted ? 'silence' : 'cancelled' });
        case 'not-allowed':
        case 'service-not-allowed': return settle({ status: 'denied' });
        case 'language-not-supported': return settle({ status: 'lang-unsupported' });
        default:
          // An instant network/grammar failure on a less common language usually
          // means the recogniser does not support it.
          if (quick && !lang.startsWith('en') && !lang.startsWith('hi')) return settle({ status: 'lang-unsupported' });
          return settle({ status: 'error', error: e.error });
      }
    };
    rec.onend = () => {
      const text = (finalText || interimText).trim();
      settle(text ? { status: 'ok', text } : { status: 'silence' });
    };

    active = { rec, cancel: () => { try { rec.abort(); } catch { /* ignore */ } settle({ status: 'cancelled' }); } };
    try {
      rec.start();
    } catch (err) {
      settle({ status: 'error', error: String(err) });
    }
  });
}

/** Stop listening. `discard` drops what was heard; otherwise the result so far is kept. */
export function stopListening(discard = false) {
  if (!active) return;
  if (discard) active.cancel();
  else { try { active.rec.stop(); } catch { /* ignore */ } }
}

export function isListening() { return Boolean(active); }
