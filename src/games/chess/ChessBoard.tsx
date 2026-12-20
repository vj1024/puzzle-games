import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { checkedKing, chessRules, legalTargets, piecesOf, type ChessPosition, type Square } from './engine';
import styles from './ChessBoard.module.css';
import wK from './pieces/wK.svg';
import wQ from './pieces/wQ.svg';
import wR from './pieces/wR.svg';
import wB from './pieces/wB.svg';
import wN from './pieces/wN.svg';
import wP from './pieces/wP.svg';
import bK from './pieces/bK.svg';
import bQ from './pieces/bQ.svg';
import bR from './pieces/bR.svg';
import bB from './pieces/bB.svg';
import bN from './pieces/bN.svg';
import bP from './pieces/bP.svg';

// 棋子图形：lichess cburnett（Colin M.L. Burnett，GPLv2+）
const IMAGES: Record<string, string> = { wK, wQ, wR, wB, wN, wP, bK, bQ, bR, bB, bN, bP };
const image = (color: 'w' | 'b', type: string) => IMAGES[color + type.toUpperCase()];
const FILES = 'abcdefgh';
const SQUARES = [...FILES].flatMap(f => [1, 2, 3, 4, 5, 6, 7, 8].map(r => f + r));
const PROMOTIONS = ['q', 'r', 'b', 'n'] as const;

/** 8×8 棋盘：先点己方棋子、再点可走点走子；走到底线时弹出升变选子。viewBox 每格 1 单位 */
export function ChessBoard({ position, orientation, disabled, label, announce, onMove }: {
  position: ChessPosition;
  /** 哪方在下 */
  orientation: 'white' | 'black';
  disabled: boolean;
  label: string;
  announce: string;
  onMove(uci: string): void;
}) {
  const { t } = useTranslation();
  // 选中与升变选子只对当时的局面有效：局面变了自动作废
  const [selection, setSelection] = useState<{ square: Square; fen: string } | null>(null);
  const [promotion, setPromotion] = useState<{ uci: string; fen: string } | null>(null);
  const selected = !disabled && selection?.fen === position.fen ? selection.square : null;
  const promoting = !disabled && promotion?.fen === position.fen ? promotion.uci : null;

  const pieces = piecesOf(position);
  const side = chessRules.toMove(position) === 0 ? 'w' : 'b';
  const targets = selected ? legalTargets(position, selected) : [];
  const check = checkedKing(position);
  const last = position.moves[position.moves.length - 1];
  const movedTo = last?.slice(2, 4);

  const flip = orientation === 'black';
  const xy = (sq: Square) => {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]);
    return flip ? { x: 7 - f, y: r - 1 } : { x: f, y: 8 - r };
  };
  const squareAt = (col: number, row: number) => (flip ? FILES[7 - col] + (row + 1) : FILES[col] + (8 - row));

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (disabled || promoting) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return;
    const sq = squareAt(col, row);
    const target = targets.find(m => m.to === sq);
    if (selected && target) {
      setSelection(null);
      if (target.promotion) setPromotion({ uci: selected + sq, fen: position.fen });
      else onMove(selected + sq);
      return;
    }
    setSelection(pieces.get(sq)?.color === side ? { square: sq, fen: position.fen } : null);
  };

  const highlight = (sq: Square, className: string, attr: Record<string, string>) => {
    const { x, y } = xy(sq);
    return <rect key={className + sq} x={x} y={y} width={1} height={1} className={className} {...attr} />;
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.ranks} data-coord="rank" aria-hidden>
        {(flip ? '12345678' : '87654321').split('').map(r => <span key={r}>{r}</span>)}
      </div>
      <div className={styles.boardBox}>
      <svg
        className={`${styles.board} ${disabled ? '' : styles.active}`}
        viewBox="0 0 8 8"
        role="img"
        aria-label={label}
        onClick={handleClick}
      >
        {SQUARES.map(sq => {
          const { x, y } = xy(sq);
          const dark = (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 0;
          return <rect key={sq} data-square={sq} x={x} y={y} width={1} height={1} className={dark ? styles.dark : styles.light} />;
        })}
        {last && [last.slice(0, 2), last.slice(2, 4)].map(sq => highlight(sq, styles.last, { 'data-last': sq }))}
        {selected && highlight(selected, styles.selected, {})}
        {check && highlight(check, styles.check, { 'data-check': check })}
        {[...pieces].map(([sq, p]) => {
          const { x, y } = xy(sq);
          const moved = sq === movedTo;
          // 刚走动的棋子闪两次；key 带步数，每走一步重新挂载以重播动画
          return (
            <image key={moved ? `${sq}#${position.moves.length}` : sq} data-piece={p.color + p.type} data-moved={moved || undefined}
              className={moved ? styles.moved : undefined} href={image(p.color, p.type)} x={x} y={y} width={1} height={1} />
          );
        })}
        {targets.map(m => {
          const { x, y } = xy(m.to);
          return m.capture
            ? <circle key={m.to} data-target={m.to} cx={x + 0.5} cy={y + 0.5} r={0.44} className={styles.captureTarget} />
            : <circle key={m.to} data-target={m.to} cx={x + 0.5} cy={y + 0.5} r={0.15} className={styles.target} />;
        })}
      </svg>
      {promoting && (
        <div className={styles.promoBackdrop} onClick={() => setPromotion(null)}>
          <div className={styles.promoBox} role="dialog" aria-label={t('chess.promote')} onClick={e => e.stopPropagation()}>
            <span>{t('chess.promote')}</span>
            <div className={styles.promoChoices}>
              {PROMOTIONS.map(k => (
                <button key={k} type="button" aria-label={t(`chess.piece.${k}`)} onClick={() => { setPromotion(null); onMove(promoting + k); }}>
                  <img src={image(side, k)} alt="" />
                </button>
              ))}
            </div>
            <button type="button" className={styles.promoCancel} onClick={() => setPromotion(null)}>{t('chess.cancel')}</button>
          </div>
        </div>
      )}
      </div>
      <div className={styles.files} data-coord="file" aria-hidden>
        {(flip ? [...FILES].reverse() : [...FILES]).map(f => <span key={f}>{f}</span>)}
      </div>
      <div className={styles.srOnly} aria-live="polite">{announce}</div>
    </div>
  );
}
