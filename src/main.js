import { startGame } from './ui/app.js';

const canvas = document.getElementById('game');
if (canvas) {
  const status = document.getElementById('status');
  if (canvas.clientWidth * window.devicePixelRatio > 800) {
    canvas.width = 1600;
    canvas.height = 1200;
  }
  const game = startGame(canvas, {
    announce(text) { status.textContent = text; },
  });
  if (import.meta.hot) import.meta.hot.dispose(game.stop);
  game.ready.catch(() => {});
}
