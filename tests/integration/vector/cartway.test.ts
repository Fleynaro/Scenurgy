import { openVectorGeneration, type Provider } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { projectStreet, routeProviders } from "@scenurgy/generation-pack/urban";

const historical = { era: "medieval", tradition: "timber-merchant" } as const;
const path = (width: number) => ({
  nodes: [
    { x: 0, y: 0, z: -11 },
    { x: 0, y: 0, z: 11 },
  ],
  links: [{ from: 0, to: 1, width }],
});

// Probe the upward surface of the native contact triangles, not a
// vertex colour or the tessellation of thin painted course marks.
function top(contact: Float32Array, x: number, z: number) {
  let result = -Infinity;
  for (let i = 0; i < contact.length; i += 9) {
    const ax = Number(contact[i]),
      ay = Number(contact[i + 1]),
      az = Number(contact[i + 2]);
    const bx = Number(contact[i + 3]) - ax,
      bz = Number(contact[i + 5]) - az;
    const cx = Number(contact[i + 6]) - ax,
      cz = Number(contact[i + 8]) - az;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-7) continue;
    const u = ((x - ax) * cz - (z - az) * cx) / det;
    const v = (bx * (z - az) - bz * (x - ax)) / det;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
      result = Math.max(
        result,
        ay + (Number(contact[i + 4]) - ay) * u + (Number(contact[i + 7]) - ay) * v,
      );
  }
  return result;
}

it("conserves the corridor at both sockets and puts standing space only on wider streets", () => {
  for (const width of [2, 4.8, 5.5, 6.3, 6.4, 8, 16, 30]) {
    for (const lod of [0, 1, 2] as const) {
      const { meshes, ports, contact } = projectStreet(path(width), historical, lod);
      const aisle = ports.find((p) => p.surface === "road")?.width;
      if (!aisle) throw Error("Missing cart strip");
      if (width < 6.4) expect(aisle).toBeCloseTo(width);
      else expect(aisle).toBeGreaterThanOrEqual(4.39);
      if (width === 8) expect(aisle).toBeCloseTo(5.6);
      const oldWalk = width < 4 ? 0 : Math.min(2, (width - 3.2) / 4);
      expect(aisle).toBeGreaterThanOrEqual(width - 2 * oldWalk - 0.50001);
      for (const z of [-11, 0, 11])
        for (const sign of [-1, 1]) {
          for (const x of [0, aisle / 4, aisle / 2 - 0.02])
            expect(top(contact, x * sign, z)).toBeCloseTo(0, 5);
          if (width >= 6.4)
            expect(top(contact, sign * (width / 2 - 0.1), z) + 0.08).toBeCloseTo(0.12, 5);
        }
      expect(ports.filter((p) => p.surface === "road")).toHaveLength(2);
      expect(ports.filter((p) => p.surface === "walk")).toHaveLength(width < 6.4 ? 0 : 4);
      const extremes = [-11, 11].map((end) => {
        let min = Infinity,
          max = -Infinity;
        for (const m of meshes) {
          expect(m.stock).not.toBe("concrete");
          for (let n = 0; n < m.positions.length; n += 3) {
            if (Math.abs(Number(m.positions[n + 2]) - end) > 1e-4) continue;
            min = Math.min(min, Number(m.positions[n]));
            max = Math.max(max, Number(m.positions[n]));
          }
        }
        return max - min;
      });
      for (const span of extremes) expect(span).toBeCloseTo(width, 4);
      const walks = meshes.filter((m) => m.material === "routes:walk");
      expect(walks.length > 0).toBe(width >= 6.4);
      for (const walk of walks) {
        expect(walk.stock).toBe("ashlar");
        let inner = Infinity,
          outer = 0,
          peak = -Infinity;
        for (let j = 0; j < walk.positions.length; j += 3) {
          const radius = Math.abs(Number(walk.positions[j]));
          inner = Math.min(inner, radius);
          outer = Math.max(outer, radius);
          peak = Math.max(peak, Number(walk.positions[j + 1]));
        }
        expect(outer - inner).toBeGreaterThanOrEqual(0.9999);
        expect(peak + 0.08).toBeCloseTo(0.12, 4);
      }
    }
  }
});

it("keeps ordinary stone wards and neighbours on their own profile", () => {
  const route = path(5.5);
  const modern = projectStreet(route, {}, 0);
  expect(projectStreet(route, { tradition: "timber-merchant" }, 0)).toEqual(modern);
  for (const c of [{}, { era: "medieval" }]) {
    expect(projectStreet(route, c, 0).meshes.some((m) => m.material === "routes:walk")).toBe(true);
  }
});
it("keeps real walk strips paired when the west bank is timber and the east modern", async () => {
  const map = {
    version: 1,
    mode: "exterior",
    seed: 1877,
    context: { era: "modern", density: 0 },
    features: [
      {
        kind: "area",
        id: "old",
        role: "context",
        context: historical,
        points: [
          { x: -350, z: -100 },
          { x: 0, z: -100 },
          { x: 0, z: 220 },
          { x: -350, z: 220 },
        ],
      },
      {
        kind: "line",
        id: "long",
        role: "road",
        width: 4.8,
        points: [
          { x: -222, z: 48 },
          { x: 222, z: 48 },
        ],
      },
    ],
  };
  const native = routeProviders.find((p) => p.classes.includes("road"));
  if (!native) throw Error("No road provider");
  const provider = native;
  async function observe(lod: 0 | 2, order: number[]) {
    const seen = new Set<string>();
    const contacts = new Map<string, Float32Array>();
    const witness: Provider = {
      ...provider,
      build(r) {
        if (!r.route) throw Error("Missing road graph");
        contacts.set(r.id, projectStreet(r.route, r.context ?? {}, lod).contact);
        return provider.build(r);
      },
    };
    const run = openVectorGeneration(map, { providers: [witness] });
    const signature: string[] = [];
    for (const x of order) {
      const page = await run.page({ page: { x, z: 0 }, lod });
      expect(page.issues).toEqual([]);
      for (const i of page.instances.filter((i) => i.source === "long" && i.classId === "road")) {
        seen.add(String(i.context?.era));
        const contact = contacts.get(i.id);
        if (!contact) throw Error("Missing native contact");
        // Same physical opening across a page cut and a change of era.
        // Trace both walk strips, both edges of the cartway and its crown.
        const depths = contact.filter((_, k) => k % 3 === 2);
        for (const end of [Math.min(...depths), Math.max(...depths)]) {
          for (const dx of [-2.32, -2.1, -1.93, 0, 1.93, 2.1, 2.32]) {
            const y = top(contact, dx, end) + i.at.y;
            expect(y).toBeCloseTo(Math.abs(dx) > 2 ? 5.23 : 5.08, 4);
            signature.push(i.id + ":" + String(dx) + ":" + String(end) + ":" + String(y));
          }
        }
        const web = i.meshes.find((m) => m.material === "routes:walk");
        if (!web) throw Error("A cut through a heritage ward must keep its walk");
        expect(Math.max(...web.positions.filter((_, k) => k % 3 === 1))).toBeCloseTo(0.15, 4);
        expect(i.meshes.find((m) => m.material === "routes:road")?.stock).toBe(
          i.context?.era === "medieval" ? "stone" : "asphalt",
        );
      }
    }
    expect(seen).toEqual(new Set(["medieval", "modern"]));
    return signature.sort();
  }
  const baseline = await observe(0, [-2, -1, 0, 1]);
  expect(await observe(0, [1, 0, -1, -2])).toEqual(baseline);
  expect(await observe(2, [-2, -1, 0, 1])).toEqual(baseline);
  expect(await observe(2, [1, 0, -1, -2])).toEqual(baseline);
}, 30000);
