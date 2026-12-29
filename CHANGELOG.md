# Brain Trainer - Change log

## v0.6 (0.6.0) - 29 Dec 2026
**Times Tables: Full table race.**

- New question type "Full table": one table, x1 to x12 in order, timed.
- Box moves on by itself; no marking until the end; tap a red box for its tip.
- 10 points per right answer, plus 1 per second under 60 when all 12 are right.
- Best time per table (all 12 right only). Counts towards Brain Rank and table stats.
- New file games/full-table.js. Save format still 3.

## v0.5 (0.5.0) - 29 Dec 2026
**Smart coach, endless play, Brain Rank.**

- Wrong answer in a maths game: the clock pauses and a step-by-step tip appears until "Got it".
- Missed and skipped questions come back a few questions later. Weak tables / operations are asked more often.
- No levels, locks, hearts or stars in new play. Endless "Play" is the main button; 60-second challenge is an extra.
- Quick Maths difficulty (hidden, 1-8, per operation) rises after 3 right in a row, drops after 2 misses.
- Number Recall: +1 digit after 2 right in a row, -1 after a miss (3-12). Stop to save.
- Brain Rank power bar (1 rank per 50 correct, past results count) and "tables mastered"
  (9 of last 10 right, average under 4 s).
- New refresh button (top right), zoom locked, slimmer bottom menu.
- New file js/coach.js. Save format still 3; old level results are kept.
- Tested in a simulated iPhone (Chromium), including updating from v0.4.3. Not tested on a real iPhone.

## v0.4.3 (0.4.3) - 4 Nov 2026
**iPhone Test Release: installable PWA, offline support, safe updates, Export / Import backup, complete self-contained release, simpler file structure.**

### Complete, self-contained release (new permanent rule)
- The ZIP contains EVERYTHING: START-BRAIN-TRAINER.bat, index.html, styles, scripts, games,
  fonts, icons, manifest, service worker, README, CHANGELOG and licence notices.
- No file from an older version is needed.
- The launcher keeps the same address and port (http://127.0.0.1:8765), so progress stays the same.
- The launcher now checks it is inside a complete BrainTrainer folder.

### Project structure
- The separate config.js file was removed. Its four values (app name, tagline, version number,
  displayed version) now sit at the top of js/utilities.js as "BT.appInfo".
  storage.js and app.js read them from there. Nothing else changed; no save change.

### Progressive Web App (PWA)
- New manifest.json: name and Home Screen name "Brain Trainer", standalone display, portrait,
  warm paper colours, start URL and scope relative to the app folder.
- New original app icon (Paper & Ink: four outlined tiles in cobalt, coral, mustard and paper
  with a hard ink shadow). Sizes: 180 (Apple touch icon), 192, 512, 512 maskable, 32 favicon, SVG favicon.
- iPhone web-app settings: app title, Home Screen capable, status bar style, no phone-number links.

### Offline support and safe updates
- New service worker (sw.js) keeps a copy of all app files, so the app opens offline after one
  successful visit. No internet needed for fonts or icons (everything is bundled).
- Each version has its own copy of app files (named by version). Old copies are deleted only after
  the new version takes over.
- New version available -> small bar: "Brain Trainer has been updated." [Refresh].
  Hidden during a game, so play is never interrupted. If ignored, the new version is used the next
  time the app is fully closed and opened.
- Update checks happen when the app comes back to the screen and every 30 minutes.
- The service worker cannot read or change player progress (stored separately in localStorage).

### Data & Backup (Settings)
- Export progress: saves BrainTrainer_Backup_YYYY-MM-DD.json (on iPhone via the Share sheet,
  "Save to Files"). Contains the full save; no device or browser details.
- Import progress: checks the file (type, save format, structure, can be upgraded) before anything changes.
  Invalid or newer-version files are rejected with a simple message; current progress is untouched.
  Valid files: confirmation "Importing this backup will replace your current Brain Trainer progress."
  A safety copy of current progress is kept first ("Progress before your last import").
- Reset progress unchanged and kept separate (still requires typing RESET).

### iPhone fit and touch (no redesign)
- All important controls at least 44 px tall. No double-tap zoom on controls; no long-press menu on
  game keys; press effects show on iPhone; hover colours no longer "stick" on touch screens.
- Safe-area padding for notch / Home indicator; gameplay fits short screens (iPhone SE size).
- Number entry uses Brain Trainer's own on-screen keypad, so the iPhone keyboard never pops up,
  never zooms the page and never covers the game.

### GitHub Pages readiness
- All paths relative; works at a site root or in a project folder (e.g. /brain-trainer/).
- .nojekyll file included so GitHub Pages publishes every file as-is.
- No server code, database, accounts, keys or private information. Not published yet.

### Not changed
- Approved Paper & Ink design (visual freeze respected; only iPhone fit-and-finish).
- Game logic files identical to v0.4.2: number-recall.js, maths-run.js, quick-maths.js, times-tables.js, game-kit.js.
- Save format still 3. No upgrade step.

### Testing status
- Desktop browser (simulated): fresh-folder launch, all three games, Export / Import, offline reload,
  update bar, GitHub Pages sub-folder, narrow screens (320 / 375 / 390 / 430 px).
- Real iPhone: NOT YET TESTED. Prepared for iPhone testing after GitHub Pages deployment.

## v0.4.2 (0.4.2) - 4 Nov 2026
**Visual-system redesign ("Paper & Ink"): calmer, tactile, warm-neutral design language. No new games, no logic changes.**

### Design philosophy
- Warm paper background + bold type + ink outlines + flat colour + chunky tactile objects + small hard shadows + space.
- Normal screens are calm and mostly neutral. Colour is used on purpose: game tiles, main buttons,
  selected options, progress fills, correct/wrong feedback.
- Calm -> small burst on a correct answer -> big colour card + confetti on a level/best -> back to calm.

### Light Mode is now the main design
- Warm cream "paper" background, near-white cards, near-black "ink" text and outlines.
- v0.4.2 opens in Light once (one-time note on Home). The previous theme choice is remembered
  (settings.themeBeforeV042) and Dark/Auto is one tap away in Settings > Appearance.
- Dark Mode reinterprets the same language: warm charcoal, chalk-white outlines and text, same flat colours.

### Colours (flat, no gradients)
- Number Recall = cobalt blue, Quick Maths = coral, Times Tables = mustard.
- Future: Pattern Recall = teal, Memory + Maths = violet, Focus Tap = grass green.
- Correct = green, wrong = red. Gold for stars.

### Cards, buttons, progress
- Every interactive object: solid outline + small hard offset shadow. Pressing moves it into its shadow.
- Modest square-ish corners (no more pill shapes except tiny tags).
- Progress bars and timers: outlined track + solid fill. Level progress = 5 outlined boxes that fill green.
- Mode choices are separate tactile buttons (selected = filled ink). Tables/operations: outlined tiles,
  selected = filled game colour.

### Typography
- Archivo (heavy grotesque) for headings, game names and all numbers; headings in capitals.
- Inter for reading text. IBM Plex Mono for small labels, stats and metadata.
- Rubik removed. All fonts bundled and offline (SIL Open Font License).

### Home
- "What do you want to train?" with a small secondary activity line (days in a row / today / stars).
- Three equal tactile game cards (colour tile with symbol, name, skill, current status, arrow).
  The last-played game gets a small "Last played" tag instead of a separate large card.
- Coming-soon games shown as one quiet line.

### Game screens (visual only)
- Number Recall: the number is the dominant element (large heavy digits in an outlined card).
- Quick Maths / Times Tables: the question is the dominant element; timer and counts are small outlined boxes.
- Correct: green offset shadow + green answer box + tick stamp. Wrong: red offset shadow, red digit boxes,
  answer shown in an ink tag. Celebration: full game-colour card, paper medal, stars, rays, outlined confetti.
- Welcome, Progress, Settings, dialogs, bottom navigation and toasts restyled in the same system.

### Small fixes
- History check: versions like v0.4.1 now shown as "v0.4.1" instead of being merged into "v0.4".
- Keyboard focus ring now an ink dashed outline (matches the new style).

### Not changed
- Identical to v0.4.1: number-recall.js, maths-run.js, quick-maths.js, times-tables.js, storage.js, utilities.js.
- Save format still 3. No upgrade step. All progress, history, stars and per-table statistics kept.
- Only new saved values: settings.designV042Seen and settings.themeBeforeV042 (inside the existing settings section).

### Testing status
- Windows desktop: visual review by user pending.
- Mobile / iPhone: NOT YET COMPLETED.

## v0.4.1 (0.4.1) - 3 Nov 2026
**Design refinement of v0.4: calmer, friendlier, one coherent look. No new games, no logic changes.**

### Visual philosophy ("Calm Studio")
- Neutral foundation + controlled colour accents + small playful illustrations + clear type hierarchy.
- Normal screens are calm. Colour and motion appear on correct answers and celebrations, then return to calm.

### Colours
- Dark Mode (default) moved from dark navy to soft charcoal, with slightly lighter cards and gentle shadows.
- Light Mode now uses warm off-white "paper" with white cards (same system).
- Game colours are softer and used only for small elements (icon tiles, thin lines, progress bars,
  selected states, labels and the main button):
  Number Recall = soft sky blue, Quick Maths = soft coral, Times Tables = soft honey gold.
  Future: Pattern Recall = mint, Memory + Maths = lilac, Focus Tap = sage.
- No more full-colour game cards, gradient buttons, glows, aurora background or gradient text.
- Correct = soft green, wrong = soft rose (unchanged meaning, softer tone).
- Confetti uses the soft game colours plus gold.

### Home
- Brain Trainer stays the main product. Removed the large decorated hero and floating symbols.
- New: greeting + calm title, three small facts (days in a row, played today, stars earned),
  one "Continue" card, then a list of identical game cards, then a quiet "Coming soon" row.
- Game card: neutral card + small original illustration + skill label + name + short description
  + current level/status + play button.
- Games tab uses the same game cards (coming-soon games shown faded and dashed).

### Typography
- Sora removed. Inter now used for all text (headings use weight and spacing, not just size).
- Rubik kept for numbers, at lighter weights (600 instead of 700-800) for a cleaner look.
- Smaller, calmer headings; labels use sentence-style spacing instead of wide all-caps tracking.

### Game screens (visual only)
- Setup panels, level chips, digit cards, operation/table chips, top pill and progress bars all use
  the neutral card + soft accent rules.
- Main game buttons use the soft game colour with dark text.
- Celebration screen keeps the medal, stars, rays and confetti.

### Not changed
- Game logic files are identical to v0.4: number-recall.js, maths-run.js, quick-maths.js, times-tables.js.
- Saving files identical to v0.4: storage.js, utilities.js. Save format still 3. No upgrade step.
- Theme setting, history, all progress kept.

### Testing status
- Windows desktop: visual check by user pending.
- Mobile / iPhone: NOT YET COMPLETED.

## v0.4 (0.4.0) - 3 Nov 2026
**Multi-game Brain Trainer: new Number Recall progression, Quick Maths, Times Tables, new look**

### New games
- **Quick Maths**: addition, subtraction, multiplication and division (choose any mix).
  - 8 difficulty levels; each level uses bigger numbers. No negative answers; division always whole numbers.
  - Unlock the next level: at least 15 right with 85% accuracy in one run.
  - Saves every answer: operation, numbers, answer given, right / wrong / skipped, time, level.
  - Per-operation totals saved for future Progress and recommendations.
- **Times Tables**: choose any tables from x2 to x12 (one or many).
  - Question types: Standard (7 x 8), Missing number (7 x ? = 56), Division (56 / 7).
  - Each table tracked separately (attempts, right, wrong, skipped, time), also per question type.
  - Countdown best saved per table selection.
- Both maths games have two modes:
  - **Countdown**: 60 seconds, answer as many as possible. "End" leaves without saving.
  - **Open Run**: no time limit, timer counts up, Skip allowed, "Stop" saves the run.
  - Skipped and wrong answers are saved separately.

### Number Recall (new progression)
- Number length (3 to 12 digits) is now chosen by the player.
- Each mode + length has its own level path (e.g. Forward 4 digits: Level 7).
- Levels 1-10 "Speed": the number is shown for less time (6% shorter per level, starting at the v0.3 time).
- Levels 11-20 "Hold": shown at the Level 10 speed, plus a short wait before typing (0.5 s more per level).
- Unchanged: 5 correct to clear, 3 hearts, stars, Forward and Reverse, Continue / Finish for now.

### Shared game feel (all games)
- New shared game kit: one keypad, one feedback style and one celebration used by every game.
- Correct: green screen-edge glow, bouncing tick with double ring, particle burst, "+1", streak chip ("3 in a row").
- Wrong: soft rose edge glow, card shake, heart breaks in two, heart in the top bar wobbles, clearer "Answer" reveal.
- Milestones (level cleared, level unlocked, new best): dark trophy card, turning light rays, shockwave rings,
  medal drop with shine, stars slamming in one by one, confetti from both sides and from the top, unlock card.
- Phone vibration on supported phones (not iPhone).

### Visual redesign ("Night Arcade")
- Dark Mode is now the default and the main design. Light Mode still available (Settings > Appearance).
- Removed the single loud orange. Each game has its own coordinated gradient:
  Number Recall = cyan/blue, Quick Maths = violet/pink, Times Tables = gold/amber (future games reserved).
- Bundled fonts (work offline): Sora for headings, Inter for text, Rubik for numbers (SIL Open Font License).
- New Home: Brain Trainer is the hero ("Train your brain"), day-in-a-row and today counters, Continue button,
  games grouped by Memory and Maths, future games shown small under "Coming soon".
- New Games list, new logo tiles, glass-style cards, new browser tab icon.

### Progress
- Tabs: Number Recall / Quick Maths / Times Tables / History.
- Number Recall: level per number length (Forward and Reverse), personal best, earlier v0.1-v0.3 results.
- Quick Maths: accuracy and average time per operation, countdown best per level, recent runs.
- Times Tables: accuracy and average time per table (x2 to x12), recent runs.
- "Not enough data" shown until at least 5 answered questions. No ability labels.
- History: every session from every game and version, with "Show all".

### Save / history
- Save format 2 -> 3 (automatic upgrade, safety copy kept first).
- Old Number Recall "levels" and "bestSpan" are kept unchanged and shown as earlier results.
  Old levels are NOT converted, because Level 1 used to mean 3 digits.
- New Number Recall paths start at Level 1. Personal best (longest number recalled) carries over.
- Raw answer limit raised from 3,000 to 8,000 (maths games record many short answers).
- History check rewritten: clear verdict at the top ("Nothing is missing" or "X can be restored"),
  plain-English list of backup copies, optional "Bring back sessions cleared by Reset".
- v0.3 history check investigated: it did report "Nothing is missing", but as a small line at the very
  bottom, after technical labels. No data was lost.

### Testing status
- Windows desktop: to be tested by user.
- Mobile / iPhone: NOT YET COMPLETED.

### Known limitations
- Difficulty of Quick Maths levels and Number Recall timings are first versions; to be tuned after real play.
- Countdown length is fixed at 60 seconds.
- Recommended Training, skill profile, backup export/import and offline install are not built yet.
- Pattern Recall, Memory + Maths and Focus Tap are not built yet.

## v0.3 (0.3.0) - 3 Nov 2026
**Visual redesign, game feel, Dark Mode and save/history check**

### Visual redesign
- New original "Playground" design: calm neutral base, with a separate colour for each skill.
  - Memory / Number Recall: sunset orange. Working Memory: violet. Focus: sky blue.
  - Processing Speed: green. Mental Maths: coral. Multiplication: sunflower.
- Removed the violet/pink-heavy look. Main buttons are now a dark "ink" colour; game buttons use the game's colour.
- New logo: four coloured tiles (one per skill family). New browser tab icon.
- Stronger typography: larger, heavier headings, tidier labels and rounded number font where available (system fonts only, works offline).
- Home: large Number Recall feature card plus an "All games" colour grid ready for future games.
- Games screen: same colour grid. Progress: orange Number Recall summary card.

### Game feel (Number Recall)
- Correct answer: card bounce, green glow, expanding ring, particle burst, "+1" chip, progress bar shine. Same speed as v0.2.
- Wrong answer: soft shake, rose top line, "hearts left" chip, heart wobble, clearer digit comparison, "Try the next one" button.
- Level complete: dark trophy card with slowly turning light rays, level medal, stars popping in one by one, two-side confetti burst, "New level unlocked" card.
- Not cleared: "Good effort" card with an animated score ring.
- Long numbers (up to 12 digits) now stay on one line.

### Dark Mode
- Settings, Appearance: Light / Dark / Auto (Auto follows the device).
- Choice is saved and remembered next time.

### Save / history
- Investigated missing v0.1 history: the v0.1 sessions were never deleted. The v0.2 Progress screen only showed the latest 6 sessions, so v0.1 rows were pushed off the list.
- Progress now shows a full History list with "Show all" and the total count (including how many came from v0.1).
- Settings: new "History check" card (sessions by app version and safety copies).
- If a safety copy ever contains sessions missing from the main save, a "Restore missing history" button adds them back (add-only, safety copy kept first).
- Save format is still 2. No upgrade step needed. Theme stored in the existing settings section.

### Unchanged
- Level rules: 5 correct to clear, 3 hearts, stars, unlock order, separate Forward/Reverse levels.
- Display time: 1.0 s + 0.6 s per digit.
- Save name, launcher, address and port.

### Testing status
- Windows desktop: to be tested by user.
- Mobile / iPhone-sized layout: NOT YET COMPLETED.

### Known limitations
- Fonts look slightly different on Windows and iPhone (each uses its own built-in font).
- Display time does not shorten at higher levels yet.
- Other games, Recommended Training, scoring/profile, backup export/import and offline install are not built yet.

## v0.2 (0.2.0) - 3 Nov 2026
**Number Recall levels and a new game look**

### Added
- Number Recall level system:
  - Level 1 = 3 digits, each level adds 1 digit, up to Level 18 (20 digits).
  - Clear a level with 5 correct answers before using 3 chances.
  - 1 to 3 stars per cleared level (fewer misses = more stars).
  - Clearing a level unlocks the next one. Levels never go down automatically.
  - Forward and Reverse have separate level paths.
  - Level screen with a big level card and a level path (cleared / open / locked).
  - Replay any unlocked level.
- Correct-answer reward: animated tick, colour burst, short praise, progress bar fills, auto-continues.
- Gentle miss feedback: soft shake, X icon, encouraging line, digit-by-digit comparison, one heart used.
- Level complete screen: stars, confetti, "Level X unlocked", personal best, "Ready for a harder challenge?".
- "Good effort" screen when chances run out (level is kept).
- Home: "Continue" card that jumps straight to your current level.
- Progress: Forward and Reverse levels, cleared count, stars, recent results.
- One-time "Updated to v0.2" notice after upgrading.
- Browser tab icon.

### Changed
- New original colour scheme (violet to pink gradient, gold stars), replacing the teal look.
- Manual 3 to 12 digit selector removed from the main screen (levels replace it).
- Session = one level attempt (not a fixed 5 rounds).

### Save data
- Save format 1 -> 2 (automatic upgrade). Nothing removed or renamed.
- v0.1 personal bests set your starting level; levels below it are marked as credited.
- All v0.1 sessions and answers kept. A safety copy of the v0.1 save is kept on the device.

### Unchanged
- Number display time: 1.0 s + 0.6 s per digit.
- Launcher, address and port (so the same saved progress is used).

### Testing status
- Windows desktop: to be tested by user.
- Mobile / iPhone-sized layout: NOT YET COMPLETED.

### Known limitations
- Display time does not shorten at higher levels yet.
- Ending a level early does not save that attempt.
- Other games, Recommended Training, scoring/profile, backup export/import and offline install are not built yet.

## v0.1 (0.1.0) - 3 Nov 2026
**First working prototype (Phase 1)**
- App shell (Home, Games, Progress, Settings) and bottom navigation.
- Welcome screen with privacy and game-practice-only notes.
- Number Recall (Forward and Reverse, manual 3 to 12 digits, 5 rounds).
- Versioned local saving with safety copies and upgrade support.
- Reset Progress with typed confirmation.
- "Copy error details" for troubleshooting.
- Windows launcher START-BRAIN-TRAINER.bat.
