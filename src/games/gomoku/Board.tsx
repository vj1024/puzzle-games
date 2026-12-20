import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GridBoard, type PointMark } from '../board-common/GridBoard';
import { coordName } from './coords';
import { forbiddenPoints, GOMOKU_SIZE, winningLine, type GomokuPosition } from './engine';
import type { ForbiddenKind } from './renju';
import styles from './Board.module.css';

export function GomokuBoard({ position, onPlay, disabled }: {
  position: GomokuPosition;
  onPlay(index: number): void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { cells, moves } = position;
  const last = moves[moves.length - 1];
  const names = [t('gomoku.black'), t('gomoku.white')];
  const line = useMemo(() => winningLine(position), [position]);
  // 连珠：轮到人执黑时标出禁手点；点到禁手点不落子，只提示（防止误触直接判负）
  const forbidden = useMemo(() => (disabled ? new Map<number, ForbiddenKind>() : forbiddenPoints(position)), [position, disabled]);
  const marks = useMemo(() => new Map<number, PointMark>([...forbidden.keys()].map(i => [i, 'forbidden'])), [forbidden]);
  const [blocked, setBlocked] = useState<{ at: GomokuPosition; kind: ForbiddenKind } | null>(null);

  const onPoint = (i: number) => {
    if (cells[i] !== 0) return;
    const kind = forbidden.get(i);
    if (kind) setBlocked({ at: position, kind });
    else onPlay(i);
  };

  return (
    <>
      <GridBoard
        size={GOMOKU_SIZE}
        cells={cells}
        lastMove={last}
        marks={marks}
        disabled={disabled}
        label={t('gomoku.boardLabel', { moves: moves.length, name: names[moves.length % 2] })}
        announce={last !== undefined ? `${names[(moves.length - 1) % 2]} ${coordName(last)}` : ''}
        onPoint={onPoint}
        hoverColor={moves.length % 2 === 0 ? 1 : 2}
        flash={line.length ? { key: moves.length, steps: [{ points: line, hold: true }] } : undefined}
      />
      {blocked?.at === position && (
        <p className={styles.notice} role="alert">{t('gomoku.forbiddenHere', { kind: t(`gomoku.kind.${blocked.kind}`) })}</p>
      )}
    </>
  );
}
