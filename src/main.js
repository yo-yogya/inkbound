import { CONFIG } from './config.js';

const canvas = document.getElementById('game');
if (canvas) {
  canvas.dataset.ready = 'true';
  canvas.dataset.monsters = String(CONFIG.monsters.length);
}
