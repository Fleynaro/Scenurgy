import { useRef, useState } from "react";
import { checkedGalleryValues, type GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { resolveRoadCard } from "./drive/providers";
import { Icon } from "../ui/Icon";
import { readDrive, type DriveSelection, type DriveRequest } from "./launch";
import type { GameDescriptor } from "./registry";
import { terrainOptions } from "./terrain-options";
import { DriveSession } from "./DriveSession";
import {
  defaultRoadModel,
  driveConfigurationError,
  driveModels,
  roadModels,
  supportsDrive,
  type RoadModel,
} from "./drive-catalog";

const qualities = ["eco", "standard", "high", "ultra"] as const;

/** Read one handoff before mounting; neither React renders nor retries
 * consume sessionStorage. Validate custom settings against the public card.
 * The atlas belongs to the pack. Do not build warm-up cars to browse. */
export function entry(game: GameDescriptor) {
  const choice = readDrive() ?? {};
  const initial = choice.model ?? defaultRoadModel;
  const card = resolveRoadCard(initial);
  const staged = choice.values
    ? { ...choice, model: initial, values: checkedGalleryValues(card, choice.values) }
    : choice;
  return <DriveSetup game={game} staged={staged} worlds={terrainOptions(choice.world)} />;
}

function DriveSetup({
  game,
  staged,
  worlds,
}: {
  game: GameDescriptor;
  staged: DriveSelection;
  worlds: ReturnType<typeof terrainOptions>;
}) {
  const [model, selectModel] = useState(staged.model ?? defaultRoadModel);
  function firstPreset(id: RoadModel) {
    return resolveRoadCard(id).presets.findIndex(
      (entry) => !driveConfigurationError(id, entry.values),
    );
  }
  const [preset, choose] = useState(
    staged.values ? -1 : firstPreset(staged.model ?? defaultRoadModel),
  );
  const [passengers, seatCount] = useState(staged.passengers ?? -1);
  // City lanes are much narrower than the transporter. Prefer an open
  // site without ever replacing a supplied editor map.
  const field = worlds.findIndex((w) => w.name === "Field");
  const [region, select] = useState(
    !staged.world && model === "star-wars/juggernaut" && field >= 0 ? field : 0,
  );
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

  const car = resolveRoadCard(model);
  const product = roadModels[model];
  const custom = model === (staged.model ?? defaultRoadModel) ? staged.values : undefined;
  const sheet = car.presetSheet,
    sample = car.presets[preset];
  return (
    <main className="games-shell garage">
      <header>
        <a href="/games.html">
          <Icon name="back" size={17} /> Games
        </a>
        <a href={"/models.html?model=" + encodeURIComponent(model)}>
          Customize {product.title.toLowerCase()} <Icon name="diagonal" size={16} />
        </a>
      </header>
      <h1>{game.title}</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const values = checkedGalleryValues(car, sample?.values ?? custom);
            const limitation = driveConfigurationError(model, values);
            if (limitation) throw Error(limitation);
            const slot = worlds[region];
            if (!slot) throw Error("Choose an exterior world.");
            // Distance LOD is independent of the user's inspection geometry.
            // Use the near rig for a vehicle attached to the active camera.
            launch({
              world: slot.world,
              model,
              ...(passengers < 0 ? {} : { passengers }),
              values: { ...values, lod: "near" },
              geometryQuality: geometry,
            });
          } catch (e) {
            report(e instanceof Error ? e.message : "Check the vehicle settings.");
          }
        }}
      >
        <section className="game-car" aria-label="Vehicle">
          <label>
            Vehicle type
            <select
              aria-label="Vehicle type"
              value={model}
              onChange={(event) => {
                const next = event.currentTarget.value;
                if (!supportsDrive(next)) return;
                selectModel(next);
                if (next === "star-wars/juggernaut" && !staged.world && field >= 0) select(field);
                choose(firstPreset(next));
                if (passengers > roadModels[next].passengers) seatCount(-1);
                report("");
              }}
            >
              {driveModels.map((id) => (
                <option key={id} value={id}>
                  {roadModels[id].title}
                </option>
              ))}
            </select>
          </label>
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
              {sample ? sample.name : "Your custom build"}
            </div>
          )}
          <label>
            {product.title}
            <select
              aria-label={product.title}
              value={preset}
              onChange={(e) => {
                choose(Number(e.currentTarget.value));
              }}
            >
              {custom && (
                <option value={-1}>Current {product.title.toLowerCase()} · Asset Browser</option>
              )}
              {car.presets.map((v, i) =>
                driveConfigurationError(model, v.values) ? null : (
                  <option key={v.name} value={i}>
                    {v.name}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            {product.title} geometry
            <select
              aria-label={product.title + " geometry"}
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
          <label>
            Passengers
            <select
              aria-label="Passengers"
              value={passengers}
              onChange={(e) => {
                seatCount(Number(e.currentTarget.value));
              }}
            >
              <option value={-1}>Automatic</option>
              {Array.from({ length: product.passengers + 1 }, (_, count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <small>Near LOD · Passenger count is limited by installed seats.</small>
          {model === "vehicles/motorcycle" && (
            <small>
              Test drive fits the bars and footrests to the rider without changing your model.
            </small>
          )}
          {driveConfigurationError(model, sample?.values ?? custom ?? {}) && (
            <small>{driveConfigurationError(model, sample?.values ?? custom ?? {})}</small>
          )}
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
