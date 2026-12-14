import { useEffect, useRef, useState } from "react";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  flightProfiles,
  supportsFlight,
} from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { Icon } from "../ui/Icon";
import { authoredPicture } from "../gallery/preview-picture";
import type { GameDescriptor } from "./registry";
import {
  admitSpaceRequest,
  readSpace,
  spaceGeometry,
  spaceMaterials,
  type SpaceRequest,
} from "./space-launch";
import { SpaceSession } from "./SpaceSession";

const key = (id: string) => "star-wars/" + id;

export function entry(game: GameDescriptor) {
  const staged = readSpace();
  if (staged && !supportsFlight(staged.pilot.model))
    throw Error("That ship is not installed for space flight.");
  if (!flightProfiles.length) throw Error("No spacecraft are installed.");
  return <Hangar game={game} staged={staged} />;
}

function Hangar({
  game,
  staged,
}: {
  game: GameDescriptor;
  staged: ReturnType<typeof readSpace>;
}) {
  const [model, choose] = useState(
    staged?.pilot.model ??
      key(
        flightProfiles.find((p) => p.cockpit)?.id ??
          flightProfiles[0]?.id ??
          "",
      ),
  );
  const [card, setCard] = useState<GalleryBuilder>();
  const [preset, setPreset] = useState(staged ? "current" : "default");
  const [quality, setQuality] = useState<SpaceRequest["quality"]>(
    staged?.quality ?? "standard",
  );
  const [materials, setMaterials] = useState<SpaceRequest["materials"]>("hd");
  const [contact, setContact] = useState(
    supportsFlight("star-wars/venator") ? "star-wars/venator" : "",
  );
  const [second, setSecond] = useState("");
  const [seed, setSeed] = useState("321");
  const [run, launch] = useState<SpaceRequest>();
  const [error, fail] = useState("");
  const start = useRef<HTMLButtonElement>(null);
  const id = model.slice("star-wars/".length);
  const profile = flightProfiles.find((p) => p.id === id);

  // Only load the selected craft's authored inspector card. This never runs
  // a mesh build, stalls button presses on the GPU, or opens a scene.
  useEffect(() => {
    let current = true;
    setCard(undefined);
    fail("");
    void import("@scenurgy/star-wars-pack/spacecraft/flight")
      .then(({ flightCard }) => flightCard(id))
      .then((item) => {
        if (!current) return;
        if (!item) fail("This spacecraft's catalogue card is unavailable.");
        else setCard(item);
      })
      .catch((reason: unknown) => {
        if (current)
          fail(
            reason instanceof Error
              ? reason.message
              : "Could not load the ship.",
          );
      });
    return () => {
      current = false;
    };
  }, [id]);
  if (run)
    return (
      <SpaceSession
        game={game}
        request={run}
        back={() => {
          launch(undefined);
          requestAnimationFrame(() => start.current?.focus());
        }}
      />
    );
  const selected = card?.id === id ? card : undefined;
  const picture = selected && authoredPicture(selected);
  const options = flightProfiles.map((ship) => (
    <option key={ship.id} value={key(ship.id)}>
      {ship.name}
    </option>
  ));
  return (
    <main className="games-shell garage">
      <header>
        <a href="/games.html">
          <Icon name="back" size={17} /> Games
        </a>
        <a href={"/models.html?model=" + encodeURIComponent(model)}>
          Customize this ship <Icon name="diagonal" size={16} />
        </a>
      </header>
      <h1>{game.title}</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            if (!selected || !profile)
              throw Error("Choose an installed ship first.");
            const pilot =
              preset === "current" && staged?.pilot.model === model
                ? {
                    ...staged.pilot,
                    ...(staged.pilot.values
                      ? {
                          values: checkedGalleryValues(
                            selected,
                            staged.pilot.values,
                          ),
                        }
                      : {}),
                  }
                : preset === "default"
                  ? { model }
                  : {
                      model,
                      preset: selected.presets[Number(preset)]?.name ?? "",
                    };
            if (!seed.trim()) throw RangeError("Enter a seed.");
            const contacts = [contact, second].filter(Boolean).map((name) => {
              if (!supportsFlight(name))
                throw Error("One of the selected ships is not installed.");
              return { model: name };
            });
            launch(
              admitSpaceRequest({
                pilot,
                contacts,
                quality,
                materials,
                seed: Number(seed),
              }),
            );
          } catch (reason) {
            fail(
              reason instanceof Error
                ? reason.message
                : "Check the flight setup.",
            );
          }
        }}
      >
        <section className="game-car space-hangar" aria-label="Spacecraft">
          {picture && !picture.tile ? (
            <div className="space-cover">
              <img src={picture.url} alt={profile?.name ?? ""} />
            </div>
          ) : picture?.tile ? (
            <div
              className="game-picture"
              style={{ aspectRatio: picture.tile.aspect }}
            >
              <img
                alt={profile?.name ?? ""}
                src={picture.url}
                style={{
                  width: 100 * picture.tile.columns + "%",
                  left:
                    -100 * (picture.tile.index % picture.tile.columns) + "%",
                  top:
                    -100 *
                      Math.floor(picture.tile.index / picture.tile.columns) +
                    "%",
                }}
              />
            </div>
          ) : (
            <div className="game-picture staged">
              <Icon name="fly" size={48} /> {profile?.name}
            </div>
          )}
          <label>
            Pilot ship
            <select
              value={model}
              onChange={(event) => {
                const next = event.currentTarget.value;
                setPreset(next === staged?.pilot.model ? "current" : "default");
                choose(next);
              }}
            >
              {options}
            </select>
          </label>
          <label>
            Ship preset
            <select
              value={preset}
              disabled={!selected}
              onChange={(event) => {
                setPreset(event.currentTarget.value);
              }}
            >
              {staged?.pilot.model === model && (
                <option value="current">Current build · Asset Browser</option>
              )}
              <option value="default">Builder default</option>
              {selected?.presets.map((sample, index) => (
                <option key={sample.name} value={String(index)}>
                  {sample.name}
                </option>
              ))}
            </select>
          </label>
          <small>
            {profile?.cockpit
              ? "Cockpit view when the seat is included in this build."
              : (profile?.reason ??
                "Use the external or forward camera for this ship.")}
          </small>
        </section>
        <section className="game-car space-hangar" aria-label="Scenario">
          <label>
            First nearby ship
            <select
              value={contact}
              onChange={(e) => {
                setContact(e.currentTarget.value);
              }}
            >
              <option value="">None</option>
              {options}
            </select>
          </label>
          <label>
            Second nearby ship
            <select
              value={second}
              onChange={(e) => {
                setSecond(e.currentTarget.value);
              }}
            >
              <option value="">None</option>
              {options}
            </select>
          </label>
          <label>
            Ship geometry
            <select
              value={quality}
              onChange={(e) => {
                const next = spaceGeometry.find(
                  (tier) => tier === e.currentTarget.value,
                );
                if (next) setQuality(next);
              }}
            >
              {spaceGeometry.map((tier) => (
                <option value={tier} key={tier}>
                  {tier.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Materials
            <select
              value={materials}
              onChange={(e) => {
                const next = spaceMaterials.find(
                  (tier) => tier === e.currentTarget.value,
                );
                if (next) setMaterials(next);
              }}
            >
              {spaceMaterials.map((tier) => (
                <option value={tier} key={tier}>
                  {tier === "ultra" ? "Ultra HD" : tier.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Arena seed
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="4294967295"
              step="1"
              value={seed}
              onChange={(e) => {
                setSeed(e.currentTarget.value);
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button
            ref={start}
            type="submit"
            className="game-go"
            disabled={!selected}
          >
            Start flight <Icon name="arrow" />
          </button>
        </section>
      </form>
      <ul className="game-keys" aria-label="Controls">
        {game.controls.map((hint) => (
          <li key={hint}>{hint}</li>
        ))}
      </ul>
    </main>
  );
}
