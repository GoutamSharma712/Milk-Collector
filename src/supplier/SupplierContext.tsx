import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  loadSupplierSettings,
  operatorOptions,
  patchSupplierSettings,
  type SupplierSettings,
} from "../lib/supplierSettings";

type SupplierCtx = {
  settings: SupplierSettings;
  updateSettings: (partial: Partial<SupplierSettings>) => void;
  setLastOperator: (name: string) => void;
  activeOperator: string;
  refresh: () => void;
  /** Shown in shell / headers when dairy name is set. */
  brandLabel: (fallback: string) => string;
};

const SupplierContext = createContext<SupplierCtx | null>(null);

export function SupplierProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SupplierSettings>(() => loadSupplierSettings());

  const refresh = useCallback(() => setSettings(loadSupplierSettings()), []);

  const updateSettings = useCallback((partial: Partial<SupplierSettings>) => {
    setSettings(patchSupplierSettings(partial));
  }, []);

  const setLastOperator = useCallback((name: string) => {
    setSettings(patchSupplierSettings({ lastOperator: name }));
  }, []);

  const activeOperator = useMemo(() => {
    const opts = operatorOptions(settings);
    const last = settings.lastOperator.trim();
    if (last && opts.includes(last)) return last;
    return opts[0];
  }, [settings]);

  const brandLabel = useCallback(
    (fallback: string) => {
      const d = settings.dairyName.trim();
      return d || fallback;
    },
    [settings.dairyName]
  );

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      setLastOperator,
      activeOperator,
      refresh,
      brandLabel,
    }),
    [settings, updateSettings, setLastOperator, activeOperator, refresh, brandLabel]
  );

  return <SupplierContext.Provider value={value}>{children}</SupplierContext.Provider>;
}

export function useSupplier(): SupplierCtx {
  const ctx = useContext(SupplierContext);
  if (!ctx) throw new Error("useSupplier must be used inside SupplierProvider");
  return ctx;
}
