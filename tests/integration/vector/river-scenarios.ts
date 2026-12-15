import type { VectorMap, Area, Line, Feature } from "@scenurgy/generation-pack";
const points = (source: [number, number][]) => source.map(([x, z]) => ({ x, z }));
const town: Area = {
  id: "bank",
  kind: "area",
  role: "city",
  points: points([
    [-742, -653],
    [-171, -726],
    [679, -661],
    [774, 132],
    [519, 714],
    [-614, 758],
  ]),
};
const river: Line = {
  id: "bend",
  kind: "line",
  role: "river",
  width: 52,
  points: points([
    [-390, -900],
    [-234, -486],
    [-104, -287],
    [125, 331],
    [290, 610],
    [458, 926],
  ]),
};
const narrow: Line = { ...river, width: 18 };
const harbour: Area = {
  kind: "area",
  id: "harbour",
  role: "lake",
  points: points([
    [-237, -475],
    [-188, -493],
    [239, 478],
    [187, 495],
  ]),
};
const barrier: Area = {
  kind: "area",
  role: "district",
  context: { density: 0 },
  id: "reserve",
  points: points([
    [-504, -813],
    [-212, -830],
    [486, 810],
    [214, 809],
  ]),
};
const drive: Line = {
  kind: "line",
  role: "road",
  id: "boulevard",
  width: 12,
  points: points([
    [-553, -221],
    [-281, -235],
    [195, -320],
    [612, -343],
  ]),
};
const track: Line = {
  kind: "line",
  role: "tram",
  id: "lightRail",
  width: 14,
  points: points([
    [-579, 270],
    [-173, 215],
    [407, 103],
    [673, 3],
  ]),
};
// Each drawing cuts the same angled district. The width and the
// individual corridor types vary, never the seed in an A/B pair.
export function riverCases(seed = 1441) {
  const preset = (...features: Feature[]): VectorMap => ({
    version: 1,
    mode: "exterior",
    seed,
    context: { density: 0.55, urbanRelief: 0.72 },
    features: [town, ...features],
  });
  return {
    river: preset(river),
    narrow: preset(narrow),
    broad: preset({ ...river, width: 128 }),
    unsupported: preset({ ...river, width: 160 }),
    reserve: preset(river, barrier),
    lake: preset(harbour),
    deck: preset(river, drive, track),
  };
}
