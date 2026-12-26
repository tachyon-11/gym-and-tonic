import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isLanguage, type Language } from './languages';
import { translate } from './translations';

const key = 'gym-tonic.language.v1';
const LanguageContext = createContext<{
  language: Language;
  select: (next: Language) => Promise<void>;
} | null>(null);

export function LanguageProvider({ children, temporary }: { children: ReactNode; temporary?: Language }) {
  const [language, setLanguage] = useState<Language>(temporary ?? 'en-IN');
  const [ready, setReady] = useState(!!temporary);
  useEffect(() => {
    if (temporary) return;
    let active = true;
    void AsyncStorage.getItem(key).then((value) => {
      if (active && isLanguage(value)) setLanguage(value);
    }).catch((error) => {
      console.warn('Could not read language preference.', error);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [temporary]);
  async function select(next: Language) {
    if (!temporary) await AsyncStorage.setItem(key, next);
    setLanguage(next);
  }
  return (
    <LanguageContext.Provider value={{ language, select }}>
      {ready && children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('Missing language provider');
  return { ...value, t: (text: string) => translate(value.language, text) };
}
