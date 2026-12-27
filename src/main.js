import { startGame } from './ui/app.js';

const canvas = document.getElementById('game');
if (canvas) {
  const game = startGame(canvas);
  game.ready.catch(() => {});
}
