import { parseDurableId } from "@scenurgy/contracts";
import type { CurveCut } from "@scenurgy/generation/routes/curved-strip";
import {
  clippedPatchElevation,
  type Face,
  type Point,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import { literalScale as L } from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  buildCurveRetainingBed,
  curveBearingWindow,
  type CurveBedLod,
} from "@scenurgy/settlement-pack/transport/swept-bed";
import { densePageBytes, frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import type { projectInterchange, projectRoadway } from "@scenurgy/routes-pack/roadway";
import type { SiteContactSource } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  splitWetCourse,
  isWetCourseSurface,
  splitGroundSheet,
} from "../../../apps/client/rendering/site/transport/streams";
import {
  Survey,
  box,
  full,
  type Section,
} from "../../../apps/client/composition/transport/collector-span/native";

// Independent test fixture: these three contiguous page deliveries have
// already passed the retained-arm and stock checks. We ask for no new page.
export interface ColdPage {
  readonly p: Cell;
  readonly charge: number;
  readonly near: SiteGeometry;
  readonly far: SiteGeometry;
  readonly body: SiteContactSource;
}
type Pages = readonly [ColdPage, ColdPage, ColdPage];
type Ramp = ReturnType<typeof projectRoadway>;
type Slab = ReturnType<typeof projectInterchange>;
type Sign = 1 | -1;

/** The first ground facet belongs to its low sample, NOT to the visible
 * pavement at its centre. In the middle frame the first half-station must
 * therefore be paid to the low hub's page, not filled from an extrapolation. */
export function dryWindow(s: Section, pages: Pages, reach: number, signal: AbortSignal) {
  const pitch = 2 * (s.walk + s.lane),
    outer = (frontierSide * pitch) / 2;
  const along = s.axis === 0 ? 0 : 1,
    other = along === 0 ? 1 : 0;
  const [low, mid, high] = pages;
  signal.throwIfAborted();
  if (
    ![low, mid, high].every(
      (p, i) =>
        p.p[along] === mid.p[along] + i - 1 &&
        p.p[other] === mid.p[other] &&
        p.body.owner === null &&
        p.p.every(Number.isSafeInteger) &&
        Number.isSafeInteger(p.charge) &&
        p.charge > 0 &&
        p.charge <= densePageBytes,
    ) ||
    !Number.isSafeInteger(pitch * 2) ||
    !Number.isSafeInteger(reach * 8) ||
    reach <= pitch / 2 ||
    reach >= outer ||
    Math.abs(s.center) + pitch > outer
  )
    return;
  const test = new Survey();
  const pieces = [
    { owner: low, cuts: [box(s, outer, outer + pitch / 2)] },
    {
      owner: mid,
      cuts: [box(s, -outer + pitch / 2, -outer + reach), box(s, outer - reach, outer)],
    },
  ];
  for (const { owner, cuts } of pieces) {
    const first = cuts[0],
      last = cuts.at(-1);
    if (!first || !last) return;
    const bounds = { ...first, x1: last.x1, z1: last.z1 };
    for (const view of [owner.near, owner.far]) {
      const hasWet = view.batches.some((b) =>
        b.parts.some((p) => isWetCourseSurface(b.material, p.part)),
      );
      const wet = hasWet ? splitWetCourse(view, owner.body, signal) : undefined;
      const ground = wet?.ground ?? splitGroundSheet(view, owner.body);
      if (!ground || (hasWet && !wet)) return;
      if (wet) {
        const fluid = test.read(wet.fluid, bounds);
        if (!fluid || fluid.faces.some((f) => cuts.some((c) => clippedPatchElevation(f, c))))
          return;
      }
      for (const m of [ground.geometry, ground.collision]) {
        const soil = test.read(m, bounds);
        if (!soil || !cuts.every((c) => full(soil.faces, c, s.bed))) return;
      }
    }
  }
  return {
    pitch,
    outer,
    reach,
    s,
    pages,
    remaining: test.remaining,
    ground: pieces.map(({ owner, cuts }) => ({ page: owner.p, cuts })),
  };
}
type Dry = NonNullable<ReturnType<typeof dryWindow>>;

/** Keep all true vertices, including the longitudinal shift due to a
 * nonvertical Routes depth. No resampling or centre-line interpolation. */
function supports(s: Section, d: Sign, faces: readonly Face[]) {
  const y = s.axis === 2 ? 0 : 2;
  const edge = (s.axis === 2 ? d : -d) * (s.lane + s.walk);
  const stations = new Map<number, number>();
  for (const face of faces)
    for (const p of face.points) {
      if (p[y] !== (s.center - edge) * L && p[y] !== (s.center + edge) * L) return;
      const z = p[s.axis];
      if (stations.has(z) && stations.get(z) !== p[1]) return;
      stations.set(z, p[1]);
    }
  if (stations.size < 2 || stations.size > 61 || faces.length !== 2 * (stations.size - 1)) return;
  return [...stations].sort(([a], [b]) => d * (a - b)).map(([z, h]) => cut(s, d, z / L, h / L));
}

function cut(s: Section, d: Sign, along: number, height: number): CurveCut {
  const edge = (s.axis === 2 ? d : -d) * (s.lane + s.walk);
  const at = (u: number): Point =>
    s.axis === 2 ? [s.center + u, height, along] : [along, height, s.center + u];
  return [at(-edge), at(edge)];
}

// Preserve winding and disallow duplicated or absent body triangles. A
// visible retaining roof is never itself evidence of physical support.
function signatures(faces: readonly Face[], sign: Sign) {
  return faces
    .filter((f) => f.normal[1] * sign > 0)
    .map((f) => {
      const [a, b, c] = f.points.map((p) => p.join(",")) as [string, string, string];
      const q = sign === 1 ? [a, b, c] : [a, c, b];
      const start = q.indexOf([...q].sort()[0] ?? "");
      return [...q.slice(start), ...q.slice(0, start)].join(";");
    })
    .sort()
    .join("|");
}
function physical(m: Slab | Ramp): RouteMesh | undefined {
  const count = m.contact.length / 3;
  if (count > 65535 || count % 3) return;
  return { positions: m.contact, indices: Uint16Array.from({ length: count }, (_, i) => i) };
}
const bytes = (b: RouteMesh & { normals?: Float32Array }) =>
  b.positions.byteLength + b.indices.byteLength + (b.normals?.byteLength ?? 0);

/** Forecast ONLY. No grant to disturb the verified cold stock, no claim
 * of real excavated soil, no change to a World packet. The two hub pages
 * keep their old charges. The central page also escrows the complete raw
 * proposal buffers without counting any deletion of original geometry.
 * @param input - Existing survey, measured packed deck and both dry runs.
 * @returns Both supports and the cost, or no partial result at all. */
export function dryDesign(input: {
  readonly window: Dry;
  readonly ramps: readonly [Ramp, Ramp];
  readonly deck: Slab;
  readonly deckBed: number;
  readonly seat: number;
  readonly level: CurveBedLod;
  readonly excavationMm: number;
  readonly cap: number;
  readonly signal: AbortSignal;
}) {
  const {
    window: { s, pages, remaining, outer, reach, ground },
    deck,
    deckBed,
    ramps,
    level,
    seat,
    excavationMm,
    cap,
    signal,
  } = input;
  signal.throwIfAborted();
  if (
    !Number.isSafeInteger(excavationMm) ||
    excavationMm % 125 ||
    excavationMm < 0 ||
    excavationMm > 500 ||
    !Number.isSafeInteger(cap) ||
    cap < 0 ||
    cap > densePageBytes ||
    !Number.isSafeInteger(seat * 8) ||
    seat < 0.25 ||
    seat > 1.5 ||
    !Number.isFinite(deckBed) ||
    deckBed - s.bed < 0.125 ||
    deckBed - s.bed > 1
  )
    return;
  const end = outer - reach + seat,
    survey = new Survey();
  survey.remaining = remaining;
  if (end <= seat) return;
  const corridor = box(s, -outer, outer);
  const nativeDeck = physical(deck),
    visualDeck = deck.meshes.find((m) => m.material === "routes:slab");
  if (!nativeDeck || !visualDeck) return;
  const floor = survey.read(nativeDeck, corridor),
    visual = survey.read(visualDeck, corridor);
  if (!floor || !visual) return;
  const frame = parseDurableId("detached:" + pages[1].p.join(":") + ":" + String(s.axis), "");
  const bodies = [];
  for (const d of [1, -1] as const) {
    const ramp = d === 1 ? ramps[0] : ramps[1];
    const fill = (a: number, b: number) => box(s, Math.min(a, b), Math.max(a, b));
    const hub = -d * outer,
      lip = -d * end,
      stop = lip + d * seat;
    const landing = fill(lip, stop),
      run = fill(hub, lip);
    if (!full(visual.faces, landing, deckBed, -1) || !full(floor.faces, landing, deckBed, -1))
      return;
    const native = physical(ramp),
      shell = ramp.meshes.find((m) => m.material === "routes:base");
    if (!native || !shell) return;
    const body = survey.read(native, run),
      skin = survey.read(shell, run);
    if (
      !body ||
      !skin ||
      body.examined !== body.faces.length ||
      skin.examined !== skin.faces.length
    )
      return;
    const boundary = body.faces.filter((f) => f.normal[1] < 0);
    const key = signatures(boundary, -1);
    if (!key || key !== signatures(skin.faces, -1)) return;
    const rampCuts = supports(s, d, boundary);
    if (!rampCuts || rampCuts[0]?.[0][s.axis] !== hub || rampCuts.at(-1)?.[0][s.axis] !== lip)
      return;
    // The shared retaining stock requires >=125 mm of body below the
    // lowest actual point. Do not pretend the old ground is that deep.
    const lowest = body.minM[1],
      cutDepth = Math.ceil(8 * (s.bed + 0.125 - lowest)) / 8;
    if (cutDepth < 0 || cutDepth * 1000 > excavationMm) return;
    for (const [role, soffit, bedM, area] of [
      ["ramp", rampCuts, s.bed - cutDepth, run],
      ["seat", [cut(s, d, lip, deckBed), cut(s, d, stop, deckBed)], s.bed, landing],
    ] as const) {
      const id = parseDurableId(frame + ":" + String(d) + ":" + role, "");
      const spec = { id, frame, soffit, bedM };
      if (!curveBearingWindow(spec)) return;
      const stock = buildCurveRetainingBed(spec, level);
      const [draw] = stock.geometry,
        [solid] = stock.collision;
      for (const mesh of [draw, solid]) {
        const hit = survey.read(mesh, area);
        if (!hit || hit.examined !== hit.faces.length || !full(hit.faces, area, bedM, -1)) return;
        if (role === "ramp" ? signatures(hit.faces, 1) !== key : !full(hit.faces, area, deckBed))
          return;
      }
      bodies.push({ stock, role, depth: s.bed - bedM, typedBytes: bytes(draw) + bytes(solid) });
    }
  }
  const supportBytes = bodies.reduce((n, b) => n + b.typedBytes, 0);
  const routeBytes = [...ramps, deck].reduce(
    (n, r) => n + r.contact.byteLength + r.meshes.reduce((q, m) => q + bytes(m), 0),
    0,
  );
  const charges = pages.map((p, i) => p.charge + (i === 1 ? supportBytes + routeBytes : 0));
  if (charges.some((q) => q > cap)) return;
  return {
    frame,
    bodies,
    ground,
    supportBytes,
    routeBytes,
    charges,
    examined: 8192 - survey.remaining,
  };
}
