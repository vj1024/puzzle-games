# 棋类游戏 M2（围棋）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** 加入可玩的围棋：9/13/19 路，中国规则数子、贴 7.5、禁自杀、全局同形禁着；双方连续停一手后进入点目（自动标死子 + 手动修正）；双人同屏 + 5 档 KataGo AI。

**Architecture：** 规则是自研纯函数引擎（Zobrist 哈希判超级劫），接入 M1 的 `useBoardGame`；为点目阶段给 `Rules` 加一个可选的 `awaitingHumans`。AI 是 **从 KataGo 官方源码自行编译** 的 WASM（analysis 命令），在 Web Worker 里以 JSON 行协议驱动；取消 AI 时发 KataGo 的 `terminate`，不杀 worker。棋盘 SVG 从五子棋抽成公共的 `GridBoard`。

**Tech Stack：** 同 M1；另加 Emscripten 4.0.21、Eigen 3.4.0（仅构建期），KataGo rev `0dc9b4d84cb0f48deac406c6cd97acc532fb0185`，网络 `g170-b6c96-s175395328-d26788732.bin.gz`。

**Spec：** `docs/superpowers/specs/2026-12-20-board-games-design.md`（6.2 围棋、7.2 AI、7.3 跨源隔离、8 难度、9 R2/R3）

## R2 验证结论（2026-12-20，计划的事实依据）

- web-katrain（MIT）的 `native/build.py` 可把 KataGo 的 analysis/gtp 前端编译成 WASM；编译参数含 `-pthread`、`-sPROXY_TO_PTHREAD`，**运行需要跨源隔离（COOP/COEP）和安全上下文**（`localhost` 算安全上下文）。
- 用户决定：**自己从源码编译**，不使用 web-katrain 提交的二进制。
- `g170-b6c96` 网络文件位于 KataGo 仓库 `cpp/tests/models/`，按仓库 MIT 许可授权。
- Node 实测（服务器 CPU、单搜索线程，web-katrain 的同源构建）：首次加载 0.4 s；visits=1 约 12 ms；50 约 0.5 s；300 约 2.5 s；RSS 190 MB。`overrideSettings: { maxTime }` 生效；`{ action: 'terminate', terminateId }` 约 10 ms 停止并返回已有结果。

## Global Constraints

- 许可证 GPL-3.0-or-later；新增第三方（KataGo MIT、Eigen MPL-2.0、zlib、tclap MIT、filesystem MIT、Emscripten 运行时 MIT）写入 `THIRD_PARTY_NOTICES.md`，并随产物提供 `public/katago/NOTICE.txt`。
- 纯静态部署于 `/games/`，不引入后端、不引用外部域名资源；引擎和网络文件放在 `public/katago/`，随站点分发。
- `/games/` 必须返回 `Cross-Origin-Opener-Policy: same-origin` 和 `Cross-Origin-Embedder-Policy: require-corp`（dev/preview 服务器和 nginx 都要）。
- 引擎只在需要 AI（人机走子或点目自动判断）时才下载和创建；首页、其他游戏不受影响。
- AI 计算只在 Web Worker 中；主线程不跑搜索。
- 难度固定 5 档；围棋：1 入门、2 初级为策略网络采样（不搜索），3 中级取策略最优，4 高级约 50 次访问，5 大师约 300 次访问；4/5 档用 `maxTime` 封顶（手机，R3）。
- 规则：9/13/19 路；中国规则数子法（子 + 围住的空点），黑贴 7.5；禁自杀；禁全局同形（Zobrist）；双方连续停一手进入点目；可认输。
- 所有文案走 i18n（zh/en 同步）；样式只用 `tokens.css` 变量。
- 每个任务结束：`npx tsc -b`、`npm run lint`、`npx vitest run` 全通过再提交；提交身份用仓库 local 配置（VJ）。
- 构建工具和源码缓存放在 `.external/`（加入 `.gitignore`）；**编译产物 `public/katago/*` 提交进仓库**，使 `npm run build` 不依赖 Emscripten。

## Review Focus

1. **页面没有跨源隔离**（nginx 没加头、或用明文 HTTP 的非 localhost 地址访问）→ 人机模式给出明确提示且不能开局，双人模式照常可玩，页面不崩 → Task 7 测试。
2. **KataGo 给出的着法在本项目规则下非法**（超级劫、自杀与 KataGo 规则差异）→ 依次退到下一个候选，最后停一手，绝不落非法子 → Task 5 测试。
3. **引擎首次下载/点目自动判断期间悔棋、新对局、离开页面** → 旧结果丢弃，不得把旧局面的死子标记套到新局面 → Task 5、Task 7 测试。
4. **边角提子、一次提多块、"看似自杀但能提子"的着法** → 提子正确、着法合法 → Task 3 测试。
5. **点目中的双活/单官**（与两色都相邻的空点）不计入任何一方；被标为死子的棋子算对方的地 → Task 3 测试。

---

## 文件结构

| 文件 | 职责 |
|---|---|
| `scripts/build-katago-wasm.py` | 从 KataGo 官方源码编译 WASM（改编自 web-katrain `native/build.py`，MIT，文件头注明出处） |
| `scripts/katago-entry.cpp` | 浏览器 stdin 队列入口（改编自 web-katrain `native/entry.cpp`） |
| `scripts/katago-smoke.mjs` | Node 冒烟测试：加载产物、查询、maxTime、terminate |
| `public/katago/` | `katago.js`、`katago.wasm`、`g170-b6c96.bin.gz`、`NOTICE.txt`、`SHA256SUMS`（提交） |
| `src/games/board-common/aiClient.ts` | 新增"发消息取消"模式 |
| `src/games/board-common/types.ts`、`useBoardGame.ts` | `Rules.awaitingHumans` |
| `src/games/board-common/GridBoard.tsx`（+ `.module.css`）、`gridCoords.ts` | 通用 N 路 SVG 棋盘；五子棋迁移到它 |
| `src/games/go/engine.ts`、`zobrist.ts`、`scoring.ts` | 围棋规则、哈希、点目 |
| `src/games/go/katagoQuery.ts` | 纯函数：坐标换算、组查询、选着法、ownership→死子 |
| `src/games/go/katagoSession.ts` | 包装 Emscripten 模块的 JSON 行会话（worker 和 Node 测试共用） |
| `src/games/go/katago.worker.ts`、`goAI.ts` | worker 入口；主线程侧 `GoAI` |
| `src/games/go/Go.tsx`、`ScorePanel.tsx`（+ css） | 页面、点目面板 |

---

### Task 1: 从源码编译 KataGo WASM，开启跨源隔离

**Files:**
- Create: `scripts/build-katago-wasm.py`、`scripts/katago-entry.cpp`、`scripts/katago-smoke.mjs`、`public/katago/*`
- Modify: `.gitignore`（加 `.external/`）、`vite.config.ts`、`package.json`（脚本 `build:katago`、`smoke:katago`）

**Interfaces:**
- Produces：`public/katago/katago.js`（Emscripten ES 模块工厂，`-o` 直接输出为 `katago.js`，使它内部对自身和 `katago.wasm` 的引用一致）、`katago.wasm`、`g170-b6c96.bin.gz`。工厂参数与 web-katrain 相同：`{ arguments, preRun, print, printErr }`；导出 `FS`、`ccall('katago_input', null, ['string'], [line])`。

- [ ] **Step 1：准备构建环境（`.external/`）**
  - `git clone https://github.com/emscripten-core/emsdk .external/emsdk && .external/emsdk/emsdk install 4.0.21 && .external/emsdk/emsdk activate 4.0.21`
  - Eigen 3.4.0：下载 `https://gitlab.com/libeigen/eigen/-/archive/3.4.0/eigen-3.4.0.tar.gz` 到 `.external/`，计算 sha256，与 Homebrew 或 Debian 公布的 3.4.0 校验和比对一致后再解压；不一致就停下来问用户。
  - Expected：`emcc --version` 显示 4.0.21；`.external/eigen-3.4.0/Eigen/Dense` 存在。

- [ ] **Step 2：写构建脚本**
  - 通读 web-katrain 的 `native/build.py` 和 `native/entry.cpp`（106 行 + 60 行），改编为 `scripts/build-katago-wasm.py` / `scripts/katago-entry.cpp`，文件头写"Adapted from Sir-Teo/web-katrain (MIT)"及其版权行。
  - 改动只有：输出目录改为 `public/katago/`、输出文件名 `katago.js`；Eigen 路径默认 `.external/eigen-3.4.0`；KataGo 源码缓存 `.external/KataGo`（rev 固定 `0dc9b4d84cb0f48deac406c6cd97acc532fb0185`）；构建结束时从同一 KataGo checkout 拷贝 `cpp/tests/models/g170-b6c96-s175395328-d26788732.bin.gz` 为 `public/katago/g170-b6c96.bin.gz`；生成 `NOTICE.txt`（拼接 KataGo `LICENSE`、`cpp/external/tclap-1.2.5` 与 `filesystem-1.5.8` 的许可证、Eigen `COPYING.MPL2`、Emscripten `LICENSE`、zlib 许可证）；生成 `SHA256SUMS`。
  - 保留原脚本的两处补丁（Eigen 内联汇编开关、Emscripten 4.0.21 proxying.c 锁内通知）和 analysis.cpp 随机种子顺序补丁，并保留其版本检查。

- [ ] **Step 3：编译**
  Run: `source .external/emsdk/emsdk_env.sh && JOBS=4 python3 scripts/build-katago-wasm.py`
  Expected：`public/katago/` 下有 `katago.js`、`katago.wasm`（约 1.7 MB）、`g170-b6c96.bin.gz`（3,827,339 字节）、`NOTICE.txt`、`SHA256SUMS`。在 Ruling 里记下本次 `katago.wasm` 的 sha256，并与 web-katrain 提交的 `public/native/katago.wasm` 比对；**只记录**是否一致，不论结果都用自己编译的。

- [ ] **Step 4：冒烟测试 `scripts/katago-smoke.mjs`**
  用 Node 加载 `public/katago/katago.js`，把 `g170-b6c96.bin.gz` **原样**（不解压）写入虚拟文件系统 `/model.bin.gz`，以 `analysis -config /engine.cfg -model /model.bin.gz` 启动（配置同 R2 实测：`numSearchThreads=1`、`numAnalysisThreads=1`、`reportAnalysisWinratesAs=BLACK`、`logToStderr=true`）。依次断言并打印耗时：
  - 9 路空盘 `maxVisits:1, includePolicy, includeOwnership` → `policy.length === 82`、`ownership.length === 81`；
  - 19 路 `maxVisits:50` → `moveInfos[0].move` 是合法 GTP 坐标；
  - `maxVisits:5000, overrideSettings:{maxTime:0.5}` → 耗时 < 1000 ms；
  - 发 `maxVisits:5000` 后 300 ms 发 `terminate` → 1000 ms 内收到该 id 的结果。
  如果 KataGo 不能直接读 `.gz`，改为在 JS 里用 `DecompressionStream('gzip')` 解压，并写 Ruling。
  Run: `npm run smoke:katago`   Expected：四项全部 PASS，退出码 0。

- [ ] **Step 5：开发服务器加跨源隔离头**
  `vite.config.ts` 的 `server.headers` 和 `preview.headers` 都加 `Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Embedder-Policy: require-corp`。
  Run: `npm run build && (npx vite preview --port 4199 &) && sleep 2 && curl -sI http://localhost:4199/games/ | grep -i cross-origin`   Expected：两行头都在。

- [ ] **Step 6：提交**（`public/katago/*` 一并提交；`.external/` 不提交）
  `git commit -m "build(go): 从 KataGo 官方源码编译 WASM 引擎，开发服务器开启跨源隔离"`

---

### Task 2: AIClient 支持"发消息取消"

**Files:** Modify `src/games/board-common/aiClient.ts`、`aiClient.test.ts`、`src/games/gomoku/Gomoku.tsx`（如构造签名变化）

**Interfaces:**
- Produces：`new AIClient<P, M>(createWorker, options?: { timeoutMs?: number; cancelByMessage?: boolean })`（默认 `timeoutMs = 30_000`、`cancelByMessage = false`）。`cancelByMessage` 为 true 时，`cancel()` 拒绝当前请求并向 worker 发 `{ id, cancel: true }`，**不**终止 worker。

- [ ] **Step 1：失败测试**：`cancelByMessage 时 cancel 发取消消息且不终止 worker`（`posted` 最后一条为 `{ id, cancel: true }`，`terminated === 0`，promise reject `AI_CANCELLED`，下次 `request` 不新建 worker）；`默认模式行为不变`（现有用例改用新的 options 写法后全部通过）。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/board-common/aiClient.test.ts`
- [ ] **Step 3：实现**
- [ ] **Step 4：运行确认通过，提交** `feat(board-common): AIClient 支持发消息取消（不重启 worker）`

---

### Task 3: 围棋规则与点目

**Files:** Create `src/games/go/zobrist.ts`、`engine.ts`、`scoring.ts`、`testUtils.ts`、`engine.test.ts`、`scoring.test.ts`

**Interfaces:**
- Consumes：`Rules`、`GameOutcome`、`Player`（Task 2 前已存在）
- Produces：
  ```ts
  // engine.ts
  export type GoSize = 9 | 13 | 19;
  export const GO_SIZES: readonly GoSize[] = [9, 13, 19];
  export const KOMI = 7.5;
  export type GoStone = 0 | 1 | 2;                 // 空 / 黑 / 白
  export type GoPhase = 'play' | 'scoring' | 'ended';
  export type GoMove =
    | { type: 'play'; index: number }
    | { type: 'pass' }
    | { type: 'toggleDead'; index: number }        // 点目：切换 index 所在整块的死活
    | { type: 'setDead'; dead: number[] }          // 点目：整体设置死子（自动判断）
    | { type: 'resume' }                           // 点目：取消点目，继续对局
    | { type: 'score' };                           // 点目：确认结果
  export interface GoScore { black: number; white: number }   // white 已含贴目
  export interface GoPosition {
    size: GoSize;
    cells: GoStone[];          // 长 size*size，下标 = row*size+col
    moves: GoMove[];           // 只含 play / pass，按顺序；toMove = moves.length % 2
    captures: [number, number];// [黑提白子数, 白提黑子数]
    passes: number;            // 连续停一手次数（resume 后清零）
    hashes: string[];          // 开局起每个局面的 Zobrist 哈希（含当前）
    phase: GoPhase;
    dead: number[];            // 点目阶段被标为死子的点
    score: GoScore | null;     // phase === 'ended' 时有值
  }
  export function createGo(size: GoSize): GoPosition;
  export const goRules: Rules<GoPosition, GoMove>;   // awaitingHumans 在 Task 4 加入 Rules 类型后再补上
  export function groupAt(cells: GoStone[], size: GoSize, index: number): { stones: number[]; liberties: number[] };
  // zobrist.ts
  export function zobristKey(cells: GoStone[], size: GoSize): string;   // 两个 32 位哈希拼成的字符串
  // scoring.ts
  export function scoreArea(cells: GoStone[], size: GoSize, dead: number[]): { score: GoScore; owner: GoStone[] };
  // owner[i]：该点计入哪一方（0 = 都不计），供点目界面画地
  ```
- `outcome`：`phase === 'ended'` 时 `{ winner: score.black > score.white ? 0 : 1, reason: 'score' }`，否则 null。
- 着法合法性：`play` 只在 `phase === 'play'`、点为空时合法；先提掉无气的对方棋块，再检查己方棋块有气（否则自杀非法）；新局面的 Zobrist 键出现在 `hashes` 里则非法（全局同形）。`pass` 只在 play 阶段合法，`passes + 1 >= 2` 时进入 `scoring`。点目阶段的 4 种着法只在 `scoring` 阶段合法；`score` 计算 `scoreArea` 后进入 `ended`。
- Zobrist 表用固定种子的伪随机生成（同一局面在 worker 和主线程得到同一键）。

- [ ] **Step 1：失败测试**（`testUtils.ts` 提供 `pt(r, c, size)`、`positionFrom(size, rows: string[])`：用 `'X'` 黑、`'O'` 白、`'.'` 空的行字符串造局面，轮到黑）
  `engine.test.ts`：
  - `提子`：中央一颗白子被四面围住，黑下最后一气 → 白子被提，`captures[0] === 1`。
  - `边角提子`：角上白子两气被堵 → 被提。
  - `一次提两块`：一手同时让两块白子无气 → 两块都被提。
  - `自杀非法`：黑下到被白四面围住且不能提子的空点 → `play` 返回 null。
  - `看似自杀但能提子合法`：落点四周是白，但落下后提掉其中一块白 → 合法。
  - `打劫`：经典劫形，黑提劫后白立即回提 → null；白在别处走一手、黑应一手后白回提 → 合法。
  - `超级劫（三劫循环）`：构造重复全局局面的着法 → null（用 `zobristKey` 断言该局面已在 `hashes` 中）。
  - `连续两次停一手进入点目`，`点目阶段不能落子`，`resume 回到对局且 passes 清零`。
  - `toMove`：停一手也换手。
  `scoring.test.ts`：
  - `9 路简单终局`：左半黑、右半白，中间一列分界 → 黑 = 子 + 地，白 = 子 + 地 + 7.5，数值精确断言。
  - `死子算对方的地`：白地里一颗黑死子标为 dead → 该点和原空点都计白。
  - `双活单官不计`：与黑白都相邻的空点 `owner === 0`。
  - `score 着法结束对局`：`outcome` 为 `{ winner, reason: 'score' }`，胜方与分数一致。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/go`
- [ ] **Step 3：实现 `zobrist.ts`、`engine.ts`、`scoring.ts`**（数地：从每个空点做洪泛，区域只与一种颜色的活子相邻则归该色；死子先移除再数）
- [ ] **Step 4：运行确认通过，提交** `feat(go): 围棋规则（提子、禁自杀、超级劫）与中国规则数子`

---

### Task 4: `Rules.awaitingHumans`（点目阶段由人操作）

**Files:** Modify `src/games/board-common/types.ts`、`useBoardGame.ts`、`useBoardGame.test.tsx`

**Interfaces:**
- Produces：`Rules<P, M>` 新增可选 `awaitingHumans?(position: P): boolean`。为 true 时：不发 AI 请求；人机模式下 `move` 也接受人的操作（不看 `toMove`）；`isHumanTurn === true`；`aiThinking === false`。
- 本任务同时给 `goRules` 加上 `awaitingHumans: p => p.phase === 'scoring'`，并在 `go/engine.test.ts` 加一条 `点目阶段 awaitingHumans 为 true`。

- [ ] **Step 1：失败测试**（假规则加一个"暂停"状态：局面长度为 3 时 `awaitingHumans` 为 true）：`awaitingHumans 时不请求 AI`、`awaitingHumans 时人机模式也能由人走`、`离开 awaitingHumans 后轮到 AI 会继续请求`。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/board-common/useBoardGame.test.tsx`
- [ ] **Step 3：实现**
- [ ] **Step 4：运行确认通过，提交** `feat(board-common): Rules.awaitingHumans 支持点目等由人操作的阶段`

---

### Task 5: KataGo 接入（查询、会话、worker、GoAI）

**Files:** Create `src/games/go/katagoQuery.ts`、`katagoSession.ts`、`katago.worker.ts`、`goAI.ts`、`katagoQuery.test.ts`、`katago.node.test.ts`

**Interfaces:**
- Consumes：`GoPosition`、`GoMove`、`goRules`（Task 3）；`AIClient` 的 `cancelByMessage`（Task 2）；`public/katago/*`（Task 1）
- Produces：
  ```ts
  // katagoQuery.ts（纯函数）
  export function toGtp(index: number, size: GoSize): string;            // 列 A–T 跳过 I，行自下而上 1..size
  export function fromGtp(v: string, size: GoSize): GoMove;              // 'pass' → { type: 'pass' }
  export interface KataGoQuery { id: string; moves: [string, string][]; rules: 'chinese'; komi: number;
    boardXSize: number; boardYSize: number; maxVisits: number; includePolicy?: boolean; includeOwnership?: boolean;
    overrideSettings?: { maxTime?: number } }
  export function moveQuery(id: string, p: GoPosition, level: Level): KataGoQuery;
  export function ownershipQuery(id: string, p: GoPosition): KataGoQuery;   // maxVisits 50, includeOwnership
  export function pickMove(res: KataGoResponse, p: GoPosition, level: Level, random: () => number): GoMove;
  export function deadFromOwnership(p: GoPosition, ownership: number[]): number[];
  // katagoSession.ts
  export interface KataGoSession { analyze(q: KataGoQuery): Promise<KataGoResponse>; terminate(id: string): void }
  export function startSession(factory: EmscriptenFactory, model: Uint8Array): Promise<KataGoSession>;
  // goAI.ts
  export class GoAI implements MoveSource<GoPosition, GoMove> {
    deadStones(p: GoPosition): Promise<number[]>;
  }
  ```
- 档位常量（`katagoQuery.ts` 顶部命名常量，可按试玩调参）：
  - 1：`maxVisits 1`，在策略前 20 名中按 `p^(1/3)` 加权随机；2：前 10 名、`p^(1/1.5)`；3：策略最大值；
  - 4：`maxVisits 50`、`maxTime 2`；5：`maxVisits 300`、`maxTime 5`；取 `moveInfos[0]`。
  - 1~3 档：停一手不参与采样，除非它是策略最大值。
- `pickMove` 按偏好顺序逐个用 `goRules.play` 校验，跳过本项目规则下非法的点；全部非法则 `{ type: 'pass' }`。
- `deadFromOwnership`：按块取棋子 ownership 平均值（黑方视角，[-1, 1]）；黑块均值 < −0.5 或白块均值 > 0.5 判死。常量 `DEAD_THRESHOLD = 0.5`。
- worker 协议（经 `AIClient`，`cancelByMessage: true`，`timeoutMs: 60_000`）：`position` 字段传 `{ task: 'move' | 'ownership', position: GoPosition }`；收到 `{ id, cancel: true }` 时对该 id 发 KataGo `terminate` 并回 `{ id, error: 'cancelled' }`。worker 第一次收到请求时并行下载 `${import.meta.env.BASE_URL}katago/katago.js`（`import(/* @vite-ignore */ url)`）和网络文件，配置同 Task 1 冒烟测试；`numSearchThreads = 2`。
- `GoAI` 内部持有一个 `AIClient<{ task, position }, GoMove | number[]>`；`request` 和 `deadStones` 共用它（同一时刻只有一个请求，后来者取代前者）。

- [ ] **Step 1：失败测试 `katagoQuery.test.ts`**：`toGtp/fromGtp 互逆且跳过 I`（19 路 `toGtp(pt(0,8)) === 'J19'`，`toGtp(pt(18,0)) === 'A1'`）；`moveQuery 各档的 maxVisits 与 maxTime`；`pickMove 3 档取策略最大`；`pickMove 1 档只在前 20 名里选`（固定 random）；`pickMove 跳过本项目规则下的非法点`（策略最大的点是劫争禁着 → 返回第二名）；`全部非法时停一手`；`deadFromOwnership 按块判断`（一块黑子 ownership 均为 −0.9 → 全部判死；−0.2 → 不判死）。
- [ ] **Step 2：失败测试 `katago.node.test.ts`**（文件首行 `// @vitest-environment node`；直接加载 `public/katago/katago.js` 走 `startSession`；文件不存在时 `describe.skip`）：`9 路 4 档自对弈胜 1 档`（4 档执黑、执白各一局，最多 160 手，双方连续停一手后用 `ownershipQuery` + `deadFromOwnership` + `scoreArea` 判胜负，4 档两局都赢）；`terminate 能在 1 秒内结束长搜索`。超时设 240 s，并打印每档平均单步耗时。
- [ ] **Step 3：运行确认失败** — `npx vitest run src/games/go/katagoQuery.test.ts src/games/go/katago.node.test.ts`
- [ ] **Step 4：实现四个文件**
- [ ] **Step 5：运行确认通过**；把 Node 实测的各档单步耗时写进提交说明
- [ ] **Step 6：提交** `feat(go): KataGo 引擎接入（5 档难度、自动判死子、可中途停止）`

---

### Task 6: 通用 N 路棋盘 `GridBoard`，五子棋迁移

**Files:** Create `src/games/board-common/GridBoard.tsx`、`GridBoard.module.css`、`gridCoords.ts`；Modify `src/games/gomoku/Board.tsx`（改为包装 GridBoard）、`coords.ts`（删除或改为转发）、`Gomoku.test.tsx`；删除 `gomoku/Board.module.css` 中已移走的样式

**Interfaces:**
- Produces：
  ```ts
  // gridCoords.ts
  export function pointToIndex(x: number, y: number, boardPx: number, size: number): number | null;
  export function starPoints(size: number): number[];      // 9: 5 个；13: 5 个；15: 5 个；19: 9 个
  // GridBoard.tsx
  export type PointMark = 'black-area' | 'white-area' | 'dead';
  export function GridBoard(props: {
    size: number;
    cells: (0 | 1 | 2)[];
    lastMove?: number;
    marks?: Map<number, PointMark>;  // 点目：小方块表示归属，dead 的棋子半透明
    disabled: boolean;
    label: string;                   // svg 的 aria-label
    announce: string;                // aria-live 播报
    onPoint(index: number): void;    // 点到空点或棋子都会回调，由调用方决定是否合法
    hoverColor?: 1 | 2;              // 落子预览：鼠标悬停在空点上时画这个颜色的半透明棋子；不传则不预览
  }): JSX.Element;
  ```
- 棋子外观沿用五子棋当前的径向渐变（无阴影）；渐变 id 加前缀避免冲突。
- **落子预览（用户要求）**：鼠标在棋盘上移动时，若 `!disabled`、`hoverColor` 有值、所在点为空，就在该点画一个 `hoverColor` 颜色、半透明（`opacity: 0.5`）的棋子，带 `data-ghost` 属性；移出棋盘、点到已有棋子、`disabled` 时不画。只响应 `pointerType === 'mouse'`（触屏没有悬停，避免点击后残留预览）。预览棋子不拦截点击（`pointer-events: none`）。
- 五子棋和围棋都传 `hoverColor` = 当前轮到方的颜色（围棋点目阶段不传）。
- 五子棋 `Board.tsx` 只负责把 `GomokuPosition` 转成 GridBoard 的 props，并保留"点已有棋子不回调"的行为。

- [ ] **Step 1：失败测试**：`gridCoords.test.ts`——`pointToIndex` 9/13/19 路的四角与中心；`starPoints(19)` 含天元 `9*19+9` 共 9 个、`starPoints(9)` 共 5 个。`GridBoard.test.tsx`——`鼠标悬停空点显示预览棋子`（`pointerMove` 且 `pointerType: 'mouse'` → 有 1 个 `[data-ghost]`，颜色与 `hoverColor` 一致）；`悬停已有棋子不显示预览`；`disabled 或未传 hoverColor 不显示`；`移出棋盘后预览消失`；`触屏 pointer 不显示预览`。
- [ ] **Step 2：运行确认失败**
- [ ] **Step 3：实现并迁移五子棋**（`Gomoku.test.tsx` 改用 `gridCoords` 的 `pointToIndex`）
- [ ] **Step 4：运行全部测试确认通过**（五子棋原有页面测试一条不改断言地通过），提交 `refactor(board-common): 抽出通用 N 路棋盘 GridBoard，五子棋改用它`

---

### Task 7: 围棋页面与接入

**Files:** Create `src/games/go/Go.tsx`、`Go.module.css`、`ScorePanel.tsx`、`ScorePanel.module.css`、`Go.test.tsx`；Modify `src/App.tsx`、`src/pages/HomePage.tsx`、`src/pages/HistoryPage.tsx`、`src/i18n/zh.json`、`src/i18n/en.json`

**Interfaces:**
- Consumes：Task 3~6 全部产物；`GameSetup`/`SetupOption`/`GameControls`/`useBoardGame`/`Modal`/`useLocalStorage`
- 设置持久化：`useLocalStorage('boardGameConfig:go', { mode: 'pve', humanPlayer: 0, level: 2, size: 9 })`。
- i18n：`home.go`（围棋 / Go；围地多者胜 / Surround more territory）；`go`：`title`、`size`（棋盘 / Board）、`black`/`white`（黑棋 白棋 / Black White）、`pass`（停一手 / Pass）、`passed`（{{name}}停一手 / {{name}} passed）、`scoring`（点目：点击棋块切换死活 / Scoring: tap a group to toggle dead）、`autoDead`（自动判断死子 / Auto-detect dead stones）、`confirm`（确认结果 / Confirm）、`resume`（继续对局 / Resume）、`score`（黑 {{black}} · 白 {{white}}（含贴目 7.5） / Black {{black}} · White {{white}} (incl. 7.5 komi)）、`captures`（提子 黑 {{black}} 白 {{white}} / Captures B {{black}} W {{white}}）、`needIsolation`（人机对战需要安全连接和跨源隔离，当前环境不可用 / vs AI needs a secure, cross-origin-isolated page）、`boardLabel`、`reason.score`（数子 / by area count）。

**页面行为：**
- 设置面板附加"棋盘 9/13/19"选项。`window.crossOriginIsolated !== true` 时：人机模式下显示 `go.needIsolation`，"开始对局"不可用；双人模式不受影响。
- 对局中：棋盘、`停一手` 按钮、`GameControls`、提子数、轮到谁、人机战绩。对方停一手时显示 `go.passed`。
- 点目阶段（`phase === 'scoring'`）：显示 `ScorePanel`（实时分数、`确认结果`、`继续对局`）；点棋块发 `toggleDead`；人机模式进入点目时自动调用 `GoAI.deadStones` 并发 `setDead`（请求时记下局面，返回时局面已变就丢弃）；双人模式提供 `自动判断死子` 按钮（会下载引擎）。领地用 `scoreArea(...).owner` 画小方块。
- 终局弹窗：同五子棋（胜负 + `go.reason.score` 或认输），正文附最终分数。
- 首页卡片图标 `⚪`，路由 `/go`；历史页加"围棋"页签（沿用 M1 的通用棋类行渲染）。

- [ ] **Step 1：失败测试 `Go.test.tsx`**（同屏模式，jsdom 无 Worker；mock `getBoundingClientRect` 为 540×540）：
  - `同屏落子并提子`：9 路下出提子 → 被提的子消失、提子数显示 `提子 黑 1 白 0`。
  - `双方停一手进入点目`：两次 `停一手` → 出现 `确认结果`、`继续对局`。
  - `点目切换死子并确认`：标记一块棋为死 → 分数变化 → `确认结果` 弹出胜负与分数 → 历史页"围棋"页签有 1 条记录。
  - `继续对局`：点目阶段点 `继续对局` → 回到对局，能再落子。
  - `没有跨源隔离时人机不能开局`：`crossOriginIsolated = false`、选人机 → 能看到 `needIsolation` 文案，`开始对局` 为 disabled；切到双人 → 可开局。
  - `点目自动判断的迟到结果被丢弃`：用注入的假 `GoAI`（`Go` 组件接受可选 `createAi` prop，仅测试用）：进入点目后在 `deadStones` 返回前点 `继续对局` → 返回后不出现死子标记。
- [ ] **Step 2：运行确认失败** — `npx vitest run src/games/go/Go.test.tsx`
- [ ] **Step 3：实现页面与接入**
- [ ] **Step 4：全量验证** — `npx tsc -b && npm run lint && npx vitest run && npm run build`；Expected：全部通过；`dist/katago/` 有引擎三件套；`dist/assets/` 有独立的 `katago.worker-*.js`。
- [ ] **Step 5：提交** `feat(go): 围棋页面、点目界面、路由、首页卡片与历史记录`

---

### Task 8: 文档、部署与试玩

**Files:** Modify `README.md`、`THIRD_PARTY_NOTICES.md`

- [ ] **Step 1：文档**：README 加"围棋"（规则、点目、5 档难度、引擎来源与重新编译方法 `npm run build:katago`、需要跨源隔离和安全上下文、首次人机对局需下载约 5.6 MB）；目录结构、路由表、存储结构（`boardGameConfig:go`）；部署一节的 nginx 示例加两个 `add_header ... always`；开发计划勾掉 M2。`THIRD_PARTY_NOTICES.md` 加 KataGo（MIT，rev）、g170-b6c96 网络（MIT，KataGo 仓库）、Eigen（MPL-2.0）、zlib、tclap、filesystem、Emscripten 运行时，并指向 `public/katago/NOTICE.txt`；注明构建脚本改编自 web-katrain（MIT）。
- [ ] **Step 2：提交** `docs: README 与第三方声明加入围棋和 KataGo`
- [ ] **Step 3：请用户部署**：nginx `location /games/` 加
  ```
  add_header Cross-Origin-Opener-Policy same-origin always;
  add_header Cross-Origin-Embedder-Policy require-corp always;
  ```
  （给出备份 + `nginx -t` + reload 的完整命令）和 `rsync dist/`。部署后 curl 确认：`/games/go` 200 且带两个头；`/games/katago/katago.wasm` 的 `Content-Type: application/wasm`；`/games/katago/katago.js` 为 JavaScript 类型。
- [ ] **Step 4：请用户试玩**：9 路入门档能赢；大师档有挑战；手机上人机每步等待可接受（大师档 ≤ 约 5 秒）；点目自动判断大体正确；13/19 路都能下完并点目。
