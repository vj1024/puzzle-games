import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { coordName, pointToIndex } from './coords';
import { GOMOKU_SIZE, type GomokuPosition } from './engine';
import styles from './Board.module.css';

const N = GOMOKU_SIZE;
const STARS = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];

export function GomokuBoard({ position, onPlay, disabled }: {
  position: GomokuPosition;
  onPlay(index: number): void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { cells, moves } = position;
  const last = moves[moves.length - 1];
  const names = [t('gomoku.black'), t('gomoku.white')];

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const i = pointToIndex(e.clientX - rect.left, e.clientY - rect.top, rect.width);
    if (i !== null && cells[i] === 0) onPlay(i);
  };

  return (
    <div className={styles.wrap}>
      <svg
        className={`${styles.board} ${disabled ? '' : styles.active}`}
        viewBox={`0 0 ${N} ${N}`}
        role="img"
        aria-label={t('gomoku.boardLabel', { moves: moves.length, name: names[moves.length % 2] })}
        onClick={handleClick}
      >
        <defs>
          {/* 光源在左上：焦点偏左上的径向渐变做出球面高光 */}
          <radialGradient id="gomoku-black" cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.3">
            <stop offset="0" className={styles.blackLight} />
            <stop offset="1" className={styles.blackDark} />
          </radialGradient>
          <radialGradient id="gomoku-white" cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.3">
            <stop offset="0" className={styles.whiteLight} />
            <stop offset="1" className={styles.whiteDark} />
          </radialGradient>
        </defs>
        <rect width={N} height={N} className={styles.wood} />
        {Array.from({ length: N }, (_, i) => (
          <g key={i} className={styles.line}>
            <line x1={0.5} y1={i + 0.5} x2={N - 0.5} y2={i + 0.5} />
            <line x1={i + 0.5} y1={0.5} x2={i + 0.5} y2={N - 0.5} />
          </g>
        ))}
        {STARS.map(([r, c]) => <circle key={`${r}-${c}`} cx={c + 0.5} cy={r + 0.5} r={0.1} className={styles.star} />)}
        {cells.map((s, i) => s !== 0 && (
          <circle
            key={i}
            data-stone={s}
            cx={(i % N) + 0.5}
            cy={Math.floor(i / N) + 0.5}
            r={0.44}
            fill={s === 1 ? 'url(#gomoku-black)' : 'url(#gomoku-white)'}
            className={s === 1 ? undefined : styles.white}
          />
        ))}
        {last !== undefined && (
          <circle cx={(last % N) + 0.5} cy={Math.floor(last / N) + 0.5} r={0.12} className={styles.lastMove} />
        )}
      </svg>
      <div className={styles.srOnly} aria-live="polite">
        {last !== undefined && `${names[(moves.length - 1) % 2]} ${coordName(last)}`}
      </div>
    </div>
  );
}
