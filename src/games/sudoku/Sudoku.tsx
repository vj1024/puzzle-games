import { useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useSudoku } from './hooks';
import { getConflicts } from './engine';
import type { Difficulty } from './engine';
import { Timer } from '../../components/Timer/Timer';
import { Button } from '../../components/Button/Button';
import { BestRecord } from '../../components/BestRecord/BestRecord';
import { NumberPad } from '../../components/NumberPad/NumberPad';
import { Modal } from '../../components/Modal/Modal';
import { PauseOverlay } from '../../components/PauseOverlay/PauseOverlay';
import styles from './Sudoku.module.css';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export function Sudoku() {
  const { t } = useTranslation();
  const {
    state, difficulty, selectedCell, notesMode, showErrors, checkErrors,
    completed, paused, isNewRecord, bestRecord, timer,
    pause, resume,
    setSelectedCell, setNotesMode,
    startNew, handleNumber, handleCheck, handleErase, handleUndo, handleRedo,
    canUndo, canRedo,
  } = useSudoku();

  // Compute all conflicts for error display
  const conflicts = useMemo(() => {
    if (!showErrors) return new Set<string>();
    const all = new Set<string>();
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.board[r][c].value !== 0) {
          for (const key of getConflicts(state.board, r, c)) {
            all.add(key);
          }
        }
      }
    }
    return all;
  }, [state.board, showErrors]);

  // Selected number for highlighting same numbers
  const selectedValue = selectedCell
    ? state.board[selectedCell[0]][selectedCell[1]].value
    : 0;

  // Keyboard support
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (completed) return;
    if (e.key >= '1' && e.key <= '9') {
      handleNumber(parseInt(e.key));
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      handleErase();
    } else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
      handleUndo();
    }
  }, [handleNumber, handleErase, handleUndo, completed]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const getCellClasses = (row: number, col: number): string => {
    const cell = state.board[row][col];
    const isSelected = selectedCell?.[0] === row && selectedCell?.[1] === col;
    const isConflict = conflicts.has(`${row}-${col}`);
    const isInSameRowColBox = selectedCell
      ? (selectedCell[0] === row || selectedCell[1] === col ||
        (Math.floor(selectedCell[0] / 3) === Math.floor(row / 3) &&
         Math.floor(selectedCell[1] / 3) === Math.floor(col / 3)))
      : false;
    const isSameNumber = selectedValue > 0 && cell.value === selectedValue && cell.value > 0;

    const classes = [styles.cell];
    if (cell.given) classes.push(styles.cellGiven);
    else if (cell.value > 0) classes.push(styles.cellUser);
    if (isConflict && !cell.given) classes.push(styles.cellError);
    if (checkErrors.has(`${row}-${col}`)) classes.push(styles.cellWrong);
    if (isSelected) classes.push(styles.cellSelected);
    else if (isSameNumber) classes.push(styles.cellSameNumber);
    else if (isInSameRowColBox) classes.push(styles.cellHighlight);
    if (col % 3 === 2 && col < 8) classes.push(styles.cellBorderRight);
    if (row % 3 === 2 && row < 8) classes.push(styles.cellBorderBottom);
    return classes.join(' ');
  };

  const renderCell = (row: number, col: number) => {
    const cell = state.board[row][col];
    if (cell.value > 0) {
      return cell.value;
    }
    if (cell.notes.size > 0) {
      return (
        <div className={styles.notesGrid}>
          {[1,2,3,4,5,6,7,8,9].map(n => (
            <span key={n} className={styles.noteNum}>
              {cell.notes.has(n) ? n : ''}
            </span>
          ))}
        </div>
      );
    }
    return '';
  };

  const mobileActions = [
    { label: t('common.undo'), onClick: handleUndo },
    { label: notesMode ? t('common.notesOn') : t('common.notesOff'), onClick: () => setNotesMode(!notesMode), active: notesMode },
    { label: t('common.check'), onClick: handleCheck },
    { label: t('common.erase'), onClick: handleErase },
  ];

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('sudoku.title')}</h1>

      <div className={styles.toolbar}>
        <div className={styles.diffSelector}>
          {DIFFICULTIES.map(d => (
            <button
              key={d}
              className={`${styles.diffBtn} ${d === difficulty ? styles.diffBtnActive : ''}`}
              onClick={() => startNew(d)}
            >
              {t(`sudoku.${d}`)}
            </button>
          ))}
        </div>
        <div className={styles.stats}>
          <span>{t('common.time')}: <Timer elapsed={timer.elapsed} /></span>
          {paused ? (
            <Button variant="secondary" size="small" onClick={resume}>{t('common.resume')}</Button>
          ) : timer.running ? (
            <Button variant="secondary" size="small" onClick={pause}>{t('common.pause')}</Button>
          ) : null}
        </div>
      </div>

      <div className={styles.gameArea}>
        <div className={styles.board}>
          {state.board.map((row, r) =>
            row.map((_, c) => (
              <div
                key={`${r}-${c}`}
                className={getCellClasses(r, c)}
                onClick={() => setSelectedCell([r, c])}
              >
                {renderCell(r, c)}
              </div>
            ))
          )}
          {paused && <PauseOverlay onResume={resume} />}
        </div>

        {/* Desktop side panel */}
        <div className={styles.sidePanel}>
          <NumberPad count={9} onNumber={handleNumber} />
          <div className={styles.actions}>
            <button className={styles.actionBtn} onClick={handleUndo} disabled={!canUndo}>
              {t('common.undo')}
            </button>
            <button className={styles.actionBtn} onClick={handleRedo} disabled={!canRedo}>
              {t('common.redo')}
            </button>
            <button
              className={`${styles.actionBtn} ${notesMode ? styles.actionBtnActive : ''}`}
              onClick={() => setNotesMode(!notesMode)}
            >
              {notesMode ? t('common.notesOn') : t('common.notesOff')}
            </button>
            <button className={styles.actionBtn} onClick={handleCheck}>
              {t('common.check')}
            </button>
            <button className={styles.actionBtn} onClick={handleErase}>
              {t('common.erase')}
            </button>
          </div>
          <div>
            {t('common.bestRecord')}: <BestRecord time={bestRecord?.time} />
          </div>
        </div>
      </div>

      {/* Mobile number pad */}
      <div className={styles.mobilePad}>
        <div className={styles.mobileActions}>
          {mobileActions.map((action, i) => (
            <button
              key={i}
              className={`${styles.actionBtn} ${action.active ? styles.actionBtnActive : ''}`}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
        <NumberPad count={9} onNumber={handleNumber} mobile />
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
        </Modal>
      )}
    </div>
  );
}
