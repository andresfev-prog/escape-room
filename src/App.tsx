import { useGameStore } from './engine/state/gameStore';
import { MonitorLobby } from './ui/MonitorLobby';
import { ExplorePreview } from './ui/ExplorePreview';

export function App() {
  const screen = useGameStore((s) => s.screen);
  return screen === 'lobby' ? <MonitorLobby /> : <ExplorePreview />;
}
