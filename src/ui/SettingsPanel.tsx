import type { QualityLevel } from '../data/types';
import { useGame } from '../store/gameStore';
import { Overlay } from './Overlay';

export function SettingsPanel() {
  const settings = useGame((state) => state.settings);
  const updateSettings = useGame((state) => state.updateSettings);
  const closeOverlay = useGame((state) => state.closeOverlay);

  return (
    <Overlay
      title="Настройки"
      subtitle="Качество графики, чувствительность камеры, громкость звука, обучение и сценки."
      footer={
        <button type="button" className="button button--primary" onClick={closeOverlay}>
          Готово
        </button>
      }
    >
      <div className="settings-list">
        <label className="setting-row">
          <div>
            <strong>Чувствительность мыши</strong>
            <p className="muted">
              Скорость вращения камеры при движении мышью.
            </p>
          </div>
          <div className="setting-control">
            <input
              type="range"
              min={0.25}
              max={2.5}
              step={0.05}
              value={settings.sensitivity}
              onChange={(event) =>
                updateSettings({ sensitivity: Number(event.target.value) })
              }
            />
            <span>{settings.sensitivity.toFixed(2)}×</span>
          </div>
        </label>

        <label className="setting-row">
          <div>
            <strong>Качество графики</strong>
            <p className="muted">
              Тени, bloom и плотность растительности. «Среднее» — рекомендуемое.
            </p>
          </div>
          <div className="setting-control">
            <select
              className="setting-select"
              value={settings.quality}
              onChange={(event) =>
                updateSettings({
                  quality: event.target.value as QualityLevel,
                })
              }
            >
              <option value="low">Низкое</option>
              <option value="medium">Среднее</option>
              <option value="high">Высокое</option>
            </select>
          </div>
        </label>

        <label className="setting-row">
          <div>
            <strong>Громкость звуков</strong>
            <p className="muted">
              Шаги, касса, стройка и интерфейсные сигналы.
            </p>
          </div>
          <div className="setting-control">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(event) =>
                updateSettings({ volume: Number(event.target.value) })
              }
            />
            <span>{Math.round(settings.volume * 100)}%</span>
          </div>
        </label>

        <label className="setting-row">
          <div>
            <strong>Громкость музыки</strong>
            <p className="muted">
              Спокойный процедурный саундтрек долины.
            </p>
          </div>
          <div className="setting-control">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(event) =>
                updateSettings({ musicVolume: Number(event.target.value) })
              }
            />
            <span>{Math.round(settings.musicVolume * 100)}%</span>
          </div>
        </label>

        <label className="setting-row">
          <div>
            <strong>Обучающие подсказки</strong>
            <p className="muted">
              Контекстные карточки на HUD для первых шагов в долине.
            </p>
          </div>
          <div className="setting-control setting-control--toggle">
            <input
              type="checkbox"
              checked={settings.tutorialEnabled}
              onChange={(event) =>
                updateSettings({ tutorialEnabled: event.target.checked })
              }
            />
          </div>
        </label>

        <label className="setting-row">
          <div>
            <strong>Сценки еды и сна</strong>
            <p className="muted">
              Показывать, как герой ест за столиком и ночует в спальне. Сценку всегда
              можно пропустить.
            </p>
          </div>
          <div className="setting-control setting-control--toggle">
            <input
              type="checkbox"
              checked={settings.cutscenes}
              onChange={(event) =>
                updateSettings({ cutscenes: event.target.checked })
              }
            />
          </div>
        </label>
      </div>

      <div className="settings-note">
        <p className="eyebrow">Совет</p>
        <p className="muted">
          Если камера кажется слишком быстрой, поставьте чувствительность
          0.60–0.80. Настройки сохраняются автоматически и не сбрасываются при
          новой игре.
        </p>
        <button
          type="button"
          className="text-button"
          onClick={() =>
            updateSettings({
              sensitivity: 1,
              volume: 0.45,
              musicVolume: 0.4,
              tutorialEnabled: true,
              cutscenes: true,
            })
          }
        >
          Вернуть значения по умолчанию
        </button>
      </div>
    </Overlay>
  );
}
