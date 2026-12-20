import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import styles from './BoardZoom.module.css';

const MIN = 0.6;
const MAX = 1.6;
const STEP = 0.1;

/**
 * 棋盘缩放（按棋类分别记在本地）：style 放到页面根元素上，
 * 棋盘样式按 --board-scale 乘默认宽度（不超过屏幕宽）；control 是 −/+ 按钮。
 */
export function useBoardZoom(game: string) {
  const { t } = useTranslation();
  const [stored, setStored] = useLocalStorage<unknown>(`boardZoom:${game}`, 1);
  const scale = typeof stored === 'number' && stored >= MIN && stored <= MAX ? stored : 1;
  // 按 10% 取整，避免浮点累加误差
  const set = (s: number) => setStored(Math.round(Math.min(MAX, Math.max(MIN, s)) * 10) / 10);
  const style = { '--board-scale': scale } as CSSProperties;
  const control = (
    <div className={styles.zoom}>
      <Button size="small" variant="secondary" className={styles.btn} aria-label={t('boardGame.zoomOut')} disabled={scale <= MIN} onClick={() => set(scale - STEP)}>−</Button>
      <span>{`${Math.round(scale * 100)}%`}</span>
      <Button size="small" variant="secondary" className={styles.btn} aria-label={t('boardGame.zoomIn')} disabled={scale >= MAX} onClick={() => set(scale + STEP)}>+</Button>
    </div>
  );
  return { style, control };
}
