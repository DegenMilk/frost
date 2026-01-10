"use client";

import { useState, useEffect, createContext, useContext, useCallback, ReactNode } from "react";

type ToastType = "success" | "error" | "info";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  action?: ToastAction;
}

interface ToastContextValue {
  addToast: (toast: Omit<Toast, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((toast: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2, 11);
    setToasts((prev) => [...prev, { ...toast, id }]);

    // Auto dismiss after 8 seconds
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 8000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`
              rounded-lg border p-4 shadow-lg backdrop-blur-sm
              ${toast.type === "success" ? "border-green-500/30 bg-green-500/10" : ""}
              ${toast.type === "error" ? "border-red-500/30 bg-red-500/10" : ""}
              ${toast.type === "info" ? "border-cyan-500/30 bg-cyan-500/10" : ""}
              bg-black/90
            `}
          >
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <p className={`text-sm font-medium ${
                  toast.type === "success" ? "text-green-400" :
                  toast.type === "error" ? "text-red-400" : "text-cyan-400"
                }`}>
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-sm text-cyan-100/70 mt-1">{toast.description}</p>
                )}
                {toast.action && (
                  <button
                    onClick={toast.action.onClick}
                    className="text-sm text-cyan-400 hover:underline mt-2 font-medium"
                  >
                    {toast.action.label} →
                  </button>
                )}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="text-cyan-100/50 hover:text-cyan-100"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
