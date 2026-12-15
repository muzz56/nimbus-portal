import type { ToastTone } from '@nimbus/contracts';
import { useEffect, useState } from 'react';
import { useShell } from '../ShellContext';

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

/** Any remote can raise a toast with bus.emit('toast', …); the shell owns how it looks and is announced. */
export function Toasts() {
  const { bus } = useShell();
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    let id = 0;
    return bus.on('toast', ({ message, tone = 'info' }) => {
      const toast = { id: ++id, message, tone };
      setToasts((list) => [...list.slice(-2), toast]);
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), 4500);
    });
  }, [bus]);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <p key={t.id} className={`toast toast--${t.tone}`}>
          {t.message}
        </p>
      ))}
    </div>
  );
}
