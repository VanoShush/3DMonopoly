import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Object3D,
} from 'three';
import { WORLD_BOUNDS } from '../../data/world';
import { terrainHeightAt } from '../world/heightfield';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';
import { isOpenGround } from './nature';

const BASE_BLADES = 2200;
const MAX_BLADES = Math.floor(BASE_BLADES * 1.3);

function bladeGeometry(): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const angle of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const bx = Math.cos(angle) * 0.12;
    const bz = Math.sin(angle) * 0.12;
    const base = positions.length / 3;
    positions.push(-bx, 0, -bz, bx, 0, bz, 0, 0.55, 0);
    indices.push(base, base + 1, base + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export class GrassField {
  readonly group = new Group();
  private readonly mesh: InstancedMesh;
  private available = 0;

  constructor() {
    this.mesh = new InstancedMesh(
      bladeGeometry(),
      toonMaterial(PALETTE.grassLight, { side: DoubleSide }),
      MAX_BLADES,
    );
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    const dummy = new Object3D();
    let seed = 7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    for (
      let attempt = 0;
      attempt < MAX_BLADES * 12 && placed < MAX_BLADES;
      attempt += 1
    ) {
      const x =
        WORLD_BOUNDS.minX +
        4 +
        random() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 8);
      const z =
        WORLD_BOUNDS.minZ +
        4 +
        random() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 8);
      if (!isOpenGround(x, z, 0.4)) continue;
      const y = terrainHeightAt(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.y = random() * Math.PI * 2;
      dummy.scale.setScalar(0.8 + random() * 0.8);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    this.available = placed;
    this.mesh.count = placed;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
  }

  setDensity(ratio: number): void {
    this.mesh.count = Math.max(
      0,
      Math.min(this.available, Math.floor(BASE_BLADES * ratio)),
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as { dispose: () => void }).dispose();
    this.group.clear();
  }
}
