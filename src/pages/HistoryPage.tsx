import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useRecords, type HistoryEntry } from '../store/RecordsContext';
import { Button } from '../components/Button/Button';
import styles from './HistoryPage.module.css';

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `${min}m ${String(sec).padStart(2, '0')}s`;
  return `${sec}s`;
}

function formatDate(ts: number, lang: string): string {
  return new Date(ts).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

export function HistoryPage() {
  const { t, i18n } = useTranslation();
  const { history } = useRecords();
  const [tab, setTab] = useState<'sliding-puzzle' | 'sudoku'>('sliding-puzzle');

  const filtered = history.filter((e): e is HistoryEntry & { game: typeof tab } => e.game === tab);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('history.title')}</h1>

      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${tab === 'sliding-puzzle' ? styles.tabActive : ''}`}
          onClick={() => setTab('sliding-puzzle')}
        >
          {t('slidingPuzzle.title')}
        </button>
        <button
          className={`${styles.tab} ${tab === 'sudoku' ? styles.tabActive : ''}`}
          onClick={() => setTab('sudoku')}
        >
          {t('sudoku.title')}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>{t('history.empty')}</div>
      ) : (
        <div className={styles.list}>
          {filtered.map((entry, i) => (
            <div key={entry.completedAt + '-' + i} className={styles.row}>
              <span className={styles.rowIndex}>{i + 1}</span>
              <div className={styles.rowInfo}>
                <span className={styles.rowLabel}>
                  {entry.game === 'sliding-puzzle'
                    ? `${entry.size}×${entry.size}`
                    : t(`sudoku.${entry.difficulty}`)}
                </span>
                <span className={styles.rowDate}>
                  {formatDate(entry.completedAt, i18n.language)}
                </span>
              </div>
              <span className={styles.rowTime}>{formatDuration(entry.time)}</span>
              {entry.game === 'sliding-puzzle' && (
                <span className={styles.rowSteps}>{entry.steps} {t('history.steps')}</span>
              )}
            </div>
          ))}
        </div>
      )}

      <Link to="/" className={styles.back}>
        <Button variant="secondary" size="small">{t('common.back')}</Button>
      </Link>
    </div>
  );
}
