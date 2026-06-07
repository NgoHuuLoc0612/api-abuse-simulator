import React from 'react';
import * as ToastPrimitive from '@radix-ui/react-toast';
import { X, CheckCircle, AlertTriangle, Info, XCircle } from 'lucide-react';
import { useSimulatorStore } from '../../stores/simulatorStore';

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { toasts, removeToast } = useSimulatorStore();

  const icons = {
    success: <CheckCircle size={14} className="text-accent-green shrink-0" />,
    error: <XCircle size={14} className="text-accent-red shrink-0" />,
    warning: <AlertTriangle size={14} className="text-accent-orange shrink-0" />,
    info: <Info size={14} className="text-accent-cyan shrink-0" />,
  };

  const borders = {
    success: 'border-accent-green/30',
    error: 'border-accent-red/30',
    warning: 'border-accent-orange/30',
    info: 'border-accent-cyan/30',
  };

  return (
    <ToastPrimitive.Provider swipeDirection="right">
      {children}
      {toasts.map((toast) => (
        <ToastPrimitive.Root
          key={toast.id}
          className={`toast-item bg-surface-2 border ${borders[toast.type]} rounded-lg shadow-2xl p-3 flex items-start gap-3 w-80`}
          onOpenChange={(open) => !open && removeToast(toast.id)}
        >
          {icons[toast.type]}
          <div className="flex-1 min-w-0">
            <ToastPrimitive.Title className="font-terminal text-xs font-semibold text-text-primary">
              {toast.title}
            </ToastPrimitive.Title>
            {toast.description && (
              <ToastPrimitive.Description className="font-terminal text-[10px] text-text-secondary mt-0.5 truncate">
                {toast.description}
              </ToastPrimitive.Description>
            )}
          </div>
          <ToastPrimitive.Close
            className="p-0.5 rounded text-text-dim hover:text-text-primary transition-colors shrink-0"
            onClick={() => removeToast(toast.id)}
          >
            <X size={11} />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed bottom-4 right-4 flex flex-col gap-2 z-[200] max-h-screen overflow-hidden outline-none w-80" />
    </ToastPrimitive.Provider>
  );
}
