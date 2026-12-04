import { GameCanvas } from '../game/GameCanvas';
import { useGame } from '../store/gameStore';
import { DeathScreen } from './DeathScreen';
import { Hud } from './Hud';
import { InteractionHint } from './InteractionHint';

export function GameView() {
  const screen = useGame((state) => state.screen);
  return (
    <div className="game-view">
      <GameCanvas />
      {screen === 'game' && <Hud />}
      {screen === 'game' && <InteractionHint />}
      {screen === 'death' && <DeathScreen />}
    </div>
  );
}
