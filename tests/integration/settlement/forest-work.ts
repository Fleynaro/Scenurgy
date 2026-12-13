import { createHash } from "node:crypto";
import { expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { type SiteSketch } from "@scenurgy/settlement-pack";
import {
  type SiteProviderPack,
  districtSitePack,
  restoreSite,
  siteGeneration,
  installSiteProviders,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { geometryBytes } from "@scenurgy/settlement-pack/frontier";
import { materializeSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";

const signal = new AbortController().signal;

/** @param seed - Shared World seed. @param input - Director sketch, not placements.
 * @param habitat - One exact installed contract, never an LOD switch.
 * @param extensions - Optional extra producers, not fixtures placed by the harness.
 * @returns Cold survey and measured packets at both retained levels. */
export async function survey(
  seed: number,
  input: SiteSketch,
  habitat: SiteProviderPack,
  extensions: readonly SiteProviderPack[] = [],
) {
  const current = await installSiteProviders([districtSitePack, habitat, ...extensions]);
  const genesis = {
    world: parseDurableId("survey:stand", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: current.metadata.lock,
  };
  const journal = new WorldJournal(genesis);
  const host = await siteGeneration(journal, undefined, { installation: current });
  const result = await host.handle(canonicalJson(siteDraft(genesis, input)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 600));
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await installSiteProviders(
    [...extensions].reverse().concat(habitat, districtSitePack),
  );
  const { plan, request } = await restoreSite(cold, undefined, kit);
  const log = new Telemetry("test.sprays", false),
    span = log.start("sprays.measure");
  const worker = transport(log, kit);
  const render = async (detail: "near" | "far") => {
    const index = worker.packets.length;
    const mesh = await materializeSite(
      worker.pool,
      request,
      plan,
      log,
      log.inject(span),
      signal,
      detail,
      kit.metadata.lock,
    );
    const packets = worker.packets.slice(index);
    const bytes = packets.reduce((s, v) => s + v, 0);
    const read = mesh.batches.reduce(
      (n, b) =>
        n +
        b.positions.byteLength +
        b.normals.byteLength +
        b.colors.byteLength +
        b.indices.byteLength,
      0,
    );
    expect(bytes).toBe(read);
    expect(worker.detached()).toBe(true);
    return {
      mesh,
      bytes,
      wire: geometryBytes(mesh.batches),
      draws: mesh.batches.length,
      triangles: mesh.batches.reduce((n, b) => n + b.indices.length / 3, 0),
      packets,
    };
  };
  let ok = false;
  try {
    const far = await render("far");
    const near = await render("near");
    const surfaces = await readSiteSurfaces(near.mesh, plan, signal);
    if (!surfaces) throw Error("Missing stand contacts");
    const hash = createHash("sha256");
    // Duplicate corners need not have distinct indices. Hash every actual
    // physical triangle in order, including all of its winding information.
    for (const b of surfaces.contacts) {
      const ordered = new Float32Array(3 * b.indices.length);
      for (const [i, j] of b.indices.entries())
        ordered.set(b.positions.subarray(3 * j, 3 * j + 3), 3 * i);
      hash.update(b.owner ?? "").update(ordered);
    }
    const charge = surfaces.contacts.reduce(
      (n, b) => n + b.indices.byteLength + b.positions.byteLength,
      0,
    );
    ok = true;
    return { plan, request, kit, cold, near, far, surfaces, charge, contact: hash.digest("hex") };
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}
