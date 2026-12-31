import { AMBIENT_NPCS } from '../data/ambientNpcs';
import { BUSINESS_DEFS } from '../data/balance';
import { BOARD_LIST } from '../data/boards';
import { NPCS } from '../data/npcs';
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  WORKSHOP_POSITION,
} from '../data/plots';
import { CHIEF_PROMOTER_ID } from '../data/promoterTalk';
import { activeQuest } from '../data/quests';
import { QUEST_LANDMARKS, questTarget } from '../data/questTargets';
import { inviteNpcById } from '../data/residents';
import type { BoardId, Nearby, NearbyKind, PlotState } from '../data/types';
import { formatMoney } from '../utils/format';

interface Candidate {
  kind: NearbyKind;
  x: number;
  z: number;
  radius: number;
  label: string;
  plotId?: string;
  npcId?: string;
  landmarkId?: string;
  boardId?: BoardId;
}

export interface InteractionInput {
  x: number;
  z: number;
  plots: Record<string, PlotState>;
  questStage: number;
  workshopChoice: string | undefined;
  playerId?: string;
  residents?: Array<{ id: string; x: number; z: number }>;
}

export function computeNearby(input: InteractionInput): Nearby | null {
  const candidates: Candidate[] = [];
  const target = questTarget(activeQuest(input.questStage)?.id);

  for (const plot of PLOT_DEFS) {
    const state = input.plots[plot.id];
    if (!state) continue;
    let label: string;
    if (!state.ownerId) {
      label = `Участок №${plot.index + 1} · ${formatMoney(plot.price)} · купить`;
    } else if (state.business) {
      const def = BUSINESS_DEFS[state.business.type];
      label = `${def.name} · ур. ${state.business.level} · управлять`;
    } else {
      label = `Участок №${plot.index + 1} · строить`;
    }
    candidates.push({
      kind: 'plot',
      x: plot.x,
      z: plot.z,
      radius: 13,
      label,
      plotId: plot.id,
    });
  }

  const nikita = NPCS.find((npc) => npc.id === 'nikita');
  const marina = NPCS.find((npc) => npc.id === 'marina');
  if (nikita) {
    candidates.push({
      kind: 'nikita',
      x: nikita.x,
      z: nikita.z,
      radius: 3.4,
      label: input.questStage === 0 ? 'Никита · прочитать письмо' : 'Никита · поговорить',
    });
  }
  if (marina) {
    candidates.push({
      kind: 'marina',
      x: marina.x,
      z: marina.z,
      radius: 3.4,
      label: 'Марина · лицензии и участки',
    });
  }

  candidates.push({
    kind: 'workshop',
    x: WORKSHOP_POSITION.x,
    z: WORKSHOP_POSITION.z,
    radius: 8,
    label:
      input.questStage === 1
        ? 'Мастерская деда · осмотреть'
        : input.workshopChoice === 'restore'
          ? 'Мастерская · отдохнуть'
          : 'Мастерская деда · войти',
  });
  candidates.push({
    kind: 'npc_cafe',
    x: NPC_CAFE_POSITION.x,
    z: NPC_CAFE_POSITION.z,
    radius: 8,
    label: 'Кафе «Ключ» · поесть',
  });
  candidates.push({
    kind: 'npc_hotel',
    x: NPC_HOTEL_POSITION.x,
    z: NPC_HOTEL_POSITION.z,
    radius: 8,
    label: 'Отель «Тихий» · переночевать',
  });
  candidates.push({
    kind: 'clinic',
    x: CLINIC_POSITION.x,
    z: CLINIC_POSITION.z,
    radius: 7,
    label: 'Клиника · лечение $50',
  });
  for (const npc of AMBIENT_NPCS) {
    const isTarget = target?.kind === 'ambientNpc' && target.id === npc.id;
    const action = isTarget && target?.interactLabel ? target.interactLabel : 'поговорить';
    candidates.push({
      kind: 'ambientNpc',
      npcId: npc.id,
      x: npc.x,
      z: npc.z,
      radius: npc.radius,
      label: `${npc.name} · ${action}`,
    });
  }
  if (target?.kind === 'landmark' && target.id && target.id in QUEST_LANDMARKS) {
    const landmark = QUEST_LANDMARKS[target.id as keyof typeof QUEST_LANDMARKS];
    candidates.push({
      kind: 'landmark',
      landmarkId: landmark.id,
      x: landmark.x,
      z: landmark.z,
      radius: landmark.radius,
      label: landmark.interactLabel,
    });
  }

  for (const board of BOARD_LIST) {
    candidates.push({
      kind: 'board',
      boardId: board.id,
      x: board.x,
      z: board.z,
      radius: board.radius,
      label: `${board.name} · реклама`,
    });
  }

  const gosha = NPCS.find((npc) => npc.id === CHIEF_PROMOTER_ID);
  if (gosha) {
    candidates.push({
      kind: 'promoterChief',
      x: gosha.x,
      z: gosha.z,
      radius: 3.4,
      label: 'Гоша · о промоутерах',
    });
  }

  const hasOpenBusiness = Boolean(
    input.playerId &&
      Object.values(input.plots).some(
        (plot) =>
          plot.ownerId === input.playerId &&
          plot.business &&
          plot.business.constructionEndsCycle === null &&
          plot.business.open,
      ),
  );
  if (hasOpenBusiness) {
    for (const resident of input.residents ?? []) {
      const info = inviteNpcById(resident.id);
      if (!info || info.kind !== 'resident') continue;
      candidates.push({
        kind: 'ambientNpc',
        npcId: resident.id,
        x: resident.x,
        z: resident.z,
        radius: 2.4,
        label: `${info.name} · пригласить`,
      });
    }
  }

  let best: Candidate | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.x - input.x, candidate.z - input.z);
    if (distance > candidate.radius) continue;
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }

  if (!best) return null;
  return {
    kind: best.kind,
    plotId: best.plotId,
    npcId: best.npcId,
    landmarkId: best.landmarkId,
    boardId: best.boardId,
    label: best.label,
  };
}

export function sameNearby(a: Nearby | null, b: Nearby | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.kind === b.kind &&
    a.plotId === b.plotId &&
    a.npcId === b.npcId &&
    a.landmarkId === b.landmarkId &&
    a.boardId === b.boardId &&
    a.label === b.label
  );
}
