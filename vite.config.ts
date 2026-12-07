// Vite 설정: 상대 경로(base './')로 빌드해야 단일 HTML 파일로 합쳤을 때도 동작한다.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    modulePreload: { polyfill: false },
  },
});
