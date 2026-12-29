import {
  Color,
  DepthTexture,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { colorGradeFor } from './colorGrade';
import { PALETTE } from './palette';
import {
  daylight,
  nightAmount,
  sunDirection,
  sunsetAmount,
} from './sky';
import {
  VolumetricLightPass,
  type AtmosphereState,
} from './volumetric';

export interface PostFX {
  render: () => void;
  setSize: (width: number, height: number) => void;
  setPixelRatio: (ratio: number) => void;
  /** Обновляет цветокоррекцию и объёмный свет по фазе игровых суток. */
  setTime: (t: number) => void;
  dispose: () => void;
}

const ColorGradeShader = {
  name: 'ColorGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new Vector3(1, 1, 1) },
    uLift: { value: new Vector3(0, 0, 0) },
    uShadowTint: { value: new Vector3(1, 1, 1) },
    uHighlightTint: { value: new Vector3(1, 1, 1) },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.14 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform vec3 uLift;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      color = color * uTint + uLift;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      float shadowWeight = 1.0 - smoothstep(0.05, 0.55, luma);
      float highlightWeight = smoothstep(0.45, 0.95, luma);
      color *= mix(vec3(1.0), uShadowTint, shadowWeight);
      color *= mix(vec3(1.0), uHighlightTint, highlightWeight);
      color = (color - 0.5) * uContrast + 0.5;
      luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      vec2 centered = vUv * 2.0 - 1.0;
      float vignette = smoothstep(0.55, 1.45, length(centered * vec2(0.86, 1.0)));
      color *= 1.0 - vignette * uVignette;
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `,
};

export function createPostFX(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
): PostFX {
  const composer = new EffectComposer(renderer);

  // Буферы глубины нужны объёмному проходу. Вешаем DepthTexture на оба
  // внутренних таргета: чётность свопов между кадрами может меняться.
  const attachDepth = (): void => {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      target.depthTexture = new DepthTexture(target.width, target.height);
    }
  };
  attachDepth();
  const syncDepthSizes = (): void => {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      const depth = target.depthTexture;
      if (!depth) continue;
      if (depth.image.width !== target.width || depth.image.height !== target.height) {
        depth.image.width = target.width;
        depth.image.height = target.height;
        depth.needsUpdate = true;
      }
    }
  };

  composer.addPass(new RenderPass(scene, camera));

  const volumetric = new VolumetricLightPass();
  composer.addPass(volumetric);

  // UnrealBloomPass сам держит буферы половинного разрешения.
  const bloom = new UnrealBloomPass(
    new Vector2(256, 256),
    0.26,
    0.35,
    0.82,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Цветокоррекция идёт после OutputPass, уже в отображаемом sRGB-пространстве:
  // так проще управлять контрастом, насыщенностью и оттенками теней/светов.
  const gradePass = new ShaderPass(ColorGradeShader);
  composer.addPass(gradePass);

  const sunColor = new Color(PALETTE.sun);
  const fogColor = new Color(PALETTE.skyHorizon);
  const sunTint = new Color(PALETTE.sun);
  const sunsetTint = new Color(PALETTE.coral);
  const dayFog = new Color(PALETTE.skyHorizon);
  const nightFog = new Color(PALETTE.nightHorizon);
  const atmosphere: AtmosphereState = {
    sunDirection: new Vector3(0, 1, 0),
    sunColor,
    fogColor,
    sunVisible: 0,
    shaftStrength: 0,
    fogDensity: 0.0008,
    sunEnergy: 0,
    night: 0,
  };

  const setTime = (t: number): void => {
    const day = daylight(t);
    const sunset = sunsetAmount(t);
    const night = nightAmount(t);

    const grade = colorGradeFor(day, sunset, night);
    const uniforms = gradePass.uniforms;
    (uniforms.uTint.value as Vector3).set(grade.tint[0], grade.tint[1], grade.tint[2]);
    (uniforms.uLift.value as Vector3).set(grade.lift[0], grade.lift[1], grade.lift[2]);
    (uniforms.uShadowTint.value as Vector3).set(
      grade.shadowTint[0],
      grade.shadowTint[1],
      grade.shadowTint[2],
    );
    (uniforms.uHighlightTint.value as Vector3).set(
      grade.highlightTint[0],
      grade.highlightTint[1],
      grade.highlightTint[2],
    );
    uniforms.uSaturation.value = grade.saturation;
    uniforms.uContrast.value = grade.contrast;
    uniforms.uVignette.value = grade.vignette;

    const sun = sunDirection(t);
    atmosphere.sunDirection.copy(sun);
    sunColor.copy(sunTint).lerp(sunsetTint, sunset * 0.55);
    fogColor.copy(dayFog).lerp(nightFog, night * 0.9);
    if (sunset > 0) {
      fogColor.lerp(sunsetTint, sunset * 0.22);
    }
    const sunUp = Math.min(
      1,
      Math.max(0, (sun.y + 0.04) / 0.12),
    );
    atmosphere.sunVisible = sunUp;
    atmosphere.shaftStrength =
      sunUp * (1 - night * 0.92) * (0.72 + sunset * 0.8 + day * 0.22);
    atmosphere.fogDensity = 0.00078 * (0.9 + night * 0.25);
    atmosphere.sunEnergy = sunUp * (0.42 + day * 0.58) * (1 - night * 0.82);
    atmosphere.night = night;
    volumetric.updateAtmosphere(camera, atmosphere);
  };
  setTime(0);

  return {
    render: () => composer.render(),
    setSize: (width, height) => {
      composer.setSize(width, height);
      syncDepthSizes();
    },
    setPixelRatio: (ratio) => {
      composer.setPixelRatio(ratio);
      syncDepthSizes();
    },
    setTime,
    dispose: () => {
      for (const target of [composer.renderTarget1, composer.renderTarget2]) {
        target.depthTexture?.dispose();
      }
      volumetric.dispose();
      composer.dispose();
    },
  };
}
