import { useGameStore } from './engine/state/gameStore';
import { MonitorLobby } from './ui/MonitorLobby';
import { IntroCinematic } from './ui/IntroCinematic';
import { ExploreStage } from './ui/ExploreStage';
import { PortraitGuard } from './ui/PortraitGuard';

export function App() {
  const screen = useGameStore((s) => s.screen);
  return (
    <>
      {screen === 'lobby' && <MonitorLobby />}
      {screen === 'intro' && <IntroCinematic />}
      {screen === 'explore' && <ExploreStage />}
      <PortraitGuard />
    </>
  );
}
