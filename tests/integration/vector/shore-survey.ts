import type { Area, VectorMap } from "@scenurgy/generation-pack";
const pts = (v: [number, number][]) => v.map(([x, z]) => ({ x, z }));
const coastline: [number, number][] = [
  [-660, -510],
  [-331, -676],
  [392, -704],
  [720, -480],
  [726, 552],
  [327, 709],
  [-260, 658],
  [-620, 519],
  [-623, 337],
  [-434, 287],
  [-388, 211],
  [-294, 177],
  [-212, 194],
  [-105, 172],
  [-39, 94],
  [80, 33],
  [158, -48],
  [144, -133],
  [84, -210],
  [5, -239],
  [-94, -218],
  [-242, -134],
  [-336, -145],
  [-429, -226],
  [-549, -237],
  [-697, -290],
];
const sea: Area = {
  id: "Current",
  kind: "area",
  role: "sea",
  points: pts([
    [-1800, -1700],
    [1600, -1700],
    [1600, 1700],
    [-1800, 1700],
  ]),
};
const town: Area = { id: "Central", kind: "area", role: "city", points: pts(coastline) };
export const cove: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 927,
  context: { density: 0.78, warmth: 0.85 },
  features: [sea, town],
};
