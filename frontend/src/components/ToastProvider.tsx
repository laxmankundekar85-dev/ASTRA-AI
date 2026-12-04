import { createContext, ReactNode, useCallback, useContext, useState } from "react";
import { CheckCircle2, Info, AlertTriangle } from "lucide-react";

interface ToastItem {
  id: number;
  message: string;
  type: "success" | "info" | "warning";
}

interface ToastContextValue {
  showToast: (message: string, type?: "success" | "info" | "warning") => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: "success" | "info" | "warning" = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold transition-all ${
              t.type === "warning"
                ? "bg-[#E5AD43] text-[#172B43] border-[#c9932e]"
                : t.type === "info"
                ? "bg-[#10243A] text-white border-[#27496D]"
                : "bg-[#269B70] text-white border-[#1D7D59]"
            }`}
          >
            {t.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : t.type === "info" ? (
              <Info className="w-4 h-4 shrink-0 text-[#20A69A]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
