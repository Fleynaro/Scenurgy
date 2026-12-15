import type { GalleryModel, GalleryTextureQuality, GalleryStage } from "@scenurgy/asset-sdk";
import { centerRoadVehicle, rollingControl, rollingSweep } from "@scenurgy/vehicles-pack/motion";
import type { Level } from "../../../shared/deck-vehicle/controls";
import type { Controls } from "./index";
import { deck, layout, door, leaf, sill, tyreRadius } from "./layout";
import { platework, paint } from "./skin";
import { verify } from "./construction";
import { Fittings } from "./interior";

/** Construct the bind mesh and all controls once. AutoSim and the gallery
 * both consume these same moving stock owners, ten hubs and fitted seats. */
export async function assemble(
  p: Controls,
  level: Level,
  q: GalleryTextureQuality,
): Promise<GalleryModel> {
  const roadFrame = layout(p);
  const fittings = new Fittings("a6.fittings", p, level, 1, p.width);
  const draws = fittings.build((m) => {
    m.drums();
    m.entry();
    m.corridor();
    m.saloon();
    m.cab(roadFrame);
    m.trim();
  });
  const batches = [...platework(p, level), ...draws];
  const { report, semantics } = await verify(p, level, batches);
  const meshes = paint(batches, p, q, semantics);
  const mechanisms = {
    schemaVersion: 1 as const,
    controls: [
      rollingControl(
        tyreRadius,
        roadFrame.stations.map(({ hub, station }) => ({
          kind: "hinge",
          part: station + ".wheel",
          pivot: hub,
          axis: [1, 0, 0],
          radians: rollingSweep,
        })),
      ),
      {
        id: door,
        path: ["boarding"],
        initial: 0,
        label: "Side platform",
        durationTicks: 70,
        outputs: [
          {
            kind: "hinge" as const,
            part: leaf,
            pivot: [sill * p.width, deck, -3] as const,
            axis: [0, 0, 1] as const,
            radians: -Math.PI / 2,
          },
        ],
      },
    ],
  };
  const camera: GalleryStage["camera"] =
    p.view === 1
      ? [0.37, 14.74, 17.22, 0, 13.86, 21.6, 1.038]
      : p.view === 2
        ? [0, 14.31, -3.92, 0, 13.97, -10.3, 1.08]
        : p.view === 3
          ? [14.4, 15.94, 1.8, 5.95, 14.03, -3, 1.02]
          : undefined;
  const stage: GalleryStage = {
    profile: "deck",
    floor: "panel",
    sky: "day",
    elevation: 0.24,
    ...(camera && { camera }),
    lights: [
      { at: [0, 15.35, 20.23], range: 7.8, color: 0xff5849, intensity: 7.7 * p.light },
      { at: [0, 15.23, -8], range: 10, color: 0xcae3ff, intensity: 9.4 * p.light },
    ],
  };
  const source = {
    meshes,
    mechanisms,
    roadFrame,
    stage,
    facts: {
      credit: "Anthony Schmidt (@risto296) · modified CC BY-NC 4.0",
      length: 49.4,
      width: 25.422 * p.width,
      axles: 5,
      crew: 3,
      deckPairs: level === 2 ? 0 : p.rows,
      triangles: report.triangles,
      geometryBytes: report.bytes,
    },
  };
  return centerRoadVehicle(source);
}
