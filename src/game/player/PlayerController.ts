import { MathUtils, Vector3 } from 'three';
import {
  groundHeightAt,
  isDeepWaterAt,
  isShallowWaterAt,
  terrainSlopeAt,
} from '../world/heightfield';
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
  jumped: boolean;
  landed: boolean;
  grounded: boolean;
  shallowWater: boolean;
}

const RADIUS = 0.38;
const WALK_SPEED = 4;
const RUN_SPEED = 7;
const GRAVITY = 24;
const JUMP_SPEED = 7.4;
const MAX_STEP = 0.55;
const MAX_SLOPE = 1.6;

export class PlayerController {
  readonly position = new Vector3();
  yaw = Math.PI;
  private speed = 0;
  private moving = false;
  private running = false;
  private stepDistance = 0;
  private verticalSpeed = 0;
  private grounded = true;
  private jumpQueued = false;
  private shallow = false;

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
    this.position.set(x, groundHeightAt(x, z), z);
    this.yaw = yaw;
  }

  jump(): void {
    this.jumpQueued = true;
  }

  teleport(x: number, z: number, yaw?: number): void {
    this.position.set(x, groundHeightAt(x, z), z);
    this.verticalSpeed = 0;
    this.grounded = true;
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

    this.resolveOverlaps(colliders);

    const canRun = stats.energy > 20 && input.run;
    const running = canRun && wish.lengthSq() > 0.001;
    let speed = running ? RUN_SPEED : WALK_SPEED;
    if (stats.hunger < 20) speed *= 0.85;
    if (stats.energy < 20) speed *= 0.8;
    this.shallow = isShallowWaterAt(this.position.x, this.position.z);
    if (this.shallow) speed *= 0.62;

    const moving = wish.lengthSq() > 0.001;
    const targetSpeed = moving ? speed : 0;
    this.speed = MathUtils.damp(this.speed, targetSpeed, 12, dt);
    this.moving = moving;
    this.running = running;

    let stepped = false;
    let jumped = false;
    let landed = false;

    if (this.jumpQueued && this.grounded) {
      this.verticalSpeed = JUMP_SPEED;
      this.grounded = false;
      jumped = true;
    }
    this.jumpQueued = false;

    const moveSpeed = this.grounded ? this.speed : this.speed * 0.92;
    if (moving) {
      const targetYaw = Math.atan2(wish.x, wish.z);
      let difference = targetYaw - this.yaw;
      while (difference > Math.PI) difference -= Math.PI * 2;
      while (difference < -Math.PI) difference += Math.PI * 2;
      this.yaw += difference * Math.min(1, dt * 14);

      const distance = moveSpeed * dt;
      const nextX = this.position.x + wish.x * distance;
      const nextZ = this.position.z + wish.z * distance;
      const clampedX = MathUtils.clamp(nextX, this.bounds.minX, this.bounds.maxX);
      const clampedZ = MathUtils.clamp(nextZ, this.bounds.minZ, this.bounds.maxZ);

      if (this.canStandAt(clampedX, this.position.z, colliders)) {
        this.position.x = clampedX;
      }
      if (this.canStandAt(this.position.x, clampedZ, colliders)) {
        this.position.z = clampedZ;
      }

      if (this.grounded) {
        this.stepDistance += distance;
        const stride = running ? 1.65 : 1.05;
        if (this.stepDistance >= stride) {
          this.stepDistance = 0;
          stepped = true;
        }
      }
    } else {
      this.stepDistance = 0;
    }

    if (this.grounded) {
      const ground = groundHeightAt(this.position.x, this.position.z);
      if (Math.abs(ground - this.position.y) <= MAX_STEP + 0.2) {
        this.position.y = ground;
      } else if (ground < this.position.y) {
        this.grounded = false;
      }
    }

    if (!this.grounded) {
      this.verticalSpeed -= GRAVITY * dt;
      this.position.y += this.verticalSpeed * dt;
      const ground = groundHeightAt(this.position.x, this.position.z);
      if (this.position.y <= ground) {
        this.position.y = ground;
        if (!this.grounded && this.verticalSpeed < -1.5) landed = true;
        this.verticalSpeed = 0;
        this.grounded = true;
      }
    }

    return {
      moving: this.moving && this.speed > 0.1,
      running: this.running,
      speed: this.speed,
      stepped,
      jumped,
      landed,
      grounded: this.grounded,
      shallowWater: this.shallow,
    };
  }

  private canStandAt(x: number, z: number, colliders: Collider[]): boolean {
    if (this.collides(x, z, colliders)) return false;
    if (isDeepWaterAt(x, z)) return false;
    if (terrainSlopeAt(x, z) > MAX_SLOPE && this.grounded) return false;
    if (!this.grounded) return true;
    const ground = groundHeightAt(x, z);
    return ground - this.position.y <= MAX_STEP;
  }

  private overlaps(x: number, z: number, collider: Collider): boolean {
    if (
      x + RADIUS <= collider.minX ||
      x - RADIUS >= collider.maxX ||
      z + RADIUS <= collider.minZ ||
      z - RADIUS >= collider.maxZ
    ) {
      return false;
    }
    if (collider.top !== undefined && this.position.y >= collider.top - 0.06) {
      return false;
    }
    const obb = collider.obb;
    if (!obb) return true;
    // Точное расстояние от центра игрока до повёрнутого прямоугольника.
    const cos = Math.cos(obb.rotation);
    const sin = Math.sin(obb.rotation);
    const dx = x - obb.x;
    const dz = z - obb.z;
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    const nearestX = Math.max(-obb.halfWidth, Math.min(obb.halfWidth, localX));
    const nearestZ = Math.max(-obb.halfDepth, Math.min(obb.halfDepth, localZ));
    const gapX = localX - nearestX;
    const gapZ = localZ - nearestZ;
    return gapX * gapX + gapZ * gapZ < RADIUS * RADIUS;
  }

  private collides(x: number, z: number, colliders: Collider[]): boolean {
    for (const collider of colliders) {
      if (this.overlaps(x, z, collider)) return true;
    }
    return false;
  }

  /**
   * Если игрок оказался внутри коллайдера (например, на участке начали
   * стройку), выталкиваем его к ближайшей свободной стороне. Обычное
   * движение такую ситуацию не разрешает: любой шаг остаётся внутри AABB.
   */
  private resolveOverlaps(colliders: Collider[]): void {
    const epsilon = 0.02;

    for (let pass = 0; pass < 4; pass += 1) {
      const blocker = colliders.find((collider) =>
        this.overlaps(this.position.x, this.position.z, collider),
      );
      if (!blocker) return;

      let candidates: Array<{ x: number; z: number; distance: number }>;
      if (blocker.obb) {
        // Выталкиваем вдоль ближайшей грани повёрнутого корпуса.
        const obb = blocker.obb;
        const cos = Math.cos(obb.rotation);
        const sin = Math.sin(obb.rotation);
        const dx = this.position.x - obb.x;
        const dz = this.position.z - obb.z;
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;
        const clearanceX = obb.halfWidth + RADIUS + epsilon;
        const clearanceZ = obb.halfDepth + RADIUS + epsilon;
        const toWorld = (lx: number, lz: number) => ({
          x: obb.x + lx * cos + lz * sin,
          z: obb.z - lx * sin + lz * cos,
        });
        candidates = [
          toWorld(-clearanceX, localZ),
          toWorld(clearanceX, localZ),
          toWorld(localX, -clearanceZ),
          toWorld(localX, clearanceZ),
        ]
          .map((candidate) => ({
            ...candidate,
            distance: Math.hypot(
              candidate.x - this.position.x,
              candidate.z - this.position.z,
            ),
          }))
          .sort((a, b) => a.distance - b.distance);
      } else {
        candidates = [
          {
            x: blocker.minX - RADIUS - epsilon,
            z: this.position.z,
            distance: this.position.x - (blocker.minX - RADIUS),
          },
          {
            x: blocker.maxX + RADIUS + epsilon,
            z: this.position.z,
            distance: blocker.maxX + RADIUS - this.position.x,
          },
          {
            x: this.position.x,
            z: blocker.minZ - RADIUS - epsilon,
            distance: this.position.z - (blocker.minZ - RADIUS),
          },
          {
            x: this.position.x,
            z: blocker.maxZ + RADIUS + epsilon,
            distance: blocker.maxZ + RADIUS - this.position.z,
          },
        ].sort((a, b) => a.distance - b.distance);
      }

      const target = candidates.find(
        (candidate) =>
          candidate.x >= this.bounds.minX &&
          candidate.x <= this.bounds.maxX &&
          candidate.z >= this.bounds.minZ &&
          candidate.z <= this.bounds.maxZ &&
          !isDeepWaterAt(candidate.x, candidate.z) &&
          !this.collides(candidate.x, candidate.z, colliders),
      );

      if (target) {
        this.position.x = target.x;
        this.position.z = target.z;
        if (this.grounded) {
          this.position.y = groundHeightAt(target.x, target.z);
        }
        continue;
      }

      // Редкий случай: ближайшие стороны заняты. Ищем свободную точку
      // по расширяющимся окружностям, чтобы не оставить игрока в геометрии.
      for (let radius = RADIUS + 0.5; radius <= 14; radius += 0.5) {
        for (let step = 0; step < 16; step += 1) {
          const angle = (step / 16) * Math.PI * 2;
          const x = this.position.x + Math.cos(angle) * radius;
          const z = this.position.z + Math.sin(angle) * radius;
          if (
            x < this.bounds.minX ||
            x > this.bounds.maxX ||
            z < this.bounds.minZ ||
            z > this.bounds.maxZ ||
            isDeepWaterAt(x, z) ||
            this.collides(x, z, colliders)
          ) {
            continue;
          }
          this.position.x = x;
          this.position.z = z;
          if (this.grounded) {
            this.position.y = groundHeightAt(x, z);
          }
          return;
        }
      }
      return;
    }
  }
}
