export const languages = {
  'en-IN': 'English',
  'hi-IN': 'हिन्दी',
  'kn-IN': 'ಕನ್ನಡ',
  'te-IN': 'తెలుగు',
  'mr-IN': 'मराठी',
  'ta-IN': 'தமிழ்',
  'ml-IN': 'മലയാളം',
  'pa-IN': 'ਪੰਜਾਬੀ',
  'bn-IN': 'বাংলা',
  'gu-IN': 'ગુજરાતી',
  'od-IN': 'ଓଡ଼ିଆ',
} as const;

export type Language = keyof typeof languages;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

export const indicText = /[\u0900-\u0a7f\u0a80-\u0d7f]/;

export function deviceLocale(language: Language) {
  return language === 'od-IN' ? 'or-IN' : language;
}
