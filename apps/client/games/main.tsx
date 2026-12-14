import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";
import { games, selectedGame, type GameDescriptor } from "./registry";
import { BrandMark } from "../ui/BrandMark";
import { Icon } from "../ui/Icon";
import { applySavedAppearance } from "../ui/shell";
import "../ui/shell.css";
import "./games.css";

// Only an installed, statically imported entry can run. The selector has
// no vehicle, terrain, physics, worker or renderer dependency at startup.
// Each module owns its setup, data admission, lifetime and control scheme.
type Loader = () => Promise<{ entry: (game: GameDescriptor) => ReactNode }>;
const entries = new Map<string, Loader>([
  ["drive", () => import("./DriveSetup")],
  ["city", () => import("./CitySetup")],
  ["space", () => import("./SpaceSetup")],
]);

function Catalogue({ error }: { error?: string }) {
  return (
    <main className="games-shell">
      <header>
        <a href="/">
          <BrandMark /> Scenurgy
        </a>
        <a href="/">
          <Icon name="back" size={17} /> Main menu
        </a>
      </header>
      <h1>Games</h1>
      {error && <p role="alert">{error}</p>}
      <nav aria-label="Games">
        {games.map((game) => (
          <a
            className="game-card"
            href={game.href}
            key={game.id}
            aria-labelledby={"game-" + game.id}
            data-game={game.id}
          >
            <div>
              <h2 id={"game-" + game.id}>{game.title}</h2>
              <p>{game.description}</p>
              <span>
                <Icon name="play" size={18} /> Choose setup
              </span>
            </div>
          </a>
        ))}
      </nav>
    </main>
  );
}

applySavedAppearance();
const node = document.querySelector("#app");
if (!node) throw Error("Missing Games host");
const root = createRoot(node);
let ended = false;
window.addEventListener("pagehide", (e) => {
  if (e.persisted) return;
  ended = true;
  root.unmount();
});

async function open() {
  try {
    const game = selectedGame(location.search);
    if (!game) {
      root.render(<Catalogue />);
      return;
    }
    const load = entries.get(game.id);
    if (!load) throw Error("The selected game is not installed.");
    document.title = "Scenurgy | " + game.title;
    root.render(
      <main className="games-shell" role="status">
        <p>Opening {game.title}…</p>
      </main>,
    );
    const module = await load();
    // entry consumes any staged selection exactly once, outside React.
    if (!ended) root.render(module.entry(game));
  } catch (e) {
    if (!ended)
      root.render(
        <Catalogue error={e instanceof Error ? e.message : "Could not open this game."} />,
      );
  }
}
void open();
