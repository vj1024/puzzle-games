# 从源码编译 Fairy-Stockfish（fairy-stockfish/fairy-stockfish.wasm 分支）为单引擎 WASM，输出到 public/fairy-stockfish/。
# 补丁：src/emscripten/utils.h 换成 scripts/fairy-stockfish-utils.h（线程安全输入队列，取代 ASYNCIFY），
#       删掉 src/Makefile 中新版 clang 不认识的 -fexperimental-new-pass-manager，
#       xiangqi 变体改成本项目的规则口径：不做长捉裁定、60 回合无吃子判和（引擎原为亚洲规则长捉、50 回合）。
# 不带 NNUE：官方网络 47.7 MB，不适合网页。
# 用法：npm run build:fairy（等价于 source .external/emsdk/emsdk_env.sh && python3 scripts/build-fairy-stockfish-wasm.py）
import hashlib
import os
import shutil
import subprocess
from pathlib import Path

REVISION = '718ebc6801702408f6650598cc52bcf87946696c'
EMSCRIPTEN = '4.0.21'
root = Path(__file__).resolve().parent.parent
out = root / 'public' / 'fairy-stockfish'
checkout = root / '.external' / 'fairy-stockfish'
src = checkout / 'src'

if EMSCRIPTEN not in subprocess.check_output(['emcc', '--version'], text=True):
    raise SystemExit('需要 Emscripten ' + EMSCRIPTEN + '：先 source .external/emsdk/emsdk_env.sh')
if not checkout.exists():
    subprocess.run(['git', 'init', '-q', str(checkout)], check=True)
    subprocess.run(['git', 'fetch', '-q', '--depth=1', 'https://github.com/fairy-stockfish/fairy-stockfish.wasm.git', REVISION],
                   cwd=checkout, check=True)
    subprocess.run(['git', 'checkout', '-q', '--detach', 'FETCH_HEAD'], cwd=checkout, check=True)
if subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=checkout, text=True).strip() != REVISION:
    raise SystemExit('期望 ' + str(checkout) + ' 位于 ' + REVISION)
subprocess.run(['git', 'checkout', '-q', '--', '.'], cwd=checkout, check=True)  # 清掉上次的补丁

shutil.copyfile(root / 'scripts' / 'fairy-stockfish-utils.h', src / 'emscripten' / 'utils.h')
makefile = src / 'Makefile'
text = makefile.read_text()
if ' -fexperimental-new-pass-manager' not in text:
    raise SystemExit('Makefile 补丁位置变了，请检查')
makefile.write_text(text.replace(' -fexperimental-new-pass-manager', ''))
variant = src / 'variant.cpp'
text = variant.read_text()
xiangqi_rule = '        v->chasingRule = AXF_CHASING;\n        return v;\n    }\n    // Manchu'
if text.count(xiangqi_rule) != 1:
    raise SystemExit('variant.cpp 补丁位置变了，请检查')
variant.write_text(text.replace(xiangqi_rule, '        v->nMoveRule = 60;\n        return v;\n    }\n    // Manchu'))

os.environ.setdefault('SOURCE_DATE_EPOCH', '1700000000')
ldflags = ' '.join([
    '-s MODULARIZE=1', '-s EXPORT_ES6=1', '-s EXPORT_NAME=FairyStockfish', '-s ENVIRONMENT=web,worker,node',
    '-pthread', '-s PROXY_TO_PTHREAD=1', '-s EXIT_RUNTIME=1',
    '-s ALLOW_MEMORY_GROWTH=1', '-s INITIAL_MEMORY=134217728', '-s MAXIMUM_MEMORY=1073741824',
    '-s EXPORTED_FUNCTIONS=_main,_fsf_input', '-s EXPORTED_RUNTIME_METHODS=ccall',
    '-s ALLOW_UNIMPLEMENTED_SYSCALLS', '-O3',
])
make = ['make', '-C', str(src), 'ARCH=wasm', 'nnue=no', 'embedded_nnue=no', 'wasm_simd=no', 'EXE=fairy-stockfish.js']
subprocess.run(make + ['clean'], check=True, stdout=subprocess.DEVNULL)
subprocess.run(make + ['-j' + os.environ.get('JOBS', '8'), 'build', 'EM_LDFLAGS=' + ldflags], check=True)

out.mkdir(parents=True, exist_ok=True)
for name in ['fairy-stockfish.js', 'fairy-stockfish.wasm']:
    shutil.copyfile(src / name, out / name)

# 第三方许可证汇总（源码中只有 Stockfish 开发者与 Fabian Fichter 的 GPL 版权；incbin 仅在嵌入 NNUE 时编入）
emroot = Path(shutil.which('emcc')).resolve().parent
notices = [
    ('Fairy-Stockfish ' + REVISION + ' (GPL-3.0)', checkout / 'Copying.txt'),
    ('Fairy-Stockfish authors', checkout / 'AUTHORS'),
    ('Emscripten ' + EMSCRIPTEN + ' runtime', emroot / 'LICENSE'),
    ('musl libc (bundled in Emscripten, MIT)', emroot / 'system/lib/libc/musl/COPYRIGHT'),
]
with open(out / 'NOTICE.txt', 'w') as f:
    f.write('Third-party components in fairy-stockfish.js / fairy-stockfish.wasm\n\n'
            'Source: https://github.com/fairy-stockfish/fairy-stockfish.wasm at ' + REVISION + '\n'
            'puzzle-games changes: src/emscripten/utils.h replaced by scripts/fairy-stockfish-utils.h; '
            'xiangqi variant without the chasing rule and with a 60-move rule (src/variant.cpp); '
            'build flags in scripts/build-fairy-stockfish-wasm.py.\n\n')
    for name, path in notices:
        if not path.is_file():
            raise SystemExit('缺少许可证文件：' + name)
        f.write('=' * 72 + '\n' + name + '\n' + '=' * 72 + '\n' + path.read_text() + '\n')

for asset in ['fairy-stockfish.js', 'fairy-stockfish.wasm', 'NOTICE.txt']:
    (out / asset).chmod(0o644)
(out / 'SHA256SUMS').write_text(''.join(
    hashlib.sha256((out / a).read_bytes()).hexdigest() + '  ' + a + '\n'
    for a in ['fairy-stockfish.js', 'fairy-stockfish.wasm']))
