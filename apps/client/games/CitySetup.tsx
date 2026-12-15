import { useState } from "react";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { DriveSession } from "./DriveSession";
import { terrainOptions } from "./terrain-options";
import type { GameDescriptor } from "./registry";
import type { DriveRequest } from "./launch";

export function entry(game: GameDescriptor) {
  return <CitySetup game={game} />;
}

function CitySetup({ game }: { readonly game: GameDescriptor }) {
  const [running, run] = useState(false);
  // One city, one starting group. This recipe is never used by the world
  // generator to populate other pages when the player walks away.
  const world = terrainOptions().find((row) => row.name === "City")?.world;
  const sedan = gallery.find((entry) => entry.id === "modern-car")?.presets[0];
  if (!world || !sedan) throw Error("The city and garage assets must be installed.");
  if (running) {
    const request: DriveRequest = {
      world,
      model: "vehicles/modern-car",
      passengers: 0,
      values: { ...sedan.values, lod: "mid" },
      geometryQuality: "standard",
    };
    return <DriveSession game={game} request={request} back={() => run(false)} />;
  }
  return (
    <main className="games-shell garage city-setup">
      <header>
        <a href="/games.html">Back to Games</a>
      </header>
      <h1>{game.title}</h1>
      <p>
        {game.description} Press F at the driver-side door of a stopped vehicle. Jump with Space on
        foot.
      </p>
      <button type="button" className="game-go" onClick={() => run(true)}>
        Start city sandbox
      </button>
      <ul className="game-keys" aria-label="Controls">
        {game.controls.map((key) => (
          <li key={key}>{key}</li>
        ))}
      </ul>
    </main>
  );
}
