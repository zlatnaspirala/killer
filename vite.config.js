import path from 'path';
import { defineConfig } from 'vite';
import { backendApiPlugin } from './api/backend-middleware.js';

export default defineConfig(() => {
  return {
    publicDir: 'public',
    plugins: [
      backendApiPlugin(),
    ],
    build: {
      rollupOptions: {
        input: {
          moba: path.resolve(__dirname, 'public/moba.html'),
          pong: path.resolve(__dirname, 'public/pong.html'),
          roulette: path.resolve(__dirname, 'public/roulette.html'),
          plinko: path.resolve(__dirname, 'public/plinko.html'),
          sliding_puzzle: path.resolve(__dirname, 'public/sliding_puzzle.html'),
          fps_shooter: path.resolve(__dirname, 'public/fps_shooter.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
