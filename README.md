# Hero on Demand · Lost and Found

**JollyChubby Studio · Contract 02**

![Lost and Found](assets/cover.webp)

One missing drive. One experimental weapon. One very specific promise of a vacation.

Fly K through four checkerboard skies in an original 3D rail shooter. Recover the Chained Electrocutor Blaster, crack the guardian’s armor, and take the long way home.

## Play

Open `index.html` with its sibling folders intact in a WebGL-capable desktop browser. The game also runs as a standalone file. On the [Flight checks](https://github.com/jaychtw/hero-on-demand-02/actions/workflows/game.yml) page, open a successful run and download **Hero-on-Demand-02**. Extract the archive and open the HTML in a browser. The separate game-frames artifact contains test captures.

| Action | Keyboard | Gamepad | Pointer |
| --- | --- | --- | --- |
| Fly, strafe and aim | WASD or arrows | Left stick or D-pad | Drag with a mouse or the left thumb |
| Fire | Space, X or J | A, X or right trigger | Hold the left mouse button or lightning pad |
| Confirm, advance | Enter or Space | A | Click or tap |
| Pause, back, skip briefing | Esc or P | Start or B | On-screen buttons |
| Take over the ride home | T | A | Take control |
| Sound, language, fullscreen | M, L, F | Menu | On-screen buttons |

Flight is automatic along the route. Steer toward an enemy to bring up a gold lock reticle, then hold fire. Skim over the warning pillars at maximum altitude or dodge sideways. In the second half, hold fire and the Arc Blaster will keep its charge until it locks onto a target. Lightning then chains through the formation. Watch the blue line below the weapon as it recharges. At the guardian, remove the four marked plates and discharge into the open core.

Casual gives you five lives and lets you continue with your score. Arcade gives you three lives, more enemies, faster volleys, and no continues. The five highest scores for each mode are stored locally where browser storage is available. Use the settings button for inverted pitch, reduced flashes and motion, or to turn off live reflections. Landscape is recommended on phones. Gamepad and fullscreen availability depend on browser support.

## 繁體中文

開啟遊戲後按「繁中」即可切換語言。用方向鍵或 WASD 飛行，準星變成金色時按住空白鍵、X 或 J 連射。手機建議橫向遊玩，左手拖曳控制飛行，右手按住閃電鍵射擊。遇到警示石柱就往側邊閃，或拉到最高處飛過去。取得電弧槍後，按住射擊鍵即可在鎖定目標時自動發動連鎖攻擊。尚未鎖定時不會消耗電量。打破守護者的四片裝甲，趁核心開啟時攻擊。回收引擎後可自動返航，也能自行接手飛行。

## Development

The runtime consists of classic scripts with a vendored Three.js r160 renderer, a fixed 60 Hz simulation, a Canvas overlay, accessible HTML controls and an original Web Audio score. There is no package install, account, build service or network requirement for play.

- `node --test tests/simulation.cjs` runs the two campaigns and mechanic checks.
- `node tools/build.cjs` creates `dist/Hero-on-Demand-02.html`.
- `node tests/browser.cjs` runs Chrome checks. Set `CHROME_PATH` when necessary, `PORTABLE=yes` for the network-disabled build and `CAPTURE_DIR=captures` for JPEG frames.
- `bash tools/font.sh` regenerates the Traditional Chinese glyph subset from the pinned Noto Sans TC source when dialogue changes. This optional maintenance step requires network access, FontTools and Brotli.

K, the mechanical creatures, and the environment are authored as procedural geometry in `src/hero.js`, `src/creatures.js` and `src/scenery.js`. The new title and sky paintings were made for this episode with OpenAI image generation. The sky atlas is embedded in `assets/sky.js` for local-origin WebGL. K’s portrait is from JollyChubby Studio’s Desert Rescue. Third-party licenses for Three.js, Barlow Condensed and Noto Sans TC are in `vendor/` and included in the standalone file.
