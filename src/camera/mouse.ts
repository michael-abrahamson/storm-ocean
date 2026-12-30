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

const POINTER_STAYS = 1800;

/** Takes the pointer away when it lies still, so nothing covers the storm. It comes back when you move it. */
export function hideStillPointer(): void {
  const { classList } = document.documentElement;
  let timer = 0;
  const wake = () => {
    classList.remove('still');
    clearTimeout(timer);
    timer = window.setTimeout(() => classList.add('still'), POINTER_STAYS);
  };
  addEventListener('pointermove', wake, { passive: true });
  wake();
}
