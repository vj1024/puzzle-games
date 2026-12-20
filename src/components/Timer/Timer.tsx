import styles from './Timer.module.css';

interface TimerProps {
  elapsed: number;
}

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function Timer({ elapsed }: TimerProps) {
  return <span className={styles.timer}>{formatTime(elapsed)}</span>;
}
