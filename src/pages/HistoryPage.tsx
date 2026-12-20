import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useRecords, type BoardGameHistoryEntry, type HistoryEntry } from '../store/RecordsContext';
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

const TABS = [
  { game: 'sliding-puzzle', titleKey: 'slidingPuzzle.title' },
  { game: 'sudoku', titleKey: 'sudoku.title' },
  { game: 'gomoku', titleKey: 'gomoku.title' },
  { game: 'go', titleKey: 'go.title' },
  { game: 'chess', titleKey: 'chess.title' },
  { game: 'xiangqi', titleKey: 'xiangqi.title' },
] as const;
type Tab = typeof TABS[number]['game'];
/** 各棋类先手、后手的文案键（国际象棋白方先走） */
const SIDES: Record<BoardGameHistoryEntry['game'], [string, string]> = {
  gomoku: ['black', 'white'],
  go: ['black', 'white'],
  chess: ['white', 'black'],
  xiangqi: ['red', 'black'],
};

export function HistoryPage() {
  const { t, i18n } = useTranslation();
  const { history } = useRecords();
  const [tab, setTab] = useState<Tab>('sliding-puzzle');

  const filtered = history.filter((e): e is HistoryEntry & { game: Tab } => e.game === tab);

  /** 棋类：模式（人机带难度）· 结果 */
  const boardLabel = (e: BoardGameHistoryEntry) => {
    const names = SIDES[e.game].map(s => t(`${e.game}.${s}`));
    const result = e.winner === null
      ? t('boardGame.draw')
      : e.mode === 'pve'
        ? t(e.winner === e.humanPlayer ? 'boardGame.youWin' : 'boardGame.youLose')
        : t('boardGame.wins', { name: names[e.winner] });
    const mode = e.mode === 'pve' ? `${t('boardGame.pve')} · ${t(`boardGame.level${e.level}`)}` : t('boardGame.pvp');
    return `${mode} · ${result}`;
  };

  const label = (e: HistoryEntry) =>
    e.game === 'sliding-puzzle' ? `${e.size}×${e.size}`
      : e.game === 'sudoku' ? t(`sudoku.${e.difficulty}`)
        : boardLabel(e);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('history.title')}</h1>

      <div className={styles.tabs}>
        {TABS.map(({ game, titleKey }) => (
          <button
            key={game}
            className={`${styles.tab} ${tab === game ? styles.tabActive : ''}`}
            onClick={() => setTab(game)}
          >
            {t(titleKey)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>{t('history.empty')}</div>
      ) : (
        <div className={styles.list}>
          {filtered.map((entry, i) => (
            <div key={entry.completedAt + '-' + i} className={styles.row} data-testid="history-row">
              <span className={styles.rowIndex}>{i + 1}</span>
              <div className={styles.rowInfo}>
                <span className={styles.rowLabel}>{label(entry)}</span>
                <span className={styles.rowDate}>
                  {formatDate(entry.completedAt, i18n.language)}
                </span>
              </div>
              <span className={styles.rowTime}>{formatDuration(entry.time)}</span>
              {entry.game === 'sliding-puzzle' && (
                <span className={styles.rowSteps}>{entry.steps} {t('history.steps')}</span>
              )}
              {'moves' in entry && (
                <span className={styles.rowSteps}>{entry.moves} {t('history.steps')}</span>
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
