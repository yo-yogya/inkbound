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
  'Cracked keys warn before jamming or breaking; monsters adapt after Blot.',
];

/**
 * Short flavour lines indexed by `CONFIG.monsters` position (0: Blot, 1: Smudge, 2: The Redactor).
 *
 * @type {string[]}
 */
export const MONSTER_FLAVOUR = [
  'An impatient ink spill pools over the ribbon onto your first page.',
  'Smeared across the margin, memorizing the rhythm of your keystrokes.',
  'Cold censor bars clamp the platen, ready to strike out slow keys.',
];

/**
 * Attack line pools indexed by `CONFIG.monsters` position (0, 1, 2).
 *
 * @type {string[][]}
 */
export const ATTACK_LINES = [
  [
    'Wet ink creeps across the blank sheet.',
    'A dark spill widens beneath the ribbon.',
    'Fresh blots drip onto your clean page.',
    'Heavy drops stain the waiting margin.',
    'Slick inkwells tip over the brass platen.',
    'An oily puddle pools beside your keys.',
    'Midnight ink bleeds through crisp paper.',
    'A black tide floods the silver carriage.',
  ],
  [
    'Smeared letters blur into a rising threat.',
    'A smudged thumb drags across your draft.',
    'Crooked glyphs bend beneath the roller.',
    'Ashy streaks cloud the edges of each word.',
    'Damp fingerprints trace your typing rhythm.',
    'Grimy carbon ghosts the keys you strike.',
    'Blurry echoes trail your fastest strokes.',
    'Sooty smears fog the trembling typebars.',
  ],
  [
    'Thick black bars cross out the margin.',
    'Cold metal bars descend upon the page.',
    'Silent censorship swallows every line.',
    'Your boldest words vanish under dark ink.',
    'Heavy censor stamps hammer your weak keys.',
    'Blackout tape seals off your final clause.',
    'Harsh ink blocks erase the typed stanza.',
    'Strict blackouts hunt your slowest keys.',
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
