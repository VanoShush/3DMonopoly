import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AD_HISTORY_KEY,
  FULLSCREEN_COOLDOWN_MS,
  applyRewardedAp,
  canClaimRewardedAd,
  emptyAdHistory,
  readAdHistory,
  recordFullscreenShown,
  resetAdHistory,
  saveAdHistory,
  shouldShowFullscreenAd,
} from '../src/systems/ads';
import { makeTestPlayer } from './fixtures';

function makeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('правила показа fullscreen-рекламы', () => {
  const base = { summaryCycle: 3, final: false, now: 1_000_000 };

  it('не показывается на 1-м и 2-м месяце, показывается на 3-м', () => {
    const history = emptyAdHistory();
    expect(shouldShowFullscreenAd(history, { ...base, summaryCycle: 1 })).toBe(false);
    expect(shouldShowFullscreenAd(history, { ...base, summaryCycle: 2 })).toBe(false);
    expect(shouldShowFullscreenAd(history, base)).toBe(true);
  });

  it('никогда не показывается в финале партии', () => {
    const history = emptyAdHistory();
    expect(
      shouldShowFullscreenAd(history, { ...base, summaryCycle: 6, final: true }),
    ).toBe(false);
    expect(
      shouldShowFullscreenAd(history, { ...base, summaryCycle: 24, final: true }),
    ).toBe(false);
  });

  it('не чаще раза в 3 завершённых месяца', () => {
    const history = recordFullscreenShown(
      emptyAdHistory(),
      3,
      base.now - FULLSCREEN_COOLDOWN_MS,
    );
    expect(shouldShowFullscreenAd(history, { ...base, summaryCycle: 4 })).toBe(false);
    expect(shouldShowFullscreenAd(history, { ...base, summaryCycle: 5 })).toBe(false);
    expect(shouldShowFullscreenAd(history, { ...base, summaryCycle: 6 })).toBe(true);
  });

  it('не чаще раза в 2 минуты реального времени', () => {
    const history = recordFullscreenShown(emptyAdHistory(), 3, base.now);
    expect(
      shouldShowFullscreenAd(history, {
        summaryCycle: 6,
        final: false,
        now: base.now + 60_000,
      }),
    ).toBe(false);
    expect(
      shouldShowFullscreenAd(history, {
        summaryCycle: 6,
        final: false,
        now: base.now + FULLSCREEN_COOLDOWN_MS,
      }),
    ).toBe(true);
  });

  it('recordFullscreenShown записывает цикл и время, не мутируя исходную историю', () => {
    const before = emptyAdHistory();
    const after = recordFullscreenShown(before, 4, 777);
    expect(after).toEqual({ lastShownCycle: 4, lastShownAt: 777 });
    expect(before).toEqual({ lastShownCycle: null, lastShownAt: null });
  });
});

describe('rewarded-награда', () => {
  it('доступна один раз за игровой месяц, в новом месяце — снова', () => {
    const player = makeTestPlayer({ ap: 2, rewardedAdCycle: null });
    expect(canClaimRewardedAd(player, 3)).toBe(true);

    const rewarded = applyRewardedAp(player, 3);
    expect(rewarded.ap).toBe(3);
    expect(rewarded.rewardedAdCycle).toBe(3);
    expect(player.ap).toBe(2);
    expect(player.rewardedAdCycle).toBeNull();

    expect(canClaimRewardedAd(rewarded, 3)).toBe(false);
    expect(applyRewardedAp(rewarded, 3)).toBe(rewarded);
    expect(rewarded.ap).toBe(3);

    expect(canClaimRewardedAd(rewarded, 4)).toBe(true);
    const next = applyRewardedAp(rewarded, 4);
    expect(next.ap).toBe(4);
    expect(next.rewardedAdCycle).toBe(4);
  });
});

describe('история рекламы в localStorage', () => {
  it('сохраняет, читает и сбрасывает историю', () => {
    vi.stubGlobal('localStorage', makeStorage());
    expect(readAdHistory()).toEqual({ lastShownCycle: null, lastShownAt: null });

    saveAdHistory({ lastShownCycle: 3, lastShownAt: 123456 });
    expect(readAdHistory()).toEqual({ lastShownCycle: 3, lastShownAt: 123456 });

    resetAdHistory();
    expect(localStorage.getItem(AD_HISTORY_KEY)).toBeNull();
    expect(readAdHistory()).toEqual({ lastShownCycle: null, lastShownAt: null });
  });

  it('повреждённые данные заменяются пустой историей', () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem(AD_HISTORY_KEY, '{не json');
    expect(readAdHistory()).toEqual({ lastShownCycle: null, lastShownAt: null });
    storage.setItem(AD_HISTORY_KEY, 'null');
    expect(readAdHistory()).toEqual({ lastShownCycle: null, lastShownAt: null });
    storage.setItem(AD_HISTORY_KEY, JSON.stringify({ lastShownCycle: 'x', lastShownAt: null }));
    expect(readAdHistory()).toEqual({ lastShownCycle: null, lastShownAt: null });
  });

  it('без localStorage функции не падают', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readAdHistory()).toEqual(emptyAdHistory());
    expect(() => saveAdHistory(emptyAdHistory())).not.toThrow();
    expect(() => resetAdHistory()).not.toThrow();
  });
});
