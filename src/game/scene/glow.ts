import {
  AdditiveBlending,
  CanvasTexture,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
} from 'three';

export function createGlowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 242, 205, 1)');
  gradient.addColorStop(0.22, 'rgba(255, 208, 126, 0.85)');
  gradient.addColorStop(0.6, 'rgba(255, 172, 76, 0.25)');
  gradient.addColorStop(1, 'rgba(255, 150, 50, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createGlowSprite(
  texture: CanvasTexture,
  color: number,
  size: number,
): Sprite {
  const material = new SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
  });
  const sprite = new Sprite(material);
  sprite.scale.set(size, size, 1);
  return sprite;
}
