/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/games/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Node 25+ 自带的 localStorage（未配 --localstorage-file 时为 undefined）会覆盖 jsdom 的实现
    execArgv: ['--no-experimental-webstorage'],
    globals: true,
  },
})
