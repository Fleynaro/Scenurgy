import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { openVectorGeneration, LIMITS } from "@scenurgy/generation-pack";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";

// The same coordinates as the browser run. Add a neighbouring owner so the
// reversed pass exercises a different cache order. The last page is inside
// the explicit Preserve override, not the hillside street under review.
const surveys = [
  ["Hillside homes", -1, 1, -2, 1, false],
  ["Tram boulevard", 0, 0, -1, 0, false],
  ["Beachfront promenade", 1, 1, 1, 0, false],
  ["Snowbound neighbourhood", 0, 0, 1, 0, false],
  ["Freeway and construction corridor", 1, -1, 0, -1, false],
  ["Island causeway", -2, 0, -3, 0, false],
  ["Hillside homes", -3, 4, -2, 4, true],
] as const;

for (const [name, x, z, nextX, nextZ, reserve] of surveys)
  it.runIf(process.env.SCENURGY_URBAN_QA === "1")(
    ["Near packets", name, x, z].join(" "),
    async () => {
      const map = urbanExamples.find((e) => e.name === name)?.map;
      if (!map) throw Error("Missing editor preset: " + name);
      const pages = [
        { x, z },
        { x: nextX, z: nextZ },
      ];
      const sample = async (order: typeof pages) => {
        const run = openVectorGeneration(map);
        const rows = [];
        for (const page of order) {
          const stamp = { page, revision: 1, epoch: 1, lod: 0 as const };
          const result = await run.page({ page, lod: stamp.lod });
          expect(result.issues).toEqual([]);
          const sky = await skyFor(map.seed, 15, stamp.lod);
          const packet = structuredClone(readPacket({ stamp, result, sky, elapsedMs: 0 }, stamp));
          prepareChannels(packet);
          const bytes = packetBytes(packet);
          expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
          const hash = createHash("sha256");
          for (const buffer of buffers(packet)) hash.update(new Uint8Array(buffer));
          const stock = result.instances.map((i) => i.classId);
          const homes = stock.filter((id) =>
            /^(house|apartment|building|commercial|industrial|tavern)$/.test(id),
          );
          if (reserve) expect(homes).toEqual([]);
          const meshes = result.instances.flatMap((i) => i.meshes);
          if (page === pages[0]) {
            if (name === "Hillside homes" && !reserve) expect(stock).toContain("house");
            if (name === "Tram boulevard")
              expect(
                meshes.some((m) =>
                  m.surfaces?.some((s) => s.part.startsWith("tram.") && s.indexCount > 0),
                ),
              ).toBe(true);
            if (name === "Beachfront promenade")
              expect(stock).toEqual(expect.arrayContaining(["beach", "water"]));
            if (name === "Island causeway")
              expect(stock).toEqual(expect.arrayContaining(["bridge", "water"]));
            if (name === "Snowbound neighbourhood") {
              // On (0,0) both strips miss the avenue. The western vertices
              // inherit 0.86; the east lies inside Sheltered-yard at 0.25.
              // Compare real ground pigment, not the raw input sliders.
              const soil = meshes.find((m) => m.part === "terrain");
              if (!soil?.colors) throw Error("Expected colored winter terrain");
              const west: number[] = [],
                sheltered: number[] = [];
              for (let i = 0; i < soil.positions.length; i += 3) {
                const px = Number(soil.positions[i]),
                  pz = Number(soil.positions[i + 2]);
                if (pz < 40 || pz > 92) continue;
                const red = Number(soil.colors[(i / 3) * 4]);
                if (px <= 52) west.push(red);
                if (px >= 100) sheltered.push(red);
              }
              const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
              expect(west.length).toBeGreaterThan(0);
              expect(sheltered.length).toBeGreaterThan(0);
              expect(mean(west) - mean(sheltered)).toBeGreaterThan(0.2);
              if (order === pages)
                console.log(
                  "URBAN_SNOW " + JSON.stringify({ west: mean(west), sheltered: mean(sheltered) }),
                );
            }
          }
          const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
          expect(triangles).toBeGreaterThan(0);
          // Metadata and exact backing bytes, not worker duration or viewport FPS.
          hash.update(
            JSON.stringify(
              result.instances.map(({ id, classId, providerId, at, yaw }) => [
                id,
                classId,
                providerId,
                at,
                yaw,
              ]),
            ),
          );
          rows.push({
            page,
            bytes,
            triangles,
            buildings: homes.length,
            objects: stock.length,
            keys: [...new Set(stock)],
            hash: hash.digest("hex"),
          });
        }
        return rows;
      };
      const direct = await sample(pages);
      console.log("URBAN_PACKET " + JSON.stringify({ name, seed: map.seed, rows: direct }));
      expect((await sample([...pages].reverse())).reverse()).toEqual(direct);
    },
    120000,
  );
