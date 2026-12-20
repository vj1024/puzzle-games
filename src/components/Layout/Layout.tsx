import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../store/SettingsContext';
import styles from './Layout.module.css';

export function Layout() {
  const { t } = useTranslation();
  const { settings, setLanguage } = useSettings();

  return (
    <>
      <header className={styles.header}>
        <Link to="/" className={styles.logo}>{t('app.title')}</Link>
        <div className={styles.controls}>
          <Link to="/history" className={styles.navLink}>{t('history.title')}</Link>
          <button
            className={styles.langBtn}
            onClick={() => setLanguage(settings.language === 'zh' ? 'en' : 'zh')}
          >
            {settings.language === 'zh' ? 'EN' : '中'}
          </button>
        </div>
      </header>
      <main className={styles.content}>
        <Outlet />
      </main>
    </>
  );
}
