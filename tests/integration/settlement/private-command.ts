import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  installSiteProviders,
  siteDraft,
  siteGeneration,
  siteOrientationPack,
} from "@scenurgy/settlement-pack/specialists";
import { furnishApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { privateCells } from "@scenurgy/levels-pack/shared-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
const signal = new AbortController().signal;
export const host = () => furnishApartments(partitions, vertical, privateCells);
export const install = (provider = host()) =>
  installSiteProviders([provider, siteOrientationPack, furniture]);
export interface Piece {
  id: string;
  unit: string;
  pin?: readonly [number, number];
  form?: `${string}:${string}`;
  detach?: boolean;
}

export async function publish(
  pieces: readonly Piece[],
  provider = host(),
  richness = 0.34,
  shared?: { floors: number; period?: number },
) {
  const kit = await install(provider);
  const root = {
    world: parseDurableId("test:unit", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(90403),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 25,
    cellSize: 2.8,
    style: { period: shared?.period ?? 0.81, richness, hue: 120 },
    relief: 0.12,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "wing",
        form: "built:MultiFamily",
        ...(shared ? { uses: ["built:use.SharedAccess" as const] } : {}),
        floors: shared?.floors ?? 3,
        pin: [10, 12],
        facing: "east",
      },
      { id: "well", form: "well", pin: [20, 12] },
      ...pieces.map(({ id, pin, form }) => ({
        id,
        form: form ?? ("furnish:LinenChest" as const),
        ...(pin && { pin }),
      })),
    ],
    links: [{ from: "wing", to: "well", kind: "connect", distance: 1 }],
  });
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      ...pieces.flatMap(({ id, unit, detach }) => [
        ...(!detach
          ? [author.require("service." + id, "site:servedBy", author.ref("wing"), author.ref(id))]
          : []),
        author.require("slot." + id, "built:inUnit", author.ref("wing"), author.ref(id), unit),
      ]),
    ],
  };
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  return { journal, root, result: await runner.handle(canonicalJson(command), signal) };
}
