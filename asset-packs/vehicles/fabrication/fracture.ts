import type {
  FractureComponent,
  GalleryMesh,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { priorities, stockByGrade, vehicleStock, type Family, type Grade } from "./fracture-stock";

type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
const defaultSlot = parseLocalId("vehicleSkin", "/vehicles/fracture");
// Each provider has a different load path. Name only the actual primary
// skeleton; seats, glazing, mud flaps, cables and upholstery cannot pin two
// separated sections together. Repeating carriages keep their own addresses.
const frames: Record<Family, readonly [RegExp, RegExp]> = {
  automobiles: [
    /^body$/,
    /^(?:bonnet|boot|cabin|front|rear|tailPanel|nosePanel|(?:left|right)(?:Sill|Quarter|Fender|(?:Front|Rear)(?:Door|Well)))$/,
  ],
  motorcycles: [/^bike\.frame\./, /^bike\.(?:power\.case|fork\.|tail$|tank$|sidecar\.frame)/],
  trucks: [
    /\.chassis\.(?:leftRail|rightRail)$/,
    /\.chassis\.(?:axle\d+$|nose|beam)|\.cab\.(?:screen|rear|left|right|floor|roof)$|\.body\.(?:floor|roof|side|bed)/,
  ],
  buses: [
    /\.frame\.rail[LR]$/,
    /\.frame\.axle\d+$|\.(?:front|rear)\.(?:floor|roof|left|right|panel)|\.canopy$|\.side[LR]\.(?:post|panel|sill|roof)/,
  ],
  trains: [
    /^train\.car\d+\.(?:base|frame)$/,
    /\.base\.(?:sill|rib)|\.(?:frontCab|rearCab|body|frame|roof|deck|boiler|cab)$/,
  ],
  aircraft: [
    /^body\.(?:barrel|fore|aft)$/,
    /^body\.(?:nose|deck\d+\.floor)|^(?:left|right)(?:wing|tail)|^fin$|^engine\w+\.cowl$/,
  ],
  ships: [
    /^vessel\.(?:main|port|starboard)\.(?:keel|port|starboard)(?:\.bottom)?$/,
    /^vessel\.(?:deck$|house\.|mast\d+$|[^.]+\.(?:fore|aft)$)/,
  ],
};

/** @param family - Named builder. @param values - Gallery pins.
 * @param model - Rigid source in local metres.
 * @returns One contact scale in visible model metres. Use a car/leading
 * unit rather than multiplying the effect by the length of a whole train.
 * A second trailer or a longer formation should not enlarge each impact. */
function dimensions(family: Family, values: GalleryValues, model: GalleryModel) {
  const multiplier = Number(values.scale ?? 1);
  const length =
    family === "motorcycles"
      ? Number(values.wheelbase) * 1.45
      : family === "trucks"
        ? Number(values.width) * 3.25
        : Number(values.length);
  if (length > 0) return length * multiplier;
  // Sparse direct calls can omit pins supplied by the formation solver.
  // Full Gallery builds never need this linear scan.
  let lo = Infinity,
    hi = -Infinity;
  for (const { positions } of model.meshes) {
    for (let i = 2; i < positions.length; i += 3) {
      lo = Math.min(lo, Number(positions[i]));
      hi = Math.max(hi, Number(positions[i]));
    }
  }
  return hi - lo;
}

/** @param part - A real owner, never an aggregate draw id.
 * @param primary - Occurrences surviving at this detail level.
 * @returns Supported accessories keep the nearest real occurrence, never
 * another copy on a different axle or rail carriage. Do not infer attachment
 * from a common colour. Unrecorded contacts use the regular mesh survey. */
function attachment(part: string, primary: ReadonlyMap<string, Grade>) {
  const dot = part.lastIndexOf(".");
  if (dot < 0) return;
  const parent = part.slice(0, dot),
    leaf = part.slice(dot + 1);
  if (leaf === "tyre" && primary.has(parent + ".rim")) return parent + ".rim";
  if ((leaf === "rim" || leaf === "brake" || leaf === "caliper") && primary.has(parent + ".hub"))
    return parent + ".hub";
  if (leaf === "hub") {
    const axle = parent.slice(0, parent.lastIndexOf("."));
    if (/\.axle\d+$/.test(axle) && primary.has(axle)) return axle;
    const wheel = /^(front|rear)(Left|Right)$/.exec(parent);
    if (wheel) {
      const well =
        (wheel[2] === "Left" ? "left" : "right") +
        (wheel[1] === "front" ? "Front" : "Rear") +
        "Well";
      if (primary.has(well)) return well;
    }
  }
  // A glazing aperture can own a frame in the optical tree. The glass
  // must not carry the frame when it shatters. Let actual contacts decide.
  const grade = primary.get(parent);
  return grade && stockByGrade[grade].coreKind !== "glass" ? parent : undefined;
}

/** @param family - Source component kit. @param model - Actual LOD after
 * geometry validation. @param values - Original physical parameters.
 * @returns Damage-local metadata. Construct a map by real occurrence BEFORE
 * visiting any contributors: paint order must not decide a partition's
 * substrate. Only mixed-stock owners need child ranges. No geometry copy,
 * additional vertices, index rewrites, change of part prefix or new draws. */
export function vehicleDamage(
  family: Family,
  model: GalleryModel,
  values: GalleryValues,
): GalleryModel {
  const grades = vehicleStock(family, values);
  const primary = new Map<string, Grade>();
  const records = model.meshes.map((m) => {
    const grade = grades.get(m.material);
    if (!grade) throw Error("Missing vehicle material: " + m.material);
    const ranges: readonly Surface[] = m.surfaces ?? [
      { part: m.part, slot: defaultSlot, firstIndex: 0, indexCount: m.indices.length },
    ];
    for (const { part } of ranges) {
      const prior = primary.get(part);
      if (!prior || priorities.indexOf(grade) < priorities.indexOf(prior)) primary.set(part, grade);
    }
    return { m, grade, ranges };
  });
  const scale = dimensions(family, values, model);
  const [root, carrier] = frames[family];
  const components = new Map<string, FractureComponent>();
  function project(part: string, grade: Grade) {
    const main = primary.get(part) === grade;
    const owner = main ? part : part + ".stock-" + grade;
    if (!components.has(owner)) {
      const stock = stockByGrade[grade];
      const brittle = stock.coreKind === "glass";
      const structural = main && !brittle && grade !== "tread" && grade !== "cushion";
      const structure =
        structural && root.test(part)
          ? "root"
          : structural && carrier.test(part)
            ? "carrier"
            : "trim";
      const parent = !main ? part : structure === "trim" ? attachment(part, primary) : undefined;
      components.set(owner, {
        ...stock,
        part: owner,
        structure,
        thickness: Math.min(scale * 0.025, stock.thickness * Number(values.scale ?? 1)),
        ...(parent && { supports: [parent] }),
        ...(structure === "trim" && { breakaway: true }),
      });
    }
    return owner;
  }
  const meshes: GalleryMesh[] = records.map(({ m, grade, ranges }) => {
    const surfaces = ranges.map((r) => {
      const part = project(r.part, grade);
      if (part === r.part) return r;
      return { ...r, part, sourcePart: r.part };
    });
    return surfaces.some((s, i) => s !== ranges[i]) ? { ...m, surfaces } : m;
  });
  return { ...model, meshes, fracture: { scale, components: [...components.values()] } };
}
