import {
  BufferGeometry,
  Float32BufferAttribute,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  MeshToonMaterial,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonGradient } from './materials';

type BatchableMaterial = MeshToonMaterial | MeshStandardMaterial;

export interface StaticBatchOptions {
  /** Префикс имени итоговых мешей (для отладки). */
  name?: string;
  /** Сколько исходных мешей должно быть в бакете, чтобы включить тени. */
  shadowMinCount?: number;
}

interface BatchPart {
  geometry: BufferGeometry;
  mesh: Mesh;
}

interface Bucket {
  key: string;
  kind: 'toon' | 'standard';
  source: BatchableMaterial;
  hasMap: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  windowLit: boolean;
  tag: string;
  parts: BatchPart[];
  meshes: Mesh[];
}

function isBatchableMaterial(material: Material): material is BatchableMaterial {
  return material instanceof MeshToonMaterial || material instanceof MeshStandardMaterial;
}

function isSharedMaterial(material: Material): boolean {
  const record = material as Material & { userData?: { shared?: boolean } };
  return Boolean(record.userData?.shared);
}

function materialKey(material: BatchableMaterial, windowLit: boolean): string {
  const standard = material instanceof MeshStandardMaterial ? material : null;
  return [
    material.type,
    material.color.getHexString(),
    material.map ? material.map.uuid : 'nomap',
    material.normalMap ? material.normalMap.uuid : 'nonormal',
    standard?.roughnessMap ? standard.roughnessMap.uuid : 'noroughtmap',
    material.transparent ? 1 : 0,
    material.opacity,
    material.side,
    material.blending,
    material.depthWrite ? 1 : 0,
    material.depthTest ? 1 : 0,
    material.alphaTest,
    material.emissive ? material.emissive.getHexString() : '',
    material.emissiveIntensity ?? '',
    material.normalScale.x,
    material.normalScale.y,
    standard ? standard.roughness : '',
    standard ? standard.metalness : '',
    standard ? (standard.flatShading ? 1 : 0) : '',
    standard ? standard.envMapIntensity : '',
    windowLit ? 1 : 0,
  ].join('|');
}

function needsUv(material: BatchableMaterial): boolean {
  const standard = material instanceof MeshStandardMaterial ? material : null;
  return Boolean(
    material.map ||
      material.normalMap ||
      standard?.roughnessMap ||
      standard?.metalnessMap,
  );
}

function cloneTransformed(
  mesh: Mesh,
  material: BatchableMaterial,
  inverseRoot: Matrix4,
  hasMap: boolean,
): BufferGeometry {
  const source = mesh.geometry;
  const g = source.index ? source.toNonIndexed() : source.clone();
  const matrix = new Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld);
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (hasMap && name === 'uv') continue;
    g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const position = g.getAttribute('position');
  if (hasMap && !g.getAttribute('uv')) {
    g.setAttribute(
      'uv',
      new Float32BufferAttribute(new Float32Array(position.count * 2), 2),
    );
  }
  const count = position.count;
  const data = new Float32Array(count * 3);
  const color = material.color;
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = color.r;
    data[i * 3 + 1] = color.g;
    data[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(data, 3));
  return g;
}

/**
 * Склеивает статические меши внутри группы в один меш на материал-бакет
 * (toon/standard, цвет, карта, прозрачность и т.п.), запекая цвет материала
 * в вершинные цвета. Меши внутри поддерева с `userData.dynamic = true` и меши
 * с `userData.noBatch = true` остаются нетронутыми; спрайты, инстансы, точки
 * и материалы с `userData.shared` пропускаются.
 */
export function batchStaticGroup(
  root: Object3D,
  options: StaticBatchOptions = {},
): Mesh[] {
  root.updateMatrixWorld(true);
  const inverseRoot = new Matrix4().copy(root.matrixWorld).invert();
  const shadowMinCount = options.shadowMinCount ?? 4;
  const buckets = new Map<string, Bucket>();

  const visit = (object: Object3D): void => {
    if (object !== root && object.userData?.dynamic) return;
    const mesh = object as Mesh;
    const instanced = Boolean(
      (mesh as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh,
    );
    const skinned = Boolean(
      (mesh as Mesh & { isSkinnedMesh?: boolean }).isSkinnedMesh,
    );
    if (
      mesh.isMesh &&
      !instanced &&
      !skinned &&
      !mesh.userData?.noBatch &&
      !Array.isArray(mesh.material) &&
      isBatchableMaterial(mesh.material) &&
      !isSharedMaterial(mesh.material)
    ) {
      const material = mesh.material;
      const hasMap = needsUv(material);
      const hasUv = Boolean(mesh.geometry.getAttribute('uv'));
      if (!hasMap || hasUv) {
        const windowLit = mesh.userData?.windowLit === true;
        const tag = typeof mesh.userData?.batchTag === 'string' ? mesh.userData.batchTag : '';
        const key = materialKey(material, windowLit) + (tag ? `|${tag}` : '');
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            key,
            kind: material instanceof MeshToonMaterial ? 'toon' : 'standard',
            source: material,
            hasMap,
            castShadow: false,
            receiveShadow: false,
            windowLit,
            tag,
            parts: [],
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.parts.push({
          geometry: cloneTransformed(mesh, material, inverseRoot, hasMap),
          mesh,
        });
        bucket.meshes.push(mesh);
        if (mesh.castShadow) bucket.castShadow = true;
        if (mesh.receiveShadow) bucket.receiveShadow = true;
      }
    }
    for (const child of [...object.children]) visit(child);
  };
  visit(root);

  const created: Mesh[] = [];
  const candidateMaterials = new Set<Material>();
  let index = 0;
  for (const bucket of buckets.values()) {
    candidateMaterials.add(bucket.source);
    const parts = bucket.parts.map((part) => part.geometry);
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) {
      for (const mesh of bucket.meshes) mesh.removeFromParent();
      continue;
    }
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const src = bucket.source;
    const standardSrc = src instanceof MeshStandardMaterial ? src : null;
    const common = {
      color: 0xffffff,
      vertexColors: true,
      map: src.map ?? null,
      normalMap: src.normalMap ?? null,
      normalScale: src.normalScale ? src.normalScale.clone() : undefined,
      transparent: src.transparent,
      opacity: src.opacity,
      side: src.side,
      blending: src.blending,
      depthWrite: src.depthWrite,
      depthTest: src.depthTest,
      alphaTest: src.alphaTest,
      emissive: src.emissive ? src.emissive.getHex() : 0x000000,
      emissiveIntensity: src.emissiveIntensity ?? 0,
    };
    const material: BatchableMaterial =
      bucket.kind === 'toon'
        ? new MeshToonMaterial({
            ...common,
            gradientMap: (src as MeshToonMaterial).gradientMap ?? toonGradient(),
          })
        : new MeshStandardMaterial({
            ...common,
            roughness: standardSrc?.roughness ?? 1,
            metalness: standardSrc?.metalness ?? 0,
            roughnessMap: standardSrc?.roughnessMap ?? null,
            metalnessMap: standardSrc?.metalnessMap ?? null,
            envMapIntensity: standardSrc?.envMapIntensity ?? 1,
            flatShading: standardSrc?.flatShading ?? false,
          });
    const mesh = new Mesh(merged, material);
    mesh.name = `${options.name ?? (root.name || 'static')}-batch-${index}`;
    mesh.castShadow = bucket.meshes.length >= shadowMinCount && bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    if (bucket.windowLit) mesh.userData.windowLit = true;
    if (bucket.tag) mesh.userData.batchTag = bucket.tag;
    created.push(mesh);
    index += 1;
  }

  for (const bucket of buckets.values()) {
    for (const mesh of bucket.meshes) mesh.removeFromParent();
  }
  for (const mesh of created) root.add(mesh);

  // Старые материалы бакетов больше не используются в этой группе — освобождаем.
  const stillUsed = new Set<Material>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as Material | Material[];
    if (Array.isArray(material)) {
      for (const item of material) stillUsed.add(item);
    } else if (material) {
      stillUsed.add(material);
    }
  });
  for (const material of candidateMaterials) {
    if (!stillUsed.has(material) && !isSharedMaterial(material)) {
      material.dispose();
    }
  }

  return created;
}
