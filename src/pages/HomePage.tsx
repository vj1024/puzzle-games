import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import styles from './HomePage.module.css';

export function HomePage() {
  const { t } = useTranslation();

  const games = [
    { path: '/sliding-puzzle', icon: '\u{1F522}', nameKey: 'home.slidingPuzzle.name', descKey: 'home.slidingPuzzle.desc' },
    { path: '/sudoku', icon: '\u{1F4CA}', nameKey: 'home.sudoku.name', descKey: 'home.sudoku.desc' },
    { path: '/gomoku', icon: '\u{26AB}', nameKey: 'home.gomoku.name', descKey: 'home.gomoku.desc' },
    { path: '/go', icon: '\u{26AA}', nameKey: 'home.go.name', descKey: 'home.go.desc' },
    { path: '/chess', icon: '\u{265E}', nameKey: 'home.chess.name', descKey: 'home.chess.desc' },
    { path: '/xiangqi', icon: '帅', nameKey: 'home.xiangqi.name', descKey: 'home.xiangqi.desc' },
  ];

  return (
    <div>
      <div className={styles.hero}>
        <h1>{t('home.title')}</h1>
        <p>{t('home.subtitle')}</p>
      </div>
      <div className={styles.grid}>
        {games.map(game => (
          <Link key={game.path} to={game.path} className={styles.card}>
            <span className={styles.cardIcon}>{game.icon}</span>
            <h3>{t(game.nameKey)}</h3>
            <p>{t(game.descKey)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
