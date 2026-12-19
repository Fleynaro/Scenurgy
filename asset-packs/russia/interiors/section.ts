import type { V } from "@scenurgy/buildings-pack/houses/draft";

/** One clear rectangular span, in metres between the inside faces of its walls. */
export interface Section {
  /** Overall clear width, symmetric about the entry. */ readonly width: number;
  /** Inward run from the threshold to the back wall. */ readonly depth: number;
  /** Distance between the two stair enclosure wall axes. */ readonly core: number;
  /** Vertical pitch of consecutive finished floors. */ readonly rise: number;
  /** Independently surveyed entrance storey, defaults to the upper pitch. */
  readonly groundRise?: number;
  /** A narrow return may use a communicating gallery beside its stair. */
  readonly gallery?: boolean;
  /** Keep a full-width lobby clear for off-centre and repeated street entrances. */
  readonly publicHall?: boolean;
  /** Number of occupied levels above the foundation. */ readonly floors: number;
  /** Left and right programme in the entrance chart, per floor. */
  readonly use: (floor: number, hand: -1 | 1) => "flat" | "office" | "shop";
  /** Stable feature-addressed random samples in [0,1). */ readonly sample: (key: string) => number;
}

/** One closed rectangular member. +Z runs into the plan, Y starts at the threshold. */
export interface Member {
  /** Unique relative address including storey. */ readonly id: string;
  /** Room or circulation group, relative to section. */ readonly owner: string;
  /** Construction role, independent of decorative material. */
  readonly type:
    | "FloorSlab"
    | "Partition"
    | "StairTread"
    | "StairLanding"
    | "DoorLintel"
    | "Handrail";
  /** Centre in local metres. */ readonly center: V;
  /** Positive full dimensions along section axes. */ readonly size: V;
}

const slab = 0.16,
  wall = 0.12,
  portal = 1.02,
  clear = 2.08;

/** @param rise - Floor pitch in metres. @param depth - Available inside length.
 * @returns Common stair and lining stations. A short stair uses up to 260 mm of run per tread
 * and a full-depth landing instead of a sealed sliver behind its fire wall. */
export function stairStations(rise: number, depth: number) {
  const steps = Math.ceil(rise / 0.36);
  const compact = depth < 1.84 + steps * 0.29 + 1.24 + 1.28;
  const start = compact ? 1.65 : 1.84,
    run = compact
      ? Math.max(steps * 0.215, Math.min(steps * 0.26, depth - start - 1.14))
      : steps * 0.29;
  const turn = start + run,
    end = compact ? depth - 0.06 : turn + 1.24;
  return { steps, run, start, turn, end, compact };
}

/**
 * Split the floor around a dogleg stair. The provider owns exterior walls, the
 * ground slab and the roof. Each flat has a private entrance, an inner passage
 * and rooms facing outwards. Offices share the passage. Retail keeps an open floor.
 * @param p - Measured space and local source of programme and variation.
 * @returns Closed members in floor order. Refuses a tight shaft before emitting stock.
 */
export function planSection(p: Section): readonly Member[] {
  const { width, depth, core, floors } = p;
  const first = p.groundRise ?? p.rise;
  const half = width / 2,
    shaft = core / 2,
    wing = half - shaft;
  const { steps, run, start, turn, end, compact } = stairStations(Math.max(p.rise, first), depth);
  if (
    ![width, depth, core, p.rise, first].every(Number.isFinite) ||
    !Number.isInteger(floors) ||
    floors < 1 ||
    floors > 100 ||
    Math.min(first, p.rise) < 2.5 ||
    Math.max(first, p.rise) > 7 ||
    core < 2.32 ||
    core > 8 ||
    wing < (p.gallery ? 1.4 : 2.3) ||
    width > 192 ||
    depth < 5.1 ||
    end - turn < 1.06 ||
    depth > 90
  )
    throw RangeError("Insufficient section clearance or excessive stock");
  const parts: Member[] = [];
  for (let f = 0; f < floors; f++) {
    // Fix the shaft around the tallest floor, then vary only the riser.
    // The opening overhead must match the flight which arrives from below.
    const y = f === 0 ? 0 : first + (f - 1) * p.rise,
      rise = f === 0 ? first : p.rise,
      floor = "f" + String(f + 1),
      hall = floor + ".hall";
    /** @param owner - Room path. @param key - Feature suffix.
     * @param type - Semantic member kind. @param center - Chart coordinates.
     * @param size - Full extents. @returns Nothing, appends to this floor. */
    function put(owner: string, key: string, type: Member["type"], center: V, size: V) {
      parts.push({ id: owner + "." + key, owner, type, center, size });
    }
    // Keep the entire turn open in the slab above. The half landing belongs
    // to the lower floor and joins both runs without an overlapping last step.
    if (f > 0) {
      put(hall, "front", "FloorSlab", [0, y - slab / 2, start / 2], [width, slab, start]);
      put(
        hall,
        "rear",
        "FloorSlab",
        [0, y - slab / 2, (end + depth) / 2],
        [width, slab, depth - end],
      );
      for (const hand of [-1, 1] as const)
        put(
          hall,
          hand < 0 ? "left" : "right",
          "FloorSlab",
          [hand * (shaft + wing / 2), y - slab / 2, (start + end) / 2],
          [wing, slab, end - start],
        );
    }
    if (f + 1 < floors) {
      const dy = rise / (2 * steps),
        pitch = run / steps;
      for (let i = 0; i < 2 * steps; i++) {
        const up = i < steps;
        put(
          hall,
          "step" + String(i),
          "StairTread",
          [
            ((up ? -1 : 1) * shaft) / 2,
            y + (i + 0.5) * dy,
            start + pitch * (up ? i + 0.5 : 2 * steps - i - 0.5),
          ],
          [shaft - 0.09, dy, pitch],
        );
      }
      put(
        hall,
        "turn",
        "StairLanding",
        [0, y + rise / 2 - slab / 2, (turn + end - wall / 2) / 2],
        [core - wall, slab, end - turn - wall / 2],
      );
    }
    // A central spine wall prevents a lateral fall between flights.
    // Stop at the turn on both ends so the two walking lines connect.
    if (f + 1 < floors)
      put(hall, "divider", "Partition", [0, y + rise / 2, (turn + start) / 2], [0.06, rise, run]);
    if (f > 0 && f + 1 === floors) {
      // Above the last upward flight only the unused half of the mouth needs a guard.
      put(hall, "cap", "Handrail", [-shaft / 2, y + 0.52, start - 0.04], [shaft, 1.04, 0.08]);
    }
    // A compact stair terminates directly against the rear wall.
    // Only deeper plans have separate stores beyond the fire wall.
    if (!compact)
      put(
        hall,
        "party",
        "Partition",
        [0, y + (rise - (f + 1 === floors ? 0 : slab)) / 2, (depth + end + wall / 2) / 2],
        [wall, rise - (f + 1 === floors ? 0 : slab), depth - end - wall / 2],
      );
    for (const hand of [-1, 1] as const) {
      const use = p.use(f, hand),
        owner = floor + "." + (hand < 0 ? "left" : "right") + "." + use;
      const h = rise - (f + 1 === floors ? 0 : slab);
      /** Split one wall about a real door. No invisible blocker spans the opening.
       * @param key - Wall address. @param alongZ - True for longitudinal walls.
       * @param at - Fixed unsigned lateral distance or depth. @param a - Start station.
       * @param b - End station. @param door - Optional opening centre in the same chart.
       * @returns Nothing, emits positive-length pieces and a head above each opening. */
      function divide(
        key: string,
        alongZ: boolean,
        at: number,
        a: number,
        b: number,
        door?: number,
      ) {
        /** @param suffix - Stable split. @param lo - Start. @param hi - End.
         * @param base - Clear height below stock. @returns Nothing for a zero return. */
        function piece(suffix: string, lo: number, hi: number, base = 0) {
          if (hi - lo < 1e-6) return;
          const c = (lo + hi) / 2;
          put(
            owner,
            key + suffix,
            base ? "DoorLintel" : "Partition",
            [hand * (alongZ ? at : c), y + (base + h) / 2, alongZ ? c : at],
            [alongZ ? wall : hi - lo, h - base, alongZ ? hi - lo : wall],
          );
        }
        if (door === undefined) {
          piece("", a, b);
          return;
        }
        const lo = door - portal / 2,
          hi = door + portal / 2;
        if (lo < a || hi > b) throw RangeError("Door crosses wall end");
        piece(".a", a, lo);
        piece(".b", hi, b);
        piece(".head", lo, hi, clear);
      }
      // A rear doorway gives access to the strip beyond the landing, separated
      // from the well by a full-height fire partition.
      if (p.publicHall) divide("entry", true, shaft, start, end);
      else divide("entry", true, shaft, 0, end, 0.93);
      if (!compact) divide("back", true, shaft, end, depth, (depth + end) / 2);
      divide("fire", false, end, 0, shaft - wall / 2);
      if (use === "shop") continue;
      const origin = p.publicHall ? start : 0;
      const bays = Math.max(
        p.publicHall ? 1 : 2,
        Math.floor((depth - origin) / (use === "flat" ? 3.8 : 3.1)),
      );
      const passage = 1.28;
      // Narrow single-bay apartments use communicating rooms. In wider
      // wings a separate hall serves each room without crossing another.
      const separate = wing >= 3.65,
        inner = shaft + (separate ? passage : 0);
      for (let k = 0; k < bays; k++) {
        const key = "room" + String(k),
          a = origin + (k * (depth - origin)) / bays,
          b = origin + ((k + 1) * (depth - origin)) / bays;
        const u = p.sample(owner + "." + key);
        if (separate)
          divide(
            key + "Door",
            true,
            inner,
            a + wall / 2,
            b - wall / 2,
            a + (b - a) * (0.35 + 0.3 * u),
          );
        if (k)
          divide(
            key + "Wall",
            false,
            a,
            inner + wall / 2,
            half,
            separate ? undefined : shaft + Math.min(0.85, wing / 2),
          );
        // Long frontages need extra rooms. The connecting opening faces
        // the primary room, keeping the hall and entry reservation intact.
        const count = Math.ceil((half - inner) / (use === "flat" ? 5.4 : 4.3));
        // Each front room addresses the public gallery directly. The narrow
        // communicating plan already opens into it alongside the stair.
        if (p.publicHall && !k && separate) {
          const pitch = (half - inner) / count;
          for (let j = 0; j < count; j++) {
            const lo = inner + j * pitch;
            divide(
              key + "Front" + String(j),
              false,
              origin,
              lo + wall / 2,
              lo + pitch - wall / 2,
              lo + pitch * 0.5,
            );
          }
        }
        for (let j = 1; j < count; j++)
          divide(
            key + "Bay" + String(j),
            true,
            inner + ((half - inner) * j) / count,
            a + wall / 2,
            b - wall / 2,
            (a + b) / 2,
          );
      }
    }
  }
  return parts;
}
