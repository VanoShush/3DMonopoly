import { LocalStubPlatform } from './local';
import type { PlatformAdapter } from './types';
import { YandexPlatform } from './yandex';

export function createPlatform(kind: string | undefined = import.meta.env.VITE_PLATFORM): PlatformAdapter {
  return kind === 'yandex' ? new YandexPlatform() : new LocalStubPlatform();
}

export const platform: PlatformAdapter = createPlatform();

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __VALLEY_PLATFORM__?: PlatformAdapter }).__VALLEY_PLATFORM__ =
    platform;
}

export * from './types';
export { LocalStubPlatform } from './local';
export { YandexPlatform } from './yandex';
