import { useState } from 'react';
import { CircleHelp, Check, ChevronDown } from 'lucide-react';
import { LANGUAGES, LANGUAGE_ORDER, t } from '../../shared/languages.js';
import MicButton from './MicButton.jsx';
import Modal from './Modal.jsx';
import { SITUATION_ICONS } from './icons.js';

export default function Home({ lang, setLang, onStart }) {
  const [showExamples, setShowExamples] = useState(false);
  const tx = (k) => t(lang, k);
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col items-center gap-8 px-5 pb-10 pt-6">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-brand">{tx('ui.appName')}</h1>
        <p className="mt-2 text-xl text-slate-700">{tx('ui.tagline')}</p>
      </div>

      <section className="w-full" aria-labelledby="lang-heading">
        <h2 id="lang-heading" className="mb-3 text-center text-lg font-semibold text-slate-700">{tx('ui.chooseLanguage')}</h2>
        <div role="radiogroup" className="grid grid-cols-3 gap-3">
          {LANGUAGE_ORDER.map((code) => {
            const selected = code === lang;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={selected}
                lang={code}
                onClick={() => setLang(code)}
                className={`btn min-h-[64px] px-2 text-xl ${selected ? 'bg-brand text-white' : 'border-2 border-brand bg-white text-brand hover:bg-brand-light'}`}
              >
                {selected && <Check size={24} aria-hidden />}
                {LANGUAGES[code].nativeName}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col items-center gap-4">
        <MicButton size="lg" onClick={onStart} label={tx('ui.tapToSpeak')} />
        <p className="text-2xl font-semibold text-brand">{tx('ui.tapToSpeak')}</p>
      </div>

      <button type="button" className="btn-ghost text-lg" onClick={() => setShowExamples(true)}>
        <CircleHelp size={26} aria-hidden />
        {tx('ui.whatCanIAsk')}
      </button>

      {showExamples && (
        <Modal title={tx('ui.examplesTitle')} onClose={() => setShowExamples(false)} closeLabel={tx('ui.close')}>
          {/* One row per situation; tap to see an example sentence, so the list stays short on a phone. */}
          <ul className="flex flex-col gap-2">
            {Object.keys(LANGUAGES[lang].examples).map((key) => {
              const Icon = SITUATION_ICONS[key];
              return (
                <li key={key}>
                  <details className="group rounded-2xl border border-slate-200 open:border-brand open:bg-brand-light/40">
                    <summary className="flex min-h-tap cursor-pointer list-none items-center gap-3 px-4 font-semibold text-brand [&::-webkit-details-marker]:hidden">
                      <Icon size={26} className="shrink-0" aria-hidden />
                      <span className="flex-1">{t(lang, `situations.${key}`)}</span>
                      <ChevronDown size={24} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className="px-4 pb-4 text-slate-800">“{t(lang, `examples.${key}`)}”</p>
                  </details>
                </li>
              );
            })}
          </ul>
        </Modal>
      )}
    </main>
  );
}
