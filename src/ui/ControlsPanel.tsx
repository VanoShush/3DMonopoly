import { useGame } from '../store/gameStore';
import { Overlay } from './Overlay';

const CONTROLS: Array<{ keys: string[]; action: string; note: string }> = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Движение', note: 'Относительно камеры' },
  { keys: ['Shift'], action: 'Бег', note: 'Тратит энергию быстрее' },
  { keys: ['ЛКМ + мышь'], action: 'Вращение камеры', note: 'Зажмите и ведите' },
  { keys: ['Колесо'], action: 'Приближение камеры', note: 'От 4,6 до 14 м' },
  { keys: ['E'], action: 'Действие рядом', note: 'Диалог, вход, участок' },
  { keys: ['B'], action: 'Меню своего участка', note: 'Стройка и управление' },
  { keys: ['F'], action: 'Достать / убрать факел', note: 'Ночью появляется сам' },
  { keys: ['Tab'], action: 'Карта деревни', note: 'Быстрый обзор' },
  { keys: ['J'], action: 'Журнал заданий', note: 'Сюжет и награды' },
  { keys: ['L'], action: 'Лидеры долины', note: 'Рейтинг по капиталу' },
  { keys: ['Esc'], action: 'Пауза / закрыть', note: 'Также закрывает панели' },
  { keys: ['1–9'], action: 'Выбор ответа', note: 'В диалогах' },
];

export function ControlsPanel() {
  const closeOverlay = useGame((state) => state.closeOverlay);
  return (
    <Overlay
      title="Управление"
      subtitle="Клавиатура и мышь. Игра рассчитана на ПК-браузер."
      footer={
        <button type="button" className="button button--primary" onClick={closeOverlay}>
          Понятно
        </button>
      }
    >
      <div className="controls-table">
        {CONTROLS.map((control) => (
          <div className="controls-row" key={control.action}>
            <div className="controls-keys">
              {control.keys.map((key) => (
                <span className="key-cap key-cap--wide" key={key}>
                  {key}
                </span>
              ))}
            </div>
            <div className="controls-action">
              <strong>{control.action}</strong>
              <small>{control.note}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="callout">
        <strong>Экономика месяца:</strong> 2 AP на покупку, стройку, улучшение,
        ремонт и смену. Наём, цены и открытие/закрытие бесплатны. Месяц
        заканчивается сам через 8 минут или сразу после сна.
      </div>
    </Overlay>
  );
}
