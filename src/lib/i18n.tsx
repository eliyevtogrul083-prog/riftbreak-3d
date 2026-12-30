"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "az" | "en";

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (az: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("az");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("playforge_lang");
      if (saved === "az" || saved === "en") {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem("playforge_lang", next);
      document.documentElement.lang = next;
    } catch {
      // ignore storage errors
    }
  };

  const toggleLang = () => setLang(lang === "az" ? "en" : "az");

  const t = (az: string, en: string) => (lang === "az" ? az : en);

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return ctx;
}
