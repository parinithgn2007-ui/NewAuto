import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    wrapper: 'bg-white border-emerald-200 shadow-lg',
    accent: 'bg-emerald-500',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  warning: {
    wrapper: 'bg-white border-amber-200 shadow-lg',
    accent: 'bg-autoamber-500',
    icon: AlertTriangle,
    iconColor: 'text-autoamber-600',
  },
  info: {
    wrapper: 'bg-white border-navy-200 shadow-lg',
    accent: 'bg-navy-800',
    icon: Info,
    iconColor: 'text-navy-800',
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div
      className="no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex flex-col gap-2.5 max-w-sm sm:w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border px-4 py-3 ${style.wrapper}`}
          >
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.accent}`} />
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${style.iconColor}`} />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-sm font-semibold text-navy-800 leading-tight">
                  {toast.title}
                </p>
              )}
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
