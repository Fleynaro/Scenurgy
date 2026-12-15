import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { type GalleryEmissionControl, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery, { wireServiceCircuits } from "@scenurgy/star-wars-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { EmissionBank } from "../../../apps/client/gallery/rendering/emission-bank";

async function installed(id: string, damage = false) {
  const card = gallery.find((c) => c.id === id);
  if (!card) throw Error("Missing installed kit " + id);
  const source = await card.build({
    ...card.presets[0]?.values,
    ...(damage && { destructible: true }),
  });
  const bound = bindMechanisms(source);
  const count = (m: GalleryModel) => m.meshes.reduce((n, draw) => n + draw.indices.length, 0);
  expect(count(bound)).toBe(count(source));
  return bound;
}

const service = (c: GalleryEmissionControl) => c.path?.[0] === "services";

// Each name is a real retained, installed card. This intentionally does
// not count an edit slider, an unlit proxy or a generated point-light hint.
const checked = [
  "venator",
  "invisible-hand",
  "millennium-falcon",
  "death-star",
  "munificent",
  "star-destroyer",
  "hmp-droid-gunship",
  "cr90",
  "acclamator",
  "lucrehulk",
  "coruscant",
  "jedi-temple-exterior",
  "theed-power-core",
  "theed-palace",
  "invisible-hand-generals-quarters",
  "invisible-hand-observation-route",
  "invisible-hand-command-bridge",
  "invisible-hand-escape-pod-access",
  "invisible-hand-escape-gallery",
  "invisible-hand-escape-pod-hatch",
  "invisible-hand-escape-pod-interior",
  "invisible-hand-express-turbolift",
  "jedi-temple-window-gallery",
  "jedi-temple-processional-stair",
  "jedi-temple-gilded-arcade",
  "jedi-temple-lantern-passage",
  "jedi-archives",
  "jedi-temple-processional-hall",
  "jedi-temple-assembly",
  "jedi-temple-lift",
  "jedi-temple-stack-hall",
  "jedi-temple-beacon-room",
  "jedi-temple-briefing-room",
  "jedi-temple-analysis-room",
  "jedi-temple-terminal-colonnade",
  "jedi-temple-blue-colonnade",
  "jedi-temple-hangar",
  "jedi-temple-downlight",
  "death-star-flight-bay",
  "death-star-flight-overlook",
  "death-star-light-gallery",
  "death-star-deck",
  "death-star-station-corridor",
  "death-star-station-stair",
  "death-star-station-spine",
  "death-star-station-briefing",
  "death-star-station-operations",
  "death-star-station-instrument",
  "death-star-station-control",
  "death-star-station-service",
  "death-star-station-shaft",
  "venator-layout",
  "venator-main-hangar",
  "venator-aft-hangar",
  "venator-command-bridge",
  "venator-turbolift",
  "venator-passage",
  "venator-junction",
  "venator-briefing",
  "venator-relay-hall",
  "venator-escape-gallery",
  "venator-companionway",
  "invisible-hand-ship-layout",
  "invisible-hand-broadside-gun-deck",
  "invisible-hand-broadside-window",
  "invisible-hand-broadside-station",
  "invisible-hand-broadside-festoon",
  "invisible-hand-bridge-shell",
  "invisible-hand-bridge-shell-visor",
  "invisible-hand-bridge-shell-bulkhead",
  "invisible-hand-bridge-console",
  "invisible-hand-bridge-terminal",
  "invisible-hand-bridge-pendant",
  "invisible-hand-bridge-seat",
  "invisible-hand-command-chair",
  "invisible-hand-main-hangar-scene",
  "invisible-hand-main-hangar",
  "invisible-hand-main-hangar-wall",
  "invisible-hand-main-hangar-gate",
  "invisible-hand-main-hangar-truss",
  "invisible-hand-utility-cylinder",
  "mtt",
  "invisible-hand-transfer-corridor",
  "invisible-hand-service-panel",
  "invisible-hand-portal-rib",
  "invisible-hand-shoulder-grille",
  "invisible-hand-transfer-junction",
  "invisible-hand-turbolift-lobby",
  "invisible-hand-turbolift-cabin",
  "invisible-hand-turbolift-shaft",
  "invisible-hand-observation-bay",
  "invisible-hand-support-strut",
  "invisible-hand-aft-bulkhead",
  "observation-deck",
  "observation-dais",
  "observation-station",
  "observation-transfer",
  "observation-runway",
  "hand-tactical-table",
  "hand-observation-seat",
  "hand-beacon-stand",
  "hand-wing-console",
  "hand-walk-in-console",
  "theed-palace-interiors",
  "theed-sconce",
  "theed-palace-hangar",
  "theed-vault-bay",
  "theed-docking-alcove",
  "theed-service-deck",
  "walkway",
  "console",
  "city-building",
  "city-rotunda",
];

it.each(checked)(
  "admits only installed, drivable service circuits on %s",
  async (id) => {
    const model = await installed(id);
    const bank = new EmissionBank();
    bank.install(model.emissionControls);
    const controls = model.emissionControls?.filter(service) ?? [];
    const reaches = new Map<GalleryEmissionControl, Set<string>>();
    for (const draw of model.meshes) {
      const owner = bank.forMesh(draw);
      if (!owner || !service(owner)) continue;
      const parts = reaches.get(owner) ?? new Set<string>();
      if (draw.surfaces?.length) for (const s of draw.surfaces) parts.add(s.sourcePart ?? s.part);
      else parts.add(draw.part);
      reaches.set(owner, parts);
    }
    expect(controls.length).toBeGreaterThan(0);
    for (const c of controls) expect(reaches.get(c)).toEqual(new Set(c.parts));
    expect(wireServiceCircuits(model)).toBe(model);
  },
  30000,
);

it.each(["invisible-hand-escape-pod-access", "venator-turbolift", "console"])(
  "fades one %s service independently; unaffected casework, sibling lamps and trip state",
  async (id) => {
    const model = await installed(id, id !== "console");
    const bank = new EmissionBank();
    bank.install(model.emissionControls);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const lamps = new Map<GalleryEmissionControl, PBRMaterial>();
      for (const mesh of model.meshes) {
        const c = bank.forMesh(mesh);
        if (!c || !service(c) || lamps.has(c)) continue;
        const lamp = new PBRMaterial(mesh.part, scene);
        bank.attach(c, mesh, lamp);
        lamps.set(c, lamp);
      }
      const [selected, sibling] = [...lamps];
      if (!selected || !sibling) throw Error("Missing independent service feeds");
      const [control, first] = selected;
      const player = createInteractionPlayer(
        undefined,
        [],
        () => {},
        undefined,
        [],
        undefined,
        { emissionControls: [...lamps.keys()] },
        (entry, level) => {
          bank.set(entry, level);
        },
      );
      const hi = first.emissiveColor.toLuminance();
      const other = sibling[1].emissiveColor.toLuminance();
      expect(hi).toBeGreaterThan(0);
      for (const level of [0, 0.32, 1]) {
        player.target(control, level);
        player.advance(2);
        expect(first.emissiveColor.toLuminance()).toBeCloseTo(hi * level, 5);
        expect(sibling[1].emissiveColor.toLuminance()).toBe(other);
      }
      player.dispose();
    } finally {
      engine.dispose();
    }
  },
);

it("does not invent a dimmer for a matching colour, foreign kit, absent stock or an oversized feed", async () => {
  const base = await installed("theed-sconce");
  const lens = base.meshes.find((m) => m.material === "star-wars:palace.finish.glow");
  if (!lens) throw Error("No sconce lens");
  const { surfaces, ...lamp } = lens;
  expect(surfaces?.length).toBeGreaterThan(0);
  const fake = [
    { ...lamp, part: "panel" },
    { ...lamp, part: "sconce.upper", material: "unknown" },
    { ...lamp, part: "sconce.lower", emission: 0 },
    { ...lamp, part: "sconce.lower", background: true },
    ...Array.from({ length: 129 }, (_, i) => ({
      ...lamp,
      part: "object" + String(i) + ".sconce.upper",
    })),
  ];
  expect(wireServiceCircuits({ meshes: fake }).emissionControls).toBeUndefined();
});
