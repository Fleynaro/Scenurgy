import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { buildSiteGeometry, siteRoot, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  layeredRoadSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  installLiteralRoads,
  type LiteralRoadObservation,
  type LiteralRoadPorts,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { observeRoadObstructions } from "../../../apps/client/rendering/site/transport/clearance";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";

export const id = (name: string) => parseDurableId("literal-world-test:" + name, "");
export const signal = new AbortController().signal;
export const profiles = [
  { seed: 71004217, pitch: 6.25, axis: 2, sign: 1 },
  { seed: 80115031, pitch: 7.5, axis: 0, sign: -1 },
] as const;
export type Sample = {
  readonly seed: number;
  readonly pitch: number;
  readonly axis: 0 | 2;
  readonly sign: -1 | 1;
  readonly size?: number;
};
export type RootAddress = Pick<WorldGenesis, "world" | "timeline">;

/** @param profile - Independent exact rotated Site. @returns A validated real World and
 * the trusted detached reader used by both F11 and historical recovery. */
export async function scene(
  profile: Sample,
  installation?: Awaited<ReturnType<typeof installLiteralRoads>>,
  address?: RootAddress,
) {
  const packages = [habitatSitePack, layeredRoadSitePack];
  const kit = installation ?? (await installLiteralRoads(packages));
  const genesis = {
    ...(address ?? { world: id("site"), timeline: id("first") }),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const size = profile.size ?? 19;
  const middleCell = Math.floor((size - 1) / 2) - 1;
  const endCell = middleCell - 3;
  const sketch: SiteSketch = {
    size,
    cellSize: profile.pitch,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    style: { period: 0.4, richness: 0.5, hue: 128 },
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "local-drive",
        layer: "road",
        vertices:
          profile.axis === 0
            ? [
                [size - 1, middleCell],
                [size - 1 - endCell, middleCell],
              ]
            : [
                [middleCell, 0],
                [middleCell, endCell],
              ],
      },
    ],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const genesisOutcome = await writer.handle(canonicalJson(siteDraft(genesis, sketch)), signal);
  if (genesisOutcome.kind !== "Committed") throw Error(canonicalJson(genesisOutcome));
  const source = journal.read().byType(siteRoot, undefined, 2)[0]?.id;
  if (!source) throw Error("Missing original paved Site");
  const original = journal.captureRootCheckpoint();
  const selection = { source, aperture: "free-terminus", gradePermille: 140 } as const;

  /** Read the complete original frame, including materialized occupied ranges. */
  async function frame(host: WorldJournal, stopped: AbortSignal) {
    const { plan } = await restoreSite(host, undefined, kit);
    const rendered = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
    if (rendered.owners.length) return;
    const physical = await readSiteSurfaces(rendered, plan, stopped);
    const [solid, extra] = physical?.contacts ?? [];
    if (!physical || !solid || extra || solid.owner !== null) return;
    const obstructed = observeRoadObstructions(rendered, physical.contacts, stopped);
    if (!obstructed || typeof obstructed === "string") return;
    const sheets = splitRoadSheets(rendered, solid);
    return sheets ? { obstructed, sheets } : undefined;
  }

  /** Independently load original Site publication and both near survey streams on every
   * invocation. An explicit singleton scope plus the full range census proves why no
   * foreign native or optical owner is omitted here. */
  const reader = (
    host: WorldJournal,
    change?: (observation: LiteralRoadObservation, count: number) => LiteralRoadObservation,
  ) => {
    let checks = 0,
      permits = 0;
    const ports: LiteralRoadPorts = {
      permit(aperture) {
        permits++;
        return canonicalJson(aperture) === canonicalJson(selection);
      },
      async observe(aperture, origin, stopped) {
        checks++;
        if (
          canonicalJson(aperture) !== canonicalJson(selection) ||
          origin.snapshot.head !== host.head() ||
          origin.source.owner !== source
        )
          return;
        const observed = await frame(host, stopped);
        if (!observed) return;
        const { obstructed, sheets } = observed;
        const axis = profile.axis,
          cross = axis === 0 ? 2 : 0,
          middle = -profile.pitch;
        let end: Vec3 | undefined;
        for (const v of sheets.path.geometry.indices) {
          const p: Vec3 = [
            Number(sheets.path.geometry.positions[3 * v]),
            Number(sheets.path.geometry.positions[3 * v + 1]),
            Number(sheets.path.geometry.positions[3 * v + 2]),
          ];
          if (Math.abs(p[cross] - middle) > profile.pitch / 3) continue;
          if (!end || profile.sign * p[axis] > profile.sign * end[axis]) end = p;
        }
        if (!end) return;
        const fromM: Vec3 = axis === 0 ? [end[0], end[1], middle] : [middle, end[1], end[2]];
        const toMm: [number, number, number] = [fromM[0] * 1000, 125, fromM[2] * 1000];
        toMm[axis] = profile.sign * Math.ceil((profile.sign * toMm[axis] + 1500) / 125) * 125;
        const landingEndMm: [number, number, number] = [...toMm];
        landingEndMm[axis] += profile.sign * 2500;
        // The normal scene includes an attributed ground skirt. Reject ANY other
        // participant whose independent enclosure touches the proposed horizontal scope;
        // only if all such ranges are outside may this detached reader send an empty list.
        const extent = landingEndMm[axis] / 1000;
        if (
          obstructed.some(
            ({ span }) =>
              span.min[axis] <= Math.max(fromM[axis], extent) &&
              span.max[axis] >= Math.min(fromM[axis], extent) &&
              span.min[cross] <= middle + 0.5 &&
              span.max[cross] >= middle - 0.5,
          )
        )
          return;
        const seen: LiteralRoadObservation = {
          fromM,
          toMm,
          landingEndMm,
          bedM: 0,
          widthMm: 1000,
          landingThicknessMm: 125,
          headroomMm: 3000,
          pavement: { ...sheets.path, id: source, frame: origin.source.frame },
          soil: { ...sheets.ground, id: source, frame: origin.source.frame, kind: "soil" },
          obstacles: [],
        };
        return change ? change(seen, checks) : seen;
      },
    };
    return { ports, checks: () => checks, permits: () => permits };
  };
  return { kit, journal, genesis, selection, original, frame, reader };
}
