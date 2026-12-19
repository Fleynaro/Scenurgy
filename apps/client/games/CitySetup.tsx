import { useState } from "react";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { DriveSession } from "./DriveSession";
import { district, mixedStreet, oldTown, theatreSquare } from "./city/district";
import { terrainOptions } from "./terrain-options";
import type { GameDescriptor } from "./registry";
import type { DriveRequest } from "./launch";

export function entry(game: GameDescriptor) {
  return <CitySetup game={game} />;
}

function CitySetup({ game }: { readonly game: GameDescriptor }) {
  const [running, run] = useState(false);
  const choices = [
    {
      id: "district",
      label: "Walk-up district",
      map: district,
      description:
        "Explore the brick and concrete apartment blocks across the street. Open entrances lead to stairs and flats.",
    },
    {
      id: "mixed",
      label: "Mixed street",
      map: mixedStreet,
      description:
        "Explore the office and shops across the road. Follow the street to a workshop, a wooden house and two apartment buildings.",
    },
    {
      id: "oldTown",
      label: "Old town",
      map: oldTown,
      description:
        "Explore the shopfronts and upstairs flats opposite the institute. Visit the timber house, church and garage row.",
    },
    {
      id: "square",
      label: "Theatre square",
      map: theatreSquare,
      description:
        "Walk onto the theatre stage, visit the shops or climb eight floors of the glass hotel across the street.",
    },
    {
      id: "city",
      label: "Metropolis",
      map: undefined,
      description: "Drive the original downtown streets and crossings.",
    },
  ] as const;
  const [neighbourhood, choose] = useState<(typeof choices)[number]["id"]>("district");
  const selection = choices.find((c) => c.id === neighbourhood) ?? choices[0];
  const city = terrainOptions().find((row) => row.name === "City")?.world;
  const world = city && selection.map ? { ...city, map: selection.map } : city;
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
          {choices.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              aria-pressed={neighbourhood === id}
              onClick={() => {
                choose(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p>
        {selection.description}
        {selection.map && " Press Q to equip the RPG and V to fire."}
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
