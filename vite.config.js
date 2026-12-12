import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 진입 화면이 셋입니다.
//  - index.html   : 통합 시연 관문
//  - student.html : 학생 앱(태블릿 전체 화면). 사이트의 틀과 스타일을 쓰지 않습니다.
//  - teacher.html : 교사 앱. 마찬가지로 자기 틀과 스타일만 씁니다.
// 화면 설계 기준은 docs/design/DESIGN.md 입니다.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        student: resolve(import.meta.dirname, 'student.html'),
        teacher: resolve(import.meta.dirname, 'teacher.html'),
        visualMath: resolve(import.meta.dirname, 'visual-math.html'),
      },
    },
  },
});
