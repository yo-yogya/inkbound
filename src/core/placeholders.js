/**
 * Placeholder tutorial, monster flavour, and attack line copy for Inkbound.
 * Each attack line length is strictly between `CONFIG.fight.attackLineMinLength` (30)
 * and `CONFIG.fight.attackLineMaxLength` (50) characters inclusive.
 */

/**
 * Short tutorial lines displayed during Monster 1's intro screen.
 *
 * @type {string[]}
 */
export const TUTORIAL_TEXT = [
  'Type 3+ letter words before the attack line ends to block and strike.',
  'Chain last-to-first letters for combo damage; every 5th repairs a key.',
  'Cracked keys warn before jamming or breaking; foes adapt after Slime.',
];

/**
 * Short flavour lines indexed by `CONFIG.monsters` position (0: Slime, 1: Ghost, 2: Skeleton).
 *
 * @type {string[]}
 */
export const MONSTER_FLAVOUR = [
  'An ink-stained slime oozes across the keys onto your blank page.',
  'A pale ghost haunts the ink ribbon, studying every keystroke.',
  'A rattling skeleton clicks bone fingers to strike your slow keys.',
];

/**
 * Attack line pools indexed by `CONFIG.monsters` position (0: Slime, 1: Ghost, 2: Skeleton).
 *
 * @type {string[][]}
 */
export const ATTACK_LINES = [
  [
    'Thick slime oozes onto the trembling keys.',
    'Acidic ooze bubbles across the blank page.',
    'A slick glob drips onto the brass platen.',
    'Gooey tendrils creep beneath the spacebar.',
    'Wet slime clogs the rising silver typebars.',
    'Green mire pools around your inked ribbon.',
    'Sticky gelatin drags across the clean sheet.',
    'A heavy slime tide floods the paper roller.',
  ],
  [
    'A cold whisper curls around the ink ribbon.',
    'Pale mist drifts through the clacking keys.',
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
    'Hard bone strikers snap toward the margin.',
    'Rattling joints march across the ink sheet.',
    'Cold ivory teeth gnash beside the return arm.',
  ],
];

/**
 * Choose an attack line from `ATTACK_LINES[monsterIndex]`, falling back to index `0`
 * if `monsterIndex` is out of range, and clamping `randomFn()` safely into `[0, lines.length - 1]`.
 *
 * @param {number} [monsterIndex=0] Zero-based monster index.
 * @param {() => number} [randomFn=Math.random] Random generator returning a number in `[0, 1)`.
 * @returns {string} Selected attack line.
 */
export function pickAttackLine(monsterIndex = 0, randomFn = Math.random) {
  const poolIndex =
    Number.isInteger(monsterIndex) && monsterIndex >= 0 && monsterIndex < ATTACK_LINES.length
      ? monsterIndex
      : 0;
  const lines = ATTACK_LINES[poolIndex];
  const raw = typeof randomFn === 'function' ? Number(randomFn()) : Math.random();
  const unit = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  const index = Math.min(lines.length - 1, Math.max(0, Math.floor(unit * lines.length)));
  return lines[index];
}
