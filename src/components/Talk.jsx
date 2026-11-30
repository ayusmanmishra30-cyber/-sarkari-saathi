import { useState } from 'react';
import { Check, CircleHelp, Info, Keyboard, SendHorizontal, X } from 'lucide-react';
import { t } from '../../shared/languages.js';
import { profileRows } from '../../shared/format.js';
import MicButton from './MicButton.jsx';
import { FIELD_ICONS } from './icons.js';

function StatusLine({ status, lang }) {
  const key = { listening: 'ui.listening', speaking: 'ui.speaking', thinking: 'ui.thinking' }[status] || 'ui.waiting';
  return <p className="text-center text-xl font-semibold text-brand" aria-live="polite">{t(lang, key)}</p>;
}

function Choices({ choices, lang, onChoose }) {
  if (!choices || choices.type === 'none') {
    return choices?.dontKnow ? (
      <button type="button" className="btn-outline w-full" onClick={() => onChoose('__dontknow')}>
        <CircleHelp size={26} aria-hidden /> {t(lang, 'ui.dontKnow')}
      </button>
    ) : null;
  }
  return (
    <div className="flex w-full flex-col gap-3">
      {choices.type === 'yesno' && (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-primary min-h-[64px] text-xl" onClick={() => onChoose(true)}>
            <Check size={28} aria-hidden /> {t(lang, 'ui.yes')}
          </button>
          <button type="button" className="btn-outline min-h-[64px] text-xl" onClick={() => onChoose(false)}>
            <X size={28} aria-hidden /> {t(lang, 'ui.no')}
          </button>
        </div>
      )}
      {choices.type === 'options' && (
        <div className="grid grid-cols-2 gap-3">
          {choices.options.map((value) => (
            <button key={value} type="button" className="btn-outline text-lg" onClick={() => onChoose(value)}>
              {t(lang, `values.${choices.field}.${value}`)}
            </button>
          ))}
        </div>
      )}
      {choices.dontKnow && (
        <button type="button" className="btn-ghost w-full" onClick={() => onChoose('__dontknow')}>
          <CircleHelp size={26} aria-hidden /> {t(lang, 'ui.dontKnow')}
        </button>
      )}
    </div>
  );
}

function TextInput({ lang, onSubmit }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="flex w-full gap-2"
      onSubmit={(e) => { e.preventDefault(); onSubmit(value); setValue(''); }}
    >
      <label className="sr-only" htmlFor="answer">{t(lang, 'ui.typeHere')}</label>
      <div className="relative flex-1">
        <Keyboard size={24} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden />
        <input
          id="answer"
          lang={lang}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t(lang, 'ui.typeHere')}
          autoComplete="off"
          className="min-h-tap w-full rounded-2xl border-2 border-slate-300 py-3 pl-11 pr-3 text-lg focus:border-brand focus:outline-none"
        />
      </div>
      <button type="submit" className="btn-primary px-4" aria-label={t(lang, 'ui.send')}>
        <SendHorizontal size={26} aria-hidden />
        <span className="hidden sm:inline">{t(lang, 'ui.send')}</span>
      </button>
    </form>
  );
}

export default function Talk({ c }) {
  const { lang } = c;
  const rows = profileRows(c.profile, lang);
  const micLabel = c.status === 'listening' ? t(lang, 'ui.tapToStop') : t(lang, 'ui.tapToSpeak');
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-5 pb-10 pt-5">
      {c.notices.map((key) => (
        <div key={key} role="status" className="flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900">
          <Info size={26} className="mt-0.5 shrink-0" aria-hidden />
          <p>{t(lang, `ui.${key}`)}</p>
        </div>
      ))}

      {c.assistantText && (
        <div className="rounded-3xl bg-brand-light p-5 text-xl font-medium text-brand-dark" aria-live="polite" lang={lang}>
          {c.assistantText}
        </div>
      )}

      {c.showSummary && rows.length > 0 && (
        <section className="rounded-3xl border-2 border-slate-200 p-4" aria-label={t(lang, 'ui.weUnderstood')}>
          <h2 className="mb-2 text-lg font-semibold text-slate-700">{t(lang, 'ui.weUnderstood')}</h2>
          <ul className="flex flex-col gap-2">
            {rows.map((r) => {
              const Icon = FIELD_ICONS[r.field];
              return (
                <li key={r.field} className="flex items-center gap-3">
                  <Icon size={26} className="shrink-0 text-brand" aria-hidden />
                  <span className="text-slate-700">{r.label}:</span>
                  <span className="font-semibold">{r.value}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center">
        {c.transcript ? (
          <>
            <span className="text-lg text-slate-600">{t(lang, 'ui.youSaid')}</span>
            <p className="text-3xl font-semibold leading-snug text-slate-900" aria-live="polite">{c.transcript}</p>
          </>
        ) : null}
      </div>

      <div className="flex flex-col items-center gap-3">
        {c.canRecognise && <MicButton status={c.status} onClick={c.micTap} label={micLabel} />}
        <StatusLine status={c.status} lang={lang} />
      </div>

      <Choices choices={c.choices} lang={lang} onChoose={c.choose} />

      {c.showTextBox && <TextInput lang={lang} onSubmit={c.submitText} />}
    </main>
  );
}
