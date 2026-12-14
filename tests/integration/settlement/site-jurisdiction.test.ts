import { expect, it } from "vitest";
import {
  GenerationGateway,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteRequest, SiteSketch } from "@scenurgy/settlement-pack";
import {
  regionalLimitM,
  checkDistricts,
  type FrontageZone,
} from "@scenurgy/settlement-pack/frontier";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  siteAuthority,
  siteDraft,
  siteGeneration,
  restoreSite,
  installSiteProviders,
  regionalSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { packetHash, siteReply } from "../../../apps/client/compute/site/packet";

// Binary64 multiplication reaches the projected edge exactly. Dividing that
// same limit by the pitch loses one ULP and flooring drops an entire station.
const edge = 3_000_069,
  pitch = regionalLimitM / edge;
const signal = new AbortController().signal;
const kit = () => installSiteProviders([siteBuildings, regionalSitePack]);

/** Move the same half-open strip one station at a time. The through-road
 * reaches both signs without dictating any lot's position or approach. */
function setup(inst: SiteInstallation, boundary: number, step = pitch) {
  const zone: FrontageZone = {
    id: "habitat",
    type: "built:Housing",
    min: [-3, boundary < 0 ? boundary : boundary - 70],
    end: [24, boundary < 0 ? 70 + boundary : boundary],
    count: [2, 2],
    floors: [1, 1],
  };
  const survey: SiteSketch = {
    size: 22,
    cellSize: step,
    style: { period: 0.51, richness: 0.25, hue: 55 },
    relief: 0.92,
    vegetation: 0.19,
    rivers: 0,
    lakes: 0,
    courses: [
      {
        id: "line",
        layer: "road",
        vertices: [
          [9, 0],
          [9, 21],
        ],
      },
    ],
    samples: [],
    links: [],
    items: [{ id: "dock", form: "lamp" }],
    frontages: [zone],
  };
  const root = {
    world: parseDurableId("permit:range", ""),
    timeline: parseDurableId("permit:distant", ""),
    seed: parseWorldSeed(982078658),
    catalog: inst.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const draft = siteDraft(root, survey);
  const projected = boundary < 0 ? draft.scope.min[2] : draft.scope.max[2];
  expect(projected).toBe(boundary * step);
  return { root, journal: new WorldJournal(root), draft, zone };
}

/** Use the linked worker dispatcher rather than a direct plot solver:
 * the receiver must independently enforce the same signed grant. */
async function worker(inst: SiteInstallation, request: SiteRequest, s: AbortSignal) {
  const t = new Telemetry("test.region.permit", false),
    span = t.start("test.region.signed");
  let verified = false;
  try {
    const packet = new TextEncoder().encode(
      canonicalJson({ catalog: inst.metadata.lock, op: "plan", request }),
    ).buffer;
    const hash = await packetHash(packet);
    const { output, transfer } = await executeSiteWork(
      { kind: "site.work", version: 1, packet, trace: t.inject(span), hash },
      t,
      s,
      inst,
    );
    expect(output.hash).toBe(hash);
    const result = siteReply(structuredClone(output.value, { transfer }));
    verified = true;
    return result;
  } finally {
    t.finish(span, verified ? "ok" : "error");
  }
}

it.each([1, -1])(
  "checks the physical grant, not the rounded station quotient, sign %i",
  async (sign) => {
    expect(edge * pitch).toBe(regionalLimitM);
    expect(Math.floor(regionalLimitM / pitch)).toBe(edge - 1);
    const inst = await kit();
    for (const distance of [edge - 1, edge]) {
      const { root, journal, draft, zone } = setup(inst, distance * sign);
      const gate = new GenerationGateway(inst.metadata, siteAuthority(root, inst));
      await gate.admit(canonicalJson(draft));
      const host = await siteGeneration(journal, (req, s) => worker(inst, req, s), {
        installation: inst,
      });
      const result = await host.handle(canonicalJson(draft), signal);
      expect(result.kind).toBe("Committed");
      const saved = journal.captureRootCheckpoint();
      const cold = WorldJournal.recover(root, structuredClone(saved));
      const fresh = await kit();
      const { request, plan } = await restoreSite(cold, undefined, fresh);
      expect(plan.districts).toHaveLength(2);
      expect(plan.districts?.every((p) => p.item.form === "built:Dwelling")).toBe(true);
      expect(request.frontages).toEqual([zone]);
      expect(checkDistricts(request, plan, fresh)).toBe(true);
      expect(cold.captureRootCheckpoint()).toEqual(saved);
      if (distance !== edge) continue;
      // A legitimate plan cannot be reused under an invalid declaration, even
      // if the old lots themselves still fit inside the shifted rectangle.
      const outside = setup(fresh, (edge + 1) * sign).zone;
      const shifted = { ...request, frontages: [outside] };
      expect(checkDistricts(shifted, plan, fresh)).toBe(false);
      expect(await worker(fresh, shifted, signal)).toMatchObject({
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "Signed district: Authority",
      });
    }
    // Both one station over and a single pitch ULP over fail at the public
    // boundary before a claim exists. No metre epsilon or relaxed grant.
    for (const [distance, step] of [
      [edge + 1, pitch],
      [edge, pitch + 2 ** -50],
    ] as const) {
      expect(distance * step).toBeGreaterThan(regionalLimitM);
      const { root, journal, draft } = setup(inst, sign * distance, step);
      const saved = journal.captureRootCheckpoint();
      const host = await siteGeneration(journal, undefined, { installation: inst });
      await expect(host.handle(canonicalJson(draft), signal)).rejects.toMatchObject({
        code: "InvalidRequirement",
        message: "Scope exceeds authority",
      });
      expect(journal.captureRootCheckpoint()).toEqual(saved);
      expect(siteAuthority(root, inst).scope.max[2]).toBe(regionalLimitM);
    }
  },
  30000,
);
