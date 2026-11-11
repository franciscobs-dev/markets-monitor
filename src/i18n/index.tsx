"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Locale } from "@/lib/format";
import { MESSAGES } from "./messages";
import type { MessageKey } from "./pt";

const I18nContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: "pt",
  setLocale: () => {},
});

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState(initialLocale);
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    document.documentElement.lang = next;
  }, []);
  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useLocale = () => useContext(I18nContext);

/** Returns the lookup function for the current language. */
export function useT() {
  const { locale } = useLocale();
  return useCallback((key: MessageKey) => MESSAGES[locale][key], [locale]);
}
