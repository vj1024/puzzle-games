import { useTranslation } from 'react-i18next';
import { Button } from '../Button/Button';
import styles from './PauseOverlay.module.css';

/** 暂停时盖住棋盘，防止暂停期间偷看思考。父元素需 position: relative */
export function PauseOverlay({ onResume }: { onResume: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.overlay}>
      <span className={styles.label}>{t('common.paused')}</span>
      <Button onClick={onResume}>{t('common.resume')}</Button>
    </div>
  );
}
