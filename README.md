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

- 进行中的对局自动存档，刷新或离开页面后回来直接继续（一手未下的不存）
- 鼠标悬停显示半透明落子预览；触屏上格子小于 32px 时（如手机上的 19 路、五子棋）先点一下预览、再点同一点确认落子

### 3. 五子棋（Gomoku）

- 15×15 棋盘，黑先，横、竖、斜任一方向连成五子获胜；下满无人连五判和
- 两种规则：
  - **无禁手**：双方连成五子或更多都算赢
  - **连珠禁手**：黑棋禁三三、四四、长连（轮到黑棋时棋盘用红叉标出禁手点，点了不会落子）；黑棋恰好五连优先于禁手；白棋无禁手，长连也算赢
- 人机 AI 为本项目自研：棋型评估 + Alpha-Beta 搜索 + 迭代加深，大师档另做 VCF（连续冲四）必胜搜索；高级、大师每步分别思考约 1 秒、2 秒
- 连成五子时获胜连线闪烁后常亮
- 最后一手标红点；屏幕阅读器会播报最后一手坐标（列 A–O，行 1–15）
- 已知限制：棋盘暂不支持键盘落子

### 4. 围棋（Go）

- 9 / 13 / 19 路，黑先；提子、禁止自杀、禁止全局同形（超级劫）
- 中国规则数子：活子 + 只被一方围住的空点，白贴 7.5 目；双方连续停一手进入点目
- 点目：点击棋块切换死活，实时显示双方得分，确认后结束；可"继续对局"回到对局。人机模式进入点目时由 KataGo 自动标出死子，双人模式可手动点"自动判断死子"
- 人机 AI 为 [KataGo](https://github.com/lightvector/KataGo)（编译成 WebAssembly 在浏览器里运行，网络 g170-b6c96）：入门 ~ 中级只用策略网络（入门、初级加随机），高级 50 次搜索（≤ 2 秒），大师 300 次搜索（≤ 5 秒）
- **人机对战需要跨源隔离**（COOP/COEP 响应头）和安全上下文（HTTPS 或 localhost），否则只能双人对战；首次人机对局要下载约 5.6 MB 引擎和网络
- 吃子时先闪围住对方的子、再闪被提的子后消失；点到不能落子的点（自杀、打劫）会提示原因
- 人机战绩按棋盘大小分开统计

### 5. 国际象棋（Chess）

- 完整 FIDE 规则（[chess.js](https://github.com/jhlywa/chess.js)）：王车易位、吃过路兵、升变；将死、逼和、子力不足，以及**三次重复、50 回合自动判和**（不需要申请）
- 先点己方棋子、再点可走点走子（空格画圆点、可吃的子画圆环）；走到底线时弹出升变选子，可取消
- 人执黑时棋盘翻转；上一手起止格、被将军的王所在格高亮，并提示"将军！"
- 人机 AI 为 [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish)（自行从源码编译成 WebAssembly）：5 档对应 Skill Level -20 / -10 / 0 / 10 / 20，每步思考 0.1 / 0.2 / 0.5 / 1 / 2 秒
- 引擎**不带 NNUE 神经网络**（官方网络 47.7 MB，不适合网页），用经典评估，wasm 约 1 MB；同样需要跨源隔离
- 棋子图形为 lichess 的 cburnett（Colin M.L. Burnett，GPLv2+）

### 6. 中国象棋（Xiangqi）

- 规则为本项目自研：马蹩腿、象塞眼且不过河、士和将帅不出九宫、炮隔一子吃子、兵过河后可横走、将帅不能照面；走法生成与 Fairy-Stockfish 逐步交叉验证（初始局面 perft 1–3 = 44 / 1,920 / 79,666）
- 终局：将死、**困毙判负**（无子可走，与国际象棋的逼和不同）；重复局面中一方每步都在将军则**长将方判负**，其他三次重复判和；60 回合（120 步）无吃子判和；不做"长捉"裁定
- 先点己方棋子、再点可走点走子；人执黑时棋盘翻转；上一手起止点、被将军的将帅高亮，并提示"将军！"
- 人机 AI 与国际象棋共用 Fairy-Stockfish（`UCI_Variant=xiangqi`），5 档难度相同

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
│   ├── favicon.svg
│   ├── katago/               # KataGo WASM 引擎、网络、许可证（npm run build:katago 生成，已提交）
│   └── fairy-stockfish/      # Fairy-Stockfish WASM 引擎、许可证（npm run build:fairy 生成，已提交）
├── scripts/
│   ├── build-katago-wasm.py  # 从 KataGo 源码编译 WASM（改编自 web-katrain）
│   ├── katago-entry.cpp
│   ├── katago-smoke.mjs      # 引擎冒烟测试（npm run smoke:katago）
│   ├── build-fairy-stockfish-wasm.py  # 从 Fairy-Stockfish 源码编译 WASM
│   ├── fairy-stockfish-utils.h        # 引擎输入补丁（线程安全队列）
│   └── fairy-smoke.mjs                # 引擎冒烟测试（npm run smoke:fairy）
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
│   │   │   ├── GameControls.tsx        # 对局操作栏
│   │   │   ├── download.ts             # 带进度的下载（引擎保活用）
│   │   │   ├── GridBoard.tsx           # 通用 N 路 SVG 棋盘（落子预览、点目标记）
│   │   │   └── gridCoords.ts           # 点击坐标换算、星位
│   │   ├── gomoku/
│   │   │   ├── Gomoku.tsx              # 页面
│   │   │   ├── Board.tsx               # 把五子棋局面转成 GridBoard
│   │   │   ├── coords.ts               # 坐标记法
│   │   │   ├── engine.ts               # 落子、胜负判断
│   │   │   ├── renju.ts                # 连珠禁手判断
│   │   │   ├── ai.ts                   # AI（纯函数）
│   │   │   └── ai.worker.ts            # AI worker 入口
│   │   ├── go/
│   │   │   ├── Go.tsx                  # 页面（对局、点目）
│   │   │   ├── ScorePanel.tsx          # 点目面板
│   │   │   ├── engine.ts               # 提子、劫、停一手、点目阶段
│   │   │   ├── zobrist.ts              # 全局局面哈希（超级劫）
│   │   │   ├── scoring.ts              # 中国规则数子
│   │   │   ├── katagoQuery.ts          # KataGo 查询、按难度选着、死子判断
│   │   │   ├── katagoSession.ts        # KataGo WASM 收发封装
│   │   │   ├── katago.worker.ts        # KataGo worker 入口
│   │   │   └── goAI.ts                 # 主线程侧的引擎接口
│   │   ├── fairy/                      # Fairy-Stockfish 接入（国际象棋、象棋共用）
│   │   │   ├── fairySession.ts         # UCI 收发、搜索串行、中止
│   │   │   ├── fairyWorker.ts          # worker 消息处理（可测）
│   │   │   ├── fairy.worker.ts         # worker 入口
│   │   │   └── fairyAI.ts              # 主线程侧的 MoveSource
│   │   ├── chess/
│   │   │   ├── Chess.tsx               # 页面
│   │   │   ├── ChessBoard.tsx          # 8×8 棋盘（点选走子、升变选子）
│   │   │   ├── engine.ts               # chess.js 适配、自动判和
│   │   │   └── pieces/                 # cburnett 棋子 SVG
│   │   └── xiangqi/
│   │       ├── Xiangqi.tsx             # 页面
│   │       ├── XiangqiBoard.tsx        # 9×10 棋盘（河界、九宫、汉字棋子）
│   │       └── engine.ts               # 走法生成、长将 / 困毙 / 重复 / 60 回合判定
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
| `/go`             | 围棋    | 游戏页面（开局设置 → 对局 → 点目） |
| `/chess`          | 国际象棋  | 游戏页面（开局设置 → 对局）    |
| `/xiangqi`        | 中国象棋  | 游戏页面（开局设置 → 对局）    |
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
    boardGames?: {   // 人机战绩，按游戏（有变体时为 `go:9` 这样的键）和难度；同屏对战不计
      [game: string]: { [level: number]: { win: number; loss: number; draw: number } };
    };
  };
  history: Array<   // 已完成对局，最新在前，最多 1000 条
    | { game: 'sliding-puzzle'; size: number; time: number; steps: number; completedAt: number }
    | { game: 'sudoku'; difficulty: string; time: number; completedAt: number }
    | { game: 'gomoku' | 'go' | 'chess' | 'xiangqi'; variant?: string /* 围棋：棋盘大小 */; mode: 'pvp' | 'pve'; level?: 1|2|3|4|5; humanPlayer?: 0|1;
        winner: 0 | 1 | null; reason: string; moves: number; time: number; completedAt: number }
  >;
  settings: {
    language: 'zh' | 'en';
    soundEnabled: boolean;  // 预留，音效尚未实现
  };
  slidingPuzzleSize: string; // 华容道上次选择的尺寸
  'boardGameConfig:gomoku': { mode; humanPlayer; level; rule: 'freestyle' | 'renju' }; // 五子棋上次的开局设置
  'boardGameConfig:go': { mode; humanPlayer; level; size: 9 | 13 | 19 };            // 围棋上次的开局设置
  'boardGameConfig:chess' | 'boardGameConfig:xiangqi': { mode; humanPlayer; level }; // 国际象棋、象棋上次的开局设置
  'boardGameSave:gomoku' | 'boardGameSave:go' | 'boardGameSave:chess' | 'boardGameSave:xiangqi': {  // 进行中的对局（恢复时重放校验）
    config: { mode; humanPlayer; level }; initial: Position; moves: Move[]; startedAt: number;
  };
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
- [x] M2：围棋（9/13/19 路，中国规则数子，AI 基于 KataGo）
- [x] M3：国际象棋（chess.js 规则，Fairy-Stockfish AI）
- [x] M4：中国象棋（自研规则，Fairy-Stockfish AI）

## 许可证

本项目以 [GPL-3.0-or-later](LICENSE) 发布；所用第三方组件及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 快速开始

```bash
npm install
npm run dev     # 开发服务器
npm run build   # 生产构建
npm run lint    # 代码检查
npx vitest      # 运行测试（含真实 KataGo、Fairy-Stockfish 引擎的自对弈测试，约 50 秒）
```

### 重新编译 KataGo 引擎

`public/katago/` 已提交，平时不用编译。需要重新编译时（约 1 GB 工具链，首次 15 分钟左右）：

```bash
git clone https://github.com/emscripten-core/emsdk.git .external/emsdk
.external/emsdk/emsdk install 4.0.21 && .external/emsdk/emsdk activate 4.0.21
# Eigen 3.4.0 源码解压到 .external/eigen-3.4.0（脚本会自动拉取固定版本的 KataGo 源码）
npm run build:katago   # 产物写入 public/katago/，含 SHA256SUMS 与 NOTICE.txt
npm run smoke:katago   # 冒烟测试
```

同一工具链两次构建的产物逐字节一致，可对照 `public/katago/SHA256SUMS` 复核。

### 重新编译 Fairy-Stockfish 引擎

`public/fairy-stockfish/` 已提交，平时不用编译。用同一套 Emscripten 4.0.21（见上），脚本会自动拉取固定版本的源码并打补丁，约 1 分钟：

```bash
npm run build:fairy    # 产物写入 public/fairy-stockfish/，含 SHA256SUMS 与 NOTICE.txt
npm run smoke:fairy    # 冒烟测试（国际象棋、象棋各难度与 stop）
```

### 部署

`npm run build` 后把 `dist/` 放到 Web 服务器的 `/games/` 下，未知路径回落到 `index.html`。nginx 示例：

```nginx
location = /games { return 301 /games/; }
location /games/ {
    root /var/www;                         # 文件位于 /var/www/games/
    try_files $uri $uri/ /games/index.html;
    add_header Cache-Control "no-cache";   # 页面、引擎文件名不带哈希：每次确认，未变时回 304
    # 围棋、国际象棋 AI（多线程 WASM）需要跨源隔离
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
    gzip_vary on;
    gzip_types text/css application/javascript application/wasm image/svg+xml;
}
# Vite 产物文件名带内容哈希：长期缓存；缺失时直接 404，不回落到 index.html
location /games/assets/ {
    root /var/www;
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
    # location 里写了 add_header 就不继承外层的，跨源隔离头要再写一遍
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
    gzip_vary on;
    gzip_types text/css application/javascript image/svg+xml;
}
```

`npm run dev` / `npm run preview` 已自动带上这两个响应头。
