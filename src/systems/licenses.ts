import { licenseCost } from '../data/businesses';
import { MARINA_LINES } from '../data/quests';
import type { DialogueState, PlayerState, PlotState } from '../data/types';
import { formatMoney } from '../utils/format';

export interface LicenseResult {
  ok: boolean;
  player: PlayerState;
  cost: number;
  message: string;
}

export function ownedBusinessCount(
  plots: Record<string, PlotState>,
  ownerId: string,
): number {
  return Object.values(plots).filter(
    (plot) => plot.ownerId === ownerId && plot.business,
  ).length;
}

export function nextLicenseCost(
  plots: Record<string, PlotState>,
  player: PlayerState,
): number {
  return licenseCost(
    ownedBusinessCount(plots, player.id) + Math.max(0, player.licenses),
    false,
  );
}

export function claimFreeLicense(player: PlayerState): LicenseResult {
  if (!player.freeLicense) {
    return {
      ok: false,
      player,
      cost: 0,
      message: 'Бесплатная лицензия уже получена.',
    };
  }
  const next = structuredClone(player);
  next.freeLicense = false;
  next.licenses = Math.max(0, next.licenses) + 1;
  return {
    ok: true,
    player: next,
    cost: 0,
    message: `Бесплатная лицензия получена. В запасе: ${next.licenses}.`,
  };
}

export function buyLicense(
  player: PlayerState,
  plots: Record<string, PlotState>,
): LicenseResult {
  const cost = nextLicenseCost(plots, player);
  if (player.cash < cost) {
    return {
      ok: false,
      player,
      cost,
      message: `Не хватает ${formatMoney(cost - player.cash)} на лицензию.`,
    };
  }
  const next = structuredClone(player);
  next.cash -= cost;
  next.licenses = Math.max(0, next.licenses) + 1;
  return {
    ok: true,
    player: next,
    cost,
    message: `Лицензия куплена за ${formatMoney(cost)}. В запасе: ${next.licenses}.`,
  };
}

export function consumeLicense(player: PlayerState): PlayerState {
  const next = structuredClone(player);
  next.licenses = Math.max(0, next.licenses - 1);
  return next;
}

export function marinaDialogue(
  player: PlayerState,
  plots: Record<string, PlotState>,
  lead?: string,
): DialogueState {
  const cost = nextLicenseCost(plots, player);
  const stock = Math.max(0, player.licenses);
  const lines = [
    lead ?? 'Я Марина, помощница мэра. Слежу за лицензиями и участками.',
    player.freeLicense
      ? 'За вами числится бесплатная лицензия за «Первую сделку» — могу выдать её прямо сейчас.'
      : `Лицензия на новый бизнес стоит ${formatMoney(cost)}: одна лицензия — один бизнес.`,
    stock > 0
      ? `Лицензия хранится в запасе, пока вы не начнёте стройку. Сейчас в запасе лицензий: ${stock}.`
      : 'Лицензия хранится в запасе, пока вы не начнёте стройку. Сейчас лицензий в запасе нет.',
  ];
  const choices: NonNullable<DialogueState['choices']> = [];
  if (player.freeLicense) {
    choices.push({
      id: 'marina-free',
      label: 'Получить бесплатную лицензию',
      hint: 'Награда за квест «Первая сделка»',
    });
  }
  choices.push({
    id: 'marina-buy',
    label: `Купить лицензию за ${formatMoney(cost)}`,
    hint:
      player.cash >= cost
        ? `В запасе станет ${stock + 1}`
        : `Не хватает ${formatMoney(cost - player.cash)}`,
    disabled: player.cash < cost,
  });
  choices.push({
    id: 'marina-advice',
    label: 'Спросить совета',
    hint: 'Какой бизнес выбрать и как работают лицензии',
  });
  return { speaker: 'Марина', lines, lineIndex: 0, choices };
}

export function marinaAdviceDialogue(): DialogueState {
  return { speaker: 'Марина', lines: [...MARINA_LINES], lineIndex: 0 };
}
