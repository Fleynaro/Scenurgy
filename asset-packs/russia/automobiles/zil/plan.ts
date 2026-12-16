import { defaults, type TruckParameters } from "@scenurgy/vehicles-pack/trucks/parameters";
import { layout, type Unit } from "@scenurgy/vehicles-pack/trucks/layout";
import type { V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import type { ZilParameters } from "./parameters";

/** Front close-out stamping of the swept wing; shared by tooling and lamp mount.
 * Radius-dependent longitudinal placement preserves the original wheelhouse. */
export const sweptWingEndStation = 1.02;
export const sweptWingCloseoutOffset = 0.026;
export const sweptWingCloseoutDepth = 0.123;
export function sweptWingLampPlane(front: number, span: number) {
  return -front + span * sweptWingEndStation + sweptWingCloseoutOffset + sweptWingCloseoutDepth / 2;
}

/** +Z points forwards. The master datum is the front bumper projected onto
 * the road. Match the truck's two-pass geometry writer, then share exactly
 * one centre correction with the steering, suspension and damage mounts.
 * @param p - Independent pins, never a model name. @returns A measured drawing. */
export function drawing(p: ZilParameters) {
  const { axles, radius: r, crew, bodyKind: kind } = p;
  const sloping = p.shell === "sloping",
    rolled = p.hoodForm === "rolled",
    swept = p.wings === "swept";
  const front = Math.max(p.frontOverhang, r + 0.33);
  // A curved wing needs enough length to return behind the front tyre.
  // Extra space belongs to the bonnet, not to the occupied footwell.
  const nose = Math.max(p.hoodLength, front + (swept ? 0.25 : r + 0.065));
  const row = 1.42,
    door = 1.22,
    extra = crew ? 1.025 : 0;
  const cabLength = nose + row + extra,
    gap = p.spare ? 0.16 + p.tyreWidth : 0.098;
  const pitch = Math.max(2 * r + (swept ? 0.052 : 0.16), p.axleSpacing);
  const firstRear = front + p.axleBase;
  const lastRear = firstRear + (axles - 2) * pitch;
  const bodyFront = -cabLength - gap;
  const length = Math.max(lastRear + p.tail, 2.18 - bodyFront);
  const bodyHeight =
    kind === "none"
      ? 0
      : kind === "dump" || kind === "dropside"
        ? p.height + 0.135
        : kind === "fire"
          ? 1.49
          : kind === "flatbed"
            ? 0.24
            : kind === "tarp"
              ? Math.max(p.boxHeight, p.height + 0.6)
              : p.boxHeight;
  const drivenAxles = p.drive === "all" ? axles : p.drive === "last" ? 1 : axles - 1;
  const common: TruckParameters = {
    ...defaults,
    ...p,
    visor: p.visor ? "paint" : "none",
    grille: "slats",
    drivenAxles,
    hoodLength: nose,
    cabLength,
    cabHeight: p.crown,
    cabWidth: (100 * p.cabBreadth) / p.width,
    cabStyle: "conventional",
    cabGap: gap,
    doors: crew ? "four" : "two",
    axleSpacing: pitch,
    frontOverhang: front,
    bodyLength: length + bodyFront,
    bodyHeight,
    cargo: kind === "logging" ? "logs" : kind === "flatbed" ? p.cargo : "empty",
    suspension: "leaf",
    brakes: "drum",
    fuelTanks: p.fuelTanks,
    tailLamps: "round",
    diffGuard: p.drive === "all",
    rimFinish: "painted",
    mudguardFinish: "black",
    trackInset: p.trackInset,
    mudguards: "none",
    sideMarkers: false,
    flapStripe: false,
    catwalk: false,
    trailerCount: 0,
  };
  const [stock] = layout(common);
  if (!stock) throw Error("Missing rigid frame");
  const d: Unit = {
    ...stock,
    deck: 2 * r + 0.16 + p.lift - (swept ? 0.155 : 0),
    length,
    cabLength,
    bodyFront,
    bodyLength: length + bodyFront,
    socket: -length - 0.2,
    axles: stock.axles.map((a, i) => ({
      ...a,
      z: i === 0 ? -front : -firstRear - (i - 1) * pitch,
    })),
  };
  const deck = d.deck,
    floor = deck - (sloping ? 0.201 : 0.056),
    roof = deck + p.crown;
  const half = p.cabBreadth / 2,
    early = p.shell === "early",
    square = p.shell === "square";
  const belt = deck + (sloping ? 0.633 : 0.668),
    top = roof - 0.123,
    cowl = -nose,
    rear = -cabLength;
  const mask = p.bonnetWidth / 2;
  const cap = mask + (half - 0.044 - mask) * p.flare;
  const head = deck + (rolled ? 0.45 : early ? 0.492 : 0.562);
  const hoodRise = rolled ? 0.264 : 0.059;
  const seatX = half * 0.501,
    seatY = floor + 0.375,
    seatZ = cowl - 0.987;
  const hub: V = [seatX, seatY + 0.252, seatZ + 0.457];
  const frontDoor = cowl - (sloping ? 0.378 : 0.084);
  const doorways = Array.from({ length: crew ? 2 : 1 }, (_, i) => ({
    key: i ? "rearDoor" : "frontDoor",
    start: i ? (sloping ? cowl - row - 0.039 : frontDoor - row + 0.045) : frontDoor,
    span: i ? extra - 0.053 : sloping ? 0.822 : door,
  }));
  return {
    p,
    d,
    common,
    front,
    deck,
    roof,
    half,
    early,
    square,
    sloping,
    rolled,
    swept,
    hoodRise,
    floor,
    belt,
    top,
    cowl,
    rear,
    mask,
    cap,
    head,
    seatX,
    seatY,
    seatZ,
    hub,
    doorways,
    cargoFloor: deck + 0.133,
    sideX: (y: number) =>
      half - (sloping ? 0.084 * Math.max(0, Math.min(1, (y - belt) / (top - belt))) : 0),
  };
}
export type Plan = ReturnType<typeof drawing>;
/** Name occupants looking towards +Z. Truck wheel slots retain their original
 * strings; drive contacts are signed by actual mesh coordinates. */
export const sides = [
  { s: 1, name: "left" },
  { s: -1, name: "right" },
] as const;
