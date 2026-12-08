// Keyboard, mouse and touch input. The game reads the held state every
// step (flippers, plunger charge) and the pressed queue once per step
// (start, pause, nudge, launch). Touch: tap the left or right half of the
// table for the flippers; the plunger is charged by holding the lane.

export function createInput(canvas, onPress) {
  const held = {
    left: false,
    right: false,
    plunger: false,
    nudgeLeft: false,
    nudgeRight: false,
  };
  const pressed = [];

  function keyDown(e) {
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyZ':
      case 'ArrowLeft':
        held.left = true;
        break;
      case 'Slash':
      case 'ArrowRight':
        held.right = true;
        break;
      case 'Space':
        held.plunger = true;
        pressed.push('plunger-down');
        e.preventDefault();
        break;
      case 'KeyA':
        pressed.push('nudge-left');
        break;
      case 'KeyD':
        pressed.push('nudge-right');
        break;
      case 'KeyP':
        pressed.push('pause');
        break;
      case 'KeyM':
        pressed.push('mute');
        break;
      case 'KeyR':
        pressed.push('restart');
        break;
      case 'Enter':
        pressed.push('start');
        break;
      default:
        break;
    }
  }

  function keyUp(e) {
    switch (e.code) {
      case 'KeyZ':
      case 'ArrowLeft':
        held.left = false;
        break;
      case 'Slash':
      case 'ArrowRight':
        held.right = false;
        break;
      case 'Space':
        held.plunger = false;
        pressed.push('plunger-up');
        e.preventDefault();
        break;
      default:
        break;
    }
  }

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) / rect.width;
    return { cx, cy: (e.clientY - rect.top) / rect.height };
  }

  function pointerDown(e) {
    const p = canvasPos(e);
    if (p.cy > 0.75 && p.cx > 0.86) {
      held.plunger = true;
      pressed.push('plunger-down');
      return;
    }
    if (p.cx < 0.5) held.left = true;
    else held.right = true;
    pressed.push('start');
  }

  function pointerUp(e) {
    const p = canvasPos(e);
    if (held.plunger) {
      held.plunger = false;
      pressed.push('plunger-up');
      return;
    }
    if (p.cx < 0.5) held.left = false;
    else held.right = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    held,
    /** Take and clear the pressed queue; the game handles each once. */
    takePressed() {
      const out = pressed.splice(0, pressed.length);
      if (onPress) for (const p of out) onPress(p);
      return out;
    },
    destroy() {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      canvas.removeEventListener('pointerdown', pointerDown);
      window.removeEventListener('pointerup', pointerUp);
    },
  };
}
