import {
  MathUtils,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three';
import { groundHeightAt } from '../world/heightfield';

function pointerLockDisabled(): boolean {
  if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  return params.has('nolock') || params.has('screenshot');
}

let lastUnlockAt = -Infinity;

/** Не даёт обработать Esc дважды: pointerlockchange уже поставил паузу. */
export function pointerUnlockRecently(): boolean {
  return performance.now() - lastUnlockAt < 600;
}

export class ThirdPersonCamera {
  yaw: number;
  pitch = 0.3;
  distance = 9.2;
  sensitivity = 1;
  private enabled = true;
  private dragging = false;
  private locked = false;
  private lockDisabled = pointerLockDisabled();
  private lastX = 0;
  private lastY = 0;
  private onLockChange: ((locked: boolean) => void) | null = null;
  private readonly raycaster = new Raycaster();
  private readonly target = new Vector3();
  private readonly desired = new Vector3();
  private readonly direction = new Vector3();
  private readonly camera: PerspectiveCamera;
  private readonly domElement: HTMLCanvasElement;
  private initialized = false;

  constructor(camera: PerspectiveCamera, domElement: HTMLCanvasElement, yaw = 0) {
    this.camera = camera;
    this.domElement = domElement;
    this.yaw = yaw;
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  setLockChangeHandler(handler: (locked: boolean) => void): void {
    this.onLockChange = handler;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.dragging = false;
      this.releaseLock();
    }
  }

  setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
  }

  isLocked(): boolean {
    return this.locked;
  }

  canLock(): boolean {
    return !this.lockDisabled;
  }

  requestLock(): void {
    if (
      this.lockDisabled ||
      !this.enabled ||
      this.locked ||
      document.pointerLockElement === this.domElement
    ) {
      return;
    }
    try {
      const result = this.domElement.requestPointerLock() as
        | Promise<void>
        | undefined;
      if (result && typeof result.catch === 'function') {
        void result.catch(() => {
          // Браузер не дал захват — останется перетаскивание мышью.
        });
      }
    } catch {
      this.lockDisabled = true;
    }
  }

  releaseLock(): void {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
  }

  update(dt: number, position: Vector3, blockers: Object3D[]): void {
    this.target.set(position.x, position.y + 1.55, position.z);
    const cosPitch = Math.cos(this.pitch);
    this.direction.set(
      Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosPitch,
    );

    let allowedDistance = this.distance;
    this.raycaster.set(this.target, this.direction);
    this.raycaster.far = this.distance;
    const hits = this.raycaster.intersectObjects(blockers, true);
    if (hits.length > 0) {
      allowedDistance = MathUtils.clamp(
        hits[0].distance - 0.45,
        2.2,
        this.distance,
      );
    }

    for (let i = 2; i <= 10; i += 1) {
      const distance = (this.distance * i) / 10;
      if (distance > allowedDistance) break;
      const x = this.target.x + this.direction.x * distance;
      const y = this.target.y + this.direction.y * distance;
      const z = this.target.z + this.direction.z * distance;
      if (y < groundHeightAt(x, z) + 0.5) {
        allowedDistance = Math.min(
          allowedDistance,
          Math.max(2.2, distance - 0.55),
        );
        break;
      }
    }

    this.desired
      .copy(this.target)
      .addScaledVector(this.direction, allowedDistance);
    this.desired.y = Math.max(
      groundHeightAt(this.desired.x, this.desired.z) + 0.55,
      this.desired.y,
    );

    if (!this.initialized) {
      this.camera.position.copy(this.desired);
      this.initialized = true;
    } else {
      const smoothing = 1 - Math.exp(-11 * dt);
      this.camera.position.lerp(this.desired, smoothing);
    }
    const floor =
      groundHeightAt(this.camera.position.x, this.camera.position.z) + 0.45;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    this.camera.lookAt(this.target.x, this.target.y + 0.15, this.target.z);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled || event.button !== 0) return;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dragging = !this.locked;
    if (!this.locked) this.requestLock();
    if (!this.locked) {
      this.domElement.setPointerCapture(event.pointerId);
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.locked) {
      this.yaw -= event.movementX * 0.0024 * this.sensitivity;
      this.pitch = MathUtils.clamp(
        this.pitch + event.movementY * 0.0022 * this.sensitivity,
        0.04,
        1.12,
      );
      return;
    }
    if (!this.dragging) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.yaw -= dx * 0.0042 * this.sensitivity;
    this.pitch = MathUtils.clamp(
      this.pitch + dy * 0.0034 * this.sensitivity,
      0.04,
      1.12,
    );
  };

  private onPointerUp = (): void => {
    this.dragging = false;
  };

  private onPointerLockChange = (): void => {
    const wasLocked = this.locked;
    const locked = document.pointerLockElement === this.domElement;
    this.locked = locked;
    if (locked) this.dragging = false;
    if (wasLocked && !locked) lastUnlockAt = performance.now();
    this.onLockChange?.(locked);
  };

  private onWheel = (event: WheelEvent): void => {
    if (!this.enabled) return;
    event.preventDefault();
    this.distance = MathUtils.clamp(
      this.distance + event.deltaY * 0.006,
      4.6,
      14,
    );
  };

  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
