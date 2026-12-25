import type { QualityLevel } from '../../data/types';

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  bloom: boolean;
  vegetation: number;
  cloudCount: number;
  fogNear: number;
  fogFar: number;
  streamNear: number;
  streamFar: number;
  ambientRatio: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    pixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    vegetation: 0.5,
    cloudCount: 6,
    fogNear: 55,
    fogFar: 220,
    streamNear: 30,
    streamFar: 90,
    ambientRatio: 0.5,
  },
  medium: {
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    bloom: true,
    vegetation: 1,
    cloudCount: 10,
    fogNear: 75,
    fogFar: 300,
    streamNear: 48,
    streamFar: 135,
    ambientRatio: 1,
  },
  high: {
    pixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    vegetation: 1.3,
    cloudCount: 14,
    fogNear: 90,
    fogFar: 340,
    streamNear: 60,
    streamFar: 180,
    ambientRatio: 1.3,
  },
};

export function resolveQuality(value: unknown): QualityLevel {
  return value === 'low' || value === 'high' ? value : 'medium';
}

export function qualityPreset(level: QualityLevel): QualityPreset {
  return QUALITY_PRESETS[level];
}
