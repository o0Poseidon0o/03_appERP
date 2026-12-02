import { vi, type TranslationKey, type TranslationDict } from './vi';
import { en } from './en';
import { ja } from './ja';

export type AppLanguage = 'vi' | 'en' | 'ja';
export type { TranslationKey, TranslationDict };

export const dictionaries: Record<AppLanguage, TranslationDict> = {
  vi,
  en,
  ja,
};

export const LANGUAGE_OPTIONS: Array<{
  code: AppLanguage;
  shortLabel: string;
  label: string;
  flag: string;
  dateLocale: string;
}> = [
  { code: 'vi', shortLabel: 'VI', label: 'Tiếng Việt', flag: '🇻🇳', dateLocale: 'vi-VN' },
  { code: 'en', shortLabel: 'EN', label: 'English', flag: '🇬🇧', dateLocale: 'en-US' },
  { code: 'ja', shortLabel: '日本語', label: '日本語', flag: '🇯🇵', dateLocale: 'ja-JP' },
];
