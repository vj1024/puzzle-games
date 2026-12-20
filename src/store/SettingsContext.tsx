import { createContext, useContext, useCallback, type ReactNode } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useTranslation } from 'react-i18next';

interface Settings {
  language: 'zh' | 'en';
  soundEnabled: boolean;
}

interface SettingsContextType {
  settings: Settings;
  setLanguage: (lang: 'zh' | 'en') => void;
  toggleSound: () => void;
}

const defaultSettings: Settings = { language: 'zh', soundEnabled: true };
const SettingsContext = createContext<SettingsContextType | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useLocalStorage<Settings>('settings', defaultSettings);
  const { i18n } = useTranslation();

  const setLanguage = useCallback((lang: 'zh' | 'en') => {
    setSettings(prev => ({ ...prev, language: lang }));
    i18n.changeLanguage(lang);
  }, [setSettings, i18n]);

  const toggleSound = useCallback(() => {
    setSettings(prev => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, [setSettings]);

  return (
    <SettingsContext.Provider value={{ settings, setLanguage, toggleSound }}>
      {children}
    </SettingsContext.Provider>
  );
}

// 与 Provider 放在一起便于维护；代价仅是改此文件时 HMR 整页刷新
// eslint-disable-next-line react-refresh/only-export-components
export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
