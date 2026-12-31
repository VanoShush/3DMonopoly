import { AP_PER_CYCLE, FINAL_CAPITAL_TARGET, MONTHLY_ALLOWANCE } from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney, monthLabel } from '../utils/format';
import { Overlay } from './Overlay';

export function MonthSummary() {
  const summary = useGame((state) => state.summary);
  const final = useGame((state) => state.summaryFinal);
  const closeOverlay = useGame((state) => state.closeOverlay);
  const adBusy = useGame((state) => state.adBusy);

  if (!summary) return null;

  const targetProgress = Math.min(
    100,
    (summary.capital / FINAL_CAPITAL_TARGET) * 100,
  );
  const positive = summary.net >= 0;

  return (
    <Overlay
      title={final ? 'Итоги последнего месяца' : `Итоги месяца ${summary.cycle}`}
      subtitle={`${monthLabel(summary.cycle)} · ${summary.message}`}
      wide
      dismissable={false}
      className="summary-panel"
      footer={
        <div className="summary-footer">
          <div>
            <span className="muted">Капитал после расчётов</span>
            <strong className="price">{formatMoney(summary.capital)}</strong>
          </div>
          <button
            type="button"
            className="button button--primary"
            onClick={closeOverlay}
            disabled={adBusy}
          >
            {adBusy ? 'Реклама…' : final ? 'К итогам партии' : 'Продолжить'}
          </button>
        </div>
      }
    >
      <div className="summary-hero">
        <div className={`summary-net ${positive ? 'is-positive' : 'is-negative'}`}>
          <span>Чистый результат</span>
          <strong>{formatSignedMoney(summary.net)}</strong>
          <small>включая пособие {formatMoney(MONTHLY_ALLOWANCE)}</small>
        </div>
        <div className="summary-hero__facts">
          <div>
            <span>Выручка</span>
            <b>{formatMoney(summary.totalRevenue)}</b>
          </div>
          <div>
            <span>Расходы</span>
            <b>{formatMoney(summary.totalExpenses)}</b>
          </div>
          <div>
            <span>Пособие деревни</span>
            <b>{formatMoney(summary.allowance)}</b>
          </div>
          <div>
            <span>ОД на следующий месяц</span>
            <b>{AP_PER_CYCLE} / {AP_PER_CYCLE}</b>
          </div>
        </div>
        <div className="summary-hero__target">
          <span>Цель капитала</span>
          <b>{formatMoney(FINAL_CAPITAL_TARGET)}</b>
          <div className="target-track">
            <i style={{ width: `${targetProgress}%` }} />
          </div>
          <small>{Math.round(targetProgress)}% пути пройдено</small>
        </div>
      </div>

      {summary.penaltyApplied && (
        <div className="callout callout--danger">
          <strong>Штраф за голод или усталость.</strong> Бизнесы принесли меньше:
          следите за потребностями до конца месяца.
        </div>
      )}

      <div className="summary-table-wrap">
        <table className="summary-table">
          <thead>
            <tr>
              <th>Статья</th>
              <th>Доход</th>
              <th>Расход</th>
              <th>Итог</th>
            </tr>
          </thead>
          <tbody>
            {summary.lines.length === 0 && (
              <tr>
                <td colSpan={4} className="summary-empty">
                  У вас пока нет имущества. Купите участок или подработайте в
                  деревне.
                </td>
              </tr>
            )}
            {summary.lines.map((line, index) => (
              <tr key={`${line.name}-${index}`}>
                <td>
                  {line.name}
                  {line.note && <small className="summary-line-note">{line.note}</small>}
                </td>
                <td className="money-positive">
                  {line.revenue > 0 ? formatMoney(line.revenue) : '—'}
                </td>
                <td className="money-negative">
                  {line.expenses > 0 ? formatMoney(line.expenses) : '—'}
                </td>
                <td className={line.net >= 0 ? 'money-positive' : 'money-negative'}>
                  {formatSignedMoney(line.net)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Пособие деревни</td>
              <td className="money-positive">{formatMoney(summary.allowance)}</td>
              <td>—</td>
              <td className="money-positive">
                {formatSignedMoney(summary.allowance)}
              </td>
            </tr>
            <tr>
              <td>Итого</td>
              <td>{formatMoney(summary.totalRevenue + summary.allowance)}</td>
              <td>{formatMoney(summary.totalExpenses)}</td>
              <td className={positive ? 'money-positive' : 'money-negative'}>
                {formatSignedMoney(summary.net)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="summary-notes">
        <div>
          <span className="eyebrow">Следующий месяц</span>
          <p className="muted">
            ОД восстановлены, износ бизнесов списан, налоги и зарплаты учтены.
            Следите за голодом и энергией: еда и сон восстанавливают силы и
            защищают доход.
          </p>
        </div>
        {final && (
          <div className="summary-finale">
            <span className="eyebrow">Партия завершена</span>
            <strong>
              {summary.capital >= FINAL_CAPITAL_TARGET
                ? 'Вы превзошли цель и вошли в историю долины.'
                : 'Цель капитала не достигнута, но долина запомнит ваше имя.'}
            </strong>
            <p className="muted">
              Финальный капитал: {formatMoney(summary.capital)} из{' '}
              {formatMoney(FINAL_CAPITAL_TARGET)}. Сохранение останется — на следующем
              экране можно продлить игру, сохранить мир или начать заново.
            </p>
          </div>
        )}
      </div>
    </Overlay>
  );
}
