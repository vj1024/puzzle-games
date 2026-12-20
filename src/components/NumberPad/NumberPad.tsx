import styles from './NumberPad.module.css';

interface NumberPadProps {
  count?: number;
  onNumber: (n: number) => void;
  disabled?: number[];
  active?: number;
  mobile?: boolean;
  actions?: { label: string; onClick: () => void; active?: boolean }[];
}

export function NumberPad({ count = 9, onNumber, disabled = [], active, mobile = false, actions }: NumberPadProps) {
  const nums = Array.from({ length: count }, (_, i) => i + 1);
  const className = mobile ? styles.bottomSheet : styles.pad;

  return (
    <div className={className}>
      {nums.map(n => (
        <button
          key={n}
          className={`${styles.numBtn} ${n === active ? styles.active : ''}`}
          onClick={() => onNumber(n)}
          disabled={disabled.includes(n)}
        >
          {n}
        </button>
      ))}
      {actions?.map((action, i) => (
        <button
          key={`action-${i}`}
          className={`${styles.actionBtn} ${action.active ? styles.active : ''}`}
          onClick={action.onClick}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
