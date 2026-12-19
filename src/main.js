import { PALETTE } from './palette.js';
import { assets } from './assets.js';
import { audio } from './audio.js';
import { Game, INTRO_LINES } from './game.js';
import { VIEW_W, VIEW_H } from './view.js';
import { InputManager } from './input.js';
import {
  UI_LAYOUT,
  drawPixelText,
  renderTitleScreen,
  renderIntro,
  renderRotatePrompt,
  renderHud,
  renderEncounter,
  renderDialogue,
  getChoiceRects,
  renderInventory,
  renderGlitchTransition,
  renderAct3SlashGlitch,
  renderEndingTerminal,
  renderFade,
} from './ui.js';
import { rectOverlaps } from './map.js';

const displayCanvas = document.getElementById('game');
const displayCtx = displayCanvas.getContext('2d', { alpha: false });

// Logical 320x180 offscreen buffer (strict 16-bit pixel grid)
const bufferCanvas = document.createElement('canvas');
bufferCanvas.width = VIEW_W;
bufferCanvas.height = VIEW_H;
const bufCtx = bufferCanvas.getContext('2d', { alpha: false });
bufCtx.imageSmoothingEnabled = false;

// Secondary snapshot buffer for CRT glitch transition
const snapshotCanvas = document.createElement('canvas');
snapshotCanvas.width = VIEW_W;
snapshotCanvas.height = VIEW_H;
const snapCtx = snapshotCanvas.getContext('2d', { alpha: false });
snapCtx.imageSmoothingEnabled = false;

const game = new Game();
// ?start=village | castle (from the end-screen shortcuts): fresh run straight into that area.
{
  const q = new URLSearchParams(location.search);
  const where = q.get('start');
  if (where && game.warpStart(where)) {
    q.delete('start');
    const rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  }
}
const input = new InputManager(displayCanvas);
input.onFirstGesture = () => audio.unlock();
input.onTouchDetected = () => resizeCanvas();
input.isOverlayModalOpen = () => (
  game.state.scene === 'title' ||
  game.state.scene === 'intro' ||
  game.state.scene === 'act3_prep' ||
  game.state.scene === 'act3_glitch' ||
  game.state.scene === 'ending' ||
  game.state.inventoryOpen ||
  !!game.state.dialogue
);
// No buttons until the game proper: the title and intro just take a tap.
input.isPadHidden = () => game.state.scene === 'title' || game.state.scene === 'intro' || game.state.scene === 'act3_prep' || game.state.scene === 'act3_glitch';

let viewportRect = { x: 0, y: 0, w: VIEW_W, h: VIEW_H, scale: 1 };

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const forcedLand = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) && window.innerHeight > window.innerWidth;
  const cssW = forcedLand ? window.innerHeight : window.innerWidth;
  const cssH = forcedLand ? window.innerWidth : window.innerHeight;
  displayCanvas.width = Math.max(VIEW_W, Math.floor(cssW * dpr));
  displayCanvas.height = Math.max(VIEW_H, Math.floor(cssH * dpr));

  const cw = displayCanvas.width;
  const ch = displayCanvas.height;
  // Biggest 16:9 fit for the device (the ratio never changes, the picture is
  // never stretched). The scale is fractional, nearest-neighbour, no smoothing.
  // Touch devices only play in landscape, so no control deck to leave room for.
  const scale = Math.max(1, Math.min(cw / VIEW_W, ch / VIEW_H));
  const vw = Math.floor(VIEW_W * scale);
  const vh = Math.floor(VIEW_H * scale);
  const vx = Math.floor((cw - vw) / 2);
  const vy = Math.floor((ch - vh) / 2);

  viewportRect = { x: vx, y: vy, w: vw, h: vh, scale };
  input.updateViewportAndPadLayout(cw, ch, viewportRect);
}

window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 80));
const flushSave = () => game.saveGame();
window.addEventListener('pagehide', flushSave);
window.addEventListener('beforeunload', flushSave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave();
});
resizeCanvas();

// Load optional PNG overrides silently (falls back seamlessly to 16x16 code matrices)
assets.loadExternalOverrides();

// Ensure pixel font finishes loading cleanly if available
if (document.fonts && document.fonts.load) {
  document.fonts.load("10px 'Galmuri9'").catch(() => {});
  document.fonts.load("12px 'Galmuri11'").catch(() => {});
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.catch(() => {});
}

function handleInventoryPointers() {
  const events = input.consumePointerEvents();
  const s = game.state;
  if (!s.inventoryOpen || s.dialogue || s.scene !== 'playing') {
    s.ui.drag = null;
    return;
  }
  const layout = { closeBtn: UI_LAYOUT.invCloseBtn, dropBtn: UI_LAYOUT.invDropBtn, invRects: UI_LAYOUT.invRects, slotRects: UI_LAYOUT.slotRects };
  for (const ev of events) game.handleInventoryPointer(ev, layout);
}

// TEMPORARY: C in the throne room starts the road-crossing scene.
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyC' && !e.repeat && game.inThroneRoom()) game.launchCrossyShortcut();
});

function handleViewportTaps() {
  const taps = input.consumeViewportTaps();
  if (taps.length === 0) return;

  const s = game.state;
  for (const tap of taps) {
    if (s.scene === 'title') {
      game.startPlay();
      continue;
    }
    if (s.scene === 'intro') {
      game.advanceIntro();
      continue;
    }

    if (s.scene === 'ending') {
      const a3 = UI_LAYOUT.endingAct3Btn;
      const btn = UI_LAYOUT.endingReplayBtn;
      if (rectOverlaps(tap.x, tap.y, 1, 1, btn.x - 6, btn.y - 6, btn.w + 12, btn.h + 12)) {
        audio.playUiOpen();
        game.restart();
      } else if (rectOverlaps(tap.x, tap.y, 1, 1, a3.x - 6, a3.y - 6, a3.w + 12, a3.h + 12)) {
        audio.playUiOpen();
        game.launchAct3();
      }
      continue;
    }

    if (s.scene !== 'playing') continue;

    if (s.dialogue) {
      if (s.dialogue.choices) {
        // Choice rows are tappable once the text has finished; taps elsewhere only skip the typing.
        if (game.dialogueAwaitsChoice()) {
          const rects = getChoiceRects(bufCtx, s.dialogue);
          const hit = rects.findIndex((r) => rectOverlaps(tap.x, tap.y, 1, 1, r.x, r.y, r.w, r.h));
          if (hit !== -1) game.selectDialogueChoice(hit);
        } else {
          game.advanceDialogue();
        }
        continue;
      }
      game.advanceDialogue();
      continue;
    }

    // Inventory presses are handled as pointer events (drag & drop), see handleInventoryPointers.
    if (s.inventoryOpen) continue;

    // TEMPORARY: throne-room shortcut into the road-crossing scene.
    const tc = UI_LAYOUT.throneCrossyBtn;
    if (game.inThroneRoom() && rectOverlaps(tap.x, tap.y, 1, 1, tc.x - 4, tc.y - 2, tc.w + 8, tc.h + 4)) {
      game.launchCrossyShortcut();
      continue;
    }

    // Top-right HUD Bag button tap/click
    const bag = UI_LAYOUT.hudBagBtn;
    if (rectOverlaps(tap.x, tap.y, 1, 1, bag.x - 4, bag.y - 2, bag.w + 8, bag.h + 6)) {
      game.toggleInventory();
      continue;
    }
  }
}

let lastScene = game.state.scene;
let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;

function renderFrame() {
  bufCtx.imageSmoothingEnabled = false;
  const s = game.state;

  // Capture clean world snapshot right when entering glitch transition
  if ((s.scene === 'glitch' || s.scene === 'act3_glitch') && lastScene !== s.scene) {
    game.renderWorld(snapCtx, drawPixelText);
  }
  lastScene = s.scene;

  if (input.needsRotate) {
    renderRotatePrompt(bufCtx, s);
  } else if (s.scene === 'title') {
    renderTitleScreen(bufCtx, s);
  } else if (s.scene === 'intro') {
    renderIntro(bufCtx, s, INTRO_LINES);
  } else if (s.scene === 'glitch') {
    renderGlitchTransition(bufCtx, snapshotCanvas, s);
  } else if (s.scene === 'act3_glitch') {
    renderAct3SlashGlitch(bufCtx, snapshotCanvas, s);
  } else if (s.scene === 'ending') {
    renderEndingTerminal(bufCtx, s);
  } else {
    game.renderWorld(bufCtx, drawPixelText);
    renderEncounter(bufCtx, s);
    renderHud(bufCtx, s);
    renderDialogue(bufCtx, s);
    renderInventory(bufCtx, s);
  }
  renderFade(bufCtx, s);

  // Blit logical 320x180 buffer to display canvas with Integer Scaling + #1a1c2c letterbox
  displayCtx.imageSmoothingEnabled = false;
  displayCtx.fillStyle = PALETTE.VOID;
  displayCtx.fillRect(0, 0, displayCanvas.width, displayCanvas.height);

  // Subtle 1px dark-slate frame around viewport when letterboxed
  if (viewportRect.x > 0 || viewportRect.y > 0) {
    displayCtx.fillStyle = PALETTE.DARK_SLATE;
    displayCtx.fillRect(
      viewportRect.x - 1,
      viewportRect.y - 1,
      viewportRect.w + 2,
      viewportRect.h + 2
    );
  }

  displayCtx.drawImage(
    bufferCanvas,
    0,
    0,
    VIEW_W,
    VIEW_H,
    viewportRect.x,
    viewportRect.y,
    viewportRect.w,
    viewportRect.h
  );

  // Render pixel-art GBA touch controls directly on display canvas when active
  input.renderTouchControls(displayCtx);
}

function loop(now) {
  if (game.state.scene === 'act3') {
    // The 3D boss overlay is running; keep the 2D game parked.
    lastTime = now;
    accumulator = 0;
    requestAnimationFrame(loop);
    return;
  }
  const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    input.pollFrame();
    if (input.needsRotate) {
      // Held upright: the game waits, and stray taps are dropped.
      input.consumeViewportTaps();
      input.consumePointerEvents();
    } else {
      handleViewportTaps();
      handleInventoryPointers();
      game.update(FIXED_DT, input);
    }
    accumulator -= FIXED_DT;
  }

  renderFrame();
  requestAnimationFrame(loop);
}

// Expose read-only reference for debugging/automated verification
window.__RPG__ = {
  game,
  input,
  assets,
  getViewport: () => viewportRect,
};

requestAnimationFrame(loop);
