export const TUTORIAL_TEXT = [
  'Type any 3+ letter word. Press Enter before Slime finishes its line.',
  'One word blocks the hit. Keep firing! Use each word once per fight.',
  'Link last to first (cat → tree → egg). Every 5 links repair a key.',
  'Keys wear out as you use them. A broken key stays jammed until repaired.',
];

export const MONSTER_FLAVOUR = [
  'A pink slime smiles at you. Then it swallows the spacebar.',
  'A pale ghost trails blue sparks along your ink ribbon.',
  'A cloaked skeleton draws a sword wreathed in green fire.',
];

export const ATTACK_LINES = [
  [
    'Thick slime oozes onto the trembling keys.',
    'Acidic ooze bubbles across the blank page.',
    'A slick glob drips onto the brass platen.',
    'Gooey tendrils creep beneath the spacebar.',
    'Wet slime clogs the rising silver typebars.',
    'Pink jelly pools around your inked ribbon.',
    'Sticky gelatin drags across the clean sheet.',
    'A heavy slime tide floods the paper roller.',
  ],
  [
    'A cold whisper curls around the ink ribbon.',
    'Blue wisps dance between the clacking keys.',
    'Phantom fingers trace your fading margins.',
    'Spectral echoes mimic your fastest strokes.',
    'An icy draft chills the trembling carriage.',
    'Ghostly ink writes between your own lines.',
    'A hollow sigh rattles the silent typebars.',
    'Shadowy hands hover above the worn shift key.',
  ],
  [
    'Bony knuckles hammer down on the platen.',
    'Dry fingerbones clatter across the keys.',
    'A hollow skull leans over your frayed page.',
    'Skeletal claws lock onto your slowest keys.',
    'Sharp marrow-white ribs cage the carriage.',
    'A green blade slashes across the typebars.',
    'Rattling joints march across the ink sheet.',
    'Cold ivory teeth gnash beside the return arm.',
  ],
];

export function pickAttackLine(monsterIndex = 0, randomFn = Math.random, rotation = null) {
  const poolIndex =
    Number.isInteger(monsterIndex) && monsterIndex >= 0 && monsterIndex < ATTACK_LINES.length
      ? monsterIndex
      : 0;
  const pool = ATTACK_LINES[poolIndex];
  if (rotation?.seen.size === pool.length) rotation.seen.clear();
  const lines = rotation && pool.length > 1
    ? pool.filter(line => line !== rotation.previous && !rotation.seen.has(line))
    : pool;
  const raw = typeof randomFn === 'function' ? Number(randomFn()) : Math.random();
  const unit = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const index = Math.min(lines.length - 1, Math.max(0, Math.floor(unit * lines.length)));
  const line = lines[index];
  if (rotation) {
    rotation.seen.add(line);
    rotation.previous = line;
  }
  return line;
}
