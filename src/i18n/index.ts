import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import zh from "./locales/zh.json";

export const resources = {
  en: { translation: en },
  ja: { translation: ja },
  zh: { translation: zh },
} as const;

export type Language = "en" | "ja" | "zh";

export function isLanguage(value: string): value is Language {
  return value === "en" || value === "ja" || value === "zh";
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
    },
  });

export default i18n;
