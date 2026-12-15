import type { Vec3 } from "@scenurgy/contracts";
import { cross, sub, mul } from "../../shared/sheet-metal";
import type { Yard } from "./drawing";
import { skins } from "./skins";

type Region = keyof typeof skins;
const cache = new Map<Region, DataView>();
/** @param region - Source partition. @param m - Emission writer.
 * @param side - Reflection sign for a paired exterior skin.
 * @param transform - The same shape map used by nearby anchor points.
 * Decode only the regions actually drawn. The reader holds immutable stock;
 * it never transfers the source buffer to the gallery or worker client. */
export function skinPlate(
  region: Region,
  m: Yard,
  side: number,
  transform: (x: number, y: number, z: number) => Vec3,
) {
  const [vertices, count, block] = skins[region];
  let stream = cache.get(region);
  if (!stream) {
    const raw = atob(block);
    if (raw.length !== 6 * (vertices + count)) throw RangeError("A-wing skin stock is incomplete");
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    stream = new DataView(bytes.buffer);
    cache.set(region, stream);
  }
  const data = stream;
  // One signed 16-bit triplet per point, 1/8192 m per tick; 3.45 m fits
  // without rescaling any individual plate. Every face has 3 local indices.
  const points = Array.from({ length: vertices }, (_, i) => {
    const value = (k: number) => data.getInt16(i * 6 + k, true) / 8192;
    return transform(value(0), value(2), value(4));
  });
  const corner = (i: number) => {
    const v = points[data.getUint16(i, true)];
    if (!v) throw RangeError("Invalid A-wing corner");
    return v;
  };
  for (let i = 6 * vertices; i < data.byteLength; i += 6) {
    const a = corner(i),
      b = corner(i + 2),
      c = corner(i + 4);
    // A deformation can change the face tilt. Recover the actual wound
    // normal in drawing metres; reverse winding exactly once on reflection.
    const n = mul(cross(sub(b, a), sub(c, a)), side);
    m.sheet(n, a, b, c);
  }
}
