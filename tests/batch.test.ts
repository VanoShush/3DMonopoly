import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  Texture,
} from 'three';
import { batchStaticGroup } from '../src/game/scene/batch';
import { toonMaterial } from '../src/game/scene/materials';

function box(
  parent: Object3D,
  size: number,
  x: number,
  color: number,
  castShadow = true,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(size, size, size), toonMaterial(color));
  mesh.position.set(x, size / 2, 0);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

describe('batchStaticGroup', () => {
  it('склеивает статические меши по материалу, сохраняя цвет в вершинных цветах', () => {
    const root = new Group();
    root.name = 'test';
    box(root, 1, 0, 0xff0000);
    box(root, 1, 3, 0xff0000);
    box(root, 1, 6, 0x00ff00);
    const meshesBefore = root.children.filter((child) => (child as Mesh).isMesh);
    expect(meshesBefore.length).toBe(3);

    const created = batchStaticGroup(root, { name: 'test', shadowMinCount: 2 });
    expect(created.length).toBe(2);
    for (const mesh of created) {
      expect(mesh.material).toBeInstanceOf(MeshToonMaterial);
      const material = mesh.material as MeshToonMaterial;
      expect(material.vertexColors).toBe(true);
      expect(mesh.geometry.getAttribute('color')).toBeTruthy();
      expect(mesh.geometry.getAttribute('uv')).toBeFalsy();
    }
    const red = created.find(
      (mesh) => mesh.geometry.getAttribute('position').count === 72,
    );
    expect(red).toBeTruthy();
    expect(red!.castShadow).toBe(true);
    const green = created.find((mesh) => mesh !== red)!;
    // В зелёном бакете один исходный меш — порог 2 не даёт ему отбрасывать тень.
    expect(green.castShadow).toBe(false);
    expect(root.children.length).toBe(2);
  });

  it('уважает динамические поддеревья, noBatch, спрайты и общие материалы', () => {
    const root = new Group();
    box(root, 1, 0, 0xff0000);
    const dynamic = new Group();
    dynamic.userData.dynamic = true;
    box(dynamic, 1, 10, 0xff0000);
    root.add(dynamic);
    const noBatch = box(root, 1, 20, 0xff0000);
    noBatch.userData.noBatch = true;
    const sprite = new Sprite(new SpriteMaterial());
    sprite.position.set(5, 1, 0);
    root.add(sprite);
    const sharedMaterial = toonMaterial(0xff0000);
    sharedMaterial.userData.shared = true;
    const shared = new Mesh(new BoxGeometry(1, 1, 1), sharedMaterial);
    shared.position.set(30, 0.5, 0);
    root.add(shared);
    const basic = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    basic.position.set(40, 0.5, 0);
    root.add(basic);

    batchStaticGroup(root, { name: 'mixed' });
    const meshes: Mesh[] = [];
    root.traverse((object) => {
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    expect(meshes).toContain(noBatch);
    expect(meshes).toContain(shared);
    expect(meshes).toContain(basic);
    expect(dynamic.children.length).toBe(1);
    // склеенный красный + динамический + noBatch + общий + basic
    expect(meshes.length).toBe(5);
    expect(root.children).toContain(sprite);
  });

  it('не склеивает материалы с разными текстурами', () => {
    const root = new Group();
    const mapA = new Texture();
    const mapB = new Texture();
    const add = (map: Texture, x: number) => {
      const material = toonMaterial(0xffffff);
      material.map = map;
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
      mesh.position.set(x, 0.5, 0);
      root.add(mesh);
    };
    add(mapA, 0);
    add(mapA, 2);
    add(mapB, 4);

    const created = batchStaticGroup(root, { name: 'maps' });
    expect(created.length).toBe(2);
    const maps = created.map((mesh) => (mesh.material as MeshToonMaterial).map);
    expect(new Set(maps).size).toBe(2);
    expect(maps).toContain(mapA);
    expect(maps).toContain(mapB);
    const counts = created
      .map((mesh) => mesh.geometry.getAttribute('position').count)
      .sort((a, b) => a - b);
    expect(counts).toEqual([36, 72]);
  });

  it('учитывает карты нормалей и шероховатости в ключе бакета и переносит их', () => {
    const root = new Group();
    const map = new Texture();
    const normalA = new Texture();
    const normalB = new Texture();
    const roughness = new Texture();
    const add = (normalMap: Texture, x: number) => {
      const material = new MeshStandardMaterial({
        map,
        normalMap,
        roughnessMap: roughness,
        roughness: 1,
      });
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
      mesh.position.set(x, 0.5, 0);
      root.add(mesh);
    };
    add(normalA, 0);
    add(normalA, 2);
    add(normalB, 4);

    const created = batchStaticGroup(root, { name: 'normal-maps' });
    expect(created.length).toBe(2);
    const normals = created.map(
      (mesh) => (mesh.material as MeshStandardMaterial).normalMap,
    );
    expect(normals).toContain(normalA);
    expect(normals).toContain(normalB);
    for (const mesh of created) {
      const material = mesh.material as MeshStandardMaterial;
      expect(material.roughnessMap).toBe(roughness);
      expect(material.map).toBeTruthy();
      expect(mesh.geometry.getAttribute('uv')).toBeTruthy();
    }
  });

  it('сохраняет мировые координаты при смещённом корне и флаг windowLit', () => {
    const root = new Group();
    root.position.set(10, 5, 0);
    const windowGlass = box(root, 2, 0, 0x3b5869, false);
    windowGlass.userData.windowLit = true;
    box(root, 1, 4, 0xff0000, false);
    root.updateMatrixWorld(true);

    const created = batchStaticGroup(root, { name: 'offset' });
    const glass = created.find((mesh) => mesh.userData.windowLit === true);
    expect(glass).toBeTruthy();
    expect(glass!.castShadow).toBe(false);
    glass!.geometry.computeBoundingBox();
    const box3 = glass!.geometry.boundingBox!;
    // Геометрия в локальных координатах корня: окно стоит на x=0, а не на x=10.
    expect(box3.min.x).toBeCloseTo(-1, 5);
    expect(box3.max.x).toBeCloseTo(1, 5);
    root.updateMatrixWorld(true);
    expect(glass!.matrixWorld.elements[12]).toBeCloseTo(10, 5);
  });
});
