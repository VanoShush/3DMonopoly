import { TUTORIAL_COMPLETE, TUTORIAL_STEPS } from '../data/tutorial';
import { useGame } from '../store/gameStore';
import { tutorialStepDef } from '../systems/tutorial';

export function TutorialCard() {
  const screen = useGame((state) => state.screen);
  const overlay = useGame((state) => state.overlay);
  const step = useGame((state) => state.player.tutorialStep);
  const enabled = useGame((state) => state.settings.tutorialEnabled);
  const completeTutorialStep = useGame((state) => state.completeTutorialStep);
  const updateSettings = useGame((state) => state.updateSettings);

  if (
    screen !== 'game' ||
    overlay !== null ||
    !enabled ||
    step >= TUTORIAL_COMPLETE
  ) {
    return null;
  }
  const def = tutorialStepDef(step);
  if (!def) return null;
  const number = step + 1;

  return (
    <section className="tutorial-card" aria-label="Обучение">
      <span className="eyebrow">
        Обучение · шаг {number} из {TUTORIAL_STEPS.length}
      </span>
      <h3>{def.title}</h3>
      <p>{def.text}</p>
      <div className="tutorial-card__actions">
        <button
          type="button"
          className="button button--primary tutorial-card__ok"
          onClick={completeTutorialStep}
        >
          Понятно
        </button>
        <button
          type="button"
          className="text-button tutorial-card__disable"
          onClick={() => updateSettings({ tutorialEnabled: false })}
        >
          Отключить подсказки
        </button>
      </div>
    </section>
  );
}
