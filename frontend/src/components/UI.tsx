import React, { createContext, useContext, useState, useCallback } from 'react';
import { Loader2, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { WasteColorCode } from '../types';

export const CARD_CLASS =
  'bg-[#1A0B14] rounded-2xl border border-white/10 p-8 hover:border-[#E50914] transition-all duration-300';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`${CARD_CLASS} ${className}`}>{children}</div>
);

export const PageSection: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <section className={`max-w-6xl mx-auto px-6 py-20 ${className}`}>{children}</section>
);

export const PrimaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }
> = ({ children, loading, className = '', disabled, ...props }) => (
  <button
    disabled={disabled || loading}
    className={`w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#6A0D25] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer ${className}`}
    {...props}
  >
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
    {children}
  </button>
);

export const SecondaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <button
    className={`w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0F0F0F] hover:border-[#E50914] px-4 py-2.5 text-sm font-medium text-white transition-colors cursor-pointer ${className}`}
    {...props}
  >
    {children}
  </button>
);

export const WasteColorBadge: React.FC<{ color: WasteColorCode }> = ({ color }) => {
  const styles: Record<WasteColorCode, string> = {
    YELLOW: 'bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/40',
    RED: 'bg-[#E50914]/15 text-[#E50914] border-[#E50914]/40',
    WHITE: 'bg-[#F4F4F5]/15 text-[#F4F4F5] border-[#F4F4F5]/40',
    BLUE: 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/40'
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[color]}`}
    >
      {color}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  let colorClass = 'bg-white/10 text-[#A1A1AA] border-white/15';
  if (['VERIFIED', 'DISPOSED', 'TREATMENT_COMPLETED', 'COMPLETED', 'AVAILABLE', 'RESOLVED'].includes(status)) {
    colorClass = 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40';
  } else if (['CRITICAL', 'HIGH', 'CANCELLED', 'MAINTENANCE', 'UNAVAILABLE', 'OPEN'].includes(status)) {
    colorClass = 'bg-[#E50914]/15 text-[#E50914] border-[#E50914]/40';
  } else if (['PENDING', 'APPROVED', 'ASSIGNED', 'MEDIUM', 'IN_PROGRESS', 'PLANNED'].includes(status)) {
    colorClass = 'bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/40';
  } else if (['COLLECTOR_EN_ROUTE', 'IN_TRANSIT', 'COLLECTED', 'RECEIVED_AT_FACILITY', 'ON_ROUTE', 'ON_DUTY'].includes(status)) {
    colorClass = 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/40';
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${colorClass}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading records...' }) => (
  <div className="flex flex-col items-center justify-center py-16 text-[#A1A1AA]">
    <Loader2 className="h-8 w-8 animate-spin text-[#E50914] mb-3" />
    <p className="text-sm">{label}</p>
  </div>
);

export const EmptyState: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0F0F0F] p-12 text-center">
    <AlertCircle className="h-8 w-8 text-[#A1A1AA] mb-3" />
    <h3 className="text-base font-bold text-white">{title}</h3>
    <p className="mt-1 text-sm text-[#A1A1AA] max-w-md">{subtitle}</p>
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#1A0B14] rounded-2xl border border-white/15 p-8">
        <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
          <h3 className="text-lg font-bold text-white">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

// Toast System
interface ToastItem {
  id: number;
  type: 'success' | 'error';
  message: string;
}

const ToastContext = createContext<{
  showToast: (message: string, type?: 'success' | 'error') => void;
}>({ showToast: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
              t.type === 'success'
                ? 'bg-[#1A0B14] border-[#10B981]/50 text-white'
                : 'bg-[#1A0B14] border-[#E50914] text-white'
            }`}
          >
            {t.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-[#E50914] shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
