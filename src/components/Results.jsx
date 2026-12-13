import { BellRing, CalendarClock, CheckCircle2, ExternalLink, FileText, MapPin, MessageSquareText, Mic, Repeat, RotateCcw, SkipForward, Square, Volume2 } from 'lucide-react';
import { t } from '../../shared/languages.js';
import { fixLine, reasonLines } from '../../shared/format.js';
import { schemeText } from '../useConversation.js';
import Modal from './Modal.jsx';
import { SCHEME_ICONS, SITUATION_ICONS } from './icons.js';

const COMMAND_CHIPS = [
  { type: 'next', Icon: SkipForward },
  { type: 'repeat', Icon: Repeat },
  { type: 'summary', Icon: MessageSquareText },
  { type: 'restart', Icon: RotateCcw },
];

function SchemeCard({ match, number, profile, lang, active, onReplay, onStop }) {
  const txt = schemeText(match.scheme, lang);
  const Icon = SCHEME_ICONS[match.scheme.icon];
  const reasons = reasonLines(match, profile, lang);
  return (
    <article className={`rounded-3xl border-2 p-5 transition-colors ${active ? 'border-brand bg-brand-light/60' : 'border-slate-200 bg-white'}`}>
      <header className="flex items-start gap-4">
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-white">
          <Icon size={32} aria-hidden />
          {/* Number to say aloud ("two") to hear this card */}
          <span className="absolute -left-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-amber-400 text-lg font-bold text-slate-900">{number}</span>
        </span>
        <div>
          <h3 className="text-2xl font-bold text-brand">{txt.name}</h3>
          <p className="mt-1 text-lg font-semibold text-slate-800">{txt.benefit}</p>
        </div>
      </header>

      <section className="mt-4">
        <h4 className="font-semibold text-slate-700">{t(lang, 'ui.whyQualify')}</h4>
        <ul className="mt-1 flex flex-col gap-1">
          {reasons.map((r) => (
            <li key={r} className="flex items-start gap-2">
              <CheckCircle2 size={24} className="mt-1 shrink-0 text-green-700" aria-hidden /> <span>{r}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4">
        <h4 className="flex items-center gap-2 font-semibold text-slate-700"><FileText size={24} aria-hidden /> {t(lang, 'ui.documents')}</h4>
        <ul className="mt-1 list-disc pl-9">
          {txt.documents.map((d) => <li key={d}>{d}</li>)}
        </ul>
      </section>

      <section className="mt-4">
        <h4 className="flex items-center gap-2 font-semibold text-slate-700"><MapPin size={24} aria-hidden /> {t(lang, 'ui.whereApply')}</h4>
        <p className="mt-1">{txt.where}</p>
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {active ? (
          <button type="button" className="btn-outline" onClick={onStop}><Square size={24} aria-hidden /> {t(lang, 'ui.stopSpeaking')}</button>
        ) : (
          <button type="button" className="btn-outline" onClick={onReplay}><Volume2 size={24} aria-hidden /> {t(lang, 'ui.replay')}</button>
        )}
        <a href={match.scheme.source || 'https://www.myscheme.gov.in'} target="_blank" rel="noreferrer" className="inline-flex min-h-tap items-center gap-2 text-brand underline underline-offset-4">
          <ExternalLink size={22} aria-hidden /> {match.scheme.source ? t(lang, 'ui.officialPage') : t(lang, 'ui.latestDetails')}
        </a>
      </div>
    </article>
  );
}

/** "Speak a command" plus the same commands as buttons. */
function CommandPanel({ c, lang, chips }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl border-2 border-brand/30 bg-brand-light/40 p-4" aria-label={t(lang, 'ui.speakCommand')}>
      {c.canRecognise && (
        <>
          <button type="button" className={c.status === 'listening' ? 'btn-outline animate-pulse' : 'btn-primary'} onClick={c.status === 'listening' ? c.stopSpeaking : () => c.listenCommands()}>
            {c.status === 'listening' ? <Square size={26} aria-hidden /> : <Mic size={26} aria-hidden />}
            {c.status === 'listening' ? t(lang, 'ui.listening') : t(lang, 'ui.speakCommand')}
          </button>
          <p className="text-slate-700">{t(lang, 'ui.commandHint')}</p>
          {c.transcript && <p className="text-xl font-semibold text-slate-900" aria-live="polite">“{c.transcript}”</p>}
        </>
      )}
      {/* The same commands by tap: what you can say, shown as buttons. */}
      <div className="grid grid-cols-2 gap-2">
        {chips.map(({ type, Icon }) => (
          <button key={type} type="button" className="btn-outline px-3" onClick={() => c.listenCommands(type)}>
            <Icon size={24} aria-hidden /> {t(lang, `ui.commandChips.${type}`)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** A scheme the person is one changeable step away from (age soon, or a card to get). */
function AlmostCard({ item, lang, active }) {
  const txt = schemeText(item.scheme, lang);
  const Icon = SCHEME_ICONS[item.scheme.icon];
  const FixIcon = item.fix.type === 'age' ? CalendarClock : FileText;
  return (
    <li className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${active ? 'border-brand bg-brand-light/60' : 'border-amber-400 bg-amber-50'}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Icon size={28} aria-hidden /></span>
        <h3 className="text-xl font-bold text-brand">{txt.name}</h3>
      </div>
      <p className="mt-2 text-slate-700">{txt.short || txt.benefit}</p>
      <p className="mt-2 flex items-start gap-2 font-semibold text-slate-900">
        <FixIcon size={24} className="mt-0.5 shrink-0 text-amber-700" aria-hidden /> <span>{fixLine(item.fix, lang)}</span>
      </p>
    </li>
  );
}

function AlmostSection({ almost, lang, activeCard }) {
  if (!almost?.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold text-brand">{t(lang, 'almost.title')}</h2>
      <p className="text-slate-700">{t(lang, 'almost.body')}</p>
      <ul className="flex flex-col gap-3">
        {almost.map((n) => <AlmostCard key={n.scheme.id} item={n} lang={lang} active={activeCard === `almost:${n.scheme.id}`} />)}
      </ul>
    </section>
  );
}

function PreviewBubble({ children }) {
  return <div className="whitespace-pre-line rounded-2xl rounded-tl-sm bg-green-50 p-4 text-lg text-slate-900 shadow-inner">{children}</div>;
}

export default function Results({ c }) {
  const { lang, results } = c;
  const preview = c.resultsModal; // 'summary' | 'reminder', also opened by voice
  const setPreview = c.setResultsModal;
  const matches = results?.matches || [];
  const names = matches.map((m) => schemeText(m.scheme, lang).name);

  if (!matches.length) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-5 pb-10 pt-6">
        <h1 className="text-3xl font-bold text-brand">{t(lang, 'ui.noMatchTitle')}</h1>
        <AlmostSection almost={results?.almost} lang={lang} activeCard={c.activeCard} />
        <CommandPanel c={c} lang={lang} chips={COMMAND_CHIPS.filter((x) => x.type === 'repeat' || x.type === 'restart')} />
        <p className="text-xl">{t(lang, 'ui.noMatchBody')}</p>
        <ul className="flex flex-col gap-3">
          {Object.keys(t(lang, 'situations')).map((key) => {
            const Icon = SITUATION_ICONS[key];
            return (
              <li key={key} className="rounded-2xl border-2 border-slate-200 p-4">
                <div className="flex items-center gap-3 text-xl font-semibold text-brand"><Icon size={28} aria-hidden /> {t(lang, `situations.${key}`)}</div>
                <p className="mt-1 text-slate-700">“{t(lang, `examples.${key}`)}”</p>
              </li>
            );
          })}
        </ul>
        <p className="text-brand">{t(lang, 'ui.latestDetails')}</p>
      </main>
    );
  }

  const summaryText = [
    t(lang, 'ui.summaryHeader'),
    ...matches.map((m, i) => {
      const txt = schemeText(m.scheme, lang);
      return `${i + 1}. ${txt.name}: ${txt.benefit}\n   ${t(lang, 'ui.documents')}: ${txt.documents.join(', ')}\n   ${t(lang, 'ui.whereApply')}: ${txt.where}`;
    }),
    ...(results.almost?.length
      ? [`${t(lang, 'almost.title')}:\n${results.almost.map((n) => `• ${schemeText(n.scheme, lang).name}: ${fixLine(n.fix, lang)}`).join('\n')}`]
      : []),
    t(lang, 'ui.latestDetails'),
  ].join('\n\n');

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-5 pb-10 pt-6">
      <h1 className="text-3xl font-bold text-brand">
        {matches.length === 1 ? t(lang, 'ui.resultsTitleOne') : t(lang, 'ui.resultsTitle', { n: matches.length })}
      </h1>

      <CommandPanel c={c} lang={lang} chips={COMMAND_CHIPS} />

      {matches.map((m, i) => (
        <SchemeCard
          key={m.scheme.id}
          number={i + 1}
          match={m}
          profile={results.profile}
          lang={lang}
          active={c.activeCard === m.scheme.id}
          onReplay={() => c.replay(m)}
          onStop={c.stopSpeaking}
        />
      ))}

      <AlmostSection almost={results.almost} lang={lang} activeCard={c.activeCard} />

      <section className="rounded-3xl border-2 border-slate-200 p-5">
        <h2 className="mb-3 text-2xl font-bold text-brand">{t(lang, 'ui.nextSteps')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" className="btn-primary" onClick={() => setPreview('summary')}>
            <MessageSquareText size={26} aria-hidden /> {t(lang, 'ui.sendSummary')}
          </button>
          <button type="button" className="btn-primary" onClick={() => setPreview('reminder')}>
            <BellRing size={26} aria-hidden /> {t(lang, 'ui.setReminder')}
          </button>
        </div>
      </section>

      {preview && (
        <Modal
          title={t(lang, preview === 'summary' ? 'ui.summaryPreviewTitle' : 'ui.reminderPreviewTitle')}
          onClose={() => setPreview(null)}
          closeLabel={t(lang, 'ui.close')}
        >
          {preview === 'summary' ? (
            <PreviewBubble>{summaryText}</PreviewBubble>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border-2 border-slate-200 p-4">
              <BellRing size={30} className="shrink-0 text-brand" aria-hidden />
              <p className="text-lg">{t(lang, 'ui.reminderBody', { schemes: names.join(', ') })}</p>
            </div>
          )}
          <p className="mt-4 rounded-xl bg-slate-100 p-3 text-slate-700">{t(lang, 'ui.previewOnly')}</p>
        </Modal>
      )}
    </main>
  );
}
