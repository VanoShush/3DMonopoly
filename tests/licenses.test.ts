import { describe, expect, it } from 'vitest';
import {
  buyLicense,
  claimFreeLicense,
  consumeLicense,
  marinaDialogue,
  nextLicenseCost,
  ownedBusinessCount,
} from '../src/systems/licenses';
import { formatMoney } from '../src/utils/format';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

describe('лицензии', () => {
  it('считает цену с учётом бизнесов и лицензий в запасе', () => {
    const player = makeTestPlayer({ licenses: 0 });
    const plots = {
      p0: makeOwnedPlot('p0', makeBusiness('cafe')),
      p1: makeOwnedPlot('p1'),
      p2: makeFreePlot('p2'),
    };
    expect(ownedBusinessCount(plots, 'player')).toBe(1);
    expect(nextLicenseCost(plots, player)).toBe(300);
    expect(nextLicenseCost(plots, { ...player, licenses: 2 })).toBe(600);
    expect(nextLicenseCost({ p0: makeFreePlot('p0') }, player)).toBe(150);
  });

  it('выдаёт бесплатную лицензию только один раз', () => {
    const player = makeTestPlayer({ freeLicense: true });
    const first = claimFreeLicense(player);
    expect(first.ok).toBe(true);
    expect(first.player.freeLicense).toBe(false);
    expect(first.player.licenses).toBe(1);
    expect(first.player.cash).toBe(player.cash);
    const second = claimFreeLicense(first.player);
    expect(second.ok).toBe(false);
    expect(second.player.licenses).toBe(1);
  });

  it('покупает лицензию со списанием денег и отклоняет при нехватке', () => {
    const plots = { p0: makeOwnedPlot('p0', makeBusiness('cafe')) };
    const rich = makeTestPlayer({ cash: 500, licenses: 0 });
    const bought = buyLicense(rich, plots);
    expect(bought.ok).toBe(true);
    expect(bought.cost).toBe(300);
    expect(bought.player.cash).toBe(200);
    expect(bought.player.licenses).toBe(1);

    const poor = makeTestPlayer({ cash: 100, licenses: 0 });
    const denied = buyLicense(poor, plots);
    expect(denied.ok).toBe(false);
    expect(denied.player).toBe(poor);
    expect(denied.message).toContain(formatMoney(200));
  });

  it('тратит одну лицензию при стройке', () => {
    expect(consumeLicense(makeTestPlayer({ licenses: 2 })).licenses).toBe(1);
    expect(consumeLicense(makeTestPlayer({ licenses: 0 })).licenses).toBe(0);
  });

  it('собирает диалог Марины с бесплатной лицензией и покупкой', () => {
    const plots = { p0: makeOwnedPlot('p0', makeBusiness('cafe')) };
    const withFree = marinaDialogue(
      makeTestPlayer({ freeLicense: true, cash: 500 }),
      plots,
      'Готово.',
    );
    expect(withFree.speaker).toBe('Марина');
    expect(withFree.lines[0]).toBe('Готово.');
    expect(withFree.choices?.map((choice) => choice.id)).toEqual([
      'marina-free',
      'marina-buy',
      'marina-advice',
    ]);
    expect(
      withFree.choices?.find((choice) => choice.id === 'marina-buy')?.disabled,
    ).toBe(false);

    const poor = marinaDialogue(makeTestPlayer({ freeLicense: false, cash: 50 }), plots);
    expect(poor.choices?.some((choice) => choice.id === 'marina-free')).toBe(false);
    const buy = poor.choices?.find((choice) => choice.id === 'marina-buy');
    expect(buy?.disabled).toBe(true);
    expect(buy?.hint).toContain(formatMoney(250));
  });
});
