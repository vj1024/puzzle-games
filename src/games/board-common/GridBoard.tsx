import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { pointToIndex, starPoints } from './gridCoords';
import styles from './GridBoard.module.css';

/** 点目标记：小方块表示归属，dead 的棋子半透明 */
export type PointMark = 'black-area' | 'white-area' | 'dead' | 'forbidden';

const GRADIENT = ['', 'url(#grid-board-black)', 'url(#grid-board-white)'];
/** 触屏上格子小于这个像素时，落子要点两次（先预览再确认），防止点偏 */
const CONFIRM_BELOW_PX = 32;
/** 提示动画每一步的时长（秒），与 CSS 里的动画时长一致 */
const FLASH_STEP_S = 0.8;

/**
 * 提示动画：各步依次在 points 背后画光晕闪两次。
 * vanish：这些点上的棋子已被提走，先画出临时棋子，闪完后消失；hold：闪完后光晕保持。
 * key 变化时重新播放。
 */
export interface BoardFlash {
  key: string | number;
  steps: { points: number[]; vanish?: 1 | 2; hold?: boolean }[];
}

/** 通用 N 路棋盘（五子棋、围棋共用）：交叉点在每格中心，viewBox 每格 1 单位 */
export function GridBoard({ size, cells, lastMove, marks, disabled, label, announce, onPoint, hoverColor, flash }: {
  size: number;
  cells: (0 | 1 | 2)[];
  lastMove?: number;
  marks?: Map<number, PointMark>;
  disabled: boolean;
  label: string;
  announce: string;
  /** 点到空点或棋子都会回调，由调用方决定是否合法 */
  onPoint(index: number): void;
  /** 落子预览：鼠标悬停在空点上时画这个颜色的半透明棋子；不传则不预览 */
  hoverColor?: 1 | 2;
  flash?: BoardFlash;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // 触屏待确认的落子点；cells 变了（有人落子）就作废
  const [pending, setPending] = useState<{ index: number; cells: (0 | 1 | 2)[] } | null>(null);
  const pointerType = useRef('mouse');

  const indexAt = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return pointToIndex(e.clientX - rect.left, e.clientY - rect.top, rect.width, size);
  };
  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (disabled) return;
    const i = indexAt(e);
    if (i === null) return;
    const small = e.currentTarget.getBoundingClientRect().width / size < CONFIRM_BELOW_PX;
    const needsConfirm = pointerType.current !== 'mouse' && small && hoverColor !== undefined
      && cells[i] === 0 && marks?.get(i) !== 'forbidden';
    if (needsConfirm && !(pending?.index === i && pending.cells === cells)) {
      setPending({ index: i, cells });
      return;
    }
    setPending(null);
    onPoint(i);
  };
  // 触屏没有悬停，只跟踪鼠标，避免点击后残留预览
  const handleMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse') setHover(indexAt(e));
  };
  const target = pending && pending.cells === cells ? pending.index : hover;
  const ghost = !disabled && hoverColor && target !== null && cells[target] === 0 && marks?.get(target) !== 'forbidden' ? target : null;
  const x = (i: number) => (i % size) + 0.5;
  const y = (i: number) => Math.floor(i / size) + 0.5;

  return (
    <div className={styles.wrap}>
      <svg
        className={`${styles.board} ${disabled ? '' : styles.active}`}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={label}
        onClick={handleClick}
        onPointerDown={e => { pointerType.current = e.pointerType || 'mouse'; }}
        onPointerMove={handleMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          {/* 光源在左上：焦点偏左上的径向渐变做出球面高光 */}
          <radialGradient id="grid-board-black" cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.3">
            <stop offset="0" className={styles.blackLight} />
            <stop offset="1" className={styles.blackDark} />
          </radialGradient>
          <radialGradient id="grid-board-white" cx="0.5" cy="0.5" r="0.5" fx="0.35" fy="0.3">
            <stop offset="0" className={styles.whiteLight} />
            <stop offset="1" className={styles.whiteDark} />
          </radialGradient>
        </defs>
        <rect width={size} height={size} className={styles.wood} />
        {Array.from({ length: size }, (_, i) => (
          <g key={i} className={styles.line}>
            <line x1={0.5} y1={i + 0.5} x2={size - 0.5} y2={i + 0.5} />
            <line x1={i + 0.5} y1={0.5} x2={i + 0.5} y2={size - 0.5} />
          </g>
        ))}
        {starPoints(size).map(i => <circle key={i} cx={x(i)} cy={y(i)} r={0.1} className={styles.star} />)}
        {flash && (
          <g key={flash.key}>
            {flash.steps.flatMap((st, k) => st.points.map(i => (
              <circle
                key={`f${k}-${i}`}
                data-flash-step={k}
                data-hold={st.hold ? 'true' : undefined}
                cx={x(i)}
                cy={y(i)}
                r={0.5}
                className={`${styles.flash} ${st.hold ? styles.flashHold : ''}`}
                style={{ animationDelay: `${k * FLASH_STEP_S}s` }}
              />
            )))}
          </g>
        )}
        {cells.map((s, i) => s !== 0 && (
          <circle
            key={i}
            data-stone={s}
            cx={x(i)}
            cy={y(i)}
            r={0.44}
            fill={GRADIENT[s]}
            className={`${s === 2 ? styles.white : ''} ${marks?.get(i) === 'dead' ? styles.dead : ''}`}
          />
        ))}
        {marks && [...marks].map(([i, m]) => m === 'forbidden' && (
          <path
            key={`m${i}`}
            data-mark={m}
            d={`M${x(i) - 0.2} ${y(i) - 0.2}L${x(i) + 0.2} ${y(i) + 0.2}M${x(i) + 0.2} ${y(i) - 0.2}L${x(i) - 0.2} ${y(i) + 0.2}`}
            className={styles.forbidden}
          />
        ))}
        {marks && [...marks].map(([i, m]) => (m === 'black-area' || m === 'white-area') && (
          <rect
            key={`m${i}`}
            data-mark={m}
            x={x(i) - 0.15}
            y={y(i) - 0.15}
            width={0.3}
            height={0.3}
            className={m === 'black-area' ? styles.blackArea : styles.whiteArea}
          />
        ))}
        {lastMove !== undefined && cells[lastMove] !== 0 && (
          <circle cx={x(lastMove)} cy={y(lastMove)} r={0.12} className={styles.lastMove} />
        )}
        {flash && (
          <g key={`v${flash.key}`}>
            {flash.steps.flatMap((st, k) => (st.vanish ? st.points.map(i => (
              <circle
                key={`v${k}-${i}`}
                data-vanish={st.vanish}
                cx={x(i)}
                cy={y(i)}
                r={0.44}
                fill={GRADIENT[st.vanish!]}
                className={`${styles.vanish} ${st.vanish === 2 ? styles.white : ''}`}
                style={{ animationDelay: `${k * FLASH_STEP_S}s` }}
              />
            )) : []))}
          </g>
        )}
        {ghost !== null && (
          <circle data-ghost={hoverColor} cx={x(ghost)} cy={y(ghost)} r={0.44} fill={GRADIENT[hoverColor!]} className={styles.ghost} />
        )}
      </svg>
      <div className={styles.srOnly} aria-live="polite">{announce}</div>
    </div>
  );
}
