# Inkbound

A browser typing duel on a dying typewriter. **Your keyboard is your health bar.**

Open **Inkbound.html** for offline play. To generate it from source, run `npm install` and `npm run standalone`. The itch.io build uses the same dictionary and game rules.

<img src="docs/menu.png" width="48%" alt="A Remington Standard 10 in a monochrome library"> <img src="docs/duel.png" width="48%" alt="A blocked Slime attack above the monochrome keyboard">

Inkbound uses plain JavaScript modules, HTML5 Canvas, Web Audio, Vite and Vitest. It has no runtime dependencies, backend or language models.

## How to play

Try **cat → tree → egg**. Press Enter after each word during an attack. A bright bar marks the next starting letter. When a word is valid, the paper shows its damage and whether it links, resets the chain or hits armour.

| Control | Action |
| --- | --- |
| Enter or click | Start, advance, play again or close a guide |
| A–Z and Backspace | Type and edit. You can also click or tap the keycaps. |
| Enter in combat | Submit while an attack is typing. You can draft words between attacks. |
| Esc | Pause or resume. From the results screen, return to the title. |
| H / R on the title screen | Open the guide / records |
| 0 / 8 / 9 | Toggle all sound / background music / motion |

Music starts on the first game action and loops across duels. Opening the guide or records lowers its volume. The music and master sound settings are saved on this device.

Switching tabs or leaving the window pauses a fight. Your draft, attack and score timer wait until you resume. Motion defaults to your device preference. The 4:3 canvas scales to fit smaller screens. Landscape gives the largest touch keys on a phone.

### Core Rules
- **Words:** `3+` lowercase letters from the ENABLE dictionary, usable once per fight. Rejected words cost nothing and never break your combo.
- **Blocking & Damage:** Submit at least one valid word before a `30–50` character attack line finishes typing to block its `15` HP hit. A blocked line keeps typing so you can land extra words before the next `1.5 s` pause.
- **Combo & Repair:** Starting a word with the previous word's last letter grows your chain (`+0.25x` per step, up to `3.00x`). If the required key is broken, any letter continues the chain. Every **5th chain step** (`5, 10, 15, ...`) fully repairs your most worn key.
- **Key Wear:** Accepted words add `+1` wear per letter (`18` durability for vowels `a e i o u`, `12` for consonants). Keys crack at `70%+` and break/jam at `100%` (capped at `5` broken keys total, at most `1` vowel).
- **Adaptive foes** include Ghost (90 HP) and Skeleton (130 HP) after Slime (60 HP). Your HP resets to 100 each fight. Key wear and typing habits carry over. A shield marks the letter that halves damage. A star indicates a letter that takes extra wear if you miss a block.

### Replay goals

Earn 10 points per HP removed, plus your remaining HP and a speed bonus for each foe you defeat. The speed bonus starts at 600 and drops by one point every 100 ms of combat until it hits zero.

Try to collect all three seals by playing an eight-letter word, reaching a ten-word chain and defeating a foe without losing HP. The high score, chain record, wins and seals from finished runs stay in this browser when local storage is available.

See [src/config.js](./src/config.js) for all tunable numbers.

---

## Development

```powershell
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest suite
npm run build    # Build production bundle into dist/
npm run standalone  # Rebuild dist/ and create the self-contained Inkbound.html
npm run preview  # Preview dist/ locally
```

### Packaging for itch.io
`vite.config.js` configures `base: './'` so `dist/` runs as a standalone HTML5 upload. Build with `npm run build`, zip the **contents** of `dist/` (so `index.html`, `words.txt`, `music.mp3`, `study.png`, `typewriter.png`, `foes.png`, `assets/`, and `sprites/` sit at the archive root), and configure an **`800 × 600`** HTML5 viewport on itch.io.

---

## Credits & Licenses

- Background music is the supplied recording `kiravale-medieval-music-593694.mp3`, bundled unchanged as `public/music.mp3`. Interaction sounds are synthesized with Web Audio.

- **Word List:** Public-domain **ENABLE1** dictionary (`public/words.txt`).
- OpenAI image generation adapted the supplied references into a moonlit library (`public/study.png`), a photographic cutout based on the Remington Standard 10 (`public/typewriter.png`) and idle, attack and hurt poses for the three enemies (`public/foes.png`). A grayscale filter covers the entire game, including the surrounding page, text, particles and controls. Hover over Begin Duel to see the enemies on the sheet.
- The round copper keys follow the steampunk keyboard reference. The game draws each key, its wear gauge and its damage indicators separately. The title lettering, UI, particles and sound effects are drawn or synthesized in code.
- Fallback portraits and stamps use the **1-Bit Pack** by [Kenney](https://kenney.nl/assets/1-bit-pack), licensed under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (`public/sprites/`).
