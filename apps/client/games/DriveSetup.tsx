import { useRef, useState } from "react";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { Icon } from "../ui/Icon";
import { readDrive, type DriveSelection, type DriveRequest } from "./launch";
import type { GameDescriptor } from "./registry";
import { terrainOptions } from "./terrain-options";
import { DriveSession } from "./DriveSession";

const qualities = ["eco", "standard", "high", "ultra"] as const;

/** Read one handoff before mounting; neither React renders nor retries
 * consume sessionStorage. Validate custom settings against the public card.
 * The atlas belongs to the pack. Do not build 28 warm-up cars to browse. */
export function entry(game: GameDescriptor) {
  const car = vehicles.find((c) => c.id === "modern-car");
  if (!car?.presets.length) throw Error("The modern car is not installed.");
  const choice = readDrive() ?? {};
  const staged = choice.values
    ? { ...choice, values: checkedGalleryValues(car, choice.values) }
    : choice;
  return <DriveSetup game={game} car={car} staged={staged} worlds={terrainOptions(choice.world)} />;
}

function DriveSetup({
  game,
  car,
  staged,
  worlds,
}: {
  game: GameDescriptor;
  car: GalleryBuilder;
  staged: DriveSelection;
  worlds: ReturnType<typeof terrainOptions>;
}) {
  const [preset, choose] = useState(staged.values ? -1 : 0);
  const [region, select] = useState(0);
  const [geometry, quality] = useState<GalleryGeometryQuality>(
    staged.geometryQuality ?? "standard",
  );
  const [run, launch] = useState<DriveRequest>();
  const [error, report] = useState("");
  const start = useRef<HTMLButtonElement>(null);
  if (run)
    return (
      <DriveSession
        game={game}
        request={run}
        back={() => {
          launch(undefined);
          requestAnimationFrame(() => start.current?.focus());
        }}
      />
    );

  const sheet = car.presetSheet,
    sample = car.presets[preset];
  return (
    <main className="games-shell garage">
      <header>
        <a href="/games.html">
          <Icon name="back" size={17} /> Games
        </a>
        <a href="/models.html?model=vehicles%2Fmodern-car">
          Customize a car <Icon name="diagonal" size={16} />
        </a>
      </header>
      <h1>{game.title}</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const values = checkedGalleryValues(car, sample?.values ?? staged.values);
            const slot = worlds[region];
            if (!slot) throw Error("Choose an exterior world.");
            // Distance LOD is independent of the user's inspection geometry.
            // Use the near rig for a vehicle attached to the active camera.
            launch({
              world: slot.world,
              values: { ...values, lod: "near" },
              geometryQuality: geometry,
            });
          } catch (e) {
            report(e instanceof Error ? e.message : "Check the car settings.");
          }
        }}
      >
        <section className="game-car" aria-label="Vehicle">
          {sheet && sample ? (
            <div className="game-picture" style={{ aspectRatio: sheet.aspect }}>
              <img
                alt=""
                src={sheet.url}
                style={{
                  width: String(100 * sheet.columns) + "%",
                  left: String(-100 * (preset % sheet.columns)) + "%",
                  top: String(-100 * Math.floor(preset / sheet.columns)) + "%",
                }}
              />
            </div>
          ) : (
            <div className="game-picture staged">
              <Icon name="checkpoint" size={56} />
              Your custom build
            </div>
          )}
          <label>
            Car
            <select
              aria-label="Car"
              value={preset}
              onChange={(e) => {
                choose(Number(e.currentTarget.value));
              }}
            >
              {staged.values && <option value={-1}>Current car · Asset Browser</option>}
              {car.presets.map((v, i) => (
                <option key={v.name} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Car geometry
            <select
              aria-label="Car geometry"
              value={geometry}
              onChange={(e) => {
                const tier = qualities.find((q) => q === e.currentTarget.value);
                if (tier) quality(tier);
              }}
            >
              {qualities.map((q) => (
                <option key={q} value={q}>
                  {q[0]?.toUpperCase()}
                  {q.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <small>Near LOD · Use Eco for a lighter mesh.</small>
        </section>
        <section className="game-world">
          <fieldset>
            <legend>World</legend>
            {worlds.map(({ name, summary }, i) => (
              <label key={name}>
                <input
                  type="radio"
                  name="world"
                  checked={region === i}
                  onChange={() => {
                    select(i);
                  }}
                />
                <span>
                  {name}
                  <small>{summary}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <a href="/generation.html">
            <Icon name="map" size={18} /> Design a world in the editor
          </a>
          {error && <p role="alert">{error}</p>}
          <button ref={start} type="submit" className="game-go">
            Start driving <Icon name="arrow" />
          </button>
        </section>
      </form>
      <ul className="game-keys" aria-label="Controls">
        {game.controls.map((key) => (
          <li key={key}>{key}</li>
        ))}
      </ul>
    </main>
  );
}
