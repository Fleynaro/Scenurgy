import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import {
  installSiteProviders,
  venueSitePack,
  districtSitePack,
  restoreSite,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { verifySite, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { payload } from "../../../apps/client/compute/site/packet";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { examine } from "../settlement/venue-mesh";
import { excursion, front, route } from "../settlement/site-footpath";
import { fingerprint } from "../settlement/wet-rim";
// All references belong to the ordinary spatial form. The service relation
// is deliberately absent until the user adds it in the advanced editor.
const form: SiteSketch = {
  size: 16,
  cellSize: 3.25,
  style: { hue: 27, richness: 0.46, period: 0.29 },
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [{ at: [7, 15], layer: "road", value: 0 }],
  zones: [
    {
      id: "quay",
      vertices: [
        [9, 3],
        [16, 3],
        [16, 13],
        [9, 13],
      ],
    },
  ],
  items: [
    { id: "arrival", form: "light", pin: [2, 7] },
    { id: "reading", form: "shelter", pin: [12, 8], zones: ["quay"] },
    { id: "counter", form: "work" },
  ],
  links: [{ kind: "connect", from: "arrival", to: "reading", distance: 1 }],
};
const asFields = (s: SiteSketch) => new Map([["sketch", JSON.stringify(s)]]);
const suffix = "a6f51d94-0d70-4e2a-b564-0a83cad91d24";
const signal = new AbortController().signal;
// Independent installations in reverse provider order retain one exact lock.
const fresh = () => installSiteProviders([venueSitePack, districtSitePack]);
const cold = () => installSiteProviders([districtSitePack, venueSitePack]);

async function compose() {
  const seed = parseWorldSeed(1847);
  const kit = await fresh();
  const editor = siteAuthoring(() => Promise.resolve(kit));
  const base = await editor.author(seed, suffix, asFields(form));
  const { metadata, authority } = await editor.admission(base);
  const panel = await openRequirementEditor(base.command, metadata, authority);
  const merged = await panel.apply({
    op: "site:servedBy",
    id: "workplace",
    args: ['{"ref":"reading"}', '{"ref":"counter"}'],
    priority: { strength: "hard" },
  });
  const reviewed = await editor.review(base, merged.command);
  const link = await editor.editFields?.link?.(reviewed);
  if (!link) throw Error("Lost linked form");
  expect((await link.author(seed, suffix, link.fields)).hash).toBe(reviewed.hash);
  const changed = await link.author(
    seed,
    suffix,
    asFields({ ...form, samples: [...form.samples, { at: [8, 15], layer: "exclude", value: 1 }] }),
  );
  expect(changed.command).toContain("workplace");
  const head = await editor.genesis(changed);
  expect(changed.hash).not.toBe(reviewed.hash);
  expect(link.descriptors).toHaveLength(1);
  expect(changed.command).toContain(link.descriptors[0]?.text);
  expect(await editor.editFields?.recover(reviewed)).toBeUndefined();
  return { head, changed, kit, link, seed };
}

it("retains the manual service through a spatial edit, publication, independent replay and a native excursion", async () => {
  const { kit, changed, head } = await compose();
  await expect(siteForLock(head.catalog)).rejects.toThrow(/Unlinked/);
  const writer = new WorldJournal(head);
  const telemetry = new Telemetry("test.workroom", false),
    span = telemetry.start("test.workroom.compile");
  const worker = transport(telemetry, await cold());
  let first = "";
  try {
    const host = await installedWorldGeneration({}, [
      siteLayoutCapability(kit, (r, s, o) =>
        planSite(worker.pool, r, telemetry, telemetry.inject(span), s, o, head.catalog),
      ),
    ]);
    const result = await host.handle(writer, changed.command, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(result.outcome.hash).toBe(changed.hash);
    const { request, plan } = await restoreSite(writer, undefined, kit);
    expect(writer.head().revision).toBe(1);
    expect(plan.placed).toHaveLength(4);
    expect(plan.placed.filter((p) => p.bay?.owner === "reading")).toHaveLength(2);
    expect(plan.tiles[15 * 16 + 8]?.excluded).toBe(true);
    first = fingerprint(
      await materializeSite(
        worker.pool,
        request,
        plan,
        telemetry,
        telemetry.inject(span),
        signal,
        "near",
        head.catalog,
      ),
    );
    expect(worker.detached()).toBe(true);
    expect(worker.packets).toHaveLength(2);
    expect(worker.packets[0]).toBe(0);
    expect(worker.packets.at(-1)).toBeGreaterThan(0);
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, "ok");
  }
  const archive = structuredClone(writer.captureRootCheckpoint());
  const reopened = WorldJournal.recover(head, archive).fork(parseDurableId("test:continued", ""));
  const reader = await cold();
  expect(reader).not.toBe(kit);
  const reopenedForm = siteAuthoring(() => Promise.resolve(reader));
  const restored = await reopenedForm.editFields?.link?.(
    await reopenedForm.review(changed, changed.command),
  );
  if (!restored) throw Error("Missing work obligation in reopened form");
  expect((await restored.author(changed.seed, suffix, restored.fields)).hash).toBe(changed.hash);
  const { request, plan } = await restoreSite(reopened, undefined, reader);
  const again = new Telemetry("test.workroom2", false),
    renew = again.start("test.workroom.open"),
    stream = transport(again, await fresh());
  try {
    const origin = plan.placed.find((p) => p.id === "arrival"),
      host = plan.placed.find((p) => p.pavedEntry);
    if (!host || !origin) throw Error("Missing workroom");
    for (const detail of ["near", "far"] as const) {
      const geometry = await materializeSite(
        stream.pool,
        request,
        plan,
        again,
        again.inject(renew),
        signal,
        detail,
        head.catalog,
      );
      expect(examine(geometry, plan, host).gap).toBeLessThan(0.00001);
      if (detail === "far") continue;
      expect(fingerprint(geometry)).toBe(first);
      const surfaces = await readSiteSurfaces(geometry, plan, signal);
      if (!surfaces) throw Error("Missing native surfaces");
      const start = front(origin),
        road = route(plan, start, front(host));
      const ticks = await excursion(
        plan,
        surfaces,
        signal,
        start,
        0.08,
        ({ move, point, pose }) => {
          const way = [start, ...road, host.at].map(point);
          way.slice(1).forEach(move);
          expect(pose().support).toBe("site:reading");
          way.reverse().slice(1).forEach(move);
        },
      );
      expect(ticks).toBeGreaterThan((2 * road.length * plan.cellSize) / siteWalker.stepMetres);
    }
    expect(stream.detached()).toBe(true);
    expect(stream.sent).toHaveLength(2);
    expect(stream.packets).toHaveLength(2);
    expect(stream.packets.every((bytes) => bytes > 0)).toBe(true);
    // Same authenticated request, but a nested member beside the foundation
    // instead of on the admitted support. The packet hash alone cannot prove fit.
    const low = {
      ...plan,
      placed: plan.placed.map((p) => (p.id === "counter" ? { ...p, y: 0 } : p)),
    };
    expect(verifySite(request, low, reader.stock)).toBe(false);
    await expect(
      materializeSite(
        stream.pool,
        request,
        low,
        again,
        again.inject(renew),
        signal,
        "near",
        head.catalog,
      ),
    ).rejects.toThrow("Compute job failed");
    expect(stream.sent).toHaveLength(3);
    expect(stream.packets).toHaveLength(2);
    // A malformed role cannot reach the solver, even with a fresh job hash.
    for (const change of [{ pavedEntry: "true" }, { bay: { owner: "reading" } }]) {
      const malformed = {
        ...request,
        items: request.items.map((p) => (p.id === "reading" ? { ...p, ...change } : p)),
      };
      expect(() => payload({ op: "plan", request: malformed })).toThrow(
        "Invalid site request packet",
      );
    }
  } finally {
    stream.pool.dispose();
    again.finish(renew, "ok");
  }
}, 35000);

// A separate control removes every legal road across the map before proposal.
// Failure here cannot be explained by a malformed mesh or a stale checksum.
it("does not publish an isolated interior on the far side of a hard road cut", async () => {
  const { kit, link, seed, head } = await compose();
  const blocked = await link.author(
    seed,
    suffix,
    asFields({
      ...form,
      samples: Array.from({ length: 16 }, (_, z) => ({ at: [8, z], layer: "road", value: 0 })),
    }),
  );
  const writer = new WorldJournal(head);
  const t = new Telemetry("test.workroom", false),
    span = t.start("test.workroom.blocked"),
    client = transport(t, await cold());
  try {
    const host = await installedWorldGeneration({}, [
      siteLayoutCapability(kit, (r, s, o) =>
        planSite(client.pool, r, t, t.inject(span), s, o, head.catalog),
      ),
    ]);
    const result = await host.handle(writer, blocked.command, signal);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(client.sent.length).toBeGreaterThan(0);
    expect(client.detached()).toBe(true);
    expect(writer.head().revision).toBe(0);
    expect(writer.batches(undefined, 3)).toEqual([]);
  } finally {
    client.pool.dispose();
    t.finish(span, "ok");
  }
}, 35000);
