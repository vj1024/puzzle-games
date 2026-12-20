import { useTranslation } from 'react-i18next';
import { useMemo } from 'react';
import { GridBoard } from '../board-common/GridBoard';
import { coordName } from './coords';
import { GOMOKU_SIZE, winningLine, type GomokuPosition } from './engine';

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

  return (
    <GridBoard
      size={GOMOKU_SIZE}
      cells={cells}
      lastMove={last}
      disabled={disabled}
      label={t('gomoku.boardLabel', { moves: moves.length, name: names[moves.length % 2] })}
      announce={last !== undefined ? `${names[(moves.length - 1) % 2]} ${coordName(last)}` : ''}
      onPoint={i => { if (cells[i] === 0) onPlay(i); }}
      hoverColor={moves.length % 2 === 0 ? 1 : 2}
      flash={line.length ? { key: moves.length, steps: [{ points: line, hold: true }] } : undefined}
    />
  );
}
