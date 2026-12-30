import { GameCanvas } from '../game/GameCanvas';
import { useGame } from '../store/gameStore';
import { AmbientSpeech } from './AmbientSpeech';
import { CutsceneOverlay } from './CutsceneOverlay';
import { DeathScreen } from './DeathScreen';
import { Hud } from './Hud';
import { InteractionHint } from './InteractionHint';

export function GameView() {
  const screen = useGame((state) => state.screen);
  const cutscene = useGame((state) => state.cutscene);
  return (
    <div className="game-view">
      <GameCanvas />
      {screen === 'game' && !cutscene && <Hud />}
      {screen === 'game' && !cutscene && <InteractionHint />}
      {screen === 'game' && !cutscene && <AmbientSpeech />}
      {screen === 'game' && cutscene && <CutsceneOverlay cutscene={cutscene} />}
      {screen === 'death' && <DeathScreen />}
    </div>
  );
}
