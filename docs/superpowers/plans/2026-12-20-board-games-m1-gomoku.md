# 棋类游戏 M1（GPL 许可证 + 棋类公共层 + 五子棋）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** 项目改为 GPL-3.0；建好四种棋共用的对局层（设置、悔棋、认输、AI 调度、战绩），并在其上完成可玩的五子棋（无禁手 / 连珠两种规则，双人同屏 + 5 档自研 AI）。

**Architecture：** 规则是纯函数引擎，通过 `Rules<P, M>` 接口交给通用 hook `useBoardGame`；AI 运行在 Web Worker 中，主线程通过 `AIClient` 收发请求，并用请求 id 丢弃过期响应。五子棋 AI 用 TypeScript 自研（棋型评估 + Alpha-Beta + 迭代加深 + VCF）。

**Tech Stack：** React 19、TypeScript 6、Vite 8（`new Worker(new URL(...), { type: 'module' })`）、CSS Modules、react-i18next、Vitest 4 + Testing Library（jsdom）。

**Spec：** `docs/superpowers/specs/2026-12-20-board-games-design.md`

## Global Constraints

- 项目许可证：`GPL-3.0-or-later`；根目录 `LICENSE` 为 GPL-3.0 全文。
- 纯静态部署于 `/games/`，不得引入后端；不得引用外部域名资源。
- 首页和现有游戏不得因棋类代码变慢：AI worker 只在人机模式需要 AI 走棋时才创建。
- AI 计算只能在 Web Worker 中进行，主线程不得同步搜索。
- 难度固定 5 档：1 入门、2 初级、3 中级、4 高级、5 大师。
- 五子棋 15×15，黑先；规则 `freestyle`（无禁手，≥5 连胜）/ `renju`（连珠：黑禁三三、四四、长连，五连优先于禁手；白无禁手，长连也胜）；下满无人连五判和。
- 不得复制 lihongxun945/gobang 的代码（它没有许可证）。
- 所有界面文案走 i18n，`zh.json` 和 `en.json` 同步加键。
- 样式只用 `src/styles/tokens.css` 中的变量。
- 每个任务结束时：`npx tsc -b`、`npm run lint`、`npx vitest run` 全部通过后再提交。提交身份使用仓库 local 配置（VJ）。

## Review Focus

1. **AI 思考中悔棋 / 重新开始 / 离开页面**：旧请求的结果不得落到新局面上，离开页面后 worker 必须终止 → Task 3、Task 4 测试。
2. **非法点击**：点已有棋子的点、AI 思考中点击、终局后点击、轮到 AI 时点击 → 一律不改变局面 → Task 4、Task 8 测试。
3. **人执后手**：开局后 AI 应立即走第一步，并且"悔棋"不能把 AI 的第一步悔掉 → Task 4 测试。
4. **旧的 localStorage 数据**（没有 `boardGames` 字段，历史里只有华容道和数独条目）→ 不崩溃，战绩显示为 0 → Task 2 测试。
5. **连珠边界**：同时形成五连和禁手算黑胜；白棋长连算胜；四三不是禁手；假禁手（成活四点本身是禁手）不算三 → Task 6 测试。

---

## 文件结构

| 文件 | 职责 |
|---|---|
| `LICENSE`、`THIRD_PARTY_NOTICES.md` | GPL 全文；第三方组件及许可证 |
| `src/games/board-common/types.ts` | 共用类型和常量 |
| `src/games/board-common/aiClient.ts` | Worker 封装（主线程侧）+ `serveAI`（worker 侧） |
| `src/games/board-common/useBoardGame.ts` | 通用对局流程 hook |
| `src/games/board-common/GameSetup.tsx` / `GameControls.tsx`（+ `.module.css`） | 开局设置面板；对局操作栏 |
| `src/store/RecordsContext.tsx` | 新增棋类历史条目和人机战绩 |
| `src/games/gomoku/engine.ts` | 五子棋规则：落子、胜负判断 |
| `src/games/gomoku/renju.ts` | 连珠禁手判断 |
| `src/games/gomoku/ai.ts` / `ai.worker.ts` | 五子棋 AI；worker 入口 |
| `src/games/gomoku/Board.tsx` / `Gomoku.tsx`（+ `.module.css`） | 棋盘 SVG；游戏页面 |
| `src/App.tsx`、`src/pages/HomePage.tsx`、`src/pages/HistoryPage.tsx`、`src/components/Layout/Layout.tsx`、`src/i18n/*.json` | 路由、首页卡片、历史页签、页脚源码链接、文案 |

---

### Task 1: GPL 许可证与第三方声明

**Files:**
- Create: `LICENSE`、`THIRD_PARTY_NOTICES.md`
- Modify: `package.json`、`src/components/Layout/Layout.tsx`、`src/components/Layout/Layout.module.css`、`src/i18n/zh.json`、`src/i18n/en.json`、`README.md`

**Interfaces:** 无代码接口。

- [ ] **Step 1：下载 GPL-3.0 全文**

Run: `curl -fsSL -o LICENSE https://www.gnu.org/licenses/gpl-3.0.txt && head -3 LICENSE`
Expected: 前几行包含 `GNU GENERAL PUBLIC LICENSE` 和 `Version 3, 29 June 2007`

- [ ] **Step 2：`package.json` 加 `"license": "GPL-3.0-or-later"`**

- [ ] **Step 3：写 `THIRD_PARTY_NOTICES.md`**

用 `npm ls --omit=dev --depth=0` 列出运行时依赖（react、react-dom、react-router-dom、i18next、react-i18next），写明每个的版本、许可证（均为 MIT）和仓库地址。末尾留一个"AI 引擎"小节，写"M1 无第三方引擎；五子棋 AI 为本项目自研"。

- [ ] **Step 4：页脚加源码链接**

`Layout.tsx` 在 `<main>` 之后加 `<footer>`，内容为 `t('footer.source')`，链接到 `https://github.com/vj1024/puzzle-games`（`target="_blank" rel="noopener noreferrer"`），后接 ` · GPL-3.0`。文案：zh `"footer": { "source": "源码" }`，en `"Source code"`。样式：居中、`--text-caption`、`--color-muted`、上下 `--space-lg`。

- [ ] **Step 5：README 的"快速开始"前加"许可证"一节**

一句话说明项目以 GPL-3.0-or-later 发布，第三方组件见 `THIRD_PARTY_NOTICES.md`。

- [ ] **Step 6：验证并提交**

Run: `npx tsc -b && npm run lint && npx vitest run`
Expected: 全部通过（现有 40 个测试）

```bash
git add LICENSE THIRD_PARTY_NOTICES.md package.json README.md src/components/Layout src/i18n
git commit -m "chore: 项目改为 GPL-3.0-or-later，补充第三方声明和页脚源码链接"
```

---

### Task 2: 共用类型与战绩存储

**Files:**
- Create: `src/games/board-common/types.ts`
- Modify: `src/store/RecordsContext.tsx`
- Test: `src/store/RecordsContext.test.tsx`

**Interfaces:**
- Produces（`types.ts`）：
  ```ts
  export type Mode = 'pvp' | 'pve';
  export type Level = 1 | 2 | 3 | 4 | 5;
  export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
  export type Player = 0 | 1;                // 0 = 先手（五子棋黑、象棋红、国际象棋白）
  export type BoardGameId = 'gomoku' | 'go' | 'chess' | 'xiangqi';
  export interface GameConfig { mode: Mode; humanPlayer: Player; level: Level }
  export interface GameOutcome { winner: Player | null; reason: string }  // winner=null 为和棋；reason 是 i18n 键后缀，如 'five'、'resign'
  export interface Rules<P, M> {
    toMove(position: P): Player;
    play(position: P, move: M): P | null;   // 非法着法返回 null
    outcome(position: P): GameOutcome | null;
  }
  export interface MoveSource<P, M> {
    request(position: P, level: Level): Promise<M>;
    cancel(): void;
    dispose(): void;
  }
  ```
- Produces（`RecordsContext.tsx`）：
  ```ts
  export interface BoardGameHistoryEntry {
    game: BoardGameId; mode: Mode; level?: Level; humanPlayer?: Player;
    winner: Player | null; reason: string; moves: number; time: number; completedAt: number;
  }
  export interface BoardGameStats { win: number; loss: number; draw: number }
  export type HistoryEntry = SlidingHistoryEntry | SudokuHistoryEntry | BoardGameHistoryEntry;
  // RecordsContextType 新增：
  saveBoardGameResult(entry: Omit<BoardGameHistoryEntry, 'completedAt'>): void;
  getBoardGameStats(game: BoardGameId, level: Level): BoardGameStats;
  ```
  `Records` 新增可选字段 `boardGames?: Partial<Record<BoardGameId, Partial<Record<Level, BoardGameStats>>>>`。

- [ ] **Step 1：写失败测试 `RecordsContext.test.tsx`**

用 `renderHook(() => useRecords(), { wrapper: RecordsProvider })`，每个用例前 `localStorage.clear()`：
- `pve 胜负和分别计入对应难度`：保存 `{game:'gomoku', mode:'pve', level:3, humanPlayer:0, winner:0, ...}`、`winner:1`、`winner:null` 各一次 → `getBoardGameStats('gomoku', 3)` 等于 `{ win: 1, loss: 1, draw: 1 }`；`getBoardGameStats('gomoku', 2)` 等于 `{ win: 0, loss: 0, draw: 0 }`。
- `人执后手时 winner===humanPlayer 才算胜`：`humanPlayer:1, winner:1` → `win: 1`。
- `pvp 只记历史不计战绩`：保存 `mode:'pvp'` 条目 → `history[0].game === 'gomoku'`，并且 `completedAt` 是数字；所有难度的战绩仍为 0。
- `旧数据没有 boardGames 字段时不崩溃`：预先 `localStorage.setItem('records', JSON.stringify({ slidingPuzzle: {}, sudoku: {} }))`，再渲染 → `getBoardGameStats('gomoku', 1)` 为全 0；保存一条 pve 结果后为 `win: 1`。

- [ ] **Step 2：运行测试，确认失败**

Run: `npx vitest run src/store/RecordsContext.test.tsx`
Expected: FAIL（`saveBoardGameResult` 不存在）

- [ ] **Step 3：实现**

`saveBoardGameResult` 调用已有的 `pushHistory`（补上 `completedAt: Date.now()`）；仅当 `mode === 'pve' && level` 时，用 `setRecords(prev => …)` 更新 `boardGames[game][level]`：`winner === null` 记 draw，`winner === humanPlayer` 记 win，否则记 loss。`getBoardGameStats` 读 `records.boardGames?.[game]?.[level]`，缺省返回全 0。

- [ ] **Step 4：修改 `HistoryPage.tsx` 的过滤类型，使新联合类型通过类型检查**

此时只需保证编译通过，不新增页签（页签在 Task 8 加）。

- [ ] **Step 5：运行全部测试并提交**

Run: `npx tsc -b && npm run lint && npx vitest run`
Expected: 全部通过

```bash
git add src/games/board-common/types.ts src/store src/pages/HistoryPage.tsx
git commit -m "feat(board-common): 棋类共用类型与人机战绩存储"
```

---

### Task 3: AI Worker 客户端

**Files:**
- Create: `src/games/board-common/aiClient.ts`
- Test: `src/games/board-common/aiClient.test.ts`

**Interfaces:**
- Consumes：`Level`、`MoveSource<P, M>`（Task 2）
- Produces：
  ```ts
  export interface WorkerLike {
    postMessage(message: unknown): void;
    onmessage: ((event: { data: unknown }) => void) | null;
    onerror: ((event: unknown) => void) | null;
    terminate(): void;
  }
  export const AI_CANCELLED = 'cancelled';
  export const AI_TIMEOUT = 'timeout';
  export class AIClient<P, M> implements MoveSource<P, M> {
    constructor(createWorker: () => WorkerLike, timeoutMs?: number);   // 默认 30_000
  }
  // worker 侧：处理 { id, position, level }，回 { id, move } 或 { id, error }
  export function serveAI<P, M>(
    compute: (position: P, level: Level) => M | Promise<M>,
    scope?: { onmessage: ((e: { data: unknown }) => void) | null; postMessage(m: unknown): void },
  ): void;   // scope 默认 self
  ```

- [ ] **Step 1：写失败测试**

在测试里写一个 `FakeWorker implements WorkerLike`，记录 `posted` 消息，提供 `reply(data)` 触发 `onmessage`。用例：
- `首次 request 时才创建 worker`：构造后 `createWorker` 调用次数为 0；`request` 后为 1；第二次 `request` 仍为 1。
- `按 id 返回着法`：`request(pos, 3)` → `posted[0]` 形如 `{ id, position: pos, level: 3 }`；`reply({ id, move: 42 })` → promise resolve 为 `42`。
- `cancel 拒绝当前请求并丢弃迟到的响应`：`cancel()` 后 promise reject，`message === AI_CANCELLED`；之后 `reply` 旧 id 不抛错，也不影响下一次 `request`。
- `新请求取代旧请求`：连续两次 `request` → 第一次 reject 为 `AI_CANCELLED`；第二次可以正常 resolve。
- `超时`：`vi.useFakeTimers()`，`new AIClient(factory, 1000)`，推进 1000ms → reject 为 `AI_TIMEOUT`。
- `worker 回传错误`：`reply({ id, error: 'boom' })` → reject，`message === 'boom'`。
- `worker onerror`：触发 `onerror` → 当前请求 reject；worker 被终止，下次 `request` 会重新创建。
- `dispose 终止 worker`：`terminate` 被调用一次，未完成的请求 reject 为 `AI_CANCELLED`。
- `serveAI 回传结果与错误`：传入假 `scope`，`compute` 返回 7 → 回 `{ id: 1, move: 7 }`；`compute` 抛 `Error('bad')` → 回 `{ id: 2, error: 'bad' }`。

- [ ] **Step 2：运行确认失败**

Run: `npx vitest run src/games/board-common/aiClient.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3：实现 `aiClient.ts`**

自增 id；同一时间只保留一个 pending（`{ id, resolve, reject, timer }`）；`onmessage` 收到的 id 不等于 pending 的 id 时直接忽略。

- [ ] **Step 4：运行确认通过**

Run: `npx vitest run src/games/board-common/aiClient.test.ts`
Expected: PASS

- [ ] **Step 5：提交**

```bash
git add src/games/board-common/aiClient.ts src/games/board-common/aiClient.test.ts
git commit -m "feat(board-common): Web Worker AI 客户端，支持取消、超时、丢弃过期响应"
```

---

### Task 4: 通用对局 hook `useBoardGame`

**Files:**
- Create: `src/games/board-common/useBoardGame.ts`
- Test: `src/games/board-common/useBoardGame.test.tsx`

**Interfaces:**
- Consumes：Task 2 的类型和 `useRecords().saveBoardGameResult`
- Produces：
  ```ts
  export interface BoardGame<P, M> {
    config: GameConfig | null;        // null = 还没开局（显示设置面板）
    position: P | null;
    positions: P[];                   // positions[0] 为开局局面，走子数 = positions.length - 1
    outcome: GameOutcome | null;
    aiThinking: boolean;
    aiError: string | null;
    isHumanTurn: boolean;             // pvp 时只要没终局就是 true
    canUndo: boolean;
    start(config: GameConfig, initial: P): void;
    move(move: M): boolean;           // 被拒绝时返回 false，局面不变
    undo(): void;
    resign(): void;
    retryAi(): void;
    reset(): void;                    // 回到设置面板（config=null），取消 AI
  }
  export function useBoardGame<P, M>(options: {
    game: BoardGameId;
    rules: Rules<P, M>;
    createAi: () => MoveSource<P, M>;  // 第一次需要 AI 时才调用，之后复用；卸载时 dispose
  }): BoardGame<P, M>;
  ```

**行为（测试以此为准）：**
- `move` 在以下情况被拒绝：没开局、已终局、AI 思考中、人机模式下轮到 AI、`rules.play` 返回 null。
- 人机模式下，每当轮到 AI 且没终局，就调用 `ai.request(position, level)`。AI 返回的着法再经 `rules.play` 校验，非法时 `aiError = 'illegal'`。
- 悔棋：同屏模式退 1 步。人机模式先 `ai.cancel()`，再退到"索引小于当前、且轮到人下"的最近一个局面；找不到就不动。终局后、或 `positions.length === 1` 时 `canUndo = false`。
- 认输：人机模式下胜方是 AI；同屏模式下胜方是当前不走棋的一方。`reason = 'resign'`。
- 出现 `outcome` 时只调用一次 `saveBoardGameResult`，`time = Date.now() - 开局时刻`，`moves = positions.length - 1`；人机模式下带上 `level` 和 `humanPlayer`。

- [ ] **Step 1：写失败测试**

测试里定义一个假规则 `fakeRules: Rules<number[], number>`：局面是着法数组；`toMove = len % 2`；着法 < 0 或已出现过时为非法；`len >= 5` 时 `outcome = { winner: (len - 1) % 2, reason: 'five' }`。再定义一个可手动控制的 `FakeAi`：`request` 返回外部可 resolve/reject 的 promise，记录调用参数，统计 `cancel` 和 `dispose` 次数。wrapper 用 `RecordsProvider`，同时用 `useRecords()` 读取 history。

用例：
- `同屏：轮流落子，悔棋退一步`：开局 `canUndo === false`；`move(1)`、`move(2)` 后 `position` 为 `[1, 2]`；`undo()` 后为 `[1]`。
- `非法着法被拒绝`：重复的着法 → `move` 返回 `false`，局面不变。
- `人执先手：人走后 AI 立即应着`：`move(1)` → `aiThinking === true`，`FakeAi.request` 的参数为 `([1], 3)`；resolve `2` → `position` 为 `[1, 2]`，`aiThinking === false`。
- `人执后手：开局即由 AI 走第一步`：`start({ mode: 'pve', humanPlayer: 1, level: 2 }, [])` → `request` 被调用一次，参数 `([], 2)`。
- `AI 思考中不能落子`：AI 未返回时 `move(5)` 返回 `false`。
- `AI 思考中悔棋：取消计算，迟到结果被丢弃`：`move(1)` → `undo()` → `cancel` 次数为 1，`position` 为 `[]`；随后 resolve 那次请求 → `position` 仍为 `[]`。
- `AI 应着后悔棋退两步`：`[1, 2]` → `undo()` → `[]`。
- `AI 先手且人还没下时不能悔棋`：人执后手、AI 已走 `[7]` → `canUndo === false`，`undo()` 后局面不变。
- `终局只记一次战绩`：下到 5 步 → `outcome` 为 `{ winner: 0, reason: 'five' }`；`history` 里恰好一条 `game` 为当前游戏的条目，`moves === 5`；人机模式时带 `level` 和 `humanPlayer`；终局后 `canUndo === false`，`move` 返回 `false`。
- `认输`：人机模式人认输 → `winner` 为 AI 一方，`reason: 'resign'`；同屏模式在轮到 1 时认输 → `winner === 0`。
- `AI 非法着法与报错`：AI 返回已有的着法 → `aiError === 'illegal'`；AI reject `Error('boom')` → `aiError === 'boom'`；`retryAi()` 后 `request` 再次被调用，`aiError === null`。
- `卸载时释放 AI`：`unmount()` → `dispose` 次数为 1。
- `start 新局会取消进行中的 AI`：AI 思考中调用 `start` → `cancel` 被调用，`positions` 只有开局局面。

- [ ] **Step 2：运行确认失败**

Run: `npx vitest run src/games/board-common/useBoardGame.test.tsx`
Expected: FAIL

- [ ] **Step 3：实现 `useBoardGame.ts`**

AI 实例存在 `useRef` 中，懒创建。用一个 effect 监听"轮到 AI"这个条件并发起请求。请求时记下当时的 `positions` 引用（或一个自增代号），resolve 时如果局面已变，或者 promise 被 reject 为 `AI_CANCELLED`，就直接丢弃。记录战绩用一个"本局已记录"的 ref 防止重复。

- [ ] **Step 4：运行确认通过**

Run: `npx vitest run src/games/board-common/useBoardGame.test.tsx`
Expected: PASS

- [ ] **Step 5：提交**

```bash
git add src/games/board-common/useBoardGame.ts src/games/board-common/useBoardGame.test.tsx
git commit -m "feat(board-common): 通用对局流程 hook（同屏/人机、悔棋、认输、AI 调度、战绩）"
```

---

### Task 5: 开局设置与对局操作组件

**Files:**
- Create: `src/games/board-common/GameSetup.tsx`、`GameSetup.module.css`、`GameControls.tsx`、`GameControls.module.css`
- Test: `src/games/board-common/components.test.tsx`
- Modify: `src/i18n/zh.json`、`src/i18n/en.json`

**Interfaces:**
- Consumes：`GameConfig`、`LEVELS`、`BoardGameStats`
- Produces：
  ```ts
  export function GameSetup(props: {
    value: GameConfig;
    onChange(value: GameConfig): void;
    onStart(): void;
    playerNames: [string, string];   // 如 ['黑棋', '白棋']，用于"执先/执后"选项
    children?: ReactNode;            // 各游戏的附加选项（如五子棋规则）
  }): JSX.Element;
  export function GameControls(props: {
    canUndo: boolean; onUndo(): void;
    onResign(): void; resignDisabled: boolean;
    onRestart(): void;                // 回到设置面板
    aiThinking: boolean; aiError: string | null; onRetry(): void;
  }): JSX.Element;
  ```
- i18n 新增 `boardGame` 节（zh / en）：`mode`、`pvp`（双人对战 / Two players）、`pve`（人机对战 / vs AI）、`yourSide`（执子 / You play）、`level`（难度 / Level）、`level1`~`level5`（入门 初级 中级 高级 大师 / Beginner Novice Intermediate Advanced Master）、`start`（开始对局 / Start）、`undo`（悔棋 / Undo）、`resign`（认输 / Resign）、`newGame`（新对局 / New game）、`thinking`（AI 思考中… / AI is thinking…）、`aiError`（AI 出错 / AI error）、`retry`（重试 / Retry）、`draw`（和棋 / Draw）、`youWin`（你赢了 / You win）、`youLose`（你输了 / You lose）、`wins`（{{name}}胜 / {{name}} wins）、`stats`（战绩：胜 {{win}} 负 {{loss}} 和 {{draw}} / Record: {{win}}W {{loss}}L {{draw}}D）、`reason.resign`（认输 / by resignation）。

- [ ] **Step 1：写失败测试**（测试文件里 `import '../../i18n'`）
- `同屏模式不显示难度和执子`：`value.mode === 'pvp'` → 查不到 `入门` 按钮。
- `切到人机后显示难度和执子`：点 `人机对战` → `onChange` 收到 `mode: 'pve'`；用 `mode: 'pve'` 重新渲染 → 能看到 5 个难度按钮和两个执子选项。
- `点击开始`：点 `开始对局` → `onStart` 被调用一次。
- `附加选项渲染在面板内`：`children` 为 `<span>规则X</span>` → 能找到 `规则X`。
- `GameControls 思考中与报错`：`aiThinking` 时显示 `AI 思考中…`；`aiError = 'boom'` 时显示 `重试` 按钮，点击后调用 `onRetry`；`canUndo = false` 时 `悔棋` 按钮为 disabled。

- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/board-common/components.test.tsx`，Expected: FAIL

- [ ] **Step 3：实现两个组件**

选项用分段按钮（样式参照 `SlidingPuzzle.module.css` 的 `.sizeBtn` / `.sizeBtnActive`），选中项设 `aria-pressed`；按钮复用 `components/Button`。

- [ ] **Step 4：运行确认通过，提交**

Run: `npx tsc -b && npm run lint && npx vitest run`
Expected: 全部通过

```bash
git add src/games/board-common src/i18n
git commit -m "feat(board-common): 开局设置面板与对局操作栏"
```

---

### Task 6: 五子棋规则引擎与连珠禁手

**Files:**
- Create: `src/games/gomoku/engine.ts`、`src/games/gomoku/renju.ts`、`src/games/gomoku/testUtils.ts`
- Test: `src/games/gomoku/engine.test.ts`、`src/games/gomoku/renju.test.ts`

**Interfaces:**
- Consumes：`Rules`、`GameOutcome`、`Player`
- Produces：
  ```ts
  // engine.ts
  export const GOMOKU_SIZE = 15;
  export type Stone = 0 | 1 | 2;                       // 空 / 黑 / 白
  export type GomokuRule = 'freestyle' | 'renju';
  export interface GomokuPosition { rule: GomokuRule; cells: Stone[]; moves: number[] }  // cells 长 225，下标 = row*15+col
  export function createGomoku(rule: GomokuRule): GomokuPosition;
  export const gomokuRules: Rules<GomokuPosition, number>;
  export function runLength(cells: Stone[], index: number, dr: number, dc: number): number;  // 过 index、同色、双向连续子数
  // renju.ts —— 判断"黑棋下在空点 index"是否为禁手（cells 里 index 处为空）
  export type ForbiddenKind = 'double-three' | 'double-four' | 'overline';
  export function forbiddenKind(cells: Stone[], index: number): ForbiddenKind | null;
  ```
- 结果原因（`GameOutcome.reason`）：`'five'`、`'forbidden'`（黑走禁手，白胜）、`'board-full'`（和棋）。只根据最后一手判断，`outcome` 不扫全盘。

**禁手算法（实现依据）：**
- 黑在 p 落子后，如果某方向恰好连成 5 子 → 不是禁手（五连优先）。
- **长连**：任一方向连续 ≥6 子 → `overline`。
- **四**：在一个方向上，找出所有"再下一子就恰好成五"的空点（成五点）。该方向成五点个数即"四"的个数；但如果两个成五点相距 5（活四 `.XXXX.`），只算 1 个四。全部方向的四合计 ≥2 → `double-four`（同一条线上的 `X.XXX.X`、`XX.XX.XX`、`XXX.X.XXX` 也是四四）。
- **活三**：某方向上存在空点 q，在 q 补一子后该方向形成活四（两个成五点相距 5），并且 q 本身对黑不是禁手（在 p 已落子的盘面上递归调用 `forbiddenKind`，递归深度上限 4，超过就按"不是禁手"处理）。每个方向最多算 1 个三；该方向已经是四时不再算三。活三方向 ≥2 → `double-three`。
- 判断顺序：五连 → 长连 → 四四 → 三三；**四三不是禁手**。

- [ ] **Step 1：写失败测试**

测试辅助函数放在 `testUtils.ts`（Task 7 也会用到）：
```ts
export const at: (r: number, c: number) => number;                 // r * 15 + c
export function board(blacks: [number, number][], whites: [number, number][]): Stone[];
export function positionOf(rule: GomokuRule, blacks: [number, number][], whites: [number, number][]): GomokuPosition;
// moves 按"黑、白、黑、白…"交替排列；要求 blacks.length === whites.length（轮到黑）或多 1（轮到白）
export function playAll(rule: GomokuRule, indices: number[]): GomokuPosition;   // 逐步 play，任何一步为 null 就抛错
```

`engine.test.ts`：
- `落在已有棋子上或越界返回 null`；`终局后再落子返回 null`。
- `四个方向连五获胜`：横、竖、主对角、副对角各一例，黑胜 → `outcome = { winner: 0, reason: 'five' }`。
- `无禁手：黑长连也算胜`：黑 6 连 → `winner: 0, reason: 'five'`。
- `连珠：黑长连判负` → `{ winner: 1, reason: 'forbidden' }`；`连珠：白长连获胜` → `{ winner: 1, reason: 'five' }`。
- `连珠：黑走三三判负` → `{ winner: 1, reason: 'forbidden' }`；`无禁手下同样的三三不判负` → `outcome === null`。
- `下满无五连判和`：`cells[at(r, c)] = ((c >> 1) + r) % 2 === 0 ? 1 : 2`（已验证：黑 113、白 112、任何方向都没有 5 连），`moves` 由黑白下标交替组成、长度 225、最后一手为黑 → `{ winner: null, reason: 'board-full' }`。
- `toMove`：空盘为 0，下一手后为 1。

`renju.test.ts`（都在 `rule: 'renju'` 语义下直接调 `forbiddenKind`）：
- `三三`：黑 (7,5)(7,6)(5,7)(6,7)，p=(7,7) → `'double-three'`。
- `四四（两条线）`：黑 (7,4)(7,5)(7,6)、(4,7)(5,7)(6,7)，其余为空，p=(7,7) → `'double-four'`。
- `四四（同一条线 X.XXX.X）`：第 7 行黑 (7,3)(7,5)(7,6)(7,9)，p=(7,7)（形成 `X.XXX.X`）→ `'double-four'`。
- `长连`：第 7 行黑 (7,2)(7,3)(7,4)(7,5)(7,7)，p=(7,6)（落下后 (7,2)~(7,7) 连成 6）→ `'overline'`。
- `五连优先于禁手`：黑 (7,3)~(7,6) 外加 (5,7)(6,7)(8,7)，p=(7,7)：横向恰好五连，同时竖向成四 → `null`。
- `四三不是禁手`：黑 (7,4)(7,5)(7,6)、(5,7)(6,7)，p=(7,7) → `null`。
- `被挡住的三不算活三`：黑 (7,5)(7,6)、白 (7,4)，再加黑 (5,7)(6,7)，p=(7,7) → `null`。
- `假禁手：成活四点本身是长连禁手时不算三`：黑 (7,5)(7,6)（横三）、(5,7)(6,7)(2,7)（竖三；成活四点只有 (8,7)）、(8,4)(8,5)(8,6)(8,8)(8,9)(8,10)（使 (8,7) 成为长连点），p=(7,7) → `null`；对照组：去掉第 8 行那 6 个黑子 → `'double-three'`。（布局为手工推演，如果和实现不符，先核对布局再改代码。）

- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/gomoku`，Expected: FAIL

- [ ] **Step 3：实现 `engine.ts` 和 `renju.ts`**（按上面的算法说明）

- [ ] **Step 4：运行确认通过** — `npx vitest run src/games/gomoku`，Expected: PASS

- [ ] **Step 5：提交**

```bash
git add src/games/gomoku/engine.ts src/games/gomoku/renju.ts src/games/gomoku/testUtils.ts src/games/gomoku/*.test.ts
git commit -m "feat(gomoku): 五子棋规则引擎与连珠禁手判断"
```

---

### Task 7: 五子棋 AI 与 worker 入口

**Files:**
- Create: `src/games/gomoku/ai.ts`、`src/games/gomoku/ai.worker.ts`
- Test: `src/games/gomoku/ai.test.ts`

**Interfaces:**
- Consumes：`GomokuPosition`、`gomokuRules`、`forbiddenKind`、`Level`、`serveAI`，以及 Task 6 `testUtils.ts` 的 `at`、`positionOf`
- Produces：
  ```ts
  export interface SearchOptions { now?: () => number; random?: () => number }  // 测试注入
  export function chooseGomokuMove(position: GomokuPosition, level: Level, options?: SearchOptions): number;
  ```
  `ai.worker.ts` 只有一行：`serveAI(chooseGomokuMove)`。

**算法与分档（实现依据）：**
- 空盘时下天元 `at(7, 7)`。
- 候选点：已有棋子周围 2 格内的空点；连珠模式下 AI 执黑时剔除 `forbiddenKind !== null` 的点。
- 必走规则，所有档位都先检查：① 自己能成五就直接成五；② 2~5 档在对方下一手能成五时必须去挡。
- 棋型打分按"连五 > 活四 > 冲四 > 活三 > 眠三 > 活二 > 眠二"递减，分值由实现者定，并在 `ai.ts` 顶部写成命名常量。局面评估 = 己方得分 − 对方得分 × 1.1（偏重防守）。
- 档位：
  - 1：不搜索，按"进攻分 + 防守分"给候选点排序，从前 6 名里随机选一个。
  - 2：Alpha-Beta 深度 2。
  - 3：深度 4。
  - 4：迭代加深，时限 1000 ms。
  - 5：先做 VCF（只用冲四连续逼迫，深度 ≤ 12），找到必胜就走；否则迭代加深，时限 2000 ms。
- 每层只展开打分前 12 名的候选点；超时后返回上一个完整深度的最佳着法。

- [ ] **Step 1：写失败测试**（`random` 固定为 `() => 0`，`now` 注入可控时钟）
- `空盘下天元`：所有档位都返回 `at(7, 7)`。
- `能成五就成五`：`positionOf('freestyle', [(7,3),(7,4),(7,5),(7,6)], [(0,0),(0,2),(2,0),(14,14)])` → 1~5 档返回的点落下后 `outcome` 为 `{ winner: 0, reason: 'five' }`（`at(7,2)` 或 `at(7,7)` 都可以）。
- `必须挡住对方冲四`：黑 [(3,2),(12,0),(12,4),(14,8)]、白 [(3,3),(3,4),(3,5),(3,6)]，轮到黑 → 2~5 档返回 `at(3,7)`。
- `连珠模式执黑不走禁手`：`positionOf('renju', [(7,5),(7,6),(5,7),(6,7)], [(0,0),(0,14),(14,0),(14,14)])`（`at(7,7)` 是三三点，也是棋型分最高的点）→ 1~5 档返回的点都不是 `at(7,7)`，并且 `forbiddenKind(cells, move) === null`。
- `5 档找到双四取胜点`：`positionOf('freestyle', [(7,4),(7,5),(7,6),(4,7),(5,7),(6,7)], [(7,3),(3,7),(0,0),(0,14),(14,0),(14,14)])`：`at(7,7)` 一手形成两个冲四，对方挡不住 → 5 档返回 `at(7,7)`。
- `高档自对弈胜低档`：3 档执黑对 1 档、3 档执白对 1 档各下一局（`random` 用固定种子的伪随机），两局都是 3 档获胜。
- `时限内返回`：注入的 `now` 每次调用 +200ms，4 档调用不会无限循环，并且返回合法点。
- `返回的永远是合法点`：随机下 20 手的局面上，每档返回的点 `gomokuRules.play` 都不为 null。

- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/gomoku/ai.test.ts`，Expected: FAIL

- [ ] **Step 3：实现 `ai.ts` 和 `ai.worker.ts`**

- [ ] **Step 4：运行确认通过，并测一下真实耗时**

Run: `npx vitest run src/games/gomoku/ai.test.ts`
Expected: PASS；在测试里对一个中盘局面打印 5 档的实际耗时，应在 2.5 s 以内（只打印不断言，结果写进提交说明）

- [ ] **Step 5：提交**

```bash
git add src/games/gomoku/ai.ts src/games/gomoku/ai.worker.ts src/games/gomoku/ai.test.ts
git commit -m "feat(gomoku): 自研五子棋 AI（棋型评估 + Alpha-Beta + VCF，5 档难度）"
```

---

### Task 8: 五子棋页面与接入

**Files:**
- Create: `src/games/gomoku/Board.tsx`、`Board.module.css`、`Gomoku.tsx`、`Gomoku.module.css`
- Test: `src/games/gomoku/Gomoku.test.tsx`
- Modify: `src/App.tsx`、`src/pages/HomePage.tsx`、`src/pages/HistoryPage.tsx`、`src/i18n/zh.json`、`src/i18n/en.json`

**Interfaces:**
- Consumes：`useBoardGame`、`AIClient`、`GameSetup`、`GameControls`、`gomokuRules`、`createGomoku`、`useRecords().getBoardGameStats`、`Modal`、`useLocalStorage`
- Produces：
  ```ts
  export function GomokuBoard(props: {
    position: GomokuPosition;
    onPlay(index: number): void;
    disabled: boolean;
  }): JSX.Element;
  export function Gomoku(): JSX.Element;   // 路由 /gomoku
  ```
- AI 工厂：`() => new AIClient<GomokuPosition, number>(() => new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' }))`。
- 设置持久化：`useLocalStorage('boardGameConfig:gomoku', { mode: 'pve', humanPlayer: 0, level: 2, rule: 'freestyle' })`。
- i18n 新增：
  - `home.gomoku`：`name` 五子棋 / Gomoku，`desc` 横竖斜连成五子获胜 / Get five in a row。
  - `gomoku`：`title`、`rule`（规则 / Rule）、`freestyle`（无禁手 / Freestyle）、`renju`（连珠禁手 / Renju）、`black`（黑棋 / Black）、`white`（白棋 / White）、`reason.five`（连成五子 / Five in a row）、`reason.forbidden`（黑棋禁手 / Black forbidden move）、`reason.board-full`（棋盘已满 / Board full）。

**页面行为：**
- `config === null` 时显示 `GameSetup`，附加选项为规则选择。开局时调用 `start(config, createGomoku(rule))`。
- 对局中显示：棋盘、`GameControls`、轮到谁、人机模式下当前难度的战绩（`boardGame.stats`）。
- 棋盘：SVG 绘制 15×15 网格线、5 个星位（(3,3)(3,11)(7,7)(11,3)(11,11)）、黑白子；最后一手标一个小红点。点击根据坐标换算成最近的交叉点下标。`disabled` 或点在已有子上时不调用 `onPlay`。宽度 `min(560px, 100vw - 32px)`，正方形。
- 无障碍：`<svg role="img" aria-label=…>` 描述当前手数和轮到谁；另设一个 `aria-live="polite"` 区域播报"黑 H8"这样的最后一手（列 A–O，行 1–15）。不支持键盘落子，作为已知限制写进 README。
- 终局时弹 `Modal`：人机模式显示 `你赢了` / `你输了` / `和棋`，同屏模式显示 `{{name}}胜` / `和棋`，再加原因；按钮"再来一局"（用相同设置重新开局）和"返回"。
- 首页加卡片（图标 `⚫`），路由 `/gomoku`。历史页加"五子棋"页签：每行显示模式和难度（人机）、胜方或结果、步数、用时。

- [ ] **Step 1：写失败测试 `Gomoku.test.tsx`**（`MemoryRouter` + `RecordsProvider` + `import '../../i18n'`，只测同屏模式，jsdom 里没有 Worker）
- `同屏：点击两次落下黑白两子`：开局 → 点 `开始对局` → 用 `fireEvent.click(svg, { clientX, clientY })` 点两个不同交叉点 → 能找到一颗黑子和一颗白子（用 `data-stone="1"` / `"2"` 断言）。
- `点已有棋子不生效`：在同一点点两次 → 只有 1 颗子。
- `连五弹出结果`：按黑白交替下出黑横五 → 出现 `黑棋胜` 和 `连成五子`；历史页（同一个 Provider 下渲染 `/history`）的五子棋页签里有 1 条记录。
- `悔棋`：下两子后点 `悔棋` → 剩 1 颗子。
- `设置被记住`：选 `连珠禁手` 开局后卸载，重新渲染 → `连珠禁手` 选项处于选中状态。

在 `Board.tsx` 里把"屏幕坐标 → 交叉点下标"的换算抽成导出的纯函数 `pointToIndex(x: number, y: number, boardPx: number): number | null`，测试用它反推点击坐标。jsdom 的 `getBoundingClientRect` 返回 0 时，在测试里 mock 成 560×560。

- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/gomoku/Gomoku.test.tsx`，Expected: FAIL

- [ ] **Step 3：实现 `Board.tsx`、`Gomoku.tsx` 及接入（路由、首页、历史页、i18n）**

- [ ] **Step 4：全量验证**

Run: `npx tsc -b && npm run lint && npx vitest run && npm run build`
Expected: 全部通过；`dist/assets/` 里有单独的 `ai.worker-*.js` 文件（说明 worker 被拆成独立文件，不在主包里）

- [ ] **Step 5：提交**

```bash
git add src
git commit -m "feat(gomoku): 五子棋页面、棋盘、路由、首页卡片与历史记录"
```

---

### Task 9: 文档、部署与人工试玩

**Files:**
- Modify: `README.md`

- [ ] **Step 1：更新 README**：在游戏列表里加"五子棋"（玩法、两种规则、5 档难度）；目录结构加 `board-common/` 和 `gomoku/`；路由表加 `/gomoku`；已知限制里写"棋盘暂不支持键盘落子"；开发计划里勾掉 M1，并列出 M2~M4。

- [ ] **Step 2：构建，并请用户部署**

Run: `npm run build`
然后请用户执行：`! sudo rsync -a --delete /home/ubuntu/project/github.com/vj1024/puzzle-games/dist/ /var/www/games/`
再用 curl 确认 `/games/gomoku` 返回 200，`ai.worker-*.js` 返回 200 且 `Content-Type` 为 `application/javascript`。

- [ ] **Step 3：请用户试玩并确认以下几点**：入门档能赢；大师档有挑战；手机上点击位置准确；AI 思考时页面不卡。反馈中的难度问题回到 Task 7 调整参数。

- [ ] **Step 4：提交**

```bash
git add README.md
git commit -m "docs: README 加入五子棋与棋类公共层说明"
```
