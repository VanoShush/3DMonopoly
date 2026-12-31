import { useGame } from '../store/gameStore';
import { BoardPanel } from './BoardPanel';
import { CafePanel } from './CafePanel';
import { ClinicPanel } from './ClinicPanel';
import { ControlsPanel } from './ControlsPanel';
import { DialoguePanel } from './DialoguePanel';
import { FinaleScreen } from './FinaleScreen';
import { HotelPanel } from './HotelPanel';
import { InvitePanel } from './InvitePanel';
import { Leaderboard } from './Leaderboard';
import { MapScreen } from './MapScreen';
import { MonthSummary } from './MonthSummary';
import { PauseMenu } from './PauseMenu';
import { PlotPanel } from './PlotPanel';
import { QuestJournal } from './QuestJournal';
import { SettingsPanel } from './SettingsPanel';
import { WorkshopPanel } from './WorkshopPanel';

export function OverlayRouter() {
  const overlay = useGame((state) => state.overlay);
  if (!overlay) return null;

  switch (overlay) {
    case 'pause':
      return <PauseMenu />;
    case 'map':
      return <MapScreen />;
    case 'journal':
      return <QuestJournal />;
    case 'leaders':
      return <Leaderboard />;
    case 'settings':
      return <SettingsPanel />;
    case 'controls':
      return <ControlsPanel />;
    case 'plot':
      return <PlotPanel />;
    case 'cafe':
      return <CafePanel />;
    case 'hotel':
      return <HotelPanel />;
    case 'workshop':
      return <WorkshopPanel />;
    case 'clinic':
      return <ClinicPanel />;
    case 'dialogue':
      return <DialoguePanel />;
    case 'invite':
      return <InvitePanel />;
    case 'board':
      return <BoardPanel />;
    case 'summary':
      return <MonthSummary />;
    case 'finale':
      return <FinaleScreen />;
    default:
      return null;
  }
}
