# 第三方组件声明

本项目以 GPL-3.0-or-later 发布。打包进网页的第三方运行时组件如下，它们的许可证与 GPL-3.0 兼容。

| 组件 | 版本 | 许可证 | 源码 |
|---|---|---|---|
| react | 19.2.6 | MIT | https://github.com/facebook/react |
| react-dom | 19.2.6 | MIT | https://github.com/facebook/react |
| react-router-dom | 7.18.8 | MIT | https://github.com/remix-run/react-router |
| i18next | 26.7.2 | MIT | https://github.com/i18next/i18next |
| react-i18next | 17.0.7 | MIT | https://github.com/i18next/react-i18next |
| chess.js | 1.4.0 | BSD-2-Clause | https://github.com/jhlywa/chess.js |
| cburnett 国际象棋棋子（`src/games/chess/pieces/`，原样未改） | lichess 仓库 `public/piece/cburnett` | GPLv2+（作者 Colin M.L. Burnett） | https://github.com/lichess-org/lila |

开发期工具（Vite、TypeScript、ESLint、Vitest 等）不进入构建产物，未列出。

## AI 引擎

五子棋 AI、中国象棋规则为本项目自研。

围棋 AI 的 WebAssembly 引擎（`public/katago/`）由 `scripts/build-katago-wasm.py` 从源码编译，包含以下组件；各组件许可证全文见 [`public/katago/NOTICE.txt`](public/katago/NOTICE.txt)。

| 组件 | 版本 | 许可证 | 源码 |
|---|---|---|---|
| KataGo | rev 0dc9b4d84cb0f48deac406c6cd97acc532fb0185 | MIT | https://github.com/lightvector/KataGo |
| 网络 g170-b6c96-s175395328-d26788732 | KataGo 仓库 `cpp/tests/models` | MIT（随 KataGo 仓库） | https://github.com/lightvector/KataGo |
| Eigen | 3.4.0 | MPL-2.0 | https://gitlab.com/libeigen/eigen |
| nlohmann/json | 随 KataGo `cpp/external` | MIT | https://github.com/nlohmann/json |
| TCLAP | 1.2.5（随 KataGo） | MIT | https://sourceforge.net/projects/tclap/ |
| ghc::filesystem | 1.5.8（随 KataGo） | MIT | https://github.com/gulrak/filesystem |
| SHA-2（Aaron D. Gifford） | 随 KataGo `cpp/core/sha2.cpp` | BSD-3-Clause | https://github.com/lightvector/KataGo |
| zlib | Emscripten 端口 | zlib | https://zlib.net |
| musl libc | 随 Emscripten 4.0.21 | MIT | https://musl.libc.org |
| Emscripten 运行时 | 4.0.21 | MIT / University of Illinois NCSA | https://github.com/emscripten-core/emscripten |

构建脚本 `scripts/build-katago-wasm.py` 与 `scripts/katago-entry.cpp` 改编自 [Sir-Teo/web-katrain](https://github.com/Sir-Teo/web-katrain)（MIT，许可证见 `scripts/web-katrain-LICENSE`）。

国际象棋与中国象棋 AI 的 WebAssembly 引擎（`public/fairy-stockfish/`）由 `scripts/build-fairy-stockfish-wasm.py` 从源码编译，包含以下组件；许可证全文见 [`public/fairy-stockfish/NOTICE.txt`](public/fairy-stockfish/NOTICE.txt)。

| 组件 | 版本 | 许可证 | 源码 |
|---|---|---|---|
| Fairy-Stockfish（WASM 分支） | rev 718ebc6801702408f6650598cc52bcf87946696c | GPL-3.0 | https://github.com/fairy-stockfish/fairy-stockfish.wasm |
| musl libc | 随 Emscripten 4.0.21 | MIT | https://musl.libc.org |
| Emscripten 运行时 | 4.0.21 | MIT / University of Illinois NCSA | https://github.com/emscripten-core/emscripten |

本项目对引擎的改动：`src/emscripten/utils.h` 换成 `scripts/fairy-stockfish-utils.h`（输入改为线程安全队列），删除 `src/Makefile` 中新版 clang 不支持的 `-fexperimental-new-pass-manager`，`src/variant.cpp` 中象棋变体去掉长捉裁定、改为 60 回合无吃子判和（与本项目规则一致）；编译时不带 NNUE 网络。
