import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import styles from './HomePage.module.css';
import knight from '../games/chess/pieces/wN.svg';

/** 与象棋棋盘上的棋子同一画法：圆形棋子、内圈、红色"帅" */
const XIANGQI_ICON = (
  <svg viewBox="0 0 1 1" className={styles.pieceIcon} aria-hidden>
    <circle cx={0.5} cy={0.5} r={0.46} fill="var(--color-surface-card)" stroke="var(--color-error)" strokeWidth={0.04} />
    <circle cx={0.5} cy={0.5} r={0.38} fill="none" stroke="var(--color-error)" strokeWidth={0.02} />
    {/* 正常字号排版再缩小：字号小于 1px 时部分浏览器字不居中 */}
    <text transform="translate(0.5 0.5) scale(0.01)" fill="var(--color-error)" fontSize={52} fontWeight={600} textAnchor="middle" dominantBaseline="central">帅</text>
  </svg>
);

export function HomePage() {
  const { t } = useTranslation();

  const games = [
    { path: '/sliding-puzzle', icon: '\u{1F522}', nameKey: 'home.slidingPuzzle.name', descKey: 'home.slidingPuzzle.desc' },
    { path: '/sudoku', icon: '\u{1F4CA}', nameKey: 'home.sudoku.name', descKey: 'home.sudoku.desc' },
    { path: '/gomoku', icon: '\u{26AB}', nameKey: 'home.gomoku.name', descKey: 'home.gomoku.desc' },
    { path: '/go', icon: '\u{26AA}', nameKey: 'home.go.name', descKey: 'home.go.desc' },
    { path: '/chess', icon: <img src={knight} alt="" className={styles.pieceIcon} />, nameKey: 'home.chess.name', descKey: 'home.chess.desc' },
    { path: '/xiangqi', icon: XIANGQI_ICON, nameKey: 'home.xiangqi.name', descKey: 'home.xiangqi.desc' },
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
