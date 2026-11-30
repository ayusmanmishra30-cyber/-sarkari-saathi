import { useEffect } from 'react';
import { House, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { LANGUAGES, t } from '../shared/languages.js';
import { useConversation } from './useConversation.js';
import Home from './components/Home.jsx';
import Talk from './components/Talk.jsx';
import Results from './components/Results.jsx';

export default function App() {
  const c = useConversation();
  const { lang } = c;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t(lang, 'ui.appName');
  }, [lang]);

  useEffect(() => { window.scrollTo(0, 0); }, [c.screen]);

  return (
    <div className="min-h-screen bg-white" lang={lang}>
      <div role="note" className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-amber-100 px-4 py-3 text-center font-semibold text-amber-950 shadow-sm">
        <ShieldCheck size={26} className="shrink-0" aria-hidden />
        <span>{t(lang, 'ui.banner')}</span>
      </div>

      {c.screen !== 'home' && (
        <header className="mx-auto flex w-full max-w-lg items-center justify-between gap-3 px-5 pt-4">
          <button type="button" className="btn-outline px-4" onClick={c.goHome} aria-label={t(lang, 'ui.appName')}>
            <House size={26} aria-hidden />
            <span className="whitespace-nowrap font-bold">{t(lang, 'ui.appName')}</span>
          </button>
          <button type="button" className="btn-ghost px-3" onClick={c.start}>
            <RotateCcw size={24} aria-hidden /> {t(lang, 'ui.startOver')}
          </button>
        </header>
      )}

      {c.screen === 'home' && <Home lang={lang} setLang={c.setLang} onStart={c.start} />}
      {c.screen === 'talk' && <Talk c={c} />}
      {c.screen === 'results' && <Results c={c} />}

      <footer className="mx-auto flex max-w-lg items-center justify-center gap-2 px-5 pb-6 text-slate-600">
        <Sparkles size={22} aria-hidden />
        <span>{LANGUAGES[lang].nativeName} · {t(lang, c.llm ? 'ui.aiOn' : 'ui.aiOff')}</span>
      </footer>
    </div>
  );
}
