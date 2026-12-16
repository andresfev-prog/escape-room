import { useGameStore } from './engine/state/gameStore';
import { MonitorLobby } from './ui/MonitorLobby';
import { ExploreStage } from './ui/ExploreStage';
import { PortraitGuard } from './ui/PortraitGuard';

export function App() {
  const screen = useGameStore((s) => s.screen);
  return (
    <>
      {screen === 'lobby' ? <MonitorLobby /> : <ExploreStage />}
      <PortraitGuard />
    </>
  );
}
