import { describe, expect, it } from 'vitest';
import type { Group } from 'three';
import { CharacterRig } from '../src/game/player/CharacterRig';

interface RigInternals {
  poseRoot: Group;
  torso: Group;
  head: Group;
  armLeft: Group;
  armRight: Group;
  legLeft: Group;
  legRight: Group;
}

function internals(rig: CharacterRig): RigInternals {
  return rig as unknown as RigInternals;
}

function settle(rig: CharacterRig, frames = 120) {
  for (let i = 0; i < frames; i += 1) rig.update(0.05, 0, false);
}

describe('CharacterRig: сценические позы', () => {
  it('сидит за столом и подносит чашку ко рту', () => {
    const rig = new CharacterRig({ character: 'male' });
    const inner = internals(rig);
    expect(rig.handAnchor.parent).toBe(inner.armRight);
    expect(rig.handAnchor.position.x).toBeCloseTo(0, 5);
    expect(rig.handAnchor.position.y).toBeCloseTo(-0.62, 5);
    expect(rig.handAnchor.position.z).toBeCloseTo(0.1, 5);

    rig.setStagePose({ kind: 'sit' });
    settle(rig);
    expect(inner.poseRoot.position.y).toBeCloseTo(-0.29, 2);
    expect(inner.legLeft.rotation.x).toBeCloseTo(-1.25, 2);
    expect(inner.armRight.rotation.x).toBeCloseTo(-1.12, 2);
    expect(inner.armRight.rotation.z).toBeCloseTo(-0.16, 2);

    rig.setStagePose({ kind: 'drink' });
    settle(rig, 40);
    expect(inner.armRight.rotation.x).toBeCloseTo(-2.35, 2);
    expect(inner.armRight.rotation.z).toBeCloseTo(-0.3, 2);
    expect(inner.head.rotation.x).toBeCloseTo(-0.1, 2);

    rig.setStagePose({ kind: 'eat' });
    settle(rig, 40);
    expect(inner.armRight.rotation.x).toBeCloseTo(-2.05, 2);
    expect(inner.head.rotation.x).toBeCloseTo(0.08, 2);

    rig.setStagePose({ kind: 'sit', high: true });
    settle(rig, 60);
    expect(inner.armRight.rotation.x).toBeCloseTo(-1.72, 2);
    expect(inner.armLeft.rotation.x).toBeCloseTo(-1.62, 2);
    rig.dispose();
  });

  it('возвращается к обычной позе после сценки', () => {
    const rig = new CharacterRig({ character: 'female' });
    const inner = internals(rig);
    rig.setStagePose({ kind: 'eat' });
    settle(rig);
    expect(inner.head.rotation.x).toBeCloseTo(0.08, 2);
    rig.setStagePose(null);
    settle(rig, 160);
    expect(Math.abs(inner.poseRoot.position.y)).toBeLessThan(0.03);
    expect(Math.abs(inner.armRight.rotation.x)).toBeLessThan(0.1);
    expect(Math.abs(inner.legLeft.rotation.x)).toBeLessThan(0.1);
    expect(Math.abs(inner.head.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.torso.rotation.x)).toBeLessThan(0.02);
    rig.dispose();
  });

  it('сценическая поза растворяется при переходе в лежание', () => {
    const rig = new CharacterRig({ character: 'female' });
    const inner = internals(rig);
    rig.setStagePose({ kind: 'eat' });
    settle(rig, 120);
    rig.setStagePose(null);
    rig.setLie(true);
    settle(rig, 160);
    expect(inner.poseRoot.rotation.x).toBeCloseTo(-Math.PI / 2, 2);
    expect(Math.abs(inner.head.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.torso.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.armRight.rotation.z - 0.03)).toBeLessThan(0.03);
    expect(Math.abs(inner.armLeft.rotation.z + 0.03)).toBeLessThan(0.03);

    rig.setLie(false);
    settle(rig, 160);
    expect(Math.abs(inner.poseRoot.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.head.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.torso.rotation.x)).toBeLessThan(0.02);
    expect(Math.abs(inner.armRight.rotation.z - 0.03)).toBeLessThan(0.03);
    expect(Math.abs(inner.armLeft.rotation.z + 0.03)).toBeLessThan(0.03);
    rig.dispose();
  });

  it('поза лежа и факел продолжают работать', () => {
    const rig = new CharacterRig({ character: 'male' });
    const inner = internals(rig);
    rig.setStagePose({ kind: 'lie' });
    settle(rig);
    expect(inner.poseRoot.rotation.x).toBeCloseTo(-Math.PI / 2, 2);
    expect(inner.poseRoot.position.y).toBeCloseTo(0.3, 2);

    rig.setStagePose(null);
    settle(rig, 160);
    rig.setLie(true);
    settle(rig, 160);
    expect(inner.poseRoot.rotation.x).toBeCloseTo(-Math.PI / 2, 2);

    rig.setLie(false);
    rig.setHoldTorch(true);
    settle(rig, 160);
    expect(inner.armRight.rotation.x).toBeLessThan(-0.8);
    rig.dispose();
  });
});
