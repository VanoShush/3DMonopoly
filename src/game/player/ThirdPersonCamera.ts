import {
  MathUtils,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three';

export class ThirdPersonCamera {
  yaw: number;
  pitch = 0.3;
  distance = 9.2;
  sensitivity = 1;
  private enabled = true;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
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
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.dragging = false;
  }

  setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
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
      allowedDistance = MathUtils.clamp(hits[0].distance - 0.45, 2.2, this.distance);
    }

    this.desired
      .copy(this.target)
      .addScaledVector(this.direction, allowedDistance);
    this.desired.y = Math.max(0.8, this.desired.y);

    if (!this.initialized) {
      this.camera.position.copy(this.desired);
      this.initialized = true;
    } else {
      const smoothing = 1 - Math.exp(-11 * dt);
      this.camera.position.lerp(this.desired, smoothing);
    }
    if (this.camera.position.y < 0.8) this.camera.position.y = 0.8;
    this.camera.lookAt(this.target.x, this.target.y + 0.15, this.target.z);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled || event.button !== 0) return;
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.domElement.setPointerCapture(event.pointerId);
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled || !this.dragging) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.yaw -= dx * 0.0042 * this.sensitivity;
    this.pitch = MathUtils.clamp(
      this.pitch + dy * 0.0034 * this.sensitivity,
      0.06,
      1.12,
    );
  };

  private onPointerUp = (): void => {
    this.dragging = false;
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
  }
}
