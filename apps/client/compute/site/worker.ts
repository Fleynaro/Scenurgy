import { buildFrontierBlock, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { siteForLock } from "../../composition/site-installation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { record, type SiteJob } from "./wire";
import { canonicalJson, decodeBoundedJson } from "@scenurgy/contracts";
import { buildSiteGeometry, solveSite, verifySite } from "@scenurgy/settlement-pack";
import type { Telemetry } from "@scenurgy/telemetry";
import { geometryBytes, packetHash, payload, siteOutputBytes } from "./packet";

/** Verify identity and independently remeasure the submitted recipe before touching native buffers.
 * @param job - Bounded transport. @param telemetry - Worker trace owner. @param signal - Job fence.
 * @returns One result with owned transferable buffers. An oversize strip is subdivided by the host. */
export async function executeSiteWork(
  job: SiteJob,
  telemetry: Telemetry,
  signal: AbortSignal,
  installation?: SiteInstallation,
) {
  const span = telemetry.start("site.worker", {}, telemetry.extract(job.trace));
  let outcome: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    if ((await packetHash(job.packet)) !== job.hash) throw Error("Mismatched site work digest");
    const raw = decodeBoundedJson(new TextDecoder("utf-8", { fatal: true }).decode(job.packet));
    if (!record(raw)) throw Error("Unlinked site packet edition");
    // A test or embedding host can supply its own independently linked installation.
    // It still cannot use an unpinned packet to authorize that installation's extensions.
    const kit = installation ?? (await siteForLock(raw.catalog));
    if (
      installation &&
      (raw.catalog === undefined ? (await siteForLock(undefined)).metadata.lock : raw.catalog) !==
        installation.metadata.lock
    )
      throw Error("Unlinked site packet edition");
    const input = payload(raw);
    if (input.request.items.some((item) => !kit.stock.form(item.form)))
      throw Error("Unlinked site packet stock");
    let value: unknown;
    const transfer: ArrayBuffer[] = [];
    if (input.op === "plan") {
      value = solveSite(input.request, {
        signal,
        stock: kit.stock,
        ...(input.observation && { observation: input.observation }),
      });
      canonicalJson(value);
    } else if (input.op === "frontier") {
      const frontier = planSiteFrontier(input.request, input.plan, kit.stock);
      if (frontier.kind === "Unresolved") throw Error(frontier.detail);
      const block = buildFrontierBlock(frontier, input.cell);
      value = block;
      if (block.geometry) {
        if (geometryBytes(block.geometry.batches) > siteOutputBytes)
          throw Error("Continuation transfer allowance exceeded");
        for (const b of block.geometry.batches)
          for (const data of [b.positions, b.normals, b.colors, b.indices]) {
            if (!(data.buffer instanceof ArrayBuffer)) throw Error("Shared continuation storage");
            transfer.push(data.buffer);
          }
      }
    } else {
      if (!verifySite(input.request, input.plan, kit.stock)) throw Error("Unverified site recipe");
      const geometry = buildSiteGeometry(
        input.plan,
        input.detail,
        input.begin,
        input.end,
        {
          firstSurface: input.firstSurface,
          maxBytes: siteOutputBytes,
        },
        kit.stock,
      );
      if (geometryBytes(geometry.batches) > siteOutputBytes)
        throw Error("Geometry page charge exceeded");
      if (geometry.nextSurface !== undefined && input.end - input.begin > 1) {
        value = "split";
      } else {
        value = geometry;
        for (const b of geometry.batches)
          for (const data of [b.positions, b.normals, b.colors, b.indices]) {
            if (!(data.buffer instanceof ArrayBuffer))
              throw Error("Shared storage cannot be transferred");
            transfer.push(data.buffer);
          }
      }
    }
    signal.throwIfAborted();
    span.setAttribute("scenurgy.site.operation", input.op);
    outcome = "ok";
    return {
      output: {
        kind: "site.result",
        version: 1,
        hash: job.hash,
        traceId: span.spanContext().traceId,
        value,
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
