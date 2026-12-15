import { expect, it } from "vitest";
import { projectInterchange, type RoadNetwork } from "@scenurgy/routes-pack/roadway";

const nodes: RoadNetwork["nodes"] = [
  { id: "south", at: [0, 0, -45] },
  { id: "turn", at: [0, 0, 0] },
  { id: "north", at: [19, 0, 46] },
];
const roads: RoadNetwork["edges"] = [
  { id: "in", from: "south", to: "turn" },
  { id: "out", from: "turn", to: "north" },
];
// Query the actual resident triangles. A colour appearing in both draws
// doesn't establish contact; the two sides of each ribbon must coincide.
function boundary(model: ReturnType<typeof projectInterchange>, owner: string, role: string) {
  const coordinates = new Set<string>();
  for (const mesh of model.meshes)
    for (const part of mesh.surfaces ?? []) {
      if (!part.part.startsWith("network." + owner + ".") || !part.part.includes("." + role))
        continue;
      for (let i = part.firstIndex; i < part.firstIndex + part.indexCount; i++) {
        const j = Number(mesh.indices[i]) * 3;
        const x = Number(mesh.positions[j]),
          y = Number(mesh.positions[j + 1]),
          z = Number(mesh.positions[j + 2]);
        expect(y).toBeCloseTo(0.009, 5);
        expect(mesh.normals?.[j + 1]).toBeGreaterThan(0.999);
        coordinates.add([x, z].map((v) => Math.round(v * 10000)).join(":"));
      }
    }
  return coordinates;
}
it("joins both real paint edges of a bend regardless of direction and detail", () => {
  for (const lod of [0, 2] as const)
    for (const reverse of [true, false])
      for (const doubleLine of [0, 1]) {
        const edges = roads.map((e, i) => (!i && reverse ? { ...e, from: e.to, to: e.from } : e));
        const model = projectInterchange({ nodes, edges }, { doubleLine }, lod);
        const contacts = projectInterchange({ nodes, edges }, { stripe: 0 }, lod);
        expect(model.contact).toEqual(contacts.contact);
        for (const [role, n] of [
          ["median", doubleLine ? 4 : 2],
          ["edge", 4],
        ] as const) {
          const hub = boundary(model, "hub.turn", role);
          for (const prefix of ["link.in", "link.out"]) {
            const stock = boundary(model, prefix, role);
            expect([...stock].filter((v) => hub.has(v))).toHaveLength(n);
          }
        }
      }
});
it("does not invent opposing traffic through a zebra, lane change, one-way lane or junction", () => {
  const [a, b] = roads;
  if (!a || !b) throw Error("Missing bend segments");
  const empty = (g: RoadNetwork) => {
    expect(boundary(projectInterchange(g), "hub.turn", "median").size).toBe(0);
  };
  for (const second of [
    { ...b, section: { crossing: 1 } },
    { ...b, section: { stripe: 0 } },
    { ...b, section: { lanes: 3 } },
    { ...b, oneWay: true },
  ]) {
    empty({ nodes, edges: [a, second] });
  }
  empty({
    nodes: [...nodes, { id: "west", at: [-44, 0, 0] }],
    edges: [a, b, { id: "side", from: "turn", to: "west" }],
  });
});
