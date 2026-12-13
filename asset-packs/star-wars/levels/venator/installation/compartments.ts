import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { PanelWriter } from "../../../spacecraft/shared/panel-writer";
import { frames, section, trim } from "../../../spacecraft/ships/venator/loft";
import { venatorDatums, venatorSockets } from "../../../spacecraft/ships/venator/mounts";
import type { VenatorRefitParameters } from "../../../spacecraft/ships/venator/refit";

// These are real pre-existing volumes under the armour, not generated caps
// around a hole. Keep every floor and wall closed: a cut can expose either
// side. Only actual light fittings emit; the paint contains no fake shading.
const finishes = {
  deck: { color: [0.35, 0.4, 0.46], roughness: 0.58, metallic: 0.36 },
  wall: { color: [0.69, 0.69, 0.64], roughness: 0.61, metallic: 0.28 },
  jamb: { color: [0.23, 0.27, 0.31], roughness: 0.53, metallic: 0.39 },
  ochre: { color: [0.81, 0.43, 0.15], roughness: 0.58, metallic: 0.22 },
  light: { color: [0.45, 0.86, 0.97], roughness: 0.31, metallic: 0.05, emission: 1.6 },
} as const;

type Finish = keyof typeof finishes;
type Anchor = "hull" | "portWing" | "starboardWing";
type Role = "deck" | "wall" | "machinery" | "cargo" | "lamp";
export interface CompartmentMember {
  readonly part: string;
  readonly role: Role;
  readonly support: string;
}

const root = "venatorCompartment";
const pitch = 12;
const firstDeck = -18;
const mainAft = venatorDatums.main[2] - venatorSockets.main.depth / 2;
const sideHalf = venatorSockets.aft.width / 2 + 5;
const sideAft = venatorDatums.aft[2] - sideHalf;
const sideFore = venatorDatums.aft[2] + sideHalf;

class Compartments extends PanelWriter<VenatorRefitParameters, Finish> {
  protected coat: Finish = "deck";
  private sizing = true;
  private readonly members: CompartmentMember[] = [];

  constructor(p: VenatorRefitParameters, lod: number) {
    super(root, p, lod, p.length / 1000, (p.length * p.beam) / 100000);
  }

  stock(part: string, role: Role, support: string, paint: Finish) {
    this.owner = part;
    this.coat = paint;
    // The sizing pass registers one semantic owner per fabricated member,
    // not one per box, face, colour batch or pass over the same recipe.
    if (this.sizing) this.members.push({ part, role, support });
  }

  fabricate(framed: boolean) {
    const batches = this.build((m) => {
      layout(m, framed);
      this.sizing = false;
    });
    const meshes = batches.map((batch): GalleryMesh => {
      const finish = batch.id.slice(root.length + 1) as Finish;
      return {
        part: root,
        material: "star-wars:vnt-section-" + finish,
        ...finishes[finish],
        weathering: finish === "light" ? 0 : 0.21 + this.params.panelDensity * 0.004,
        positions: batch.positions,
        normals: batch.normals,
        indices: batch.indices,
        surfaces: batch.surfaces.map((range) => ({
          ...range,
          part: range.slot.slice(0, range.slot.lastIndexOf(".")),
        })),
      };
    });
    return { meshes, members: this.members };
  }
}

// Find a conservative outboard limit for a rectangular room in a swept
// wing. The bottom skin rises faster than the top falls; check both at
// every change of section. Keep off the outer rolled return and service bank.
function width(back: number, front: number, base: number, top: number) {
  let limit = 145;
  function check(z: number) {
    const f = section(z);
    const [, inner, rim, high, edge] = f;
    const run = rim - trim(f) - inner;
    const upper = (high - top - 2) / (high - edge - 1);
    const lower = (high * 0.86 + base - 2) / (high * 0.86 - edge - 1);
    limit = Math.min(limit, inner + run * Math.min(upper, lower, 0.85));
  }
  check(back);
  check(front);
  for (const [z] of frames) if (z > back && z < front) check(z);
  return Math.floor(limit) - 1;
}

interface Bay {
  readonly anchor: Anchor;
  readonly back: number;
  readonly front: number;
  readonly tier: number;
  readonly left: number;
  readonly right: number;
}

/** The paired walls stop short of a real passage. Alternate the side door
 * every other bay, leaving a clear longitudinal lane. A single paint draw
 * can still hold many independently damageable floor and partition ranges. */
function cell(m: Compartments, { anchor, back, front, tier, left, right }: Bay) {
  const deck = [root, anchor, "b" + String(back), "d" + String(tier)].join(".");
  const beam = right - left,
    span = front - back,
    z = (back + front) / 2,
    x = (left + right) / 2;
  const y = firstDeck + pitch * tier;
  const sign = anchor === "portWing" ? -1 : 1;
  const central = anchor === "hull";
  const aisle = central ? 0 : sign * 42;
  const headroom = pitch - 1;
  const top = y + headroom;
  m.stock(deck, "deck", anchor, "deck");
  m.box([x, y - 0.5, z], [beam, 1, span - 0.06]);

  if (m.level === 2) return;
  m.stock(deck + ".partition", "wall", deck, "wall");
  // Opposite sides of the cross-passage, with an eight-unit aperture.
  m.box([(left + aisle - 4) / 2, y + headroom / 2, back + 0.55], [aisle - 4 - left, headroom, 1]);
  m.box([(right + aisle + 4) / 2, y + headroom / 2, back + 0.55], [right - aisle - 4, headroom, 1]);
  m.box([aisle, top - 2, back + 0.55], [8, 4, 1]);
  if (m.level === 1) return;

  // The inner bulkhead has an actual side doorway rather than a rectangle
  // painted on a solid face. Central rooms alternate bunkers left and right.
  const odd = (Math.floor(back / 20) + tier) % 2 !== 0;
  const side = central && odd ? -1 : sign;
  const jamb = aisle + side * 6;
  const gap = span < 20 ? 5 : 9;
  const len = (span - gap - 1.2) / 2;
  const gate = z + 0.6;
  const bulkhead = deck + ".bulkhead";
  m.stock(bulkhead, "wall", deck, "jamb");
  for (const end of [-1, 1]) {
    m.box([jamb, y + headroom / 2, gate + (end * (gap + len)) / 2], [1, headroom, len]);
  }
  m.box([jamb, top - 2, gate], [1, 4, gap]);
  if (m.params.runningLights) {
    m.stock(deck + ".lamp", "lamp", bulkhead, "light");
    m.box([jamb - side * 0.58, top - 2.7, gate], [0.24, 0.8, gap - 1]);
  }
  // A compact service rack leaves the aisle and door prism clear. Vary
  // function by station; none of this small stock is emitted at far LOD.
  const end = side < 0 ? left : right;
  const bayWidth = Math.abs(end - jamb);
  const unit = Math.min(7, (bayWidth - 2) * 0.52, span * 0.34);
  const cx = end - side * (unit * 0.64 + 1);
  const cz = z + (span - unit - 4) * (odd ? 0.34 : -0.34);
  const cargo = deck + ".cargo";
  if (odd) {
    m.stock(cargo, "cargo", deck, "ochre");
    m.box([cx, y + unit * 0.45, cz], [unit, unit * 0.9, unit]);
    m.stock(cargo + ".cover", "cargo", cargo, "jamb");
    m.box([cx, y + unit * 0.94, cz], [unit * 1.05, unit * 0.08, unit * 1.05]);
  } else {
    const base: Vec3 = [cx, y, cz];
    m.stock(deck + ".pump", "machinery", deck, "ochre");
    m.tube(base, [cx, y + 7, cz], unit * 0.43, unit * 0.43, 6);
    m.stock(deck + ".manifold", "machinery", deck + ".pump", "wall");
    m.box([cx, y + 7.45, cz], [unit * 0.63, 0.9, unit * 0.63]);
  }
}

function layout(m: Compartments, framed: boolean) {
  // The service spine runs below the command island up to the actual back
  // of the dorsal well. Its lowest slab clears the deepest ventral receiver.
  // With the optional keel rails installed that tier is a service chase,
  // not a second floor through a girder. All retained deck IDs stay fixed.
  const spine = [-302, -222, -162, -122, -82, -42, -2, mainAft - 1];
  const tiers = m.level === 2 ? [1] : m.level === 1 ? [1, 3] : [0, 1, 2, 3, 4];
  for (const [i, back] of spine.entries()) {
    const front = spine[i + 1];
    if (front === undefined) break;
    for (const tier of tiers) {
      if (framed && tier === 0) continue;
      cell(m, { anchor: "hull", back, front, tier, left: -25, right: 25 });
    }
  }

  // Leave the entire lateral hangar envelope open on both sides. The
  // forward side rooms flank the existing flight deck, never crossing its
  // shaft. Without trusses use long workshops; with trusses use shorter
  // alcoves strictly between stations, above the low longitudinal lattice.
  const wings = [-302, -222, -162, sideFore, -22, 18, 78, 138, 198, 258, 318];
  for (const [i, back] of wings.entries()) {
    const end = wings[i + 1];
    if (end === undefined) break;
    if (back < sideFore && end > sideAft) continue;
    const a = framed ? back + 3 : back;
    const b = framed ? back + 17 : end;
    for (const tier of m.level === 0 ? [0, 1, 2] : [1]) {
      if (framed && tier === 0) continue;
      const y = firstDeck + pitch * tier;
      const limit = width(a, b, y - 1, y + pitch - 1);
      if (limit < 62) continue;
      for (const side of [-1, 1]) {
        cell(m, {
          anchor: side < 0 ? "portWing" : "starboardWing",
          back: a,
          front: b,
          tier,
          left: side < 0 ? -limit : 34,
          right: side < 0 ? -34 : limit,
        });
      }
    }
  }
}

/** @returns Only the optional hull lining. A disabled session never loads
 * this builder, its table, its vertex buffers or a duplicate fitted room. */
export function buildCompartments(p: VenatorRefitParameters, lod: 0 | 1 | 2, framed: boolean) {
  return new Compartments(p, lod).fabricate(framed);
}
