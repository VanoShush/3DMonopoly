import {
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { MOUNTAIN_PEAKS, type MountainPeak } from '../../data/world';
import { terrainHeightAt } from '../world/heightfield';
import type { WorldPart } from '../worldTypes';

const BASE_GREEN = new Color(0x4c6247);
const ROCK_LOW = new Color(0x596354);
const ROCK_MID = new Color(0x73776a);
const ROCK_HIGH = new Color(0x989b90);
const SNOW = new Color(0xe8edea);

function peakNoise(angle: number, ring: number, seed: number): number {
  return (
    Math.sin(angle * 3.1 + seed * 1.7 + ring * 0.6) * 0.5 +
    Math.sin(angle * 5.3 - seed * 2.3 + ring * 1.1) * 0.3
  );
}

function mountainGeometry(peak: MountainPeak, seed: number): BufferGeometry {
  const geometry = new ConeGeometry(
    peak.radius,
    peak.height,
    12,
    6,
  );
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const color = new Color();

  for (let i = 0; i < positions.count; i += 1) {
    const y = positions.getY(i);
    const normalized = (y + peak.height / 2) / peak.height;
    const angle = Math.atan2(positions.getZ(i), positions.getX(i));
    if (normalized < 0.98) {
      const scale = 1 + peakNoise(angle, Math.round(normalized * 5), seed) * 0.09;
      positions.setX(i, positions.getX(i) * scale);
      positions.setZ(i, positions.getZ(i) * scale);
      positions.setY(
        i,
        y + Math.sin(angle * 4 + seed) * peak.height * 0.012,
      );
    }

    const snowLine = 0.6 + peakNoise(angle, 2, seed) * 0.06;
    if (peak.snow && normalized > snowLine) {
      color.copy(SNOW).lerp(ROCK_HIGH, Math.max(0, 0.2 - normalized * 0.1));
    } else if (normalized > 0.5) {
      color.copy(ROCK_MID).lerp(ROCK_HIGH, (normalized - 0.5) / 0.5);
    } else if (normalized > 0.16) {
      color.copy(ROCK_LOW).lerp(ROCK_MID, (normalized - 0.16) / 0.34);
    } else {
      color.copy(ROCK_LOW).lerp(BASE_GREEN, 1 - normalized / 0.16);
    }
    const shade = 0.92 + Math.sin(angle * 9 + seed * 3) * 0.05;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }

  positions.needsUpdate = true;
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function mountain(peak: MountainPeak, seed: number): Mesh {
  const mesh = new Mesh(
    mountainGeometry(peak, seed),
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.98,
      metalness: 0,
      flatShading: true,
    }),
  );
  mesh.position.set(
    peak.x,
    terrainHeightAt(peak.x, peak.z) + peak.height / 2 - peak.height * 0.17,
    peak.z,
  );
  mesh.rotation.y = seed * 0.7;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

function foothill(
  x: number,
  z: number,
  radius: number,
  height: number,
  color: number,
): Mesh {
  const mesh = new Mesh(
    new ConeGeometry(radius, height, 7, 1),
    new MeshStandardMaterial({
      color,
      roughness: 1,
      flatShading: true,
    }),
  );
  mesh.position.set(x, terrainHeightAt(x, z) + height / 2 - height * 0.22, z);
  mesh.rotation.y = x * 0.03 + z * 0.02;
  return mesh;
}

export function createMountains(): WorldPart {
  const group = new Group();
  group.name = 'mountains';

  const foothills = [
    [-118, -122, 34, 13, 0x5f6e5a],
    [-60, -160, 42, 16, 0x64725c],
    [40, -168, 46, 18, 0x606f59],
    [122, -124, 36, 14, 0x64735e],
    [140, -20, 34, 12, 0x66755f],
    [124, 96, 40, 15, 0x61705b],
    [30, 150, 46, 17, 0x5d6c58],
    [-92, 142, 38, 14, 0x63725d],
    [-154, 40, 36, 13, 0x5f6c58],
    [-150, -46, 32, 12, 0x63705b],
  ] as const;
  for (const [x, z, radius, height, color] of foothills) {
    group.add(foothill(x, z, radius, height, color));
  }

  MOUNTAIN_PEAKS.forEach((peak, index) => {
    group.add(mountain(peak, index + 1));
  });

  return { group, colliders: [] };
}
