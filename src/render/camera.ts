// Map camera: which part of a big map the canvas shows, at what zoom. Render-side only — the sim
// never sees it. World pixels are tile * TILE; the camera maps them to canvas pixels.
export const TILE = 16; // matches the pixel-art sprites (src/render/art)
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4;
const PAN_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  w: [0, -1],
  s: [0, 1],
};
const KEY_PAN_PX = 900; // canvas pixels per second
const DRAG_START_PX = 5;

export interface Camera {
  /** World pixel at the canvas's top-left corner. */
  x: number;
  y: number;
  zoom: number;
  /** Map size in tiles, for clamping. */
  map_w: number;
  map_h: number;
}

export const new_camera = (map_w: number, map_h: number): Camera => ({
  x: 0,
  y: 0,
  zoom: 1,
  map_w,
  map_h,
});

/** Keep some map on screen: the view may not wander off past the map edges. */
export function clamp(cam: Camera, canvas: HTMLCanvasElement): void {
  const vw = canvas.width / cam.zoom;
  const vh = canvas.height / cam.zoom;
  const ww = cam.map_w * TILE;
  const wh = cam.map_h * TILE;
  cam.x = ww <= vw ? (ww - vw) / 2 : Math.max(0, Math.min(ww - vw, cam.x));
  cam.y = wh <= vh ? (wh - vh) / 2 : Math.max(0, Math.min(wh - vh, cam.y));
}

export function center_on(cam: Camera, canvas: HTMLCanvasElement, tx: number, ty: number): void {
  cam.x = (tx + 0.5) * TILE - canvas.width / cam.zoom / 2;
  cam.y = (ty + 0.5) * TILE - canvas.height / cam.zoom / 2;
  clamp(cam, canvas);
}

/** Zoom so about `tiles` tiles fit across the canvas (the start view shows the whole camp area). */
export function fit_width(cam: Camera, canvas: HTMLCanvasElement, tiles: number): void {
  cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, canvas.width / (tiles * TILE)));
}

/** Canvas pixel under a mouse event (the canvas may be scaled by CSS / device pixel ratio). */
function canvas_px(canvas: HTMLCanvasElement, ev: MouseEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [
    ((ev.clientX - r.left) * canvas.width) / r.width,
    ((ev.clientY - r.top) * canvas.height) / r.height,
  ];
}

export function tile_at(canvas: HTMLCanvasElement, cam: Camera, ev: MouseEvent): [number, number] {
  const [px, py] = canvas_px(canvas, ev);
  return [
    Math.floor((cam.x + px / cam.zoom) / TILE),
    Math.floor((cam.y + py / cam.zoom) / TILE),
  ];
}

/** Zoom by `factor` keeping the world point under canvas pixel (px, py) in place. */
function zoom_at(cam: Camera, canvas: HTMLCanvasElement, px: number, py: number, factor: number) {
  const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * factor));
  const wx = cam.x + px / cam.zoom;
  const wy = cam.y + py / cam.zoom;
  cam.zoom = z;
  cam.x = wx - px / z;
  cam.y = wy - py / z;
  clamp(cam, canvas);
}

/**
 * Mouse and keyboard control: wheel zooms around the cursor, dragging (any button) pans, arrows/WASD
 * pan. Returns `dragged()`, true right after a drag so the click that ends it is not a selection.
 */
export function attach_camera(canvas: HTMLCanvasElement, cam: Camera): { dragged: () => boolean } {
  let drag: { x: number; y: number; moved: boolean } | null = null;
  let was_drag = false;
  const held = new Set<string>();
  canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const [px, py] = canvas_px(canvas, ev);
      zoom_at(cam, canvas, px, py, Math.exp(-ev.deltaY * 0.0015));
    },
    { passive: false },
  );
  canvas.addEventListener("pointerdown", (ev) => {
    drag = { x: ev.clientX, y: ev.clientY, moved: false };
    was_drag = false;
  });
  window.addEventListener("pointermove", (ev) => {
    if (!drag || !ev.buttons) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_START_PX) return;
    drag.moved = true;
    const r = canvas.getBoundingClientRect();
    cam.x -= (dx * canvas.width) / r.width / cam.zoom;
    cam.y -= (dy * canvas.height) / r.height / cam.zoom;
    clamp(cam, canvas);
    drag.x = ev.clientX;
    drag.y = ev.clientY;
  });
  window.addEventListener("pointerup", () => {
    was_drag = !!drag?.moved;
    drag = null;
  });
  window.addEventListener("keydown", (ev) => {
    if (PAN_KEYS[ev.key] && !(ev.target instanceof HTMLInputElement)) held.add(ev.key);
  });
  window.addEventListener("keyup", (ev) => held.delete(ev.key));
  window.addEventListener("blur", () => held.clear());
  let last = performance.now();
  const pan_loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const k of held) {
      const [dx, dy] = PAN_KEYS[k] ?? [0, 0];
      cam.x += (dx * KEY_PAN_PX * dt) / cam.zoom;
      cam.y += (dy * KEY_PAN_PX * dt) / cam.zoom;
    }
    if (held.size) clamp(cam, canvas);
    requestAnimationFrame(pan_loop);
  };
  requestAnimationFrame(pan_loop);
  return { dragged: () => was_drag };
}
