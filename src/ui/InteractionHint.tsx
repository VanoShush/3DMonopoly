import { useGame } from '../store/gameStore';

export function InteractionHint() {
  const nearby = useGame((state) => state.nearby);
  const overlay = useGame((state) => state.overlay);
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);

  if (!nearby || overlay !== null) return null;
  const plot = nearby.kind === 'plot' && nearby.plotId
    ? plots[nearby.plotId]
    : null;
  const canBuild = plot?.ownerId === player.id;

  return (
    <div className="interaction-hint">
      <span className="key-cap">E</span>
      <span>{nearby.label}</span>
      {canBuild && (
        <>
          <i className="interaction-hint__sep" />
          <span className="key-cap">B</span>
          <span>меню участка</span>
        </>
      )}
    </div>
  );
}
