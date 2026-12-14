import { arc, block, mapProfile, medallion, turned } from "../../../shared/profiles";
import { PodStock } from "../stock";
import type { EscapePodInteriorControls } from "../settings";

/** Walking chord inset exactly ten centimetres from the theoretical bottom;
 * avoid projecting its corners beyond even the coarsest circular silhouette. */
export function threshold(diameter: number) {
  const radius = diameter / 2;
  return { floor: 0.1 - radius, width: 2 * Math.sqrt(0.2 * radius - 0.01) * 0.9 };
}

/** The cabin is also usable without its door. z=0 is its open mating plane;
 * the combined operation offsets that same cut list back by the cassette depth. */
export function cabin(d: PodStock, p: EscapePodInteriorControls, z = 0) {
  const r = p.diameter / 2,
    bore = r + 0.032,
    outer = bore + p.wallThickness,
    rear = z - p.depth;
  const { floor, width } = threshold(p.diameter);
  d.tube("cabin.shell", "wall", "shell", bore, outer, rear, z);
  // A solid rear bulkhead is deliberate. A path may reach the cabin, but
  // must not continue through the back as if the pod were a second corridor.
  // Use exactly the same eighty meridians as the pressure wall; a normal
  // decorative medallion decimates to six sides and leaves leaks at far LOD.
  const cap = turned(
    [
      [rear - 0.062, outer, outer],
      [rear, outer, outer],
    ],
    80,
  );
  d.add(
    "cabin.rear",
    "bulkhead",
    "trim",
    mapProfile(cap, ([x, depth, y]) => [x, y, depth]),
    {
      solid: true,
    },
  );
  d.add("cabin.recess", "pad", "shadow", medallion(0, 0, r * 0.66, r * 0.66, rear, rear + 0.012), {
    last: 1,
  });
  d.add(
    "cabin.panel",
    "pad",
    "shell",
    medallion(0, 0, r * 0.61, r * 0.61, rear + 0.012, rear + 0.025),
    { last: 1 },
  );
  d.add(
    "cabin.walk",
    "deck",
    "trim",
    block(0, floor - 0.045, z - p.depth / 2, width, 0.09, p.depth),
    { solid: true },
  );
  for (let k = 0; k < p.treadCount; k++) {
    const t = (k + 0.5) / p.treadCount;
    d.add(
      "cabin.tread" + String(k),
      "seam",
      "shadow",
      block(0, floor + 0.001, z - t * p.depth, width * 0.89, 0.002, 0.014),
      { last: 0 },
    );
  }
  for (let k = 0; k < p.ribCount; k++) {
    const at = z - ((k + 0.5) * p.depth) / p.ribCount;
    d.add(
      "cabin.frame" + String(k),
      "rib",
      "edge",
      arc(
        "front",
        [0, 0],
        [bore, bore],
        [0, 2 * Math.PI],
        (r + 0.01) / bore,
        at - p.ribWidth / 2,
        at + p.ribWidth / 2,
        64,
      ),
      { last: 1 },
    );
  }
  for (let i = 0; i < p.lightPairs; i++) {
    // Small independent lenses follow the tube. They emit under the existing
    // gallery material adapter, without allocating real-time point lights.
    const a = Math.PI / 2 - p.lightSpread,
      b = Math.PI / 2 + p.lightSpread;
    const at = z - (p.depth * (i + 0.5)) / p.lightPairs,
      half = (0.28 * p.depth) / p.lightPairs;
    for (const [name, angle] of [
      ["left", b],
      ["right", a],
    ] as const) {
      d.add(
        "cabin." + name + String(i),
        "lamp",
        "lamp",
        arc(
          "front",
          [0, 0],
          [bore, bore],
          [angle - 0.038, angle + 0.038],
          (r + 0.004) / bore,
          at - half,
          at + half,
          4,
        ),
      );
    }
  }
}

/** Independent cabin socket faces +Z and aligns to the door's rear −Z face. */
export function interior(p: EscapePodInteriorControls) {
  const d = new PodStock("escape-pod-interior");
  cabin(d, p);
  return d;
}
