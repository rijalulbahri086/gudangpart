'use client';

import { useState, useEffect } from 'react';
import { subscribeToasts, type ToastItem } from '@/app/lib/toast';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function ToastViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    return subscribeToasts((item) => {
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const styles =
          toast.variant === 'success'
            ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-500/40 text-slate-800 dark:text-slate-100'
            : toast.variant === 'error'
              ? 'bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-500/40 text-slate-800 dark:text-slate-100'
              : 'bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-500/40 text-slate-800 dark:text-slate-100';

        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'error'
              ? AlertCircle
              : Info;

        const iconColor =
          toast.variant === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : toast.variant === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-blue-600 dark:text-blue-400';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-2xl border shadow-xl shadow-slate-900/10 dark:shadow-black/40 backdrop-blur-md transition-all ${styles}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <p className="text-xs font-medium leading-relaxed whitespace-pre-line flex-1">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
