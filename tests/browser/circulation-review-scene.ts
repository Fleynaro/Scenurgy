import { EngineStore } from "@babylonjs/core/Engines/engineStore";
import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft, Vec3 } from "@scenurgy/contracts";
import {
  circulationDraft,
  circulationGeneration,
  installedCirculation,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { WorldJournal } from "@scenurgy/world";
import {
  constructionReviewSlots,
  packMaterialSurfaces,
} from "../../apps/client/rendering/material-batches";
import { openStaticSurfaceView } from "../../apps/client/rendering/static-surfaces";
import type { StaticSurface, SurfaceCamera } from "../../apps/client/rendering/static-surfaces";

const palette = {
  stone: [0.62, 0.58, 0.5],
  timber: [0.52, 0.31, 0.16],
  plaster: [0.87, 0.79, 0.65],
  slate: [0.24, 0.33, 0.41],
} as const;
/** All visible surfaces are read back from a cold World by the same public pack operations
 * as the registered handler. A later writer adds new roles to an already published shelter.
 * Nothing from the detached proposals or their provisional meshes is passed to the viewport. */
async function open() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing circulation canvas");
  const lifecycle = new AbortController(),
    signal = lifecycle.signal,
    kit = await installedCirculation();
  const head = {
    world: parseDurableId("review:world", ""),
    timeline: parseDurableId("review:main", ""),
    seed: parseWorldSeed(86213),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(head),
    host = await circulationGeneration(journal),
    base = circulationDraft(head),
    target = author.ref("retained"),
    entrance = author.ref("pavement");
  const commands: GenerationDraft[] = [
    {
      ...base,
      scope: { ...base.scope, min: [36, -8, 0] },
      entities: [{ id: "lodge", type: "circulation:Loft", reuse: "new" }],
    },
    {
      ...base,
      commandId: "review:join",
      entities: [
        {
          id: "retained",
          worldRef: "construction:lodge",
          type: "circulation:Shelter",
          reuse: "existing-only",
        },
        { id: "pavement", type: "circulation:Pavement", reuse: "new" },
      ],
      constraints: [
        author.require("entry", "circulation:continues", entrance, target),
        author.require("level", "circulation:upperAccess", target),
      ],
    },
    {
      ...base,
      commandId: "review:water",
      constraints: [author.require("overWater", "circulation:provideCrossing")],
    },
  ];
  for (const command of commands) {
    const outcome = await host.handle(command, signal);
    if (outcome.kind !== "Committed")
      throw Error("Missing reviewed commitment " + JSON.stringify(outcome));
  }
  const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint())),
    world = await restoreCirculation(cold, signal);
  if (!world) throw Error("Missing recovered construction");
  const frame = world.terrain.frame,
    surfaces: StaticSurface[] = [
      { frame, id: "ground", geometry: world.terrain.geometry, tint: [0.51, 0.55, 0.35] },
      ...world.water.map((geometry, i) => ({
        frame,
        id: "water." + String(i),
        geometry,
        tint: [0.18, 0.49, 0.58] as const,
      })),
    ];
  for (const { offer, physical } of world.parts) {
    if (!physical.mesh) continue;
    const source = physical.mesh.geometry,
      packed = packMaterialSurfaces(source, constructionReviewSlots, 256);
    for (const g of packed.groups)
      surfaces.push({
        frame,
        id: offer.role + "/" + g.slot,
        tint: palette[g.slot],
        geometry: {
          positions: source.positions,
          normals: source.normals,
          indices: packed.indices.subarray(g.firstIndex, g.firstIndex + g.indexCount),
        },
      });
  }
  const shell = world.parts.find((p) => p.physical.aperture),
    deck = world.parts.find((p) => p.physical.run?.crossesWater),
    road = world.parts.find((p) => p.physical.run && !p.physical.run.crossesWater),
    flight = world.parts.find((p) => p.offer.type === "circulation:StraightFlight");
  if (!shell || !deck?.physical.run || !road || !flight)
    throw Error("Missing recovered joins or span");
  const x = shell.at.x / 1000,
    z = shell.at.z / 1000,
    y = shell.physical.floor / 1000,
    d = deck.physical.run,
    bx = (d.start + d.end) / 2000,
    bz = d.z / 1000,
    by = deck.physical.floor / 1000;
  const here = (dx: number, dy: number, dz: number): Vec3 => [x + dx, y + dy, z + dz];
  const cameras = {
    overview: { eye: [-3, 38, -16], target: [32, y + 1, 31] },
    doorway: { eye: here(-12, 4, 5), target: here(0, 1.6, 0) },
    staircase: { eye: here(1.1, 1.55, -4.3), target: here(7, 2.2, -3.3) },
    crossing: { eye: [bx - 13, by + 5, bz + 12], target: [bx, by, bz] },
  } as const satisfies Record<string, SurfaceCamera>;
  const before = EngineStore.Instances.length,
    view = await openStaticSurfaceView(
      canvas,
      { frame, surfaces },
      { signal, camera: cameras.overview },
    );
  const pick = (p: Vec3) => view.pickRay(p, [0, -1, 0], 16);
  return {
    report: {
      revision: world.revision,
      parts: world.parts.length,
      relations: world.edges.length,
      drawn: view.report(),
      road: pick(here(-0.5, 1, 0))?.id,
      shell: pick(here(0.65, 1, 0))?.id,
      flight: pick(here(3.15, 1.5, -3.5))?.id,
      deck: pick([bx, by + 1, bz])?.id,
      water: pick([bx, by + 1, bz + 4])?.id,
      roadRole: road.offer.role,
      shellRole: shell.offer.role,
      flightRole: flight.offer.role,
      deckRole: deck.offer.role,
    },
    paint: (name: keyof typeof cameras) => {
      view.setCamera(cameras[name]);
    },
    close: () => {
      lifecycle.abort();
      view.dispose();
      return EngineStore.Instances.length - before;
    },
  };
}
declare global {
  interface Window {
    circulationInspection: ReturnType<typeof open>;
  }
}
window.circulationInspection = open();
