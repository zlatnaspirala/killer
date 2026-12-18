/**
 * Killer Engine — Pure Web JavaScript Entry Point
 * Loads the active demo extension and boots the app host (which subclasses killer.Engine).
 */
import { KillerApp } from './app/KillerApp.js';
import { loadDemoExtension } from './demos/DemoRegistry.js';
import { DEFAULT_DEMO_ID } from './demos/demoIds.js';

export async function bootEngine() {
  if (window.app) return window.app;
  const installDemoExtension = await loadDemoExtension(DEFAULT_DEMO_ID);
  return new KillerApp({ installDemoExtension, loadDemoExtension });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => { bootEngine(); });
} else {
  bootEngine();
}
