# 棋类 M3：国际象棋 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增国际象棋：完整 FIDE 规则（chess.js），同屏对战与 5 档人机（自编译 Fairy-Stockfish WASM），点选走子、升变选子、自动存档、战绩与历史。

**Architecture:** 规则用 chess.js 包成 `Rules<ChessPosition, string>`（着法为 UCI 字符串）。AI 是从源码自编译的 Fairy-Stockfish（多线程 WASM，运行在 Web Worker，UCI 协议），封装成与变体无关的 `FairyAI`，M4 中国象棋直接复用。棋盘是新的 8×8 方格 SVG 组件（点选起点 → 显示可走点 → 点终点；升变弹出选子）。

**Tech Stack:** React 19、TypeScript 6、Vite 8、Vitest；chess.js 1.4.0（BSD-2）；Fairy-Stockfish（GPL-3，fairy-stockfish/fairy-stockfish.wasm @ `718ebc6801702408f6650598cc52bcf87946696c`）；Emscripten 4.0.21（M2 已装在 `.external/emsdk`）。

**Spec:** `docs/superpowers/specs/2026-12-20-board-games-design.md`（6.3 国际象棋、7 跨源隔离、9 风险 R1/R5）

## Global Constraints

- 许可证：项目 GPL-3.0-or-later；新增第三方组件写进 `THIRD_PARTY_NOTICES.md`，引擎产物附 `NOTICE.txt`。
- 引擎从源码编译、产物提交进仓库（`public/fairy-stockfish/`），构建可重现（两次构建 sha256 一致）。
- 不带 NNUE（官方网络 47.7 MB）：`nnue=no embedded_nnue=no`；`wasm_simd=no`（SIMD 只给 NNUE 用，关掉兼容更多浏览器）。
- 规则口径（spec 6.3）：王车易位、吃过路兵、升变、将死、逼和、子力不足；**三次重复与 50 回合自动判和**。
- 人机需要跨源隔离（已在 nginx 与 vite 配好）；没有时人机不能开局、双人照常。
- 文案中英双语；颜色只用 `tokens.css` 变量。
- 棋子图形：lichess cburnett（Colin M.L. Burnett，GPLv2+，见 lila `COPYING.md`）。

## Review Focus

1. **升变**：人走到底线必须选子，取消选子则局面不变；AI 给出 `e7e8q` 这类带升变的着法能正确落子；存档恢复时升变着法能重放 → Task 3、4、5 测试。
2. **特殊走法的点选**：王车易位点王走两格、吃过路兵的目标格都出现在可走点里并能走 → Task 4 测试。
3. **人执黑**：棋盘翻转（黑方在下，坐标标签随之翻转），AI 先走 → Task 4、5 测试。
4. **自动判和**：三次重复、50 回合、子力不足、逼和都以正确原因结束并记入历史 → Task 3、5 测试。
5. **引擎异常**：引擎回 `bestmove (none)` 或非法着法时显示"AI 出错"而不是卡住或崩溃；中途悔棋/新局时旧搜索被 stop 且结果丢弃 → Task 2 测试。

---

## 文件结构

```
scripts/
  build-fairy-stockfish-wasm.sh   # 拉取固定 commit、打补丁、编译、写 NOTICE/SHA256SUMS
  fairy-stockfish-utils.h         # 替换 src/emscripten/utils.h：线程安全输入队列 + 导出 fsf_input
  fairy-smoke.mjs                 # Node 冒烟测试
public/fairy-stockfish/           # fairy-stockfish.js / .wasm / NOTICE.txt / SHA256SUMS（提交）
src/games/board-common/download.ts(+test)   # 由 go/ 移来：带进度下载（围棋、Fairy 共用）
src/games/fairy/
  fairySession.ts(+test)          # UCI 收发、搜索串行化、stop
  fairy.worker.ts                 # worker：下载引擎、按请求搜索、保活
  fairyAI.ts                      # 主线程侧 MoveSource（变体无关）
  fairy.node.test.ts              # 真实引擎集成测试
src/games/chess/
  engine.ts(+test)                # chess.js 适配：ChessPosition、chessRules、legalTargets 等
  pieces/*.svg                    # cburnett 12 个棋子
  ChessBoard.tsx/.module.css(+test)
  Chess.tsx/.module.css(+test)    # 页面
```

---

### Task 1: 从源码编译 Fairy-Stockfish WASM

**Files:** Create `scripts/build-fairy-stockfish-wasm.sh`、`scripts/fairy-stockfish-utils.h`、`scripts/fairy-smoke.mjs`、`public/fairy-stockfish/*`；Modify `package.json`（scripts）

**Interfaces:**
- Produces：`public/fairy-stockfish/fairy-stockfish.js`（ES 模块，默认导出 `FairyStockfish(options) => Promise<Module>`）、`fairy-stockfish.wasm`、`NOTICE.txt`、`SHA256SUMS`。Module 用法：`options.print(line)` 收 UCI 输出；`mod.ccall('fsf_input', null, ['string'], [line])` 送一行命令。`options.wasmBinary` 可传预下载的 wasm。
- npm scripts：`build:fairy`（source emsdk 后跑脚本）、`smoke:fairy`。

- [ ] **Step 1：`fairy-stockfish-utils.h`**：`fsf_io` 命名空间下 `inline` 的 mutex / condition_variable / `deque<string>`；`extern "C" EMSCRIPTEN_KEEPALIVE inline void fsf_input(const char*)` 入队并 notify；`inline void emscripten_utils_getline(std::string&)` 阻塞出队。文件头注明"puzzle-games 补丁：取代 ASYNCIFY + 自定义 worker 消息，适配 Emscripten 4.x"。
- [ ] **Step 2：构建脚本**（bash，`set -euo pipefail`）：
  - 要求 `emcc --version` 含 `4.0.21`，否则退出。
  - `.external/fairy-stockfish`：不存在则 `git init` + `git fetch --depth=1 https://github.com/fairy-stockfish/fairy-stockfish.wasm.git 718ebc6801702408f6650598cc52bcf87946696c` + checkout；存在则 `git checkout -- .` 清掉上次补丁，并校验 HEAD 等于该 commit。
  - 补丁：复制 `scripts/fairy-stockfish-utils.h` 覆盖 `src/emscripten/utils.h`；`sed` 删掉 `src/Makefile` 中的 ` -fexperimental-new-pass-manager`。
  - `make -C src clean`，然后 `make -C src -j"${JOBS:-8}" build ARCH=wasm nnue=no embedded_nnue=no wasm_simd=no EXE=fairy-stockfish.js EM_LDFLAGS="…"`，EM_LDFLAGS 精确为：
    `-s MODULARIZE=1 -s EXPORT_ES6=1 -s EXPORT_NAME=FairyStockfish -s ENVIRONMENT=web,worker,node -pthread -s PROXY_TO_PTHREAD=1 -s EXIT_RUNTIME=1 -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=134217728 -s MAXIMUM_MEMORY=1073741824 -s EXPORTED_FUNCTIONS=_main,_fsf_input -s EXPORTED_RUNTIME_METHODS=ccall -s ALLOW_UNIMPLEMENTED_SYSCALLS -O3`
  - 产物复制到 `public/fairy-stockfish/`；`NOTICE.txt` 依次拼接：Fairy-Stockfish `Copying.txt`（GPL-3）与 `AUTHORS`、Emscripten `LICENSE`、musl `system/lib/libc/musl/COPYRIGHT`，再加一段说明"源码：上述仓库与 commit；本项目补丁：scripts/fairy-stockfish-utils.h 与构建参数"。编译前 `grep -il copyright` 扫一遍 `src/*.cpp src/*.h src/syzygy src/nnue`，若有非 Stockfish 作者的版权块，一并收入并在台账记录。
  - 写 `SHA256SUMS`（js、wasm）。
- [ ] **Step 3：冒烟测试 `scripts/fairy-smoke.mjs`**（参照 `scripts/katago-smoke.mjs` 的 PASS/FAIL 输出与退出码）：`uci` → `uciok`；chess 与 xiangqi 各在 Skill -20 / 20、movetime 100 / 2000 下返回 `bestmove`（耗时与 movetime 误差 < 300ms）；`go infinite` 后 300ms `stop` 在 1 秒内返回 `bestmove`。
- [ ] **Step 4：运行** `npm run build:fairy && npm run smoke:fairy`；Expected：全部 PASS。再跑一次 `npm run build:fairy`，`SHA256SUMS` 不变（可重现）。
- [ ] **Step 5：提交** `build(chess): 从 Fairy-Stockfish 源码编译 WASM 引擎（不带 NNUE）`

### Task 2: Fairy-Stockfish 接入层（变体无关）

**Files:** Move `src/games/go/download.ts(+test)` → `src/games/board-common/`（围棋 worker 改 import）；Create `src/games/fairy/fairySession.ts`、`fairySession.test.ts`、`fairy.worker.ts`、`fairyAI.ts`、`fairy.node.test.ts`

**Interfaces:**
- Consumes：Task 1 的模块；`AIClient`（`cancelByMessage`、`{id, alive}` 保活）；`fetchBytes`。
- Produces：
  ```ts
  // fairySession.ts
  export interface FairySearch { variant: string; moves: string[]; skill: number; movetimeMs: number }
  export interface FairySession {
    bestMove(s: FairySearch): Promise<string>;   // 返回 UCI 着法；'(none)' 时 reject Error('no move')
    stop(): void;                                // 结束当前搜索（其 bestMove 仍会 resolve）
  }
  export function startFairy(factory: FairyFactory, wasmBinary?: Uint8Array): Promise<FairySession>;
  // fairyAI.ts
  export interface FairyLevel { skill: number; movetimeMs: number }
  export class FairyAI<P> implements MoveSource<P, string> {
    constructor(variant: string, movesOf: (p: P) => string[], levels: Record<Level, FairyLevel>);
  }
  ```
- 会话行为：启动时发 `uci` 等 `uciok`；每次搜索发 `setoption name UCI_Variant value <variant>`（与上次不同时）、`setoption name Skill Level value <skill>`、`position startpos moves …`、`go movetime <ms>`，等 `bestmove`。**搜索串行**：上一次未返回 `bestmove` 前，新请求排队。
- worker 协议同围棋：`{id, position: FairySearch, level}` → `{id, move}`/`{id, error}`；`{id, cancel:true}` → 若该 id 正在搜索则 `stop`，若仍在排队则移出队列；下载期间每秒最多一次 `{id, alive:true}`。引擎路径 `${BASE_URL}fairy-stockfish/`，`wasmBinary` 由 worker 用 `fetchBytes` 预下载。
- `FairyAI`：`AIClient` 选项 `{ timeoutMs: 30_000, cancelByMessage: true }`；`request(p, level)` 发 `{variant, moves: movesOf(p), ...levels[level]}`。

- [ ] **Step 1：失败测试 `fairySession.test.ts`**（假 factory：`ccall` 收到 `go` 时按脚本回 `info …` 与 `bestmove`，参照 `go/katagoSession.test.ts`）：`返回 bestmove 的着法`、`变体相同时不重复发 UCI_Variant`、`第二次请求等第一次 bestmove 后才发 go`（断言发出的命令序列）、`bestmove (none) 时 reject`、`stop 发出 stop 命令`。
- [ ] **Step 2：失败测试 `fairy.node.test.ts`**（`// @vitest-environment node`，`public/fairy-stockfish/` 不存在则 skip，加载方式同 `go/katago.node.test.ts`，传 `wasmBinary`）：
  - `chess：Skill 20 执白执黑各一局都不输 Skill -15`（双方 movetime 100，最多 200 手，用 chess.js 判终局；断言强方胜或和）。
  - `stop 在 1 秒内结束 movetime 60000 的搜索`。
- [ ] **Step 3：运行确认失败** — `npx vitest run src/games/fairy`
- [ ] **Step 4：实现** 移动 `download.ts`；写 `fairySession.ts`、`fairy.worker.ts`、`fairyAI.ts`。
- [ ] **Step 5：运行** `npx vitest run src/games/fairy src/games/go src/games/board-common`；Expected：PASS。
- [ ] **Step 6：提交** `feat(fairy): Fairy-Stockfish 会话、worker 与 FairyAI（国际象棋、象棋共用）`

### Task 3: 国际象棋规则（chess.js 适配）

**Files:** Create `src/games/chess/engine.ts`、`engine.test.ts`；Modify `package.json`（`chess.js@1.4.0` 依赖）

**Interfaces:**
- Produces：
  ```ts
  export type Square = string;                       // 'a1'…'h8'
  export interface ChessPosition {
    fen: string;
    moves: string[];     // 开局起的 UCI 着法（引擎与存档用）
    keys: string[];      // 重复判定键 = FEN 前 4 段，含当前局面
  }
  export type ChessPiece = { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' };
  export function createChess(): ChessPosition;
  export const chessRules: Rules<ChessPosition, string>;   // 着法为 UCI，如 'e2e4'、'e7e8q'；含 moveCount
  export function piecesOf(p: ChessPosition): Map<Square, ChessPiece>;
  export function legalTargets(p: ChessPosition, from: Square): { to: Square; capture: boolean; promotion: boolean }[];
  export function checkedKing(p: ChessPosition): Square | null;
  export function sanOf(p: ChessPosition, uci: string): string;   // 播报用（在 p 上走 uci 的 SAN）
  ```
- outcome：将死 `{winner: 不在走方, reason:'checkmate'}`；和棋 `winner:null`，reason 依次判 `'stalemate' | 'insufficient' | 'repetition'（当前键在 keys 中出现 ≥3 次）| 'fifty-move'（FEN 半回合计数 ≥100）`。`toMove`：白 0、黑 1。

- [ ] **Step 1：失败测试**：`开局 20 种着法`（`a2a3` 合法、`e2e5` 返回 null、空串/乱码返回 null）；`王车易位`（FEN `r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1`，`e1g1` 后车到 f1）；`吃过路兵`（白兵 e5、黑走 d7d5 后 `e5d6` 合法并吃掉 d5）；`升变必须带子`（`e7e8` 返回 null，`e7e8n` 得到马）；`将死`（愚人将死 `f2f3 e7e5 g2g4 d8h4` → `{winner:1, reason:'checkmate'}`）；`逼和`（`k7/8/1Q6/8/8/8/8/K7 b` 局面 → stalemate）；`子力不足`；`三次重复`（双方马来回 `g1f3 g8f6 f3g1 f6g8` 两轮 → repetition）；`50 回合`（FEN 半回合 99，再走一步非吃子非兵 → fifty-move）；`legalTargets` 对 e1 王在易位局面含 g1、c1，对升变兵标 `promotion:true`；`checkedKing` 在愚人将死后为 `e1`；`moveCount` 等于 moves.length。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/chess/engine.test.ts`
- [ ] **Step 3：实现**（每次 `play` 用 `new Chess(fen)` 走一步，非法捕获异常返回 null；UCI 解析为 from/to/promotion）
- [ ] **Step 4：运行确认通过，提交** `feat(chess): 国际象棋规则（chess.js）与自动判和`

### Task 4: 国际象棋棋盘组件

**Files:** Create `src/games/chess/ChessBoard.tsx`、`ChessBoard.module.css`、`ChessBoard.test.tsx`、`pieces/{w,b}{K,Q,R,B,N,P}.svg`（从 `lichess-org/lila` 的 `public/piece/cburnett/` 取，原样不改）

**Interfaces:**
- Consumes：Task 3 的 `piecesOf`、`legalTargets`、`checkedKing`。
- Produces：
  ```ts
  export function ChessBoard(props: {
    position: ChessPosition;
    orientation: 'white' | 'black';   // 哪方在下
    disabled: boolean;
    label: string;                    // svg aria-label
    announce: string;                 // aria-live
    onMove(uci: string): void;
  }): JSX.Element;
  ```
- 行为：点己方（当前走方）棋子 → 选中并显示可走点（空格小圆点、可吃格圆环）；点可走点 → `onMove`；点别的己方棋子换选中；点其他处取消。走到升变格时弹出选子（后、车、象、马，用该方颜色的图），选中后 `onMove('e7e8q')`，点"取消"或选子框外则不走。上一手起止格淡色高亮（由 `position.moves` 最后一项得出），被将军的王所在格用 `--color-error` 高亮。四边坐标标签随 orientation 翻转。棋子用 `<image href>`（Vite 导入 svg 得到 URL）。`disabled` 时不响应。

- [ ] **Step 1：失败测试**（`getBoundingClientRect` mock 为 400×400，每格 50px；点击按屏幕坐标换算格子）：`点己方棋子显示可走点`（e2 → 有 2 个 `[data-target]`）；`点可走点回调 UCI`；`点对方棋子不选中`；`升变弹出选子，选马回调 e7e8n`；`取消选子不回调`；`易位：点 e1 再点 g1 回调 e1g1`；`orientation=black 时 a1 在右上角`（点右上角格选中 a1 上的棋子）；`被将军的王格有 [data-check]`；`disabled 时点击无反应`。
- [ ] **Step 2：运行确认失败**
- [ ] **Step 3：实现**
- [ ] **Step 4：运行确认通过，提交** `feat(chess): 棋盘组件（点选走子、升变选子、翻转、将军高亮）`

### Task 5: 国际象棋页面与接入

**Files:** Create `src/games/chess/Chess.tsx`、`Chess.module.css`、`Chess.test.tsx`；Modify `src/App.tsx`、`src/pages/HomePage.tsx`、`src/pages/HistoryPage.tsx`、`src/i18n/zh.json`、`src/i18n/en.json`、`src/games/go/Go.tsx`（改用通用 needIsolation 文案）

**Interfaces:**
- Consumes：Task 2 `FairyAI`、Task 3、Task 4；`useBoardGame`（`saveKey`）、`GameSetup`（`startDisabled`）、`GameControls`、`Modal`、`useLocalStorage`。
- 难度（常量放 `Chess.tsx` 顶部，"按试玩调整"）：`{1:{skill:-15,movetimeMs:200}, 2:{skill:-5,movetimeMs:300}, 3:{skill:3,movetimeMs:500}, 4:{skill:10,movetimeMs:1000}, 5:{skill:20,movetimeMs:2000}}`。
- 存储键：`boardGameConfig:chess`（默认 `{mode:'pve', humanPlayer:0, level:2}`）、`boardGameSave:chess`。
- `Chess` 组件接受可选 `createAi?: () => MoveSource<ChessPosition, string>`（仅测试用）。
- i18n：`home.chess`（国际象棋 / Chess；将死对方的王 / Checkmate the king）；`chess`：`title`、`white`/`black`（白方 黑方 / White Black）、`boardLabel`、`promote`（升变为 / Promote to）、`cancel`（取消 / Cancel）、`reason.{checkmate,stalemate,insufficient,repetition,fifty-move}`（将死 逼和 子力不足 三次重复 50 回合规则 / Checkmate Stalemate Insufficient material Threefold repetition Fifty-move rule）；`boardGame.needIsolation` 取代 `go.needIsolation`（文案不变）。
- 页面：人执黑时棋盘 orientation 为 black；信息行显示难度、轮到谁、"将军"提示（`chess.check`：将军！/ Check!）、人机战绩；终局弹窗同五子棋（原因 `chess.reason.*` 或认输）。首页卡片图标 `♞`，路由 `/chess`，历史页加"国际象棋"页签。

- [ ] **Step 1：失败测试 `Chess.test.tsx`**：`同屏愚人将死弹出黑方胜并记入历史`；`升变流程`（构造方式：pvp 下按着法序列走到升变前一步——用 `localStorage` 写入 `boardGameSave:chess` 存档恢复到升变前局面，再点兵与底线格、选后 → 底线出现后）；`没有跨源隔离时人机不能开局`；`人执黑：AI 先走、棋盘翻转`（假 AI 回 `e2e4`）；`离开后回来继续上局`；`AI 回非法着法显示 AI 出错`。
- [ ] **Step 2：运行确认失败**
- [ ] **Step 3：实现**
- [ ] **Step 4：全量验证** — `npx tsc -b && npm run lint && npx vitest run && npm run build`；Expected：全部通过，`dist/fairy-stockfish/` 有引擎，`dist/assets/` 有独立 `fairy.worker-*.js`。
- [ ] **Step 5：提交** `feat(chess): 国际象棋页面、路由、首页卡片与历史记录`

### Task 6: 文档、部署与试玩

**Files:** Modify `README.md`、`THIRD_PARTY_NOTICES.md`

- [ ] **Step 1：文档**：README 加"国际象棋"（规则口径、自动判和、点选与升变、5 档难度对应 Skill/时间、引擎不带 NNUE 的原因、`npm run build:fairy` 重新编译）；目录结构、路由、存储键；开发计划勾掉 M3。`THIRD_PARTY_NOTICES.md` 加 chess.js（BSD-2，运行时依赖表）、Fairy-Stockfish（GPL-3，commit）、cburnett 棋子（GPLv2+）、musl、Emscripten 运行时，指向 `public/fairy-stockfish/NOTICE.txt`。
- [ ] **Step 2：提交** `docs: README 与第三方声明加入国际象棋和 Fairy-Stockfish`
- [ ] **Step 3：请用户部署**（只需 rsync，跨源隔离头已在）；部署后 curl 确认 `/games/chess` 200、`/games/fairy-stockfish/fairy-stockfish.wasm` 为 `application/wasm`。
- [ ] **Step 4：请用户试玩**：入门档能赢；大师档有挑战；升变、易位、过路兵在真机上能点；手机上每步等待可接受。
