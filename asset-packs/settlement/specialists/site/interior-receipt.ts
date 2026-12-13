import type { SitePlacement, SitePlan } from "../../site/model";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { SiteGeometry, SiteMaterial, SitePoint } from "../../builders/site/stream";
import type { Delivered } from "../../builders/site/attribution";
import { placedStockFrame } from "../../builders/site";
import { admitsInset } from "../../site/interior-phase";

type View = Pick<SitePlan, "placed" | "cellSize" | "size">;
const issued = new WeakMap<Delivered, { plan: View; check: (mesh: Delivered) => void }>();

/** @param mesh - Actual zero-copy join approved by the local reader.
 * @param plan - Issuing plan, not a second list of matching owner labels.
 * @returns Nothing. Recheck mutable streams before physics or optical use.
 * Worlds without a sampled dependent need neither a ticket nor new data. */
export function checkInteriorReceipt(mesh: SiteGeometry, plan: View) {
  const ticket = issued.get(mesh);
  if (!ticket) {
    if (plan.placed.some((p) => p.interiorInset)) throw Error("Missing sampled interior receipt");
    return;
  }
  if (ticket.plan !== plan) throw Error("Foreign sampled interior pose");
  ticket.check(mesh);
}

/** Record independent triangle corners in material order. A renderer can
 * split a row or share indices, but cannot change any indexed vertex of
 * these owners. Allocate one short charged block at a time, never a whole
 * second scene. All corners are Float32 just like the receiving mesh. */
const stride = 9 * 32;
interface Tape {
  readonly chunks: Float32Array[];
  written: number;
  at: number;
}

/** @param plan - Exact verified integer anchors and optional inset markers.
 * @param stock - Same installation used for the independent near/far fit.
 * @param detail - One requested contact stream. @param limit - Remaining
 * shared readback allowance, ultimately shared with optical and ordinal data.
 * @returns A scoped proof over the room shell, supporting plate, siblings
 * and moved body. An unchanged chair alone cannot prove no wall moved into
 * it. Keep all unrelated rooms on the original label-only path. */
export function collectInteriorReceipt(
  plan: SitePlan,
  stock: SiteStockRegistry,
  detail: SiteGeometry["detail"],
  limit: number,
) {
  if (!plan.placed.some((p) => p.interiorInset)) return;
  const owners = new Set<string>();
  for (const p of plan.placed)
    if (p.interiorInset) {
      if (!p.bay || !admitsInset(p, stock)) throw Error("Unbound interior sampling");
      owners.add(p.bay.owner);
    }
  let bytes = 0;
  function debit(n: number) {
    bytes += n;
    if (bytes > limit) throw Error("Site interior receipt budget");
  }
  const targets = new Map<
    string,
    {
      place: SitePlacement;
      pose: string;
      point: (v: SitePoint) => SitePoint;
      rows: Map<SiteMaterial, Tape>;
    }
  >();
  const pose = (p: SitePlacement) =>
    JSON.stringify([
      p.id,
      p.form,
      p.bay?.owner,
      p.at,
      p.y,
      p.turn,
      p.interiorInset,
      p.joint?.inset,
    ]);
  for (const p of plan.placed) {
    if (!owners.has(p.id) && (!p.bay || !owners.has(p.bay.owner))) continue;
    const key = pose(p);
    debit(224 + 2 * key.length);
    const frame = placedStockFrame(plan, p, {
      detail,
      face() {
        throw Error("Interior transform only");
      },
    });
    targets.set(p.id, { place: p, pose: key, point: (v) => frame.point(v), rows: new Map() });
  }
  for (const id of owners) if (!targets.has(id)) throw Error("Missing interior host");

  function corner(t: Tape, v: SitePoint) {
    if (t.written % stride === 0) {
      debit(48 + stride * 4);
      t.chunks.push(new Float32Array(stride));
    }
    const block = t.chunks.at(-1);
    if (!block) throw Error("Missing interior receipt block");
    block.set(v, t.written % stride);
    t.written += 3;
  }
  function record(owner: string, material: SiteMaterial, points: readonly SitePoint[]) {
    const target = targets.get(owner);
    if (!target) return;
    let row = target.rows.get(material);
    if (!row) {
      debit(96);
      row = { chunks: [], written: 0, at: 0 };
      target.rows.set(material, row);
    }
    const [a, b] = points;
    if (!a || !b || points.length < 3) throw Error("Invalid interior face");
    const anchor = target.point(a);
    let prior = target.point(b);
    for (let i = 2; i < points.length; i++) {
      const next = points[i];
      if (!next) throw Error("Missing interior vertex");
      const v = target.point(next);
      corner(row, anchor);
      corner(row, prior);
      corner(row, v);
      prior = v;
    }
  }

  // Retain the approved buffers by identity as well. An equal clone of an
  // index buffer no longer carries the sealed optical or collision policy.
  const draws = new WeakMap<Delivered["batches"][number]["indices"], Float32Array>();
  const width = plan.cellSize,
    size = plan.size;
  function compare(mesh: Delivered, first = false) {
    if (mesh.detail !== detail || plan.cellSize !== width || plan.size !== size)
      throw Error("Wrong interior frame");
    let count = 0;
    for (const p of plan.placed) {
      const target = targets.get(p.id);
      if (!target) continue;
      if (p !== target.place || pose(p) !== target.pose) throw Error("Changed interior pose");
      count++;
      for (const row of target.rows.values()) row.at = 0;
    }
    if (count !== targets.size) throw Error("Wrong interior owners");
    for (const batch of mesh.batches) {
      for (const part of batch.parts) {
        const target = part.owner !== null ? targets.get(part.owner) : undefined;
        if (!target) continue;
        const row = target.rows.get(batch.material);
        const { positions } = batch as { readonly positions?: Float32Array };
        if (!row || !(positions instanceof Float32Array)) throw Error("Missing interior stream");
        if (
          !Number.isSafeInteger(part.firstFace) ||
          !Number.isSafeInteger(part.faceCount) ||
          part.firstFace < 0 ||
          part.faceCount < 1 ||
          3 * (part.firstFace + part.faceCount) > batch.indices.length
        )
          throw Error("Invalid interior face range");
        if (first) draws.set(batch.indices, positions);
        else if (draws.get(batch.indices) !== positions) throw Error("Replaced interior stream");
        for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i++) {
          const index = batch.indices[i];
          const block = row.chunks[Math.floor(row.at / stride)];
          const offset = row.at % stride;
          if (
            index === undefined ||
            !block ||
            row.at >= row.written ||
            positions[3 * index] !== block[offset] ||
            positions[3 * index + 1] !== block[offset + 1] ||
            positions[3 * index + 2] !== block[offset + 2]
          )
            throw Error("Displaced interior contact");
          row.at += 3;
        }
      }
    }
    for (const target of targets.values()) {
      if (!target.rows.size) throw Error("Unobserved interior owner");
      for (const row of target.rows.values())
        if (row.at !== row.written) throw Error("Incomplete interior contact");
    }
  }
  return {
    record,
    get bytes() {
      return bytes;
    },
    bind(mesh: Delivered) {
      if (issued.has(mesh)) throw Error("Reused interior receipt");
      compare(mesh, true);
      return () => issued.set(mesh, { plan, check: compare });
    },
  };
}
