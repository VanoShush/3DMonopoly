import {
  DataTexture,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LinearFilter,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { groundHeightAt } from '../world/heightfield';
import { roadTopOffsetAt } from './roads';

export interface ContactAnchor {
  /** Объект, под которым рисуется мягкая контактная тень. */
  object: Object3D;
  /** Радиус тени в метрах. */
  radius: number;
}

function blobTexture(): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const dist = Math.min(1, Math.hypot(dx, dy) * 2);
      // Мягкий центр и плавное затухание к краю.
      const core = 1 - Math.min(1, Math.max(0, (dist - 0.12) / 0.88));
      const alpha = Math.pow(core, 1.7);
      const index = (y * size + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Контактные тени для динамических персонажей и животных: один InstancedMesh
 * с мягким радиальным пятном, прижатым к земле. Даёт «заземление» ног без
 * дополнительных проходов SSAO и без роста числа draw calls.
 */
export class ContactShadows {
  readonly group = new Group();
  readonly mesh: InstancedMesh;
  private readonly anchors: ContactAnchor[];
  private readonly texture: DataTexture;
  private readonly material: MeshBasicMaterial;
  private readonly dummy = new Object3D();
  private lastCount = -1;

  constructor(anchors: ContactAnchor[]) {
    this.anchors = anchors;
    this.group.name = 'contact-shadows';
    this.texture = blobTexture();
    this.material = new MeshBasicMaterial({
      map: this.texture,
      color: 0x111a12,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new InstancedMesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      this.material,
      Math.max(1, anchors.length),
    );
    this.mesh.name = 'contact-shadow-blobs';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 1;
    this.group.add(this.mesh);
    this.update();
  }

  update(): void {
    let count = 0;
    for (const anchor of this.anchors) {
      const object = anchor.object;
      const x = object.position.x;
      const z = object.position.z;
      const ground = groundHeightAt(x, z);
      const height = Math.max(0, object.position.y - ground);
      const dummy = this.dummy;
      if (!object.visible) {
        // Житель внутри бизнеса или скрытый объект: пятно не рисуем.
        dummy.position.set(x, ground - 10, z);
        dummy.scale.set(0, 0, 0);
      } else if (height > 0.45) {
        // Персонаж на поясе/платформе/в прыжке: пятно на земле под ним
        // выглядело бы оторванным, поэтому прячем.
        dummy.position.set(x, ground - 10, z);
        dummy.scale.set(0, 0, 0);
      } else {
        const airborne = Math.min(1, height / 0.45);
        const radius = anchor.radius * (1 - airborne * 0.3);
        // На площади groundHeightAt уже включает мостовую, на дорогах —
        // добавляем приподнятое полотно, иначе пятно уйдёт под текстуру.
        dummy.position.set(x, ground + roadTopOffsetAt(x, z) + 0.018, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(radius * 2.4, 1, radius * 2.4);
      }
      dummy.updateMatrix();
      this.mesh.setMatrixAt(count, dummy.matrix);
      count += 1;
    }
    if (count !== this.lastCount) {
      this.lastCount = count;
      this.mesh.count = count;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.mesh.dispose();
    this.group.clear();
  }
}
