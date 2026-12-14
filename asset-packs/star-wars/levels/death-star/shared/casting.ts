import {
  checkedGalleryValues,
  type GalleryField,
  type AttachmentPort,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { key, local } from "../station/identity";
import { planStationModule, type StationDetail } from "../station/plan";
import { StationWriter } from "../station/writer";
import { sealStation } from "../station/seal";
import { stationFinish, type StationFinish } from "./finish";

export type Detail = StationDetail;
export type Sign = -1 | 1;
export const hands = [-1, 1] as const;
export const faces = (w: StationWriter, n: number, m: number, f: number) => [n, m, f][w.lod] ?? f;
/** Physical dimensions in metres. The atlas is neutral, so edits recolour
 * its underlying pigment without allocating another texture or sampler. */
export const surface = {
  steel: [0, 0xffffff, 1, 0x818895, "Brushed alloy", "Surface"],
  enamel: [0, 0xffffff, 1, 0x383d48, "Panel enamel", "Surface"],
  deck: [0, 0xffffff, 1, 0x242734, "Walk surface", "Surface"],
  accent: [0, 0xffffff, 1, 0xcc4026, "Status markers", "Surface"],
  wear: [0, 1, 0.01, 0.28, "Wear", "Surface"],
  polish: [0, 1, 0.01, 0.29, "Polish", "Surface"],
  intensity: [0, 3, 0.05, 1.35, "Lighting gain", "Surface"],
  cutaway: [false, "Remove overhead structure", "View"],
  lod: [0, 2, 1, 1, "Resident detail", "View"],
} as const;
type Domain =
  | readonly [number, number, number, number, string, string]
  | readonly [boolean, string, string];
type Spec = Readonly<Record<string, Domain>>;
type Values<T extends Spec> = {
  readonly [K in keyof T]: T[K][0] extends boolean ? boolean : number;
};
/** Gallery and direct API share exactly one range table. Counts are never
 * rounded to an arbitrary neighbour; incompatible castings are refused. */
export function schema<T extends Spec>(table: T) {
  const fields = Object.entries(table).map<GalleryField>(([key, d]) =>
    d.length === 3
      ? { key, kind: "toggle", label: d[1], group: d[2] }
      : {
          key,
          kind: "range",
          min: d[0],
          max: d[1],
          step: d[2],
          label: d[4],
          group: d[5],
          ...(d[1] === 0xffffff ? { display: "color" } : {}),
        },
  );
  const defaults = Object.fromEntries(
    Object.entries(table).map(([k, d]) => [k, d.length === 3 ? d[0] : d[3]]),
  ) as Values<T>;
  function resolve(lod: Detail, edits: Partial<Values<T>> = {}) {
    const raw = { ...defaults, ...edits, lod };
    for (const f of fields)
      if (
        f.kind === "range" &&
        f.step === 1 &&
        !Number.isInteger((raw as Record<string, unknown>)[f.key])
      )
        throw RangeError("Expected integral station field " + f.key);
    return checkedGalleryValues({ fields }, raw) as Values<T>;
  }
  return { resolve, fields, defaults };
}
export function writer(
  lod: Detail,
  c: Values<typeof surface>,
  finish: StationFinish = stationFinish(lod),
) {
  const { steel, enamel, deck, accent, wear, polish, intensity } = c;
  return new StationWriter(
    lod,
    planStationModule("corridor", { steel, enamel, deck, accent, wear, polish, intensity }).c,
    finish,
  );
}
/** Local +Z is always the connector normal. These are independent asset
 * interfaces. None of the three declares a walking or loading clearance. */
export function socket(
  id: string,
  name: "window" | "cradle" | "beam",
  at: Vec3,
  sign: Sign,
): AttachmentPort {
  return {
    id: local("station." + id),
    part: local("station"),
    contract: key(name),
    version: 1,
    pose: {
      position: at,
      rotation:
        name === "cradle"
          ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2]
          : [0, sign * Math.SQRT1_2, 0, Math.SQRT1_2],
    },
    required: true,
    tolerance: 0.0001,
  };
}
export function door(via: string, at: Vec3): Socket {
  return { via, at, yaw: -Math.PI / 2, profile: "square", width: 4.2, height: 3.8 };
}
/** Keep the attribute backing stores and all slot labels. Only index ranges
 * belonging to the overhead namespace disappear in the survey. */
export function cut(m: GalleryMesh): GalleryMesh[] {
  const keep = (m.surfaces ?? []).filter((r) => !/(^|\.)(roof|cassette)(\.|$)/u.test(r.part));
  if (!keep.length) return [];
  if (keep.length === m.surfaces?.length) return [m];
  const indices = new Uint16Array(keep.reduce((n, r) => n + r.indexCount, 0));
  let cursor = 0;
  const surfaces = keep.map((r) => {
    const firstIndex = cursor;
    indices.set(m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), cursor);
    cursor += r.indexCount;
    return { ...r, firstIndex };
  });
  return [{ ...m, indices, surfaces }];
}
export async function cast(
  w: StationWriter,
  emit: () => void,
  sockets: readonly Socket[],
  extras: readonly AttachmentPort[],
  survey: boolean,
) {
  const complete = w.pour(emit);
  const model = await sealStation(
    w,
    complete,
    sockets,
    extras,
    survey ? complete.flatMap(cut) : complete,
  );
  return { ...model, sockets };
}
