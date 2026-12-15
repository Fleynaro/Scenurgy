import { expect, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import type { Page, PageResult } from "@scenurgy/generation-pack";
import { packetBytes } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

type Survey = { name: string; pages: readonly Page[] };
const routes: readonly Survey[] = [
  {
    name: "Mixed-use metro",
    pages: [
      { x: -2, z: 0 },
      { x: 0, z: 0 },
      { x: 2, z: 0 },
    ],
  },
  {
    name: "Beachfront promenade",
    pages: [
      { x: 0, z: 0 },
      { x: 0, z: 2 },
      { x: 2, z: 2 },
    ],
  },
  {
    name: "Hillside homes",
    pages: [
      { x: -2, z: 0 },
      { x: 0, z: 0 },
      { x: 2, z: 0 },
    ],
  },
];

// Opt-in: timings in a shared CI job are deliberately not a pass/fail gate.
// Separate fresh sessions prevent a Near view from warming the horizon trial.
it.runIf(process.env.SCENURGY_URBAN_COST === "1")(
  "measures matched city routes at full detail",
  async () => {
    const rows = [];
    for (const route of routes) {
      const source = urbanExamples.find(({ name }) => name === route.name)?.map;
      if (!source) throw Error(`Missing benchmark preset: ${route.name}`);
      const map = {
        ...source,
        context: {
          ...source.context,
          urbanDetail: 1,
          urbanRelief: route.name === "Hillside homes" ? 1 : 0,
        },
      };
      for (const horizon of [true, false]) {
        const run = openVectorGeneration(map);
        for (const page of route.pages) {
          const started = performance.now();
          const result: PageResult = horizon
            ? await run.page({ page, lod: 2, horizon: true })
            : await run.page({ page, lod: 0 });
          const pageMs = performance.now() - started;
          const meshes = result.instances.flatMap((i) => i.meshes);
          let bytes: number | undefined;
          let rejection: string | undefined;
          try {
            bytes = packetBytes({
              stamp: {
                epoch: 1,
                revision: 1,
                page,
                lod: horizon ? 2 : 0,
                ...(horizon && { horizon: true }),
              },
              result,
              elapsedMs: pageMs,
            });
          } catch (error) {
            if (!(error instanceof RangeError) || !error.message.includes("page byte budget"))
              throw error;
            rejection = error.message;
          }
          rows.push({
            scene: route.name,
            mode: horizon ? "horizon" : "near",
            page: `${page.x},${page.z}`,
            pageMs: Math.round(pageMs),
            bytes,
            rejection,
            triangles: meshes.reduce((n, mesh) => n + mesh.indices.length / 3, 0),
            issues: result.issues.map((issue) => issue.code),
          });
        }
      }
    }
    console.log("URBAN_COST " + JSON.stringify(rows));
    expect(rows).toHaveLength(18);
    expect(rows.filter((row) => row.rejection || row.issues.includes("budget"))).toEqual([]);
  },
  180_000,
);
