import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  type Instance,
  type Page,
  type PageResult,
  type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { displace } from "../../../apps/client/generation/horizon";
import { intersects } from "../../../apps/client/generation/window";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { examples } from "../../../apps/client/generation/examples";
import { cove } from "./shore-survey";

const front = examples.find((e) => e.name === "Beachfront promenade");
if (!front) throw Error("No Beachfront promenade example");
const home = ({ x, z }: Page) => ({ x: 2 * Math.floor(x / 2) || 0, z: 2 * Math.floor(z / 2) || 0 });
const key = ({ x, z }: Page) => String(x) + ":" + String(z);
function canopy(i: Instance) {
  return i.classId === "beach" && Number(i.params?.shades) > 0;
}
function shoreRun(part: string) {
  return part.startsWith('["shore",') && !part.startsWith('["shore","grove",');
}
function cell(result: PageResult, page: Page) {
  return result.instances.find((i) => key(owner(i.at)) === key(page));
}
function charge(result: PageResult) {
  const stamp = { page: result.page, lod: 2, horizon: true, epoch: 1, revision: 1 } as const;
  return packetBytes(readPacket({ stamp, elapsedMs: 0, result }, stamp));
}

/** The prospect silhouettes are the trailing allocation in the same draw.
 * Strip them only in this measurement; production removes claimed ranges
 * with displace(), retaining the packet for the opposite owner order. */
function withoutShades(mesh: ProjectedMesh): ProjectedMesh {
  const gone = mesh.surfaces?.find((s) => shoreRun(s.part));
  if (!gone) return mesh;
  const cutoff = Math.min(...mesh.indices.subarray(gone.firstIndex));
  const retained = mesh.surfaces?.filter((s) => !shoreRun(s.part)) ?? [];
  expect(retained.every((s) => s.firstIndex + s.indexCount <= gone.firstIndex)).toBe(true);
  return {
    ...mesh,
    surfaces: retained,
    indices: mesh.indices.slice(0, gone.firstIndex),
    positions: mesh.positions.slice(0, 3 * cutoff),
    ...(mesh.normals && { normals: mesh.normals.slice(0, 3 * cutoff) }),
    ...(mesh.colors && { colors: mesh.colors.slice(0, 4 * cutoff) }),
    ...(mesh.courseWidth && { courseWidth: mesh.courseWidth.slice(0, cutoff) }),
    ...(mesh.courseProfile && { courseProfile: mesh.courseProfile.slice(0, 3 * cutoff) }),
    ...(mesh.surfaceMap && {
      surfaceMap: { ...mesh.surfaceMap, uv: mesh.surfaceMap.uv.slice(0, 2 * cutoff) },
    }),
  };
}

for (const [map, pages] of [
  [
    front.map,
    [
      { x: 1, z: 0 },
      { x: 1, z: 1 },
    ],
  ],
  [
    cove,
    [
      { x: -1, z: 0 },
      { x: 0, z: 0 },
    ],
  ],
] as const)
  it(
    "keeps surveyed shade groups through a signed native/horizon handoff, seed " + String(map.seed),
    async () => {
      const engine = openVectorGeneration(map),
        far = new Map<string, PageResult>();
      const sig = new Map<string, string>();
      for (const page of pages) {
        const sector = home(page);
        let h = far.get(key(sector));
        if (!h) {
          h = await engine.page({ page: sector, lod: 2, horizon: true });
          far.set(key(sector), h);
        }
        const native = await engine.page({ page, lod: 2 });
        const exact = new Map(native.instances.filter(canopy).map((i) => [i.id, i]));
        expect([...h.issues, ...native.issues]).toEqual([]);
        const row = cell(h, page);
        const meshes = row?.meshes.filter((m) => m.part === "horizon") ?? [];
        expect(meshes).toHaveLength(1);
        const draw = meshes[0];
        if (!draw || !row || !draw.surfaces) throw Error("Missing shared skyline");
        const ranges = draw.surfaces.filter((s) => shoreRun(s.part));
        expect(ranges.length).toBeGreaterThan(0);
        const counts = [...exact.values()].map((i) => Number(i.params?.shades));
        if (counts.reduce((a, b) => a + b, 0) <= 24) expect(ranges).toHaveLength(exact.size);
        expect(new Set(ranges.map((r) => r.part)).size).toBe(ranges.length);
        let crowns = 0;
        for (const r of ranges) {
          const item = exact.get(r.part);
          if (!item) throw Error("Invented far-only shade: " + r.part);
          const panes = Number(item.params?.shades);
          crowns += panes;
          expect(r.indexCount).toBe(36 * panes);
          const pos = draw.positions;
          const v = [
            ...new Set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount)),
          ].sort((a, b) => a - b);
          expect(v).toHaveLength(panes * 13);
          // The rim isn't a new random pivot. One or two exact pole axes
          // sit at the same native grade and spacing across observer origins.
          for (let k = 0; k < panes; k++) {
            const apex = v[13 * k + 6];
            if (apex === undefined) throw Error("No centre for the canvas crown");
            const dx =
              (k - (panes - 1) / 2) * (2 * Number(item.params?.radius) + Number(item.params?.gap));
            expect(row.at.x + Number(pos[3 * apex])).toBeCloseTo(
              item.at.x + Math.cos(item.yaw) * dx,
              4,
            );
            expect(row.at.z + Number(pos[3 * apex + 2])).toBeCloseTo(
              item.at.z - Math.sin(item.yaw) * dx,
              4,
            );
            expect(Number(pos[3 * apex + 1])).toBeCloseTo(
              item.at.y + Number(item.params?.clearance) + Number(item.params?.pitch),
              4,
            );
          }
          // Approaching: native overhang displaces the whole group. Retreating:
          // the original immutable survey run is still there, unchanged.
          const claim = displace(draw, new Set([r.part]));
          expect(claim?.surfaces?.some((s) => s.part === r.part)).toBe(false);
          expect(displace(draw, new Set())?.surfaces?.some((s) => s.part === r.part)).toBe(true);
        }
        expect(crowns).toBeLessThanOrEqual(24);
        if (map.seed === 927 && page.x === -1) {
          // The authored curving strand has a real overhang from the west
          // owner into the east frame. It must suppress its distant range
          // even when the owning tile itself isn't getting native scenery.
          const west = ranges
            .map((r) => exact.get(r.part))
            .find((i) => i !== undefined && i.at.x < 0 && i.at.x > -1.15);
          if (!west) throw Error("Expected a straddling shade");
          const crop = {
            min: { x: 0, z: west.at.z - 1.8 },
            max: { x: 1.25, z: west.at.z + 1.8 },
          };
          const ghost = await engine.page({ page, lod: 2, crop });
          expect(ghost.issues).toEqual([]);
          const picked = ghost.instances.find((i) => i.id === west.id);
          if (!picked) throw Error("The offscreen owner lost its canopy");
          expect(intersects(picked, crop)).toBe(true);
          const trimmed = displace(draw, new Set([picked.id]));
          expect(trimmed?.surfaces?.some((r) => r.part === west.id)).toBe(false);
        }
        const stripped = {
          ...h,
          instances: h.instances.map((i) =>
            i === row
              ? { ...i, meshes: i.meshes.map((m) => (m === draw ? withoutShades(m) : m)) }
              : i,
          ),
        };
        const added = charge(h) - charge(stripped);
        expect(charge(h)).toBeLessThan(1.5 * 1024 * 1024);
        expect(added).toBeLessThan(24 * 1024);
        const record = JSON.stringify(ranges.map((r) => [r.part, r.indexCount]));
        sig.set(key(page), record);
        if (process.env.SCENURGY_URBAN_QA === "1")
          console.log(
            "SHORE_TRANSITION",
            JSON.stringify({
              seed: map.seed,
              page,
              native: exact.size,
              projected: ranges.length,
              crowns,
              added,
              sectorBytes: charge(h),
            }),
          );
      }
      const reverse = openVectorGeneration(map);
      for (const page of [...pages].reverse()) {
        const next = await reverse.page({ page: home(page), lod: 2, horizon: true });
        const record = cell(next, page)
          ?.meshes.find((m) => m.part === "horizon")
          ?.surfaces?.filter((s) => shoreRun(s.part))
          .map((s) => [s.part, s.indexCount]);
        expect(JSON.stringify(record)).toEqual(sig.get(key(page)));
      }
    },
    60000,
  );

it("has no shade claim in an explicitly quiet cove", async () => {
  const quiet = { ...cove, context: { ...cove.context, urbanDetail: 0 } };
  const r = await openVectorGeneration(quiet).page({ page: { x: 0, z: 0 }, lod: 2, horizon: true });
  expect(r.issues).toEqual([]);
  expect(
    r.instances.flatMap((i) => i.meshes).some((m) => m.surfaces?.some((s) => shoreRun(s.part))),
  ).toBe(false);
});
