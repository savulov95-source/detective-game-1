/** Shared input state, written by keyboard and touch controls, read by the engine. */
export const input = {
  keys: new Set<string>(),
  joy: { x: 0, y: 0 },
  sprintHeld: false,
  visionQueued: false,
};

export function resetInput() {
  input.keys.clear();
  input.joy.x = 0;
  input.joy.y = 0;
  input.sprintHeld = false;
  input.visionQueued = false;
}

// event.code is layout independent, so WASD works with a Russian keyboard too.
const GAME_KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "KeyE",
  "KeyQ",
  "Space",
]);

export function bindKeyboard(isActive: () => boolean) {
  const down = (e: KeyboardEvent) => {
    if (!GAME_KEYS.has(e.code) || !isActive()) return;
    e.preventDefault();
    if ((e.code === "KeyE" || e.code === "KeyQ" || e.code === "Space") && !e.repeat) input.visionQueued = true;
    input.keys.add(e.code);
  };
  const up = (e: KeyboardEvent) => {
    input.keys.delete(e.code);
  };
  const blur = () => resetInput();
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}
