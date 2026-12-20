import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { LEVELS, type GameConfig, type Mode, type Player } from './types';
import styles from './GameSetup.module.css';

interface Option<T> { value: T; label: string }

/** 一行分段选项（带标签），各游戏的附加选项也用它 */
export function SetupOption<T>({ label, options, value, onPick }: {
  label: string;
  options: Option<T>[];
  value: T;
  onPick(v: T): void;
}) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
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
    </div>
  );
}

/** 开局设置：模式、执子、难度，以及各游戏的附加选项（children） */
export function GameSetup({ value, onChange, onStart, playerNames, startDisabled, children }: {
  value: GameConfig;
  onChange(value: GameConfig): void;
  onStart(): void;
  playerNames: [string, string];
  /** 当前设置不能开局（原因由 children 说明） */
  startDisabled?: boolean;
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
      <SetupOption label={t('boardGame.mode')} options={modes} value={value.mode} onPick={mode => onChange({ ...value, mode })} />
      {value.mode === 'pve' && (
        <>
          <SetupOption
            label={t('boardGame.yourSide')}
            options={sides}
            value={value.humanPlayer}
            onPick={humanPlayer => onChange({ ...value, humanPlayer })}
          />
          <SetupOption
            label={t('boardGame.level')}
            options={LEVELS.map(l => ({ value: l, label: t(`boardGame.level${l}`) }))}
            value={value.level}
            onPick={level => onChange({ ...value, level })}
          />
        </>
      )}
      {children}
      <Button onClick={onStart} disabled={startDisabled}>{t('boardGame.start')}</Button>
    </div>
  );
}
