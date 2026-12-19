import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Plane, type Profile } from "./modules";

/** Reusable structural tie from finished ground to a suspended deck.
 * All section dimensions are metres and independently editable. This is
 * load-bearing stock, not a ladder or an avatar passage destination. */
export interface DeckSupport {
  readonly id: string;
  readonly at: Vec3;
  readonly yaw: number;
  readonly footBase: number;
  readonly footTop: number;
  readonly footRise: number;
  readonly deckUnderside: number;
  readonly capThickness: number;
  readonly postWidth: number;
  readonly postDepth: number;
  readonly postSeparation: number;
  readonly ties: readonly { readonly y: number; readonly height: number; readonly depth: number }[];
}

/** Five pairs of rectangular columns measured immediately below the two
 * original Y=264 walks. The three other strata seen at 40, 248 and 256
 * are the foot, bearing plate and actual underside, respectively. */
export function measuredSupports(scale: number, origin: Vec3): readonly DeckSupport[] {
  return [
    [1728, -3496, 0],
    [1728, -3048, 0],
    [2240, -2984, Math.PI / 2],
    [3176, -1728, Math.PI / 2],
    [3624, -1728, Math.PI / 2],
  ].map(([x, z, yaw], i) => {
    if (x === undefined || z === undefined || yaw === undefined)
      throw Error("Malformed support datum");
    return {
      id: "structure.support.walk.s" + i,
      at: [(x - origin[0]) * scale, (8 - origin[1]) * scale, (z - origin[2]) * scale],
      yaw,
      footBase: 128 * scale,
      footTop: 64 * scale,
      footRise: 32 * scale,
      deckUnderside: (256 - 8) * scale,
      capThickness: 8 * scale,
      postWidth: 16 * scale,
      postDepth: 32 * scale,
      postSeparation: 32 * scale,
      ties: [
        { y: (96 - 8) * scale, height: 8 * scale, depth: 16 * scale },
        { y: (152 - 8) * scale, height: 8 * scale, depth: 16 * scale },
      ],
    };
  });
}

/** The two long side faces of each upright, in original axis-plane
 * coordinates. A generic wall prism can be delegated only if its entire
 * exposed face and backing are contained in this structural stock. */
export function uprightFacadeOwners(o: DeckSupport): readonly { plane: Plane; profile: Profile }[] {
  const t=[Math.cos(o.yaw),-Math.sin(o.yaw)] as const;
  const axis=Math.abs(t[0])>1-1e-10 && Math.abs(t[1])<1e-10 ? 0
    : Math.abs(t[1])>1-1e-10 && Math.abs(t[0])<1e-10 ? 2 : undefined;
  if(axis===undefined)return [];
  const d=t[axis===0?0:1], along=o.at[axis===0?2:0], radius=o.postDepth/2;
  const h0=o.at[1]+o.footRise, h1=o.at[1]+o.deckUnderside-o.capThickness;
  const profile:Profile=[along-radius,along+radius,h0,h1,h0,h1];
  return ([-1,1] as const).flatMap(p=>([-1,1] as const).map(side=>{
    const u=(p*o.postSeparation+side*o.postWidth)/2;
    const plane:Plane={axis,at:o.at[axis]+d*u,sign:d*side>0?1:-1};
    return {plane,profile};
  }));
}

export function ownsUprightWall(post: DeckSupport, plane: Plane, profile: Profile, depth: number): boolean {
  if(!(depth>0 && depth<=post.postWidth))return false;
  const same=(a:number,b:number)=>Math.abs(a-b)<1e-8;
  return uprightFacadeOwners(post).some(w=>w.plane.axis===plane.axis && w.plane.sign===plane.sign
    && same(w.plane.at,plane.at) && w.profile.every((v,i)=>same(v,profile[i]!)));
}

/** Direct concrete/metal structural contact; cap does not alter corridor
 * walkability or add a false use action. The section's taper preserves
 * the measured outline and terminates each shape on its adjoining plane. */
export function deckSupport(w: Structure, o: DeckSupport) {
  const [x, y, z] = o.at,
    c = Math.cos(o.yaw),
    s = Math.sin(o.yaw);
  const P = (u: number, v: number, h: number): Vec3 => [
    x + u * c + v * s,
    y + h,
    z - u * s + v * c,
  ];
  const end = o.deckUnderside - o.capThickness;
  if (
    ![
      ...o.at,
      o.yaw,
      o.footBase,
      o.footTop,
      o.footRise,
      o.deckUnderside,
      o.capThickness,
      o.postWidth,
      o.postDepth,
      o.postSeparation,
    ].every(Number.isFinite) ||
    !(
      o.footBase >= o.footTop &&
      o.footTop > o.postSeparation + o.postWidth &&
      o.footTop > o.postDepth &&
      o.postWidth > 0 &&
      o.postDepth > 0 &&
      o.footRise > 0 &&
      end > o.footRise &&
      o.capThickness > 0
    )
  )
    throw new RangeError("Unmated walkway support");
  const low = o.footBase / 2,
    high = o.footTop / 2;
  const order = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const F = order.map(([u, v]) => P(u * low, v * low, 0));
  const T = order.map(([u, v]) => P(u * high, v * high, o.footRise));
  const quad = (part: string, a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    w.stockFace(part, "frame", a, b, c);
    w.stockFace(part, "frame", a, c, d);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(o.id + ".foot", F[i]!, T[i]!, T[j]!, F[j]!);
  }
  quad(o.id + ".foot", F[0]!, F[1]!, F[2]!, F[3]!);
  quad(o.id + ".foot", T[3]!, T[2]!, T[1]!, T[0]!);
  const box = (id: string, p: Profile, low: number, high: number) =>
    w.prism(o.id + "." + id, "frame", p, (u, v, d) => P(u, v, high - d), high - low, true);
  const rect = (u0: number, u1: number, v0: number, v1: number): Profile => [
    u0,
    u1,
    v0,
    v1,
    v0,
    v1,
  ];
  const D = o.postDepth / 2;
  for (const q of [-1, 1] as const) {
    const u = (q * o.postSeparation) / 2;
    box(
      q < 0 ? "upright.a" : "upright.b",
      rect(u - o.postWidth / 2, u + o.postWidth / 2, -D, D),
      o.footRise,
      end,
    );
  }
  for (const [i, r] of o.ties.entries()) {
    if (
      !(
        r.y >= o.footRise &&
        r.height > 0 &&
        r.y + r.height <= end &&
        r.depth > 0 &&
        r.depth <= o.postDepth
      )
    )
      throw new RangeError("Invalid column cross tie");
    const middle = (o.postSeparation - o.postWidth) / 2;
    box("tie.t" + i, rect(-middle, middle, -r.depth / 2, r.depth / 2), r.y, r.y + r.height);
  }
  box("bearing", rect(-high, high, -high, high), end, o.deckUnderside);
}
