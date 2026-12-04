import { useGame } from '../store/gameStore';
import { Overlay } from './Overlay';

export function DialoguePanel() {
  const dialogue = useGame((state) => state.dialogue);
  const advanceDialogue = useGame((state) => state.advanceDialogue);
  const chooseDialogue = useGame((state) => state.chooseDialogue);
  const closeOverlay = useGame((state) => state.closeOverlay);

  if (!dialogue) return null;

  const atLastLine = dialogue.lineIndex >= dialogue.lines.length - 1;
  const choices = atLastLine ? dialogue.choices ?? [] : [];
  const line = dialogue.lines[dialogue.lineIndex] ?? '';

  const footer = (
    <div className="dialogue-footer">
      <button type="button" className="text-button" onClick={closeOverlay}>
        Закрыть разговор
      </button>
      {!choices.length && (
        <button
          type="button"
          className="button button--primary"
          onClick={advanceDialogue}
        >
          {atLastLine ? 'Закончить разговор' : 'Далее'} <span className="key-cap">E</span>
        </button>
      )}
    </div>
  );

  return (
    <Overlay
      title={dialogue.speaker}
      subtitle={`Реплика ${Math.min(dialogue.lineIndex + 1, dialogue.lines.length)} из ${dialogue.lines.length}`}
      footer={footer}
      dismissable={false}
      className="dialogue-panel"
    >
      <div className="dialogue-portrait" aria-hidden="true">
        <span className="dialogue-portrait__head" />
        <span className="dialogue-portrait__body" />
      </div>
      <div className="dialogue-copy">
        <p className="dialogue-text">{line}</p>

        {choices.length > 0 && (
          <div className="dialogue-choices">
            <p className="eyebrow">Что ответить?</p>
            {choices.map((choice, index) => (
              <button
                type="button"
                key={choice.id}
                className="dialogue-choice"
                disabled={choice.disabled}
                onClick={() => chooseDialogue(choice.id)}
              >
                <span className="dialogue-choice__key">{index + 1}</span>
                <span>
                  <strong>{choice.label}</strong>
                  {choice.hint && <small>{choice.hint}</small>}
                </span>
              </button>
            ))}
            <p className="hint-text">
              Можно нажать цифру на клавиатуре. Закрыть разговор можно в любой
              момент — действие не потеряется.
            </p>
          </div>
        )}
      </div>
    </Overlay>
  );
}
