import {
  DataTexture,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  UnsignedByteType,
  type ColorRepresentation,
  type Side,
  type Texture,
} from 'three';

let gradientMap: DataTexture | null = null;

export function toonGradient(): DataTexture {
  if (gradientMap) return gradientMap;
  gradientMap = new DataTexture(
    new Uint8Array([90, 170, 255]),
    3,
    1,
    RedFormat,
    UnsignedByteType,
  );
  gradientMap.minFilter = NearestFilter;
  gradientMap.magFilter = NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export interface ToonOptions {
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: Side;
  map?: Texture | null;
  normalMap?: Texture | null;
  normalScale?: number;
}

export function toonMaterial(
  color: ColorRepresentation,
  options: ToonOptions = {},
): MeshToonMaterial {
  const material = new MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    ...(options.side === undefined ? {} : { side: options.side }),
    map: options.map ?? null,
    normalMap: options.normalMap ?? null,
  });
  if (options.normalScale !== undefined) {
    material.normalScale.setScalar(options.normalScale);
  }
  return material;
}

export function flatStandard(
  color: ColorRepresentation,
  roughness = 0.9,
): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness,
    flatShading: true,
  });
}

export function glowMaterial(
  color: ColorRepresentation,
  opacity = 1,
): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
  });
}
