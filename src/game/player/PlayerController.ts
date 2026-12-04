import { MathUtils, Vector3 } from 'three';
import type { Collider } from '../worldTypes';

export interface PlayerInput {
  forward: number;
  strafe: number;
  run: boolean;
}

export interface PlayerStats {
  hunger: number;
  energy: number;
}

export interface MoveResult {
  moving: boolean;
  running: boolean;
  speed: number;
  stepped: boolean;
}

const RADIUS = 0.38;
const WALK_SPEED = 4;
const RUN_SPEED = 7;

export class PlayerController {
  readonly position = new Vector3();
  yaw = Math.PI;
  private speed = 0;
  private moving = false;
  private running = false;
  private stepDistance = 0;

  constructor(
    x: number,
    z: number,
    yaw: number,
    private readonly bounds: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    },
  ) {
    this.position.set(x, 0, z);
    this.yaw = yaw;
  }

  teleport(x: number, z: number, yaw?: number): void {
    this.position.set(x, 0, z);
    if (yaw !== undefined) this.yaw = yaw;
  }

  update(
    dt: number,
    input: PlayerInput,
    cameraYaw: number,
    colliders: Collider[],
    stats: PlayerStats,
  ): MoveResult {
    const forward = new Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const wish = forward.multiplyScalar(input.forward).add(
      right.multiplyScalar(input.strafe),
    );

    if (wish.lengthSq() > 0.001) {
      wish.normalize();
    }

    const canRun = stats.energy > 20 && input.run;
    const running = canRun && wish.lengthSq() > 0.001;
    let speed = running ? RUN_SPEED : WALK_SPEED;
    if (stats.hunger < 20) speed *= 0.85;
    if (stats.energy < 20) speed *= 0.8;

    const moving = wish.lengthSq() > 0.001;
    const targetSpeed = moving ? speed : 0;
    this.speed = MathUtils.damp(this.speed, targetSpeed, 12, dt);
    this.moving = moving;
    this.running = running;

    let stepped = false;
    if (moving) {
      const targetYaw = Math.atan2(wish.x, wish.z);
      let difference = targetYaw - this.yaw;
      while (difference > Math.PI) difference -= Math.PI * 2;
      while (difference < -Math.PI) difference += Math.PI * 2;
      this.yaw += difference * Math.min(1, dt * 14);

      const distance = this.speed * dt;
      const nextX = this.position.x + wish.x * distance;
      const nextZ = this.position.z + wish.z * distance;
      const clampedX = MathUtils.clamp(nextX, this.bounds.minX, this.bounds.maxX);
      const clampedZ = MathUtils.clamp(nextZ, this.bounds.minZ, this.bounds.maxZ);

      if (!this.collides(clampedX, this.position.z, colliders)) {
        this.position.x = clampedX;
      }
      if (!this.collides(this.position.x, clampedZ, colliders)) {
        this.position.z = clampedZ;
      }

      this.stepDistance += distance;
      const stride = running ? 1.65 : 1.05;
      if (this.stepDistance >= stride) {
        this.stepDistance = 0;
        stepped = true;
      }
    } else {
      this.stepDistance = 0;
    }

    return {
      moving: this.moving && this.speed > 0.1,
      running: this.running,
      speed: this.speed,
      stepped,
    };
  }

  private collides(x: number, z: number, colliders: Collider[]): boolean {
    for (const collider of colliders) {
      if (
        x + RADIUS > collider.minX &&
        x - RADIUS < collider.maxX &&
        z + RADIUS > collider.minZ &&
        z - RADIUS < collider.maxZ
      ) {
        return true;
      }
    }
    return false;
  }
}
