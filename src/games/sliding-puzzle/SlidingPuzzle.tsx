import { useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useSlidingPuzzle, type SlidingSize } from './hooks';
import { Timer } from '../../components/Timer/Timer';
import { Button } from '../../components/Button/Button';
import { BestRecord } from '../../components/BestRecord/BestRecord';
import { Modal } from '../../components/Modal/Modal';
import { PauseOverlay } from '../../components/PauseOverlay/PauseOverlay';
import styles from './SlidingPuzzle.module.css';

// 位移超过该像素数视为拖动而非点击
const DRAG_THRESHOLD = 15;

function isDrag(startX: number, startY: number, endX: number, endY: number): boolean {
  return Math.max(Math.abs(endX - startX), Math.abs(endY - startY)) >= DRAG_THRESHOLD;
}

export function SlidingPuzzle() {
  const { t } = useTranslation();
  const {
    size, state, completed, paused, isNewRecord, bestRecord,
    SIZES, timer,
    startNew, handleMove, handleDirection,
    pause, resume,
  } = useSlidingPuzzle();

  // Refs — avoid stale closures in native event listeners
  const stateRef = useRef(state);
  const handleMoveRef = useRef(handleMove);
  useLayoutEffect(() => {
    stateRef.current = state;
    handleMoveRef.current = handleMove;
  });

  const dragRef = useRef<{
    tileIndex: number;
    startX: number;
    startY: number;
  } | null>(null);
  // 鼠标拖动后浏览器仍会补发 click，不论拖动是否走子成功都要吞掉它
  const suppressClickRef = useRef(false);

  const tileSize = state.size <= 5 ? '2.5rem' : state.size <= 7 ? '2rem' : state.size <= 8 ? '1.6rem' : '1.3rem';

  // Keyboard support
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const dirMap: Record<string, 'up' | 'down' | 'left' | 'right'> = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    };
    const dir = dirMap[e.key];
    if (dir) {
      e.preventDefault();
      handleDirection(dir);
    }
  }, [handleDirection]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Shared: try to move tile(s) based on drag direction
  const tryMoveDrag = (tileIndex: number, startX: number, startY: number, endX: number, endY: number): boolean => {
    if (!isDrag(startX, startY, endX, endY)) return false;
    const dx = endX - startX;
    const dy = endY - startY;

    const dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');

    const s = stateRef.current;
    const sz = s.size;
    const emptyIndex = s.emptyIndex;
    const tileRow = Math.floor(tileIndex / sz);
    const tileCol = tileIndex % sz;
    const emptyRow = Math.floor(emptyIndex / sz);
    const emptyCol = emptyIndex % sz;

    // Check same row (horizontal move)
    if (tileRow === emptyRow) {
      const colDiff = emptyCol - tileCol; // positive = empty is right
      if (colDiff > 0 && dir === 'right') { handleMoveRef.current(tileIndex); return true; }
      if (colDiff < 0 && dir === 'left')  { handleMoveRef.current(tileIndex); return true; }
    }

    // Check same column (vertical move)
    if (tileCol === emptyCol) {
      const rowDiff = emptyRow - tileRow; // positive = empty is below
      if (rowDiff > 0 && dir === 'down') { handleMoveRef.current(tileIndex); return true; }
      if (rowDiff < 0 && dir === 'up')   { handleMoveRef.current(tileIndex); return true; }
    }

    return false;
  };

  // Resolve tile index from event target
  const resolveTileIndex = (target: EventTarget | null): number | null => {
    const tileEl = (target as HTMLElement)?.closest('[data-tile-index]');
    if (!tileEl) return null;
    const idx = Number(tileEl.getAttribute('data-tile-index'));
    return isNaN(idx) ? null : idx;
  };

  // Board-level drag handling (mouse + touch, native events)
  useEffect(() => {
    const board = document.getElementById('sp-board');
    if (!board) return;

    // --- Mouse ---
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const tileIndex = resolveTileIndex(e.target);
      if (tileIndex === null) return;
      if (stateRef.current.tiles[tileIndex] === 0) return;
      suppressClickRef.current = false;
      dragRef.current = { tileIndex, startX: e.clientX, startY: e.clientY };
    };
    const onMouseUp = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const { tileIndex, startX, startY } = dragRef.current;
      dragRef.current = null;
      suppressClickRef.current = isDrag(startX, startY, e.clientX, e.clientY);
      tryMoveDrag(tileIndex, startX, startY, e.clientX, e.clientY);
    };

    // --- Touch ---
    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      const tileIndex = resolveTileIndex(touch.target);
      if (tileIndex === null) return;
      if (stateRef.current.tiles[tileIndex] === 0) return;
      dragRef.current = { tileIndex, startX: touch.clientX, startY: touch.clientY };
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - dragRef.current.startX);
      const dy = Math.abs(touch.clientY - dragRef.current.startY);
      if (dx > 10 || dy > 10) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!dragRef.current) return;
      const { tileIndex, startX, startY } = dragRef.current;
      dragRef.current = null;
      const { clientX, clientY } = e.changedTouches[0];
      tryMoveDrag(tileIndex, startX, startY, clientX, clientY);
      // 是拖动就阻止后续合成的 mouse/click 事件，避免反方向拖动也被当成点击走子
      if (isDrag(startX, startY, clientX, clientY)) e.preventDefault();
    };

    board.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    board.addEventListener('touchstart', onTouchStart, { passive: true });
    board.addEventListener('touchmove', onTouchMove, { passive: false });
    board.addEventListener('touchend', onTouchEnd, { passive: false });

    return () => {
      board.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      board.removeEventListener('touchstart', onTouchStart);
      board.removeEventListener('touchmove', onTouchMove);
      board.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('slidingPuzzle.title')}</h1>

      <div className={styles.sizeSelector}>
        {SIZES.map(s => (
          <button
            key={s}
            className={`${styles.sizeBtn} ${s === size ? styles.sizeBtnActive : ''}`}
            onClick={() => startNew(s as SlidingSize)}
          >
            {s}×{s}
          </button>
        ))}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.stats}>
          <span>{t('common.time')}: <Timer elapsed={timer.elapsed} /></span>
          <span>{t('common.steps')}: <span className={styles.statValue}>{state.steps}</span></span>
        </div>
        <div className={styles.actions}>
          {paused ? (
            <Button variant="secondary" size="small" onClick={resume}>{t('common.resume')}</Button>
          ) : timer.running ? (
            <Button variant="secondary" size="small" onClick={pause}>{t('common.pause')}</Button>
          ) : null}
          <Button variant="secondary" size="small" onClick={() => startNew()}>{t('common.restart')}</Button>
        </div>
      </div>

      <div
        id="sp-board"
        className={styles.board}
        style={{
          gridTemplateColumns: `repeat(${state.size}, 1fr)`,
        }}
      >
        {state.tiles.map((tile, i) => (
          <div
            key={i}
            data-tile-index={i}
            className={`${styles.tile} ${tile === 0 ? styles.tileEmpty : ''}`}
            style={tile !== 0 ? { fontSize: tileSize } : undefined}
            onClick={() => {
              if (suppressClickRef.current) { suppressClickRef.current = false; return; }
              if (tile !== 0) handleMove(i);
            }}
          >
            {tile !== 0 ? tile : ''}
          </div>
        ))}
        {paused && <PauseOverlay onResume={resume} />}
      </div>

      <div className={styles.record}>
        {t('common.bestRecord')}:{' '}
        <BestRecord time={bestRecord?.time} steps={bestRecord?.steps} />
      </div>

      <Link to="/">
        <Button variant="secondary" size="small">{t('common.back')}</Button>
      </Link>

      {completed && (
        <Modal
          title={isNewRecord ? t('common.newRecord') : t('common.completed')}
          actions={
            <>
              <Button onClick={() => startNew()}>{t('common.restart')}</Button>
              <Link to="/"><Button variant="secondary">{t('common.back')}</Button></Link>
            </>
          }
        >
          {t('common.time')}: {Math.floor(timer.elapsed / 1000)}{t('common.seconds')}
          {' | '}
          {t('common.steps')}: {state.steps}
        </Modal>
      )}
    </div>
  );
}
