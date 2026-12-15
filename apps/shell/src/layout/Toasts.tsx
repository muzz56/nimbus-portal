import type { ToastTone } from '@nimbus/contracts';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useShell } from '../ShellContext';

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true } as const;
const TONE_ICON: Record<ToastTone, React.ReactNode> = {
  success: <CircleCheck {...ICON} />,
  error: <CircleAlert {...ICON} />,
  info: <Info {...ICON} />,
};

/** Any remote can raise a toast with bus.emit('toast', …); the shell owns how it looks and is announced. */
export function Toasts() {
  const { bus } = useShell();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = (id: number) => setToasts((list) => list.filter((t) => t.id !== id));
  useEffect(() => {
    let id = 0;
    return bus.on('toast', ({ message, tone = 'info' }) => {
      const toast = { id: ++id, message, tone };
      setToasts((list) => [...list.slice(-2), toast]);
      setTimeout(() => dismiss(toast.id), 5000);
    });
  }, [bus]);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone}`}>
          {TONE_ICON[t.tone]}
          <p className="toast__text">
            {t.message}
          </p>
          <button type="button" className="toast__close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            <X size={16} strokeWidth={2} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
