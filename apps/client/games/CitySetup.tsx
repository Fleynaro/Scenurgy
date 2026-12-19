import { useState } from "react";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { DriveSession } from "./DriveSession";
import { district } from "./city/district";
import { terrainOptions } from "./terrain-options";
import type { GameDescriptor } from "./registry";
import type { DriveRequest } from "./launch";

export function entry(game: GameDescriptor) {
  return <CitySetup game={game} />;
}

function CitySetup({ game }: { readonly game: GameDescriptor }) {
  const [running, run] = useState(false);
  const [neighbourhood, choose] = useState(true);
  const city = terrainOptions().find((row) => row.name === "City")?.world;
  const world = city && neighbourhood ? { ...city, map: district } : city;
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
        {game.description} Press F near either front door of a stopped vehicle. Jump with Space on
        foot.
      </p>
      <div>
        <div className="battle-mode" role="group" aria-label="Neighbourhood">
          <button type="button" aria-pressed={neighbourhood} onClick={() => choose(true)}>
            Walk-up district
          </button>
          <button type="button" aria-pressed={!neighbourhood} onClick={() => choose(false)}>
            Metropolis
          </button>
        </div>
      </div>
      <p>
        {neighbourhood
          ? "Explore the brick and concrete apartment blocks across the street. Open entrances lead to stairs and flats."
          : "Drive the original downtown streets and crossings."}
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
