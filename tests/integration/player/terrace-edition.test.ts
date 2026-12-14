import { createHash } from "node:crypto";
import { parseDurableId } from "@scenurgy/contracts";
import {
  installedCirculation,
  installedTerraceCirculation,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { terraceProjection } from "../../../apps/client/player/capabilities/terrace-projection";
import { reduceSheet } from "../../../apps/client/rendering/static-surfaces/compact";
import { measureStaticSurfaces } from "../../../apps/client/rendering/static-surfaces/projection";

const suffix = "7e93de58-7468-4fa9-8585-9411036a7fec";
const signal = new AbortController().signal;
function form() {
  const capability = playerCapabilities.find((c) => c.id === "terraces");
  if (!capability) throw Error("Terrace installation missing");
  return { capability, fields: new Map(capability.parameters.map((p) => [p.id, p.initial])) };
}

/** Rebuild all owners and hash the actual camera batches including the
 * material split, plus each separate indexed native contact stream. */
async function measure(journal: WorldJournal) {
  const district = await restoreCirculation(journal, signal, await installedTerraceCirculation());
  if (!district) throw Error("No restored terrace construction");
  const projected = terraceProjection(journal, district);
  const study = terraceProjection(journal, district, { finishStudy: true });
  // Swapping only reviewed shaders must not re-batch geometry, transform a
  // frame or communicate an invented SDK appearance to the inspector.
  const modes = study.scene.surfaces.map(({ study: profile, appearance, id }, i) => {
    const plain = projected.scene.surfaces[i];
    expect(appearance).toBeUndefined();
    expect(plain?.study).toBeUndefined();
    if (id.includes("/")) expect(profile).toBe(id.split("/").at(-1));
    else expect(profile).toBeUndefined();
    return profile;
  });
  expect(study.scene.surfaces).toEqual(
    projected.scene.surfaces.map((surface, i) => ({
      ...surface,
      ...(modes[i] && { study: modes[i] }),
    })),
  );
  expect(study.evidence).toEqual(projected.evidence);
  expect(study.views).toEqual(projected.views);
  const geometry = projected.scene.surfaces.map(({ id, geometry: g }) => [
    id,
    createHash("sha256").update(g.indices).update(g.positions).update(g.normals).digest("hex"),
  ]);
  const contacts = district.parts.map(({ offer, physical }) => {
    const c = physical.mesh?.collision;
    if (!c) throw Error("Missing recovered contacts");
    return [offer.owner, createHash("sha256").update(c.indices).update(c.positions).digest("hex")];
  });
  const compressed = district.parts.flatMap(({ physical, offer }) => {
    if (!physical.run?.cut || !physical.mesh) return [];
    const source = physical.mesh.geometry;
    const coarse = reduceSheet(physical.run.cut.field, source);
    if (!coarse) throw Error("No presentation tier for the recovered rock");
    expect(coarse.indices.length).toBeLessThan(source.indices.length * 0.75);
    return [
      [
        offer.owner,
        coarse.indices.length / 3,
        createHash("sha256")
          .update(coarse.indices)
          .update(coarse.positions)
          .update(coarse.normals)
          .digest("hex"),
      ],
    ];
  });
  expect(compressed).toHaveLength(1);
  const rendered = measureStaticSurfaces(projected.scene);
  return {
    contacts,
    compressed,
    modes,
    geometry,
    rendered,
    evidence: projected.evidence,
    views: projected.views,
    transfers: district.transfers,
  };
}

it.each([
  { seed: "41017", entry: "Upper floor", length: "5.5", width: "2", offset: 1750 },
  { seed: "70032", entry: "Upper floor (−4.50 m)", length: "8", width: "3", offset: -4500 },
  { seed: "914", entry: "Street level", length: "3.5", width: "1.5", offset: 0 },
])(
  "retains the player form, views and bound geometry for $entry across a new continuation",
  async ({ seed, entry, length, width, offset }) => {
    const { capability, fields } = form();
    fields.set("terrace-access", entry).set("terrace-length", length).set("terrace-width", width);
    const request = await capability.author(seed, suffix, fields);
    expect(request.ir?.entities).toHaveLength(2);
    const head = await capability.genesis(request);
    const registry = await installedWorldGeneration();
    const writer = new WorldJournal(head);
    expect(await registry.handle(writer, request.command, signal)).toMatchObject({
      kind: "Committed",
      outcome: { hash: request.hash },
    });
    const warm = await measure(writer);
    expect(warm.contacts).toHaveLength(offset ? 4 : 2);
    expect(warm.geometry.some(([id]) => id === "construction:passage/rock")).toBe(true);
    expect(warm.views.map((v) => v.label)).toEqual([
      "Overview",
      ...(offset ? ["Entrance", "Stairs", "Upper landing"] : []),
      "Rock entrance",
      "Inside passage",
    ]);
    const t = warm.transfers?.[0];
    if (offset && t) expect(t.departureMm[2] - t.thresholdMm[2]).toBe(offset);
    else expect(offset).toBe(0);
    expect(warm.evidence.entities.find((e) => e.role === "passage")?.detail).toMatchObject({
      covered: true,
      lengthM: Number(length),
      widthM: Number(width),
    });
    const recipient = await resolvePlayerCatalog(head.catalog, request);
    expect(recipient.capability).toBe(capability);
    const root = WorldJournal.recover(
      recipient.genesis,
      structuredClone(writer.captureRootCheckpoint()),
    );
    const continuation = root.fork(parseDurableId("player:resumed", ""));
    expect(await measure(continuation)).toEqual(warm);
    expect(continuation.head().timeline).not.toBe(head.timeline);
    expect(continuation.head().revision).toBe(1);
  },
);

it("never treats a field value, a stock lock or edited foreign address as activation authority", async () => {
  const { capability, fields } = form();
  expect(playerCapabilities[0]?.id).toBe("terrain");
  const request = await capability.author("51001", suffix, fields);
  const { catalog } = await capability.genesis(request);
  const stock = (await installedCirculation()).metadata.lock;
  await expect(
    capability.review(request, request.command.replace(catalog, stock)),
  ).rejects.toMatchObject({ path: "/catalog" });
  await expect(
    capability.review(request, request.command.replace(request.identity.world, "other:world")),
  ).rejects.toMatchObject({ path: "/world" });
  await expect(
    capability.author("51001", suffix, fields.set("terrace-length", "4.5000000000000001")),
  ).rejects.toThrow(/requirement/u);
  await expect(resolvePlayerCatalog(stock, request)).rejects.toThrow(/unavailable/u);
});
