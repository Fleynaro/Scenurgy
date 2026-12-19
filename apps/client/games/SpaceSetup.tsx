import { useEffect, useRef, useState } from "react";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { admitGalleryHandoff } from "../gallery/catalog";
import { flightProfiles, supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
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
import {
  flightLore,
  type BattlePlanetId,
} from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { BattleSetup, OrbitSetup } from "./BattleSetup";
import { defaultRules, eras, factions, pilotRoster, type BattleOptions } from "./space/battle-roster";
import { resolutionModes, type ResolutionMode } from "./drive/graphics";
import { SpaceSession } from "./SpaceSession";
import { clearRetiredFlightScheme, flightHints } from "./space/scheme";

import "./space/broadcast/style.css";
import { broadcastHints } from "./space/broadcast/keys";

const key = (id: string) => "star-wars/" + id;

export function entry(game: GameDescriptor) {
  const staged = readSpace();
  if (staged && !supportsFlight(staged.pilot.model))
    throw Error("That ship is not installed for space flight.");
  if (!flightProfiles.length) throw Error("No spacecraft are installed.");
  return <Hangar game={game} staged={staged} />;
}

function Hangar({ game, staged }: { game: GameDescriptor; staged: ReturnType<typeof readSpace> }) {
  useEffect(clearRetiredFlightScheme, []);
  const [model, choose] = useState(
    staged?.pilot.model ??
      key(flightProfiles.find((p) => p.cockpit)?.id ?? flightProfiles[0]?.id ?? ""),
  );
  const [card, setCard] = useState<GalleryBuilder>();
  const [preset, setPreset] = useState(staged ? "current" : "default");
  const [quality, setQuality] = useState<SpaceRequest["quality"]>(staged?.quality ?? "standard");
  const [materials, setMaterials] = useState<SpaceRequest["materials"]>("hd");
  const [contact, setContact] = useState(
    supportsFlight("star-wars/venator") ? "star-wars/venator" : "",
  );
  const [second, setSecond] = useState("");
  const [mode, setMode] = useState<"practice" | "battle" | "observe">("practice");
  const battle = mode !== "practice", observing = mode === "observe";
  const [broadcast, setBroadcast] = useState<BattleOptions>({...defaultRules, observe:true});
  const [rules, setRules] = useState<BattleOptions>(() => {
    const stagedRole = pilotRoster.find((p) => key(p.id) === staged?.pilot.model);
    return stagedRole
      ? { ...defaultRules, era: stagedRole.era, side: stagedRole.side }
      : defaultRules;
  });
  const [resolution, setResolution] = useState<ResolutionMode>("auto");
  const [planet, setPlanet] = useState<BattlePlanetId>("scarif");
  function changeRules(next: BattleOptions) {
    setRules(next);
    const possible = pilotRoster.filter((p) => p.era === next.era && p.side === next.side);
    if (possible.some((p) => key(p.id) === model)) return;
    const option = possible[0];
    if (!option) throw Error("No installed fighter for that faction.");
    choose(key(option.id));
    setPreset(staged?.pilot.model === key(option.id) ? "current" : "default");
  }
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
    if (observing) return;
    void import("@scenurgy/star-wars-pack/spacecraft/flight")
      .then(({ flightCard }) => flightCard(id))
      .then((item) => {
        if (!current) return;
        if (!item) fail("This spacecraft's catalogue card is unavailable.");
        else setCard(item);
      })
      .catch((reason: unknown) => {
        if (current) fail(reason instanceof Error ? reason.message : "Could not load the ship.");
      });
    return () => {
      current = false;
    };
  }, [id, observing]);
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
  const about = flightLore.find((p) => p.id === id);
  const options = flightProfiles
    .filter(
      (ship) =>
        !battle ||
        pilotRoster.some((p) => p.id === ship.id && p.side === rules.side && p.era === rules.era),
    )
    .map((ship) => (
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
        {!observing && <a href={"/models.html?model=" + encodeURIComponent(model)}>
          Customize this ship <Icon name="diagonal" size={16} />
        </a>}
      </header>
      <h1>{game.title}</h1>
      <div className="battle-mode" role="group" aria-label="Flight mode">
        <button
          type="button"
          aria-pressed={!battle}
          onClick={() => {
            setMode("practice");
          }}
        >
          Free flight
        </button>
        <button
          type="button"
          aria-pressed={mode === "battle"}
          onClick={() => {
            const preferred = pilotRoster.find((p) => p.id === id);
            changeRules(preferred ? { ...rules, era: preferred.era, side: preferred.side } : rules);
            setMode("battle");
          }}
        >
          Fleet battle
        </button>
        <button type="button" aria-pressed={observing} onClick={()=>setMode("observe")}>
          Observe
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            if (!seed.trim()) throw RangeError("Enter a seed.");
            if (observing) {
              launch(admitSpaceRequest({
                battle:broadcast, contacts:[], planet, resolution, quality, materials, seed:Number(seed),
              }));
              return;
            }
            if (!selected || !profile) throw Error("Choose an installed ship first.");
            const pilot =
              preset === "current" && staged?.pilot.model === model
                ? {
                    ...staged.pilot,
                    ...(staged.pilot.values
                      ? {
                          values: admitGalleryHandoff(selected, staged.pilot.values),
                        }
                      : {}),
                  }
                : preset === "default"
                  ? { model }
                  : {
                      model,
                      preset: selected.presets[Number(preset)]?.name ?? "",
                    };
            const contacts = battle
              ? []
              : [contact, second].filter(Boolean).map((name) => {
                  if (!supportsFlight(name))
                    throw Error("One of the selected ships is not installed.");
                  return { model: name };
                });
            launch(
              admitSpaceRequest({
                pilot,
                planet,
                resolution,
                ...(battle && { battle: rules }),
                contacts,
                quality,
                materials,
                seed: Number(seed),
              }),
            );
          } catch (reason) {
            fail(reason instanceof Error ? reason.message : "Check the flight setup.");
          }
        }}
      >
        {observing ? (
          <section className="game-car space-hangar tv-preview" aria-label="Broadcast">
            <div className="tv-poster">
              <span>ORBITAL / LIVE</span>
              <strong>{factions[eras[broadcast.era][0]]}</strong>
              <em>VS</em>
              <strong>{factions[eras[broadcast.era][1]]}</strong>
            </div>
            <h2>Watch the fleet battle</h2>
            <small>Both fleets fly on their own. Follow live exchanges from fleet, wing and
            cockpit cameras, or skip to the next shot with V.</small>
            <small>The last side with a capital ship wins. The score shows surviving craft
            and the remaining hull and shields of each capital fleet.</small>
          </section>
        ) : <section className="game-car space-hangar" aria-label="Spacecraft">
          {picture && !picture.tile ? (
            <div className="space-cover">
              <img src={picture.url} alt={profile?.name ?? ""} />
            </div>
          ) : picture?.tile ? (
            <div className="game-picture" style={{ aspectRatio: picture.tile.aspect }}>
              <img
                alt={profile?.name ?? ""}
                src={picture.url}
                style={{
                  width: String(100 * picture.tile.columns) + "%",
                  left: String(-100 * (picture.tile.index % picture.tile.columns)) + "%",
                  top: String(-100 * Math.floor(picture.tile.index / picture.tile.columns)) + "%",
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
              : (profile?.reason ?? "Use the external or forward camera for this ship.")}
          </small>
          {about && (
            <small className="battle-lore">
              <strong>
                {about.name} · {about.duty}
              </strong>
              {about.description}
            </small>
          )}
          {battle && (
            <small>
              Keep at least one friendly capital ship flying. Break the rival fields first, then
              take their hulls down. You have one life.
            </small>
          )}
        </section>}
        <section className="game-car space-hangar" aria-label="Scenario">
          {battle ? (
            <BattleSetup options={observing ? broadcast : rules} change={observing ? setBroadcast : changeRules} seed={Number(seed)} model={model} />
          ) : (
            <>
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
            </>
          )}
          <OrbitSetup value={planet} change={setPlanet} />
          <div className="battle-fields">
            <label>
              Ship geometry
              <select
                value={quality}
                onChange={(e) => {
                  const next = spaceGeometry.find((tier) => tier === e.currentTarget.value);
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
                  const next = spaceMaterials.find((tier) => tier === e.currentTarget.value);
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
          </div>
          <div className="battle-fields">
            <label>
              Resolution
              <select
                value={resolution}
                onChange={(e) => {
                  const mode = resolutionModes.find((r) => r === e.currentTarget.value);
                  if (mode) setResolution(mode);
                }}
              >
                {resolutionModes.map((mode) => (
                  <option value={mode} key={mode}>
                    {mode === "auto" ? "Adaptive" : mode + "%"}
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
          </div>
          {error && <p role="alert">{error}</p>}
          {!battle && supportsFlight("star-wars/x-wing") && supportsFlight("star-wars/invisible-hand") && (
            <div className="space-hangar-approach">
            <button type="button" className="game-go" onClick={() => {
              try {
                if (!seed.trim()) throw RangeError("Enter a seed.");
                launch(admitSpaceRequest({ pilot: { model: "star-wars/x-wing" },
                  contacts: [{ model: "star-wars/invisible-hand" }], hangarApproach: true,
                  planet, resolution, quality, materials, seed: Number(seed) }));
              } catch (reason) { fail(reason instanceof Error ? reason.message : "Could not set up the approach."); }
            }}>Approach Invisible Hand hangar</button>
            <small>When lined up, accelerate to about 15 m/s, release W and coast through the field.</small>
            </div>
          )}
          <button ref={start} type="submit" className="game-go" disabled={!observing && !selected}>
            {observing ? "Watch battle" : battle ? "Start battle" : "Start flight"} <Icon name="arrow" />
          </button>
        </section>
      </form>
      <ul className="game-keys" aria-label="Controls">
        {(observing ? broadcastHints : flightHints()).map((hint) => (
          <li key={hint}>{hint}</li>
        ))}
      </ul>
    </main>
  );
}
