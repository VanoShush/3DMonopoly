import { BUSINESS_DEFS, INVITE_CHANCE, INVITE_LIMIT_PER_CYCLE } from '../data/balance';
import { PLOT_BY_ID } from '../data/plots';
import { inviteNpcById } from '../data/residents';
import { capacityFor } from '../systems/demand';
import { forecastBusiness } from '../systems/economy';
import {
  inviteBlockCopy,
  inviteBlockReason,
  inviteBusinessCheck,
  invitesLeft,
  openBusinessesOf,
} from '../systems/invites';
import { useGame } from '../store/gameStore';
import { formatSignedMoney } from '../utils/format';
import { Overlay } from './Overlay';

const CHANCE_PERCENT = Math.round(INVITE_CHANCE * 100);

export function InvitePanel() {
  const npcId = useGame((state) => state.inviteNpcId);
  const result = useGame((state) => state.inviteResult);
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const boards = useGame((state) => state.boards);
  const villageScore = useGame((state) => state.villageScore);
  const inviteNpc = useGame((state) => state.inviteNpc);
  const closeInvite = useGame((state) => state.closeInvite);
  const closeOverlay = useGame((state) => state.closeOverlay);

  const npc = npcId ? inviteNpcById(npcId) : undefined;
  if (!npc) return null;

  const businesses = openBusinessesOf(plots, player.id);
  const reason = inviteBlockReason(player, cycle, npc.id, plots, player.id);
  const left = invitesLeft(player, cycle);

  if (result) {
    const business = plots[result.plotId]?.business;
    const name = business ? BUSINESS_DEFS[business.type].name : 'бизнес';
    const capacityAdvice = !business
      ? ''
      : !business.employee
        ? ' Наймите сотрудника или повысьте уровень.'
        : business.level < 3
          ? ' Повысьте уровень бизнеса.'
          : ` Это максимальная вместимость (${capacityFor(business.level, business.employee)} гостей).`;
    return (
      <Overlay
        title={npc.name}
        subtitle="Приглашение"
        footer={
          <button
            type="button"
            className="button button--primary"
            onClick={closeInvite}
            autoFocus
          >
            Готово
          </button>
        }
        className="invite-panel"
      >
        <div
          className={`invite-result ${result.accepted ? 'is-accepted' : 'is-refused'}`}
          role="status"
        >
          <strong>
            {result.accepted
              ? result.counted
                ? 'Приглашение принято!'
                : 'Приглашение принято, но мест не хватает'
              : 'Приглашение отклонено'}
          </strong>
          <p>
            {result.accepted
              ? result.counted
                ? `${npc.name} зайдёт в «${name}» в этом месяце: +1 гость уже в прогнозе.`
                : `В этом месяце гость не поместится.${capacityAdvice}`
              : `${npc.name} вежливо отказывается — в этом месяце не придёт.`}
          </p>
          <small>
            Приглашений осталось: {left} из {INVITE_LIMIT_PER_CYCLE}.
          </small>
        </div>
      </Overlay>
    );
  }

  const greeting = npc.kind === 'resident' ? '«Добрый день! Что-то хотели?»' : null;
  const subtitle = [
    greeting,
    `Шанс, что житель придёт — ${CHANCE_PERCENT}%. Приглашений в этом месяце: ${left} из ${INVITE_LIMIT_PER_CYCLE}.`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Overlay
      title={`Пригласить: ${npc.name}`}
      subtitle={subtitle}
      footer={
        <button type="button" className="button" onClick={closeOverlay}>
          Уйти
        </button>
      }
      className="invite-panel"
    >
      {reason.reason === 'already-invited' ? (
        <p className="callout">{inviteBlockCopy('already-invited')}</p>
      ) : reason.reason === 'limit' ? (
        <p className="callout callout--danger">{inviteBlockCopy('limit')}</p>
      ) : businesses.length === 0 ? (
        <p className="callout">{inviteBlockCopy('no-business')}</p>
      ) : (
        <div className="invite-list">
          {businesses.map((ref) => {
            const plotDef = PLOT_BY_ID[ref.plotId];
            const business = plots[ref.plotId]?.business;
            if (!plotDef || !business) return null;
            const check = inviteBusinessCheck(
              player,
              cycle,
              npc.id,
              ref.plotId,
              plots,
              player.id,
            );
            const forecast = forecastBusiness(plotDef, business, plots, villageScore, player.id, {
              cycle,
              boards,
            });
            return (
              <button
                key={ref.plotId}
                type="button"
                className="invite-option"
                disabled={!check.ok}
                onClick={() => inviteNpc(ref.plotId)}
              >
                <strong>
                  {BUSINESS_DEFS[ref.type].name} · участок №{plotDef.index + 1}
                </strong>
                <small>
                  {forecast
                    ? `прогноз ${formatSignedMoney(forecast.net)} · гостей ${forecast.clients.served} из ${forecast.clients.capacity}`
                    : 'объект ещё строится'}
                </small>
                <span className="invite-option__chance">шанс {CHANCE_PERCENT}%</span>
              </button>
            );
          })}
        </div>
      )}
    </Overlay>
  );
}
