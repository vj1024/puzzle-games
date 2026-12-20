# Puzzle Games - 益智游戏合集

一个基于 React + Vite 的网页益智游戏平台，适配手机和 PC 浏览器。采用暖调 cream/coral 设计风格，支持中英双语。

## 第一期游戏

### 1. 数字华容道（Sliding Puzzle）

在 N×N 的网格中，通过滑动数字方块使其按顺序排列。

**核心玩法：**

- 支持 3×3 到 10×10 多种难度
- 点击、拖动或方向键移动方块；与空格同行/同列的方块可一次滑动整排
- 自动检测完成状态

**功能点：**

- 计时器（从开始到完成的用时）
- 步数统计
- 难度选择（3×3 / 4×4 / 5×5 / 6×6 / 7×7 / 8×8 / 9×9 / 10×10）
- 最佳记录保存（按难度分别记录时间和步数）
- 暂停/继续（暂停时遮挡棋盘，不能走子）
- 重新开始

### 2. 数独（Sudoku）

经典的 9×9 数字逻辑填字游戏。

**核心玩法：**

- 在 9×9 的网格中填入 1-9
- 每行、每列、每个 3×3 宫格内数字不重复
- 根据提示数多少区分难度，所有题目保证唯一解

**功能点：**

- 三种难度：简单（提示 38-45）、中等（提示 30-37）、困难（提示 24-29）
- 数字输入面板（手机端底部弹出，PC 端侧边展示）
- 笔记模式（候选数标记）
- 撤销/重做
- 错误提示（高亮行/列/宫内冲突的数字）
- 自动高亮（选中数字时高亮所有相同数字）
- 计时器
- 暂停/继续（暂停时遮挡棋盘，不能输入）
- 最佳记录保存（按难度记录完成时间）
- 检查：标出与答案不符的格子

## 棋类游戏

四种棋共用一套对局框架：双人同屏对战，或人机对战（5 档难度：入门、初级、中级、高级、大师）；支持悔棋、认输，人机模式按难度记录胜负和战绩。AI 在 Web Worker 中计算，不阻塞页面。

### 3. 五子棋（Gomoku）

- 15×15 棋盘，黑先，横、竖、斜任一方向连成五子获胜；下满无人连五判和
- 两种规则：
  - **无禁手**：双方连成五子或更多都算赢
  - **连珠禁手**：黑棋禁三三、四四、长连（走出禁手判负）；黑棋恰好五连优先于禁手；白棋无禁手，长连也算赢
- 人机 AI 为本项目自研：棋型评估 + Alpha-Beta 搜索 + 迭代加深，大师档另做 VCF（连续冲四）必胜搜索；高级、大师每步分别思考约 1 秒、2 秒
- 最后一手标红点；屏幕阅读器会播报最后一手坐标（列 A–O，行 1–15）
- 已知限制：棋盘暂不支持键盘落子

### 后续棋类

围棋、国际象棋、中国象棋将依次加入，设计见 `docs/superpowers/specs/2026-12-20-board-games-design.md`。

## 技术架构

### 技术栈

| 层面    | 选型                             | 说明                      |
| ----- | ------------------------------ | ----------------------- |
| 构建工具  | Vite 8                         | 快速热更新，优化打包              |
| UI 框架 | React 19                       | 组件化开发                   |
| 路由    | React Router 7                 | SPA 页面切换                |
| 样式    | CSS Modules                    | 作用域隔离，参考 DESIGN.md 设计规范 |
| 状态管理  | React Context + hooks          | 轻量级，无需 Redux            |
| 国际化   | react-i18next                  | 中英双语切换                  |
| 持久化   | localStorage                   | 存储游戏记录和设置               |
| 测试    | Vitest + React Testing Library | 单元测试和组件测试               |

### 目录结构

```
puzzle-games/
├── public/
│   └── favicon.svg
├── src/
│   ├── main.tsx              # 入口（BrowserRouter basename=/games）
│   ├── App.tsx               # 根组件（路由、布局）
│   ├── styles/
│   │   ├── tokens.css        # 设计令牌（颜色、字号、间距）
│   │   └── global.css        # 全局样式、重置
│   ├── components/           # 通用组件
│   │   ├── Layout/           # 页面布局（Header、语言切换、内容区）
│   │   ├── Timer/            # 计时显示
│   │   ├── NumberPad/        # 数字输入面板
│   │   ├── Modal/            # 弹窗（完成提示）
│   │   ├── PauseOverlay/     # 暂停遮罩（盖住棋盘）
│   │   ├── Button/           # 按钮（参考 DESIGN.md 组件规范）
│   │   └── BestRecord/       # 最佳记录展示
│   ├── games/                # 游戏模块（每个游戏一个目录）
│   │   ├── sliding-puzzle/
│   │   │   ├── SlidingPuzzle.tsx       # 游戏主组件（点击/拖动/键盘）
│   │   │   ├── SlidingPuzzle.module.css
│   │   │   ├── SlidingPuzzle.test.tsx  # 暂停、拖动交互测试
│   │   │   ├── engine.ts               # 游戏逻辑（打乱、移动、检测完成）
│   │   │   ├── engine.test.ts
│   │   │   └── hooks.ts                # 游戏状态、计时、暂停
│   │   ├── sudoku/
│   │   │   ├── Sudoku.tsx
│   │   │   ├── Sudoku.module.css
│   │   │   ├── engine.ts               # 生成唯一解谜题、校验
│   │   │   ├── engine.test.ts
│   │   │   ├── hooks.ts                # 游戏状态、撤销/重做、暂停
│   │   │   └── hooks.test.tsx
│   │   ├── board-common/               # 棋类共用层
│   │   │   ├── types.ts                # Rules、MoveSource、GameConfig 等类型
│   │   │   ├── useBoardGame.ts         # 对局流程：同屏/人机、悔棋、认输、AI 调度、战绩
│   │   │   ├── aiClient.ts             # Web Worker 封装：取消、超时、丢弃过期结果
│   │   │   ├── GameSetup.tsx           # 开局设置面板
│   │   │   └── GameControls.tsx        # 对局操作栏
│   │   └── gomoku/
│   │       ├── Gomoku.tsx              # 页面
│   │       ├── Board.tsx               # SVG 棋盘
│   │       ├── coords.ts               # 点击坐标换算、坐标记法
│   │       ├── engine.ts               # 落子、胜负判断
│   │       ├── renju.ts                # 连珠禁手判断
│   │       ├── ai.ts                   # AI（纯函数）
│   │       └── ai.worker.ts            # AI worker 入口
│   ├── hooks/                # 通用 hooks
│   │   ├── useTimer.ts       # 计时 hook
│   │   └── useLocalStorage.ts # localStorage 封装
│   ├── store/                # Context 状态
│   │   ├── SettingsContext.tsx  # 全局设置（语言等）
│   │   └── RecordsContext.tsx   # 最佳记录与历史记录
│   ├── i18n/                 # 国际化
│   │   ├── index.ts
│   │   ├── zh.json
│   │   └── en.json
│   └── pages/                # 页面组件
│       ├── HomePage.tsx
│       └── HistoryPage.tsx
├── DESIGN.md                 # 设计规范参考
├── package.json
├── vite.config.ts            # base=/games/，含 vitest 配置
└── tsconfig.json
```

### 页面路由

应用部署在 `/games/` 子路径下（`vite.config.ts` 的 `base` 与 `main.tsx` 的 `basename`），下表为子路径内的路由：

| 路径                | 页面    | 说明                |
| ----------------- | ----- | ----------------- |
| `/`               | 首页    | 游戏列表入口，展示所有可用游戏卡片 |
| `/sliding-puzzle` | 数字华容道 | 游戏页面              |
| `/sudoku`         | 数独    | 游戏页面              |
| `/gomoku`         | 五子棋   | 游戏页面（开局设置 → 对局）    |
| `/history`        | 历史记录  | 所有已完成对局          |

### 设计规范

参考 `DESIGN.md` 中的 Anthropic 设计系统，核心要素：

- **配色**：cream 画布（`#faf9f5`）+ coral 主色（`#cc785c`）+ 深色面板（`#181715`）
- **字体**：正文使用 Inter，标题使用 serif 字体（Cormorant Garamond 作为免费替代），代码使用 JetBrains Mono
- **圆角**：按钮 8px，卡片 12px，标签 pill 形
- **间距**：基础单位 4px，常用 8/12/16/24/32px
- **风格**：暖调、editorial，深浅表面交替形成节奏感

游戏区域保持简洁清晰，操作区域（按钮、数字面板）突出可交互性，整体氛围温暖友好。

### 响应式策略

| 断点      | 宽度         | 布局调整                    |
| ------- | ---------- | ----------------------- |
| Mobile  | < 768px    | 单列布局，数字面板底部弹出，Header 简化 |
| Tablet  | 768–1024px | 游戏区域居中放大，侧边可显示辅助信息      |
| Desktop | > 1024px   | 游戏区域居中，侧边展示设置/记录面板      |

**交互适配：**

- Mobile：触摸滑动（华容道）、触摸点击选择+数字面板输入（数独）
- PC：鼠标点击 + 键盘方向键（华容道）、鼠标点击 + 键盘数字键（数独）

### 游戏引擎

每个游戏的 `engine.ts` 是不依赖 React 的纯函数（输入旧状态、返回新状态），`hooks.ts` 负责把引擎接到 React 状态、计时和记录上。这样核心逻辑与 UI 解耦，便于单元测试。

棋类的规则引擎实现 `board-common/types.ts` 里的 `Rules<P, M>` 接口，交给通用的 `useBoardGame`；AI 实现为 `MoveSource<P, M>`（目前是本地 Web Worker，将来也可以换成网络对手）。AI worker 只在人机模式第一次需要 AI 时才创建。

### 数据存储结构（localStorage）

```typescript
interface StorageSchema {
  records: {
    slidingPuzzle: {
      [key: `${number}x${number}`]: { time: number; steps: number } | null; // 3x3 ~ 10x10
    };
    sudoku: {
      [key in 'easy' | 'medium' | 'hard']: { time: number } | null;
    };
    boardGames?: {   // 人机战绩，按游戏和难度；同屏对战不计
      [game: string]: { [level: number]: { win: number; loss: number; draw: number } };
    };
  };
  history: Array<   // 已完成对局，最新在前，最多 1000 条
    | { game: 'sliding-puzzle'; size: number; time: number; steps: number; completedAt: number }
    | { game: 'sudoku'; difficulty: string; time: number; completedAt: number }
    | { game: 'gomoku'; mode: 'pvp' | 'pve'; level?: 1|2|3|4|5; humanPlayer?: 0|1;
        winner: 0 | 1 | null; reason: string; moves: number; time: number; completedAt: number }
  >;
  settings: {
    language: 'zh' | 'en';
    soundEnabled: boolean;  // 预留，音效尚未实现
  };
  slidingPuzzleSize: string; // 华容道上次选择的尺寸
  'boardGameConfig:gomoku': { mode; humanPlayer; level; rule: 'freestyle' | 'renju' }; // 五子棋上次的开局设置
}
```

## 开发计划

### Phase 1 — MVP（当前）

- [x] 项目初始化（Vite + React + TypeScript）
- [x] 设计令牌和全局样式
- [x] 国际化框架搭建
- [x] Layout 组件（Header、响应式布局）
- [x] 首页（游戏列表卡片）
- [x] 数字华容道：游戏引擎 + UI + 交互
- [x] 数独：谜题生成算法 + 游戏引擎 + UI + 交互
- [x] localStorage 记录持久化
- [x] 移动端适配和触摸交互
- [x] 测试（引擎单元测试 + hooks/组件交互测试）
- [ ] 部署上线

### Phase 2 — 增强（后续规划）

- 排行榜（对比自己的历史记录）
- 华容道打乱动画
- 数独错误提示开关
- 切到后台时自动暂停
- 音效反馈
- 更多益智游戏（2048、扫雷、连连看等）
- PWA 支持（离线可玩）
- 深色模式

### 棋类游戏

- [x] M1：GPL-3.0 许可证、棋类公共层、五子棋（无禁手 / 连珠，5 档自研 AI）
- [ ] M2：围棋（9/13/19 路，中国规则数子，AI 基于 KataGo）
- [ ] M3：国际象棋（chess.js 规则，Fairy-Stockfish AI）
- [ ] M4：中国象棋（自研规则，Fairy-Stockfish AI）

## 许可证

本项目以 [GPL-3.0-or-later](LICENSE) 发布；所用第三方组件及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 快速开始

```bash
npm install
npm run dev     # 开发服务器
npm run build   # 生产构建
npm run lint    # 代码检查
npx vitest      # 运行测试
```

### 部署

`npm run build` 后把 `dist/` 放到 Web 服务器的 `/games/` 下，未知路径回落到 `index.html`。nginx 示例：

```nginx
location = /games { return 301 /games/; }
location /games/ {
    root /var/www;                         # 文件位于 /var/www/games/
    try_files $uri $uri/ /games/index.html;
}
```
