# 棋类 M4：中国象棋 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增中国象棋：自研规则（含困毙判负、长将判负、三次重复与 60 回合判和），同屏对战与 5 档人机（复用 M3 的 Fairy-Stockfish，`UCI_Variant=xiangqi`）；顺带修掉 M3 审查延后的三个小问题。

**Architecture:** 规则是纯 TS 模块，局面用 90 格数组，坐标与着法直接采用 Fairy-Stockfish 的写法（列 a–i 从红方左手起，横线 1–10 从红方底线起，着法如 `h3e3`、`h10g8`），因此不需要坐标转换层。AI 直接 `new FairyAI('xiangqi', p => p.moves, AI_LEVELS)`。棋盘是新的 SVG 组件（交叉点 9×10、河界、九宫斜线、圆形汉字棋子），交互与国际象棋一样先点子再点目标。

**Tech Stack:** React 19、TypeScript 6、Vitest；M3 自编译的 Fairy-Stockfish WASM（已在 `public/fairy-stockfish/`）。

**Spec:** `docs/superpowers/specs/2026-12-20-board-games-design.md`（6.4 中国象棋、8 难度、10 里程碑 M4 验收）

## Global Constraints

- 规则口径（spec 6.4）：马蹩腿、象塞眼且不过河、士和将帅不出九宫、炮隔一子吃子、兵过河后可横走、将帅不能照面；**困毙判负**；**长将的一方判负**，其他三次重复判和；**60 回合（120 步）无吃子判和**；不做"长捉"。
- 验收（spec M4）：初始局面 perft 1–3 = 44 / 1,920 / 79,666（已用引擎实测，第 4 层 3,290,240）；长将判负、困毙判负测试通过；坐标转换测试通过（本计划用"规则层走法集合与引擎逐步一致"的集成测试代替单独的坐标转换测试）。
- 规则自研，不移植 xiangqi.js 代码（因此不需要它的版权声明）。
- 棋子文字：红 帅仕相俥傌炮兵；黑 将士象車馬砲卒。玩家执黑时翻转棋盘。
- 难度与国际象棋相同，取 spec 第 8 节初始值：Skill -20/-10/0/10/20，思考 0.1/0.2/0.5/1/2 秒。
- 颜色只用 `tokens.css` 变量；文案中英双语。

## Review Focus

1. **长将判定的边界**：双方都在长将 → 和；一方长将、另一方没有 → 长将方负；循环里只有部分着法是将军 → 不算长将、按三次重复判和 → Task 1 测试。
2. **将帅照面**：任何让两将在同一列且中间无子的着法都非法，包括"移开中间唯一的子" → Task 1 测试。
3. **悔棋与存档后的判定**：重复计数与长将判断只依赖局面里的历史，悔棋、恢复存档后判定照旧 → Task 1（纯函数）、Task 4 存档测试。
4. **人执黑**：棋盘翻转、AI 先走（红先） → Task 3、4 测试。
5. **引擎崩溃恢复**：引擎在两次请求之间崩溃，下一次请求立刻报错（AIClient 随即重建 worker），不要等 30 秒超时 → Task 2 测试。

---

## 文件结构

```
src/games/xiangqi/
  engine.ts(+test)          # 局面、走法生成、合法性、终局判定、perft
  xiangqi.node.test.ts      # 与真实引擎逐步比对走法集合；强档自对弈胜弱档
  XiangqiBoard.tsx/.module.css(+test)
  Xiangqi.tsx/.module.css(+test)
src/games/fairy/
  fairySession.ts(+test)    # 改：引擎 abort 后会话失效，后续请求立即失败
  fairyWorker.ts(+test)     # 新：worker 消息处理逻辑（可注入 load/post，便于测试）
  fairy.worker.ts           # 改：只做接线
src/games/go/katagoSession.ts(+test)  # 改：同样的 abort 失效处理
```

---

### Task 1: 象棋规则

**Files:** Create `src/games/xiangqi/engine.ts`、`engine.test.ts`

**Interfaces:**
- Produces：
  ```ts
  export type Square = string;                 // 'a1'…'i10'
  export type XiangqiPiece = { type: 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p'; color: 'r' | 'b' };
  export interface XiangqiPosition {
    cells: string[];      // 90 格，'' 或 Fairy FEN 字母（大写红：K A B N R C P；小写黑），index = (10 - rank) * 9 + file
    turn: 0 | 1;          // 0 红 1 黑
    moves: string[];      // 开局起的 UCI 着法
    keys: string[];       // 重复判定键（棋子布局 + 走方），含当前局面
    checks: boolean[];    // checks[i]：moves[i] 走完后对方被将军
    quiet: number;        // 距上次吃子的步数
  }
  export function createXiangqi(): XiangqiPosition;
  export const xiangqiRules: Rules<XiangqiPosition, string>;   // 含 moveCount
  export function legalMoves(p: XiangqiPosition): string[];
  export function legalTargets(p: XiangqiPosition, from: Square): { to: Square; capture: boolean }[];
  export function piecesOf(p: XiangqiPosition): Map<Square, XiangqiPiece>;
  export function checkedKing(p: XiangqiPosition): Square | null;
  export function perft(p: XiangqiPosition, depth: number): number;
  ```
- outcome（按顺序）：无合法着法 → 走方负，reason `'checkmate'`（被将军）或 `'stalemate'`（困毙）；当前键出现 ≥3 次 → 取首次出现以来的着法，若恰有一方的每一步都将军则该方负 `'perpetual-check'`，否则和 `'repetition'`；`quiet >= 120` → 和 `'sixty-move'`。

- [ ] **Step 1：失败测试**：`初始局面 perft 1–3 为 44 / 1920 / 79666`；`马蹩腿`（马前有子时对应两个目标不在可走点）；`象塞眼、象不过河`；`士、将不出九宫`；`炮隔一子吃子、不隔子不能吃`；`兵过河前只能前进、过河后可横走、不能后退`；`将帅照面非法`（构造两将同列只隔一子，走开该子返回 null）；`将死`；`困毙判负`（构造局面：轮到黑方、未被将军、无子可动 → `{winner:0, reason:'stalemate'}`）；`红方长将判负`（构造一个车来回将军、黑将来回躲的局面，循环两轮 → `{winner:1, reason:'perpetual-check'}`）；`双方都不是每步将军 → 三次重复判和`；`60 回合判和`（quiet 119 时走一步非吃子 → sixty-move）；`legalTargets` 标出 capture；`checkedKing`；非法、乱码着法返回 null。测试辅助 `fromBoard(rows: string[], turn)` 用 10 行 9 字符的文本构造局面（`.` 为空）。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/xiangqi/engine.test.ts`
- [ ] **Step 3：实现**（伪合法走法 + 过滤"走后己方被将或两将照面"）
- [ ] **Step 4：运行确认通过**（perft 3 应在 2 秒内）
- [ ] **Step 5：提交** `feat(xiangqi): 象棋规则（困毙判负、长将判负、重复与 60 回合判和）`

### Task 2: 与引擎交叉验证 + 引擎崩溃恢复

**Files:** Create `src/games/xiangqi/xiangqi.node.test.ts`、`src/games/fairy/fairyWorker.ts`、`fairyWorker.test.ts`；Modify `src/games/fairy/fairySession.ts(+test)`、`src/games/fairy/fairy.worker.ts`、`src/games/go/katagoSession.ts(+test)`

**Interfaces:**
- `fairyWorker.ts`：`export function serveFairy(scope: { onmessage; postMessage }, load: (alive: () => void) => Promise<FairySession>): void`，即现 `fairy.worker.ts` 的消息处理（保活节流 1 秒、按 id 中止、加载失败清缓存重试）原样搬入；`fairy.worker.ts` 只剩下载与 `serveFairy(self, load)`。
- 两个会话：factory 的 `onAbort` 触发后记下错误，之后每个请求立即以该错误失败（KataGo 的 `analyze`、Fairy 的 `bestMove`）。

- [ ] **Step 1：失败测试**
  - `fairySession.test.ts`：`引擎 abort 后，后续请求立即失败`（假 factory 暴露 `onAbort`，调用后 `bestMove` 在 50ms 内 reject）。
  - `katagoSession.test.ts`：同名测试。
  - `fairyWorker.test.ts`（假 scope + 假 load）：`下载中被取消的请求不回消息，下一请求正常返回`；`加载失败回 error，下一请求重新加载`；`下载期间每秒最多一次保活`（fake timers）。
  - `xiangqi.node.test.ts`（真实引擎，`public/fairy-stockfish/` 不存在则 skip）：`走法集合与引擎一致`——用种子随机数走 3 局各 60 步，每步把 `legalMoves(p)` 与引擎 `position startpos moves … ; go perft 1` 输出的着法集合比较（直接用 factory 收发，不经 FairySession）；`Skill 20 执红执黑各一局都胜 Skill -20`（movetime 30ms，最多 300 步，用 `xiangqiRules` 判终局，断言胜方）。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/fairy src/games/go/katagoSession.test.ts src/games/xiangqi`
- [ ] **Step 3：实现**
- [ ] **Step 4：运行确认通过**；`npm run lint` 通过
- [ ] **Step 5：提交** `fix(ai): 引擎崩溃后请求立即失败；worker 逻辑可测；象棋规则与引擎交叉验证`

### Task 3: 象棋棋盘组件

**Files:** Create `src/games/xiangqi/XiangqiBoard.tsx`、`XiangqiBoard.module.css`、`XiangqiBoard.test.tsx`；Modify `src/i18n/{zh,en}.json`（`xiangqi.river`：楚河 汉界 / River）

**Interfaces:**
- Produces：`XiangqiBoard({ position, orientation: 'red' | 'black', disabled, label, announce, onMove(uci) })`
- 画法：viewBox `0 0 9 10`，交叉点在 `(col + 0.5, row + 0.5)`；10 条横线；竖线两端的整条、中间 7 条在河界断开；两个九宫画斜线；河界中间写 `xiangqi.river`。棋子：圆 r=0.44，底色 `--color-surface-card`，红子描边与文字 `--color-error`、黑子 `--color-ink`，汉字按上面的映射。高亮同国际象棋：上一手起止点、选中子、被将军的将帅（`data-last`、`data-check`），可走点小圆点 / 可吃圆环（`data-target`）。棋子元素带 `data-piece`（如 `rR`、`bk`）与 `data-square`。
- 交互：点当前走方的子选中；点可走点 `onMove(from + to)`；点其他处取消；局面变化时选中作废（与 ChessBoard 一样派生，不在 effect 里 setState）。

- [ ] **Step 1：失败测试**（rect mock 宽 360、高 400，每格 40px）：`点红车显示可走点，点目标回调 h1h2 这类 UCI`（起始局面 i1 车可走 i2、i3）；`点黑子不选中`；`马蹩腿的点不出现`；`orientation=black 时 a1 在右上角`；`被将军的帅有 data-check`；`disabled 时无反应`；`红兵显示"兵"、黑卒显示"卒"`。
- [ ] **Step 2–4：确认失败 → 实现 → 通过**
- [ ] **Step 5：提交** `feat(xiangqi): 棋盘组件（河界、九宫、汉字棋子、点选走子、翻转）`

### Task 4: 象棋页面与接入

**Files:** Create `src/games/xiangqi/Xiangqi.tsx`、`Xiangqi.module.css`、`Xiangqi.test.tsx`；Modify `src/App.tsx`、`src/pages/HomePage.tsx`、`src/pages/HistoryPage.tsx`、`src/i18n/{zh,en}.json`

**Interfaces:**
- 结构照搬 `src/games/chess/Chess.tsx`：`AI_LEVELS` 同国际象棋；存储键 `boardGameConfig:xiangqi`、`boardGameSave:xiangqi`；可选 `createAi` prop 供测试；人执黑时 orientation `'black'`；信息行有"将军！"提示；终局弹窗原因 `xiangqi.reason.*`。
- i18n：`home.xiangqi`（中国象棋 / Xiangqi；将死对方的将帅 / Checkmate the general）；`xiangqi.title`、`red`/`black`（红方 黑方 / Red Black）、`boardLabel`、`check`（将军！/ Check!）、`reason.{checkmate,stalemate,perpetual-check,repetition,sixty-move}`（将死 困毙 长将判负 三次重复 60 回合无吃子 / Checkmate, No legal moves, Perpetual check, Threefold repetition, Sixty-move rule）。首页卡片图标用文字 `帥`（没有合适的 emoji）。路由 `/xiangqi`；历史页加页签（`SIDES.xiangqi` 已有）。

- [ ] **Step 1：失败测试**：`同屏走出将死，黑方胜并记入历史`（用最短的已知杀法或从存档恢复到杀前一步）；`没有跨源隔离时人机不能开局`；`人执黑：AI 先走、棋盘翻转`；`离开后回来继续上局`；`AI 回非法着法显示 AI 出错`。
- [ ] **Step 2–3：确认失败 → 实现**
- [ ] **Step 4：全量验证** — `npx tsc -b && npm run lint && npx vitest run && npm run build`
- [ ] **Step 5：提交** `feat(xiangqi): 中国象棋页面、路由、首页卡片与历史记录`

### Task 5: 文档、部署与试玩

- [ ] README：加"中国象棋"小节（规则口径、长将与困毙、难度、AI 与国际象棋共用引擎）、目录、路由、存储键；开发计划勾掉 M4。THIRD_PARTY_NOTICES：Fairy-Stockfish 一节去掉"将来的"。提交 `docs: README 加入中国象棋`。
- [ ] 请用户部署（只需 rsync），curl 确认 `/games/xiangqi` 200；请用户试玩。
