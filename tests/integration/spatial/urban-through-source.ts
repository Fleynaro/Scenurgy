import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  urbanThroughGeneration,
  urbanThroughSite,
} from "../../../apps/client/composition/transport/urban-through";
import type { UrbanThroughDemand } from "../../../apps/client/composition/transport/urban-through/contract";
const id = (s: string) => parseDurableId("through-world:" + s, "");
const stop = new AbortController().signal;
export const cases = [
  { seed: 51191, pitch: 9, size: 23, rotate: false, width: 3000, apartments: 7, shops: 3 },
  { seed: 827, pitch: 8.5, size: 23, rotate: true, width: 2500, apartments: 4, shops: 2 },
] as const;
type Profile = Omit<(typeof cases)[number], "seed"> & { readonly seed: number };

export async function survey(
  profile: Profile,
  extra = false,
  populated = true,
  network?: (xy: (x: number, z: number) => Cell) => NonNullable<SiteSketch["courses"]>,
) {
  const { pitch, size, rotate, width, apartments, shops } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const [kit, host] = await Promise.all([urbanThroughSite(), urbanThroughGeneration()]);
  const genesis = {
    world: id("urban"),
    timeline: id("root"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: rotate ? 0.36 : 0.8, richness: 0.4, hue: rotate ? 45 : 192 },
    items: [{ id: "lamp", form: "lamp", pin: xy(2, 15) }],
    links: [],
    samples: [],
    courses: network?.(xy) ?? [
      { id: "public", layer: "road", vertices: [xy(0, 10), xy(22, 10)] },
      // The bow is a separate dry retained course, not an authored
      // transition or two new lower assets. The interior ends face each
      // other across the original signed arm on different run lengths.
      {
        id: "bow",
        layer: "road",
        vertices: [xy(10, 4), xy(10, 2), xy(19, 2), xy(19, 18), xy(10, 18), xy(10, 15)],
      },
      ...(extra
        ? [{ id: "other", layer: "road" as const, vertices: [xy(5, 13), xy(17, 13)] }]
        : []),
    ],
    ...(populated && {
      frontages: [
        {
          id: "residents",
          type: "built:MultiFamily",
          min: xy(-50, -12),
          end: xy(-2, 34),
          count: [apartments, apartments],
          floors: [3, 5],
        },
        {
          id: "work",
          collectorLane: rotate ? 2.8 : 3.25,
          type: "built:Shop",
          min: xy(-50, -12),
          end: xy(-2, 34),
          count: [shops, shops],
        },
      ],
    }),
  };
  const result = await host.handle(journal, siteDraft(genesis, site), stop);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const demand = {
    station: xy(10, 10),
    lowerAxis: rotate ? 1 : 0,
    lowerWidthMm: width,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: width,
    upperHeadroomMm: 3000,
    spanMm: 16000,
    riseMm: 4500,
    slabMm: 500,
    gradePermille: 145,
  } as const satisfies UrbanThroughDemand;
  return { kit, host, journal, genesis, demand };
}
