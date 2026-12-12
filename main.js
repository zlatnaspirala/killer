/**
 * Killer Engine — Pure Web JavaScript Entry Point
 * Bootstraps the modular Single-Responsibility EngineApp controller.
 */
import { EngineApp } from './src/core/EngineApp.js';

function bootEngine() {
  if (!window.app) {
    new EngineApp();
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootEngine);
} else {
  bootEngine();
}
