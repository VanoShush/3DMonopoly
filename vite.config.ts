import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * В релизной сборке для Яндекс.Игр подключает внешний SDK `/sdk.js`
 * (его отдаёт сама платформа, в архив игры файл не кладётся).
 * В локальной сборке и dev-режиме тег не добавляется.
 */
function yandexSdkPlugin(): Plugin {
  return {
    name: 'valley-yandex-sdk',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // В проекте нет @types/node, поэтому читаем переменную окружения без process.
        const env = (
          globalThis as {
            process?: { env?: Record<string, string | undefined> };
          }
        ).process?.env;
        if (env?.VITE_PLATFORM !== 'yandex') return html;
        const tag = '<script src="/sdk.js"></script>';
        const moduleTag = /<script\b[^>]*\btype="module"/i;
        if (moduleTag.test(html)) {
          return html.replace(moduleTag, (match) => `${tag}\n    ${match}`);
        }
        return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), yandexSdkPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
});
