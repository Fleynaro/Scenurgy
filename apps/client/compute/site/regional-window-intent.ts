import { canonicalJson, freezeData, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { WorldHead } from "@scenurgy/world";
import type { DiscoveryAnchor } from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists/input";
import { record, regionalWindowProfile } from "./wire";
import { captureRegionalWindows, type CapturedRegionalWindows } from "./regional-window-plan";

type ReadHead = Pick<
  WorldHead,
  "timeline" | "writerEpoch" | "revision" | "nextSequence" | "commandCursor"
>;
const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1;

/** Exact bounded author policy query, not generated data, a journal or a writer permission. */
export function regionalWindowIntent(
  origin: DiscoveryAnchor,
  head: ReadHead,
  window: CapturedRegionalWindows,
) {
  return freezeData({
    version: regionalWindowProfile,
    origin,
    head: {
      timeline: head.timeline,
      writerEpoch: head.writerEpoch,
      revision: head.revision,
      nextSequence: head.nextSequence,
      commandCursor: head.commandCursor,
    },
    windows: window.captured,
    budget: window.budget,
    ...(window.reconnaissance && { reconnaissance: window.reconnaissance }),
  });
}
export type RegionalWindowIntent = ReturnType<typeof regionalWindowIntent>;

/** Check shape, cap, read clock and independent realm lock before decoding a terrain recipe. */
export function readRegionalWindowIntent(raw: unknown, catalog: string) {
  if (!record(raw) || !record(raw.origin) || !record(raw.head) || !Array.isArray(raw.windows))
    throw Error("Malformed portable regional window");
  const window = captureRegionalWindows(raw.windows, raw.budget, raw.reconnaissance);
  const { head, origin } = raw;
  if (
    window.kind !== "Captured" ||
    !positive(head.revision) ||
    !positive(head.writerEpoch) ||
    !positive(head.nextSequence) ||
    !positive(head.commandCursor)
  )
    throw Error("Unbounded portable regional window");
  const intent = regionalWindowIntent(
    {
      world: parseDurableId(origin.world, "/window/world"),
      seed: parseWorldSeed(origin.seed),
      frame: siteFrame,
      catalog,
    },
    {
      timeline: parseDurableId(head.timeline, "/window/timeline"),
      writerEpoch: head.writerEpoch,
      revision: head.revision,
      nextSequence: head.nextSequence,
      commandCursor: head.commandCursor,
    },
    window,
  );
  if (canonicalJson(intent) !== canonicalJson(raw)) throw Error("Foreign portable regional window");
  return { intent, window };
}
