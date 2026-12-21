import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  LeaderboardResult,
  PlatformAdapter,
  PlatformKind,
} from '../src/platform/types';
import {
  LEADERBOARD_CACHE_TTL_MS,
  getCachedLeaderboard,
  invalidateLeaderboardCache,
  loadLeaderboard,
  setCachedLeaderboard,
} from '../src/systems/leaderboardCache';

const ONLINE: LeaderboardResult = {
  playerRank: 2,
  entries: [
    { rank: 1, name: 'Алиса', score: 15000, isPlayer: false },
    { rank: 2, name: 'Иван', score: 9800, isPlayer: true },
  ],
};

function makeAdapter(kind: PlatformKind = 'yandex', supported = true) {
  const fetchLeaderboard = vi.fn<() => Promise<LeaderboardResult | null>>(
    async () => ONLINE,
  );
  const adapter = {
    kind,
    isLeaderboardSupported: () => supported,
    fetchLeaderboard,
  } as unknown as PlatformAdapter;
  return { adapter, fetchLeaderboard };
}

beforeEach(() => {
  invalidateLeaderboardCache();
});

describe('кэш лидерборда', () => {
  it('свежий кэш возвращается без повторного вызова адаптера', async () => {
    const { adapter, fetchLeaderboard } = makeAdapter();
    const first = await loadLeaderboard(adapter, 1000);
    expect(first).toEqual(ONLINE);
    expect(fetchLeaderboard).toHaveBeenCalledTimes(1);

    const second = await loadLeaderboard(adapter, 1000 + LEADERBOARD_CACHE_TTL_MS - 1);
    expect(second).toEqual(ONLINE);
    expect(fetchLeaderboard).toHaveBeenCalledTimes(1);
    expect(getCachedLeaderboard('yandex', 1000 + 30_000)).toEqual(ONLINE);
  });

  it('после истечения TTL вызывает fetchLeaderboard повторно', async () => {
    const { adapter, fetchLeaderboard } = makeAdapter();
    await loadLeaderboard(adapter, 1000);
    const updated: LeaderboardResult = {
      playerRank: 1,
      entries: [{ rank: 1, name: 'Иван', score: 20000, isPlayer: true }],
    };
    fetchLeaderboard.mockResolvedValueOnce(updated);

    expect(getCachedLeaderboard('yandex', 1000 + LEADERBOARD_CACHE_TTL_MS)).toBeUndefined();
    const result = await loadLeaderboard(adapter, 1000 + LEADERBOARD_CACHE_TTL_MS);
    expect(result).toEqual(updated);
    expect(fetchLeaderboard).toHaveBeenCalledTimes(2);
  });

  it('null от адаптера кэшируется на TTL', async () => {
    const { adapter, fetchLeaderboard } = makeAdapter();
    fetchLeaderboard.mockResolvedValue(null);
    await expect(loadLeaderboard(adapter, 5000)).resolves.toBeNull();
    await expect(loadLeaderboard(adapter, 5000 + 10_000)).resolves.toBeNull();
    expect(fetchLeaderboard).toHaveBeenCalledTimes(1);

    fetchLeaderboard.mockResolvedValueOnce(ONLINE);
    await expect(loadLeaderboard(adapter, 5000 + LEADERBOARD_CACHE_TTL_MS)).resolves.toEqual(
      ONLINE,
    );
    expect(fetchLeaderboard).toHaveBeenCalledTimes(2);
  });

  it('ошибки адаптера не пробрасываются и превращаются в null', async () => {
    const { adapter, fetchLeaderboard } = makeAdapter();
    fetchLeaderboard.mockRejectedValueOnce(new Error('network'));
    await expect(loadLeaderboard(adapter, 100)).resolves.toBeNull();
    expect(fetchLeaderboard).toHaveBeenCalledTimes(1);
  });

  it('неподдерживаемая платформа не вызывает fetchLeaderboard', async () => {
    const { adapter, fetchLeaderboard } = makeAdapter('local', false);
    await expect(loadLeaderboard(adapter, 100)).resolves.toBeNull();
    expect(fetchLeaderboard).not.toHaveBeenCalled();
  });

  it('invalidateLeaderboardCache сбрасывает один или все ключи', () => {
    setCachedLeaderboard('yandex', ONLINE, 1000);
    setCachedLeaderboard('local', null, 1000);

    invalidateLeaderboardCache('yandex');
    expect(getCachedLeaderboard('yandex', 1000)).toBeUndefined();
    expect(getCachedLeaderboard('local', 1000)).toBeNull();

    setCachedLeaderboard('yandex', ONLINE, 1000);
    invalidateLeaderboardCache();
    expect(getCachedLeaderboard('yandex', 1000)).toBeUndefined();
    expect(getCachedLeaderboard('local', 1000)).toBeUndefined();
  });
});
