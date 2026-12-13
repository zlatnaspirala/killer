/**
 * Killer Engine — Pure Web JavaScript Entry Point
 * Loads the active demo extension and installs it on this EngineApp instance.
 */
import { EngineApp } from './src/core/EngineApp.js';
import { loadDemoExtension } from './src/app/DemoRegistry.js';
import { DEFAULT_DEMO_ID } from './src/core/DemoRegistry.js';

export async function bootEngine() {
  if (window.app) return window.app;
  const installDemoExtension = await loadDemoExtension(DEFAULT_DEMO_ID);
  return new EngineApp({ installDemoExtension, loadDemoExtension });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => { bootEngine(); });
} else {
  bootEngine();
}
