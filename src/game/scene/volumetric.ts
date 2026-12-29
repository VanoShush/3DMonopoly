import {
  Color,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const FULLSCREEN_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Маска солнечного ореола: только небо вблизи направления на солнце. */
const MASK_FRAGMENT = `
  uniform sampler2D tDepth;
  uniform mat4 uInvProjection;
  uniform mat4 uCameraWorld;
  uniform vec3 uSunDir;
  uniform float uSunVisible;
  varying vec2 vUv;
  void main() {
    float depth = texture2D(tDepth, vUv).x;
    // Очищенная глубина = 1.0 только у неба: купол рисуется без записи глубины.
    float sky = step(0.9999, depth);
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 view = uInvProjection * vec4(ndc, 1.0, 1.0);
    vec3 dir = normalize(mat3(uCameraWorld) * (view.xyz / view.w));
    float cosSun = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo =
      pow(cosSun, 10.0) * 0.22 +
      pow(cosSun, 22.0) * 0.55 +
      pow(cosSun, 140.0) * 0.9;
    float value = sky * halo * uSunVisible;
    gl_FragColor = vec4(value, value, value, 1.0);
  }
`;

/** Радиальное размытие маски к экранной точке солнца. */
const BLUR_FRAGMENT = `
  uniform sampler2D tMask;
  uniform vec2 uSunUV;
  uniform float uSunVisible;
  varying vec2 vUv;
  const int SAMPLES = 24;
  void main() {
    vec2 ray = uSunUV - vUv;
    vec3 sum = vec3(0.0);
    float weightSum = 0.0;
    for (int i = 0; i < SAMPLES; i += 1) {
      float t = (float(i) + 0.5) / float(SAMPLES);
      vec2 uv = vUv + ray * (t * 0.94);
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
      float weight = 1.0 - t * 0.55;
      sum += texture2D(tMask, uv).rgb * weight;
      weightSum += weight;
    }
    vec3 result = sum / max(weightSum, 0.0001);
    gl_FragColor = vec4(result * uSunVisible, 1.0);
  }
`;

/**
 * Композит: высотный туман с солнечным рассеянием + экранные лучи.
 * Работает в линейном HDR до bloom/тонмаппинга.
 */
const COMPOSITE_FRAGMENT = `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform sampler2D tShafts;
  uniform mat4 uInvProjection;
  uniform mat4 uCameraWorld;
  uniform vec3 uCameraPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFogFalloff;
  uniform float uFogBase;
  uniform float uSunEnergy;
  uniform float uShaftStrength;
  uniform float uNight;
  varying vec2 vUv;

  const int FOG_STEPS = 4;

  void main() {
    vec3 sceneColor = texture2D(tDiffuse, vUv).rgb;
    float depth = texture2D(tDepth, vUv).x;
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 viewPos = uInvProjection * vec4(ndc, depth * 2.0 - 1.0, 1.0);
    viewPos /= viewPos.w;
    vec3 worldPos = (uCameraWorld * vec4(viewPos.xyz, 1.0)).xyz;
    vec3 rayDir = normalize(worldPos - uCameraPos);
    bool isSky = depth >= 0.9999;
    float dist = isSky ? 150.0 : clamp(length(viewPos.xyz), 0.0, 260.0);

    float cosTheta = max(dot(rayDir, normalize(uSunDir)), 0.0);
    float phase = 0.36 + 0.64 * pow(cosTheta, 6.0);

    float fogAccum = 0.0;
    vec3 scatter = vec3(0.0);
    if (dist > 0.01) {
      float stepLen = dist / float(FOG_STEPS);
      for (int i = 0; i < FOG_STEPS; i += 1) {
        float t = (float(i) + 0.5) / float(FOG_STEPS);
        vec3 p = uCameraPos + rayDir * dist * t;
        float height = max(p.y - uFogBase, 0.0);
        float density = exp(-height * uFogFalloff);
        float seg = stepLen * uFogDensity * density;
        fogAccum += seg;
        scatter += uSunColor * seg * phase * uSunEnergy;
      }
    }

    float transmittance = exp(-fogAccum);
    vec3 color = sceneColor * transmittance;
    color += uFogColor * (1.0 - transmittance) * 0.6;
    color += scatter;

    float shafts = texture2D(tShafts, vUv).r;
    color += uSunColor * shafts * uShaftStrength;

    // Микро-джиттер против ступенек на плавных градиентах тумана.
    float dither = fract(sin(dot(vUv * vec2(1031.0, 811.0), vec2(12.9898, 78.233))) * 43758.5453);
    color += (dither - 0.5) * 0.0015;

    gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  }
`;

export interface AtmosphereState {
  sunDirection: Vector3;
  sunColor: Color;
  fogColor: Color;
  sunVisible: number;
  shaftStrength: number;
  fogDensity: number;
  sunEnergy: number;
  night: number;
}

/**
 * Проход объёмного света: две дешёвые четверть-разрешения проходки (маска
 * солнца + радиальный blur) и полноэкранный композит с высотным туманом.
 */
export class VolumetricLightPass extends Pass {
  private readonly maskMaterial: ShaderMaterial;
  private readonly blurMaterial: ShaderMaterial;
  private readonly compositeMaterial: ShaderMaterial;
  private readonly maskQuad: FullScreenQuad;
  private readonly blurQuad: FullScreenQuad;
  private readonly compositeQuad: FullScreenQuad;
  private maskTarget: WebGLRenderTarget;
  private blurTarget: WebGLRenderTarget;
  private readonly invProjection = new Matrix4();
  private readonly cameraWorld = new Matrix4();
  private readonly cameraPos = new Vector3();
  private readonly projectedSun = new Vector3();
  private readonly cameraForward = new Vector3();

  constructor() {
    super();
    this.needsSwap = true;
    this.maskTarget = this.makeTarget(1, 1);
    this.blurTarget = this.makeTarget(1, 1);

    this.maskMaterial = new ShaderMaterial({
      name: 'VolumetricSunMask',
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: MASK_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: null },
        uInvProjection: { value: this.invProjection },
        uCameraWorld: { value: this.cameraWorld },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunVisible: { value: 0 },
      },
    });
    this.blurMaterial = new ShaderMaterial({
      name: 'VolumetricShaftBlur',
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tMask: { value: null },
        uSunUV: { value: new Vector2(0.5, 0.9) },
        uSunVisible: { value: 0 },
      },
    });
    this.compositeMaterial = new ShaderMaterial({
      name: 'VolumetricComposite',
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tShafts: { value: null },
        uInvProjection: { value: this.invProjection },
        uCameraWorld: { value: this.cameraWorld },
        uCameraPos: { value: this.cameraPos },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunColor: { value: new Color(1, 0.94, 0.8) },
        uFogColor: { value: new Color(0.65, 0.75, 0.85) },
        uFogDensity: { value: 0.0008 },
        uFogFalloff: { value: 0.055 },
        uFogBase: { value: 0.6 },
        uSunEnergy: { value: 1 },
        uShaftStrength: { value: 0 },
        uNight: { value: 0 },
      },
    });

    this.maskQuad = new FullScreenQuad(this.maskMaterial);
    this.blurQuad = new FullScreenQuad(this.blurMaterial);
    this.compositeQuad = new FullScreenQuad(this.compositeMaterial);
  }

  private makeTarget(width: number, height: number): WebGLRenderTarget {
    // Маска и лучи — одноканальные по смыслу, но RGBA8 надёжнее для WebGL2.
    return new WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  /**
   * Обновляет экранную проекцию солнца и параметры атмосферы. Вызывается раз
   * в кадр из PostFX.updateTime(); сама постановка солнца — из sky.sunDirection.
   */
  updateAtmosphere(camera: PerspectiveCamera, state: AtmosphereState): void {
    camera.updateMatrixWorld();
    this.invProjection.copy(camera.projectionMatrixInverse);
    this.cameraWorld.copy(camera.matrixWorld);
    camera.getWorldPosition(this.cameraPos);
    camera.getWorldDirection(this.cameraForward);

    const sunDir = state.sunDirection;
    this.maskMaterial.uniforms.uSunDir.value.copy(sunDir);
    const composite = this.compositeMaterial.uniforms;
    (composite.uSunDir.value as Vector3).copy(sunDir);
    (composite.uSunColor.value as Color).copy(state.sunColor);
    (composite.uFogColor.value as Color).copy(state.fogColor);
    composite.uFogDensity.value = state.fogDensity;
    composite.uSunEnergy.value = state.sunEnergy;
    composite.uShaftStrength.value = state.shaftStrength;
    composite.uNight.value = state.night;

    this.projectedSun
      .copy(this.cameraPos)
      .addScaledVector(sunDir, 1000)
      .project(camera);
    const inFront = this.cameraForward.dot(sunDir) > 0.04;
    const ndcX = this.projectedSun.x;
    const ndcY = this.projectedSun.y;
    const offscreen = Math.max(Math.abs(ndcX), Math.abs(ndcY));
    const edgeFade = Math.max(0, 1 - Math.max(0, offscreen - 1.05) * 2.6);
    const visible = inFront
      ? edgeFade * Math.max(0, Math.min(1, state.sunVisible))
      : 0;
    const sunUv = new Vector2(ndcX * 0.5 + 0.5, ndcY * 0.5 + 0.5);
    this.blurMaterial.uniforms.uSunUV.value.copy(sunUv);
    this.maskMaterial.uniforms.uSunVisible.value = visible;
    this.blurMaterial.uniforms.uSunVisible.value = visible;
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width / 4));
    const h = Math.max(1, Math.floor(height / 4));
    this.maskTarget.setSize(w, h);
    this.blurTarget.setSize(w, h);
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
    _deltaTime: number,
    _maskActive?: boolean,
  ): void {
    const depth = readBuffer.depthTexture as Texture | null;
    const composite = this.compositeMaterial.uniforms;
    if (!depth) return;

    // 1. Маска солнца в четверть разрешения.
    this.maskMaterial.uniforms.tDepth.value = depth;
    renderer.setRenderTarget(this.maskTarget);
    this.maskQuad.render(renderer);

    // 2. Радиальные лучи.
    this.blurMaterial.uniforms.tMask.value = this.maskTarget.texture;
    renderer.setRenderTarget(this.blurTarget);
    this.blurQuad.render(renderer);

    // 3. Композит в полном разрешении.
    composite.tDiffuse.value = readBuffer.texture;
    composite.tDepth.value = depth;
    composite.tShafts.value = this.blurTarget.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.compositeQuad.render(renderer);
  }

  override dispose(): void {
    this.maskTarget.dispose();
    this.blurTarget.dispose();
    this.maskMaterial.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.maskQuad.dispose();
    this.blurQuad.dispose();
    this.compositeQuad.dispose();
  }
}
