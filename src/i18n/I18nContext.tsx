import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  type Lang,
  type MessageKey,
  messagesEn,
  messagesHi,
} from "./messages";

const STORAGE_KEY = "milk-collector-lang";

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey) => string;
  tp: (key: MessageKey, vars: Record<string, string>) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

function pickMessages(lang: Lang): Record<MessageKey, string> {
  return lang === "hi" ? messagesHi : messagesEn;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s === "hi" || s === "en") return s;
    } catch {
      /* ignore */
    }
    return "en";
  });

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
  }, [lang]);

  const t = useCallback(
    (key: MessageKey) => pickMessages(lang)[key],
    [lang]
  );

  const tp = useCallback(
    (key: MessageKey, vars: Record<string, string>) => {
      let s = pickMessages(lang)[key];
      for (const [k, v] of Object.entries(vars)) {
        s = s.replaceAll(`{${k}}`, v);
      }
      return s;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t, tp }), [lang, setLang, t, tp]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
