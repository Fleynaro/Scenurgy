import { useState } from "react";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { DriveSession } from "./DriveSession";
import { district, mixedStreet, oldTown } from "./city/district";
import { terrainOptions } from "./terrain-options";
import type { GameDescriptor } from "./registry";
import type { DriveRequest } from "./launch";

export function entry(game: GameDescriptor) {
  return <CitySetup game={game} />;
}

function CitySetup({ game }: { readonly game: GameDescriptor }) {
  const [running, run] = useState(false);
  const maps = { district, mixed: mixedStreet, oldTown };
  const [neighbourhood, choose] = useState<keyof typeof maps | "city">("district");
  const city = terrainOptions().find((row) => row.name === "City")?.world;
  const world = city && neighbourhood !== "city" ? { ...city, map: maps[neighbourhood] } : city;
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
    return (
      <DriveSession
        game={game}
        request={request}
        back={() => {
          run(false);
        }}
      />
    );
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
          <button
            type="button"
            aria-pressed={neighbourhood === "district"}
            onClick={() => {
              choose("district");
            }}
          >
            Walk-up district
          </button>
          <button
            type="button"
            aria-pressed={neighbourhood === "mixed"}
            onClick={() => {
              choose("mixed");
            }}
          >
            Mixed street
          </button>
          <button
            type="button"
            aria-pressed={neighbourhood === "oldTown"}
            onClick={() => {
              choose("oldTown");
            }}
          >
            Old town
          </button>
          <button
            type="button"
            aria-pressed={neighbourhood === "city"}
            onClick={() => {
              choose("city");
            }}
          >
            Metropolis
          </button>
        </div>
      </div>
      <p>
        {neighbourhood === "oldTown"
          ? "Explore the shopfronts and upstairs flats opposite the institute. Visit the timber house, church and garage row. Press Q to equip the RPG and V to fire."
          : neighbourhood === "mixed"
            ? "Explore the office and shops across the road. Follow the street to a workshop, a wooden house and two apartment buildings. Press Q to equip the RPG and V to fire."
            : neighbourhood === "district"
              ? "Explore the brick and concrete apartment blocks across the street. Open entrances lead to stairs and flats."
              : "Drive the original downtown streets and crossings."}
      </p>
      <button
        type="button"
        className="game-go"
        onClick={() => {
          run(true);
        }}
      >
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
