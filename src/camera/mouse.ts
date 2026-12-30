import type { CameraRig } from './rig';

/** Drag to look around, wheel to zoom. */
export function watchMouse(canvas: HTMLCanvasElement, rig: CameraRig): void {
  let held = -1;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    held = event.pointerId;
    canvas.setPointerCapture(held);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === held) rig.look(event.movementX / innerHeight, event.movementY / innerHeight);
  });
  const release = (event: PointerEvent) => { if (event.pointerId === held) held = -1; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    // Some mice count in lines, not dots.
    rig.zoom(event.deltaY * (event.deltaMode === 1 ? 33 : 1));
  }, { passive: false });
}
