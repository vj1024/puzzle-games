/// <reference types="vitest" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// 围棋 AI（KataGo WASM，多线程）需要 SharedArrayBuffer，必须开启跨源隔离
const crossOriginIsolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  base: '/games/',
  plugins: [react()],
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation },
  test: {
    environment: 'jsdom',
    // Node 25+ 自带的 localStorage（未配 --localstorage-file 时为 undefined）会覆盖 jsdom 的实现
    execArgv: ['--no-experimental-webstorage'],
    globals: true,
    // .external/ 里是 Emscripten SDK 和 KataGo 源码，它们自带的测试不属于本项目
    exclude: [...configDefaults.exclude, '.external/**'],
  },
})
