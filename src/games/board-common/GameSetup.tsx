import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { LEVELS, type GameConfig, type Mode, type Player } from './types';
import styles from './GameSetup.module.css';

interface Option<T> { value: T; label: string }

function Segmented<T>({ options, value, onPick }: { options: Option<T>[]; value: T; onPick(v: T): void }) {
  return (
    <div className={styles.segmented}>
      {options.map(o => (
        <button
          key={o.label}
          type="button"
          className={`${styles.option} ${o.value === value ? styles.optionActive : ''}`}
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 开局设置：模式、执子、难度，以及各游戏的附加选项（children） */
export function GameSetup({ value, onChange, onStart, playerNames, children }: {
  value: GameConfig;
  onChange(value: GameConfig): void;
  onStart(): void;
  playerNames: [string, string];
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const modes: Option<Mode>[] = [
    { value: 'pvp', label: t('boardGame.pvp') },
    { value: 'pve', label: t('boardGame.pve') },
  ];
  const sides: Option<Player>[] = [
    { value: 0, label: playerNames[0] },
    { value: 1, label: playerNames[1] },
  ];

  return (
    <div className={styles.panel}>
      <div className={styles.row}>
        <span className={styles.label}>{t('boardGame.mode')}</span>
        <Segmented options={modes} value={value.mode} onPick={mode => onChange({ ...value, mode })} />
      </div>
      {value.mode === 'pve' && (
        <>
          <div className={styles.row}>
            <span className={styles.label}>{t('boardGame.yourSide')}</span>
            <Segmented options={sides} value={value.humanPlayer} onPick={humanPlayer => onChange({ ...value, humanPlayer })} />
          </div>
          <div className={styles.row}>
            <span className={styles.label}>{t('boardGame.level')}</span>
            <Segmented
              options={LEVELS.map(l => ({ value: l, label: t(`boardGame.level${l}`) }))}
              value={value.level}
              onPick={level => onChange({ ...value, level })}
            />
          </div>
        </>
      )}
      {children}
      <Button onClick={onStart}>{t('boardGame.start')}</Button>
    </div>
  );
}
