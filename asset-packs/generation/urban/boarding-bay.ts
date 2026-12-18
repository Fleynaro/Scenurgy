import type { Context } from "../contracts";
import type { Kind } from "./pockets";

export interface WaitingFitting {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly turn?: number;
  readonly offer: Kind;
}
export interface BoardingBay {
  readonly span: number;
  readonly clearAxis: number;
  readonly fittings: readonly WaitingFitting[];
}

interface Use {
  readonly context: Context;
  readonly density: number;
  readonly center: number;
  readonly destination: string;
  readonly room: number;
  readonly band: number;
  readonly extend: boolean;
  readonly outside: -1 | 1;
}

/** Install a small municipal shelter in an ordinary estate. A busy street
 * can fit the deeper programme only in a certified frontage that still
 * has room for its planted end. The benches are at the back, leaving both
 * an open front and a clear place between the banks. Neither the curb
 * anchor nor the continuous walking corridor counts as furniture space. */
export function boardingBay({ context, density, center, destination, room, band, extend, outside }: Use): BoardingBay | undefined {
  if (context.region !== "russia" || (context.era ?? "modern") !== "modern" ||
      (context.scifi ?? 0) > .55 || (context.urbanDetail ?? 1) < .55 || band < 1.96) return;
  const market = destination === "commercial" || destination === "park";
  const wide = extend && market && (density >= .74 || center >= .58) && room >= 5.12;
  const glazed = wide && (context.cost ?? .45) >= .63;
  const closed = (context.winter ?? 0) > .55 || (context.warmth ?? .48) < .40;
  const span = wide ? 6.9 : 5.6;
  const base: WaitingFitting[] = [
    {
      id: "platform", x: wide ? .15 : .16, z: .02,
      width: wide ? 5.24 : 3.69, depth: 1.83,
      offer: { classId: "shelter", params: {
        bays: wide ? glazed ? 5 : 4 : 3,
        pitch: wide ? glazed ? .97 : 1.23 : 1.13,
        depth: wide ? 1.45 : 1.42,
        height: wide ? glazed ? 2.73 : 2.52 : 2.36,
        crown: wide ? glazed ? .02 : .13 : .25,
        lean: wide ? .06 : -.05,
        overhang: .11,
        roof: glazed && !closed ? "glass" : "metal",
        left: wide || outside < 0, right: wide ? closed || glazed : outside > 0,
        canopyLights: wide ? 1 : 0, mullions: glazed ? 2 : 0,
        thickness: glazed ? .045 : .055,
      } },
    },
    {
      id: "waiting", x: wide ? -1.12 : .16 + outside * .56, z: -.30, width: wide ? 1.27 : 1.64, depth: .74,
      offer: { classId: "bench", params: { places: wide ? 2 : 3, width: wide ? .56 : .50, depth: .45, armEnds: true } },
    },
    {
      id: "stop", x: wide ? -3.04 : -2.31, z: .07, width: .67, depth: .87, turn: -Math.PI / 2,
      offer: { classId: "traffic-sign", params: { symbol: "bus-stop" } },
    },
    {
      id: "bus-bin", x: wide ? 3.14 : 2.36, z: -.06, width: .53, depth: .53,
      offer: { classId: "litter-bin", params: { radius: .19, height: .72, hood: true } },
    },
  ];
  if (wide) base.push({
    id: "waiting-second", x: 1.43, z: -.30, width: 1.27, depth: .74,
    offer: { classId: "bench", params: { places: wide ? 2 : 3, width: wide ? .56 : .50, depth: .45, armEnds: true } },
  });
  // A 50 mm reserve permits kerb and panel tolerances at either end. Never
  // emit the canopy without its correctly placed passenger fittings.
  if (base.some(p => Math.abs(p.x) + p.width / 2 > span / 2 - .025 ||
      Math.abs(p.z) + p.depth / 2 > band / 2 - .025)) return;
  return { span, clearAxis: wide ? 0 : -outside * .875, fittings: base };
}

