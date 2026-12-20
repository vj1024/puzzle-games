import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { HomePage } from './pages/HomePage';
import { HistoryPage } from './pages/HistoryPage';
import { SlidingPuzzle } from './games/sliding-puzzle/SlidingPuzzle';
import { Sudoku } from './games/sudoku/Sudoku';
import { Gomoku } from './games/gomoku/Gomoku';
import { Go } from './games/go/Go';
import { Chess } from './games/chess/Chess';
import { Xiangqi } from './games/xiangqi/Xiangqi';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/sliding-puzzle" element={<SlidingPuzzle />} />
        <Route path="/sudoku" element={<Sudoku />} />
        <Route path="/gomoku" element={<Gomoku />} />
        <Route path="/go" element={<Go />} />
        <Route path="/chess" element={<Chess />} />
        <Route path="/xiangqi" element={<Xiangqi />} />
      </Route>
    </Routes>
  );
}
