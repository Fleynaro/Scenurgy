import { canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import type { Cell, SitePlan } from "@scenurgy/settlement-pack";
import { frontierSide as side, siteFrontierVersion } from "@scenurgy/settlement-pack/frontier";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import {
  frontierReply,
  frontierSource,
  packetHash,
} from "../../../apps/client/compute/site/packet";
import type { coldSpring } from "./tributary-fixture";

export type Basin = Awaited<ReturnType<typeof coldSpring>>;

/** @param kit - Independent worker installation. @param payload - Exact packet body.
 * @param stop - Worker delivery lifetime, independent by default.
 * @returns The actually transferred result; no sampler, installed permission object
 * or prior field crosses this boundary. */
export async function signedJob(
  kit: Basin["kit"],
  payload: unknown,
  stop = new AbortController().signal,
) {
  const telemetry = new Telemetry("test.tributary", false),
    span = telemetry.start("spring");
  try {
    const packet = new TextEncoder().encode(canonicalJson(payload)).buffer;
    const result = await executeSiteWork(
      {
        kind: "site.work",
        version: 1,
        packet,
        hash: await packetHash(packet),
        trace: telemetry.inject(span),
      },
      telemetry,
      stop,
      kit,
    );
    const raw: unknown = structuredClone(result.output.value, { transfer: result.transfer });
    if (result.transfer.some((t) => t.byteLength !== 0)) throw Error("Leaked signed transfer");
    return raw;
  } finally {
    span.end();
  }
}

/** @param witness - Cold host. @param cell - Address requested, not a
 * suggestion from returned geometry. @param plan - Candidate for negative
 * controls. @returns A correlated admitted exterior page. */
export async function signedPage(witness: Basin, cell: Cell, plan: SitePlan = witness.plan) {
  const { request, kit, field } = witness,
    catalog = kit.metadata.lock;
  const raw = await signedJob(kit, {
    op: "frontier",
    version: siteFrontierVersion,
    cell,
    plan,
    request,
    catalog,
  });
  if (
    !raw ||
    typeof raw !== "object" ||
    !("source" in raw) ||
    raw.source !== (await frontierSource(catalog, request, plan))
  )
    throw Error("Unbound spring field");
  return frontierReply(raw, field, cell);
}

/** @param basin - Freshly restored source. @returns All incident static
 * blocks from independent signed arithmetic, including the low-side
 * neighbour when a wet segment is exactly on a resident boundary. */
export function wetPages(basin: Basin) {
  const pages = new Map<string, Cell>();
  for (const [x, z] of basin.run.cells)
    for (const i of [-1, 0])
      for (const j of [-1, 0]) {
        const p: Cell = [Math.floor((x + i) / side), Math.floor((z + j) / side)];
        pages.set(p.join(":"), p);
      }
  return [...pages.values()];
}
