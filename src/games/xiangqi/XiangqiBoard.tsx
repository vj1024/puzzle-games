import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { checkedKing, legalTargets, piecesOf, type Square, type XiangqiPosition } from './engine';
import styles from './XiangqiBoard.module.css';

const FILES = 'abcdefghi';
const NAMES = {
  r: { k: '帅', a: '仕', b: '相', n: '傌', r: '俥', c: '炮', p: '兵' },
  b: { k: '将', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' },
} as const;
const c = (i: number) => i + 0.5;
/** 文字按正常字号排版再缩小 100 倍：字号小于 1px 时部分浏览器（平板上）算基线有误差，字不居中 */
const TEXT_AT = (x: number, y: number) => `translate(${x} ${y}) scale(0.01)`;

/** 9×10 交叉点棋盘：先点己方棋子、再点可走点走子。viewBox 每格 1 单位，交叉点在格子中心 */
export function XiangqiBoard({ position, orientation, disabled, label, announce, onMove }: {
  position: XiangqiPosition;
  /** 哪方在下 */
  orientation: 'red' | 'black';
  disabled: boolean;
  label: string;
  announce: string;
  onMove(uci: string): void;
}) {
  const { t } = useTranslation();
  // 选中只对当时的局面有效：局面变了自动作废
  const [selection, setSelection] = useState<{ square: Square; position: XiangqiPosition } | null>(null);
  const selected = !disabled && selection?.position === position ? selection.square : null;

  const pieces = piecesOf(position);
  const side = position.turn === 0 ? 'r' : 'b';
  const targets = selected ? legalTargets(position, selected) : [];
  const check = checkedKing(position);
  const last = position.moves[position.moves.length - 1];
  const lastSquares = last ? (/^([a-i]\d+)([a-i]\d+)$/.exec(last)?.slice(1) ?? []) : [];

  const flip = orientation === 'black';
  const xy = (sq: Square) => {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq.slice(1));
    return flip ? { x: 8 - f, y: r - 1 } : { x: f, y: 10 - r };
  };
  const squareAt = (col: number, row: number) => (flip ? FILES[8 - col] + (row + 1) : FILES[col] + (10 - row));

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * 9);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * 10);
    if (col < 0 || col > 8 || row < 0 || row > 9) return;
    const sq = squareAt(col, row);
    if (selected && targets.some(m => m.to === sq)) {
      setSelection(null);
      onMove(selected + sq);
      return;
    }
    setSelection(pieces.get(sq)?.color === side ? { square: sq, position } : null);
  };

  const ring = (sq: Square, className: string, attr: Record<string, string>) => {
    const { x, y } = xy(sq);
    return <circle key={className + sq} cx={c(x)} cy={c(y)} r={0.47} className={className} {...attr} />;
  };

  return (
    <div className={styles.wrap}>
      <svg
        className={`${styles.board} ${disabled ? '' : styles.active}`}
        viewBox="0 0 9 10"
        role="img"
        aria-label={label}
        onClick={handleClick}
      >
        <rect width={9} height={10} className={styles.wood} />
        <g className={styles.line}>
          {Array.from({ length: 10 }, (_, row) => <line key={`h${row}`} x1={c(0)} y1={c(row)} x2={c(8)} y2={c(row)} />)}
          {/* 竖线：两边整条，中间 7 条在河界断开 */}
          {Array.from({ length: 9 }, (_, col) => (col === 0 || col === 8
            ? <line key={`v${col}`} x1={c(col)} y1={c(0)} x2={c(col)} y2={c(9)} />
            : (
              <g key={`v${col}`}>
                <line x1={c(col)} y1={c(0)} x2={c(col)} y2={c(4)} />
                <line x1={c(col)} y1={c(5)} x2={c(col)} y2={c(9)} />
              </g>
            )))}
          {/* 九宫斜线 */}
          {[0, 7].map(top => (
            <g key={`p${top}`}>
              <line x1={c(3)} y1={c(top)} x2={c(5)} y2={c(top + 2)} />
              <line x1={c(5)} y1={c(top)} x2={c(3)} y2={c(top + 2)} />
            </g>
          ))}
        </g>
        <text transform={TEXT_AT(4.5, 5)} className={styles.river} textAnchor="middle" dominantBaseline="central">{t('xiangqi.river')}</text>
        {/* 上一手起止点：棋子背后的实心底色 */}
        {lastSquares.map(sq => {
          const { x, y } = xy(sq);
          return <circle key={'last' + sq} data-last={sq} cx={c(x)} cy={c(y)} r={0.5} className={styles.last} />;
        })}
        {[...pieces].map(([sq, p]) => {
          const { x, y } = xy(sq);
          const moved = sq === lastSquares[1];
          // 刚走动的棋子闪两次；key 带步数，每走一步重新挂载以重播动画
          return (
            <g key={moved ? `${sq}#${position.moves.length}` : sq} data-piece={p.color + (p.color === 'r' ? p.type.toUpperCase() : p.type)}
              data-square={sq} data-moved={moved || undefined}
              className={`${p.color === 'r' ? styles.red : styles.black} ${moved ? styles.moved : ''}`}>
              <circle cx={c(x)} cy={c(y)} r={0.44} className={styles.disc} />
              <circle cx={c(x)} cy={c(y)} r={0.37} className={styles.inner} />
              <text transform={TEXT_AT(c(x), c(y))} className={styles.glyph} textAnchor="middle" dominantBaseline="central">{NAMES[p.color][p.type]}</text>
            </g>
          );
        })}
        {selected && ring(selected, styles.selected, {})}
        {check && ring(check, styles.check, { 'data-check': check })}
        {targets.map(m => {
          const { x, y } = xy(m.to);
          return m.capture
            ? <circle key={m.to} data-target={m.to} cx={c(x)} cy={c(y)} r={0.47} className={styles.captureTarget} />
            : <circle key={m.to} data-target={m.to} cx={c(x)} cy={c(y)} r={0.13} className={styles.target} />;
        })}
      </svg>
      <div className={styles.srOnly} aria-live="polite">{announce}</div>
    </div>
  );
}
