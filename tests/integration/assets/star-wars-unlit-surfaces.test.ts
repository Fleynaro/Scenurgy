import { createHash } from "node:crypto";
import type { AssetConstruction, GalleryMesh } from "@scenurgy/asset-sdk";
import { buildCommandBridgeScene } from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene";
import { buildMainHangar } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
import { buildEscapeGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { buildGeneralsQuarters } from "@scenurgy/star-wars-pack/levels/invisible-hand/generals-quarters";
import { buildBroadsideGunDeck } from "@scenurgy/star-wars-pack/levels/invisible-hand/broadside-gun-deck";
import { buildNabooHangar } from "@scenurgy/star-wars-pack/levels/naboo-hangar";
import { buildNabooRoyalStarship } from "@scenurgy/star-wars-pack/spacecraft/naboo-royal-starship";
import { it, expect } from "vitest";

type Room = {
  readonly contact: Float32Array;
  readonly construction: AssetConstruction;
} & ({ readonly complete: readonly GalleryMesh[] } | { readonly intact: readonly GalleryMesh[] });

function draws(room: Room) {
  return "complete" in room ? room.complete : room.intact;
}

/** Hash the actual rendering streams. Empty maps are not interchangeable with
 * omitted maps, and matching byte counts don't prove equal pigment. */
function digest(m: GalleryMesh) {
  const hash = createHash("sha256");
  hash.update(
    JSON.stringify([
      m.part,
      m.material,
      m.color,
      m.emission,
      m.roughness,
      m.metallic,
      m.weathering,
      m.clearFinish,
      m.surfaceMap?.width,
      m.surfaceMap?.height,
    ]),
  );
  for (const data of [
    m.positions,
    m.normals,
    m.indices,
    m.colors,
    m.surfaceMap?.uv,
    m.surfaceMap?.rgba,
  ]) {
    hash.update(String(data?.byteLength) + ":");
    if (data) hash.update(data);
  }
  return hash.digest("hex");
}

/** A differently lit room must keep the same structure, attachment poses
 * and all non-emitting batches, including those with no authored texture.
 * The witness must actually change at least one enabled lens. */
function relight(on: Room, off: Room) {
  const a = draws(on),
    b = draws(off);
  expect(b).toHaveLength(a.length);
  expect(Buffer.from(on.contact.buffer).equals(Buffer.from(off.contact.buffer))).toBe(true);
  expect(off.construction.attachments).toEqual(on.construction.attachments);
  const passive: string[] = [],
    dimmed: string[] = [];
  for (const [i, m] of a.entries()) {
    const n = b[i];
    if (!n || n.material !== m.material || m.part !== n.part)
      throw Error("Lamp change shifted an optical batch: " + m.material);
    if (!m.emission) {
      expect(digest(n), m.material).toBe(digest(m));
      passive.push(m.material);
    } else if (!n.emission) dimmed.push(m.material);
  }
  expect(passive.length).toBeGreaterThan(2);
  expect(dimmed.length).toBeGreaterThan(0);
}

/** Lampholders and wiring can change geometry when moved. Compare only
 * independently built receivers, and never pass an empty selection. */
function receiver(room: Room, suffix: string) {
  const found = draws(room).filter((m) => m.material.endsWith(suffix));
  expect(found.length, suffix).toBeGreaterThan(0);
  expect(
    found.every((m) => !m.emission),
    suffix,
  ).toBe(true);
  return found.map(digest);
}

it("keeps the same bridge deck when console lamps rotate or switch off", async () => {
  const room = await buildCommandBridgeScene(1);
  relight(
    room,
    await buildCommandBridgeScene(1, {
      shell: { light: 0xff0088, glow: 0 },
      console: { signal: 0x00aaff, emission: 0 },
    }),
  );
  const moved = await buildCommandBridgeScene(1, { layout: { bankYaw: 0 } });
  expect(moved.layout.banks.map((b) => b.yaw)).not.toEqual(room.layout.banks.map((b) => b.yaw));
  expect(receiver(moved, ".deck")).toEqual(receiver(room, ".deck"));
});

it("does not paint a lamp pool onto escape bay floors or diffuse wall strips", async () => {
  const bay = await buildEscapeGallery(1);
  relight(bay, await buildEscapeGallery(1, { lamp: 0xdd20ff, gain: 0 }));
  const moved = await buildEscapeGallery(1, { lampPeriod: 1, panelSpan: 0.35 });
  expect(receiver(moved, ".floor")).toEqual(receiver(bay, ".floor"));
  expect(bay.complete.every((m) => !m.colors)).toBe(true);
  const corridor = await buildTransferCorridor(1);
  relight(corridor, await buildTransferCorridor(1, { light: 0x33ccff, glow: 0 }));
  expect(receiver(corridor, ".lining")).toEqual(
    receiver(await buildTransferCorridor(1, { fill: 0.71 }), ".lining"),
  );
});

it("keeps deck abrasion independent of ceiling fixture positions, not surface wear", async () => {
  const room = await buildGeneralsQuarters(1);
  relight(room, await buildGeneralsQuarters(1, { lampColor: 0xaa00cc, glow: 0 }));
  const floor = receiver(room, ".plate");
  expect(receiver(await buildGeneralsQuarters(1, { spotCount: 3 }), ".plate")).toEqual(floor);
  expect(receiver(await buildGeneralsQuarters(1, { wear: 0.61 }), ".plate")).not.toEqual(floor);
});

it("keeps one pigment per metal panel, never a painted vertical or directional gradient", async () => {
  const hangar = await buildMainHangar(1);
  relight(hangar, await buildMainHangar(1, { lamp: 0x7733ff, gain: 0 }));
  // The shutter adds braces to the wall batch. Compare the unchanged brass instead.
  expect(receiver(await buildMainHangar(1, { flightClosed: true }), ".brass")).toEqual(
    receiver(hangar, ".brass"),
  );
  const side = await buildBroadsideGunDeck(1);
  relight(side, await buildBroadsideGunDeck(1, { warm: 0xff1188, gain: 0 }));
  for (const room of [hangar, side, await buildTransferCorridor(1)]) {
    let checked = 0;
    for (const m of draws(room)) {
      const colors = m.colors;
      if (!colors) continue;
      for (const s of m.surfaces ?? []) {
        const first = colors[4 * (m.indices[s.firstIndex] ?? NaN)];
        if (first === undefined) throw Error("Invalid tint range");
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          const at = 4 * (m.indices[i] ?? NaN);
          if (
            colors[at] !== first ||
            colors[at + 1] !== first ||
            colors[at + 2] !== first ||
            colors[at + 3] !== 1
          )
            throw Error("Painted highlight on " + s.part);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  }
});

it("does not stamp parked ship shadows, sconce light or studio cards into Naboo materials", async () => {
  const room = await buildNabooHangar(1);
  relight(room, await buildNabooHangar(1, { light: 0xff0044, glow: 0 }));
  const vacant = await buildNabooHangar(1, { royal: false, lights: 0 });
  expect(receiver(vacant, "theed-plate")).toEqual(receiver(room, "theed-plate"));
  expect(receiver(vacant, "theed-stone")).toEqual(receiver(room, "theed-stone"));
  for (const detail of [0, 1, 2] as const) {
    const hull = buildNabooRoyalStarship(detail).meshes.find((m) => m.material.endsWith("-silver"));
    expect(hull).toBeDefined();
    expect(hull?.colors).toBeUndefined();
    expect(hull?.emission ?? 0).toBe(0);
  }
});
