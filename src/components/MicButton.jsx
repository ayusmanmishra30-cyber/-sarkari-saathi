import { LoaderCircle, Mic, Square, Volume2 } from 'lucide-react';

/** Large round mic button. `size` is "lg" on the home screen, "md" in the conversation. */
export default function MicButton({ status = 'idle', onClick, label, size = 'md', disabled = false }) {
  const dim = size === 'lg' ? 'h-40 w-40' : 'h-24 w-24';
  const iconSize = size === 'lg' ? 72 : 44;
  const Icon = status === 'listening' ? Square : status === 'speaking' ? Volume2 : status === 'thinking' ? LoaderCircle : Mic;
  const colour = status === 'listening' ? 'bg-red-600 hover:bg-red-700' : 'bg-brand hover:bg-brand-dark';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || status === 'thinking'}
      aria-label={label}
      className={`relative ${dim} shrink-0 rounded-full ${colour} text-white shadow-lg transition-colors disabled:opacity-70`}
    >
      {status === 'listening' && <span aria-hidden className="mic-ring absolute inset-0 rounded-full bg-red-500" />}
      <span className="relative flex h-full w-full items-center justify-center">
        <Icon size={iconSize} strokeWidth={2.2} className={status === 'thinking' ? 'animate-spin' : ''} aria-hidden />
      </span>
    </button>
  );
}
