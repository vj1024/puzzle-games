import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import { GameSetup } from './GameSetup';
import { GameControls } from './GameControls';
import type { GameConfig } from './types';

const PVP: GameConfig = { mode: 'pvp', humanPlayer: 0, level: 3 };

function renderSetup(value: GameConfig, extra: Partial<Parameters<typeof GameSetup>[0]> = {}) {
  const onChange = vi.fn();
  const onStart = vi.fn();
  render(<GameSetup value={value} onChange={onChange} onStart={onStart} playerNames={['黑棋', '白棋']} {...extra} />);
  return { onChange, onStart };
}

const controls = {
  canUndo: true, onUndo: () => {}, onResign: () => {}, resignDisabled: false,
  onRestart: () => {}, aiThinking: false, aiError: null, onRetry: () => {},
};

describe('GameSetup', () => {
  it('同屏模式不显示难度和执子', () => {
    renderSetup(PVP);
    expect(screen.queryByRole('button', { name: '入门' })).toBeNull();
    expect(screen.queryByRole('button', { name: '黑棋' })).toBeNull();
  });

  it('切到人机后显示难度和执子', () => {
    const { onChange } = renderSetup(PVP);
    fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
    expect(onChange).toHaveBeenCalledWith({ ...PVP, mode: 'pve' });
  });

  it('人机模式下能看到 5 个难度和两个执子选项，选中项 aria-pressed', () => {
    const { onChange } = renderSetup({ ...PVP, mode: 'pve' });
    for (const name of ['入门', '初级', '中级', '高级', '大师']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: '中级' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '黑棋' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '白棋' }));
    expect(onChange).toHaveBeenCalledWith({ ...PVP, mode: 'pve', humanPlayer: 1 });
    fireEvent.click(screen.getByRole('button', { name: '大师' }));
    expect(onChange).toHaveBeenCalledWith({ ...PVP, mode: 'pve', level: 5 });
  });

  it('点击开始', () => {
    const { onStart } = renderSetup(PVP);
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('附加选项渲染在面板内', () => {
    renderSetup(PVP, { children: <span>规则X</span> });
    expect(screen.getByText('规则X')).toBeTruthy();
  });
});

describe('GameControls', () => {
  it('思考中显示提示', () => {
    render(<GameControls {...controls} aiThinking />);
    expect(screen.getByText('AI 思考中…')).toBeTruthy();
  });

  it('报错时显示重试按钮', () => {
    const onRetry = vi.fn();
    render(<GameControls {...controls} aiError="boom" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('AI 出错：boom')).toBeTruthy();
  });

  it('超时显示为中文原因', () => {
    render(<GameControls {...controls} aiError="timeout" />);
    expect(screen.getByText('AI 出错：超时')).toBeTruthy();
  });

  it('不能悔棋时按钮禁用', () => {
    render(<GameControls {...controls} canUndo={false} />);
    expect((screen.getByRole('button', { name: '悔棋' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
