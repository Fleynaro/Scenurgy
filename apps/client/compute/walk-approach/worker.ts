import { decodeAssetRecipeRecord } from "@scenurgy/asset-sdk";
import { decodeBoundedJson, parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { verifyBuiltDryLanding } from "@scenurgy/settlement-pack";
import { reopenWalkApproachSource } from "@scenurgy/settlement-pack/specialists";
import type { Telemetry } from "@scenurgy/telemetry";
import type { AssetBinding } from "@scenurgy/world";
import { installedSiteReader } from "../../composition/site-installation";
import { walkApproachCatalog } from "../../composition/site/walk-approach.edition";
import { readSiteSurfaces } from "../../rendering/site/physical-surfaces";
import { packetHash, payload } from "../site/packet";
import { record } from "../site/wire";
import { walkBuffers } from "./reply";
import {
  walkContactBytes,
  walkGeometryBytes,
  walkInput,
  walkProfile,
  walkReadbackBytes,
  type WalkWork,
} from "./wire";

function vector(v: unknown, size: 3): v is Vec3;
function vector(v: unknown, size: 4): v is readonly [number, number, number, number];
function vector(v: unknown, size: 3 | 4): boolean {
  return Array.isArray(v) && v.length === size && v.every(Number.isFinite);
}

function binding(v: unknown): AssetBinding {
  if (
    !record(v) ||
    Object.keys(v).length !== 5 ||
    v.schemaVersion !== 1 ||
    !record(v.pose) ||
    Object.keys(v.pose).length !== 2 ||
    !vector(v.pose.position, 3) ||
    !vector(v.pose.rotation, 4)
  )
    throw Error("Invalid scoped walk binding");
  return {
    schemaVersion: 1,
    owner: parseDurableId(v.owner, "/walk/owner"),
    frame: parseDurableId(v.frame, "/walk/frame"),
    pose: { position: v.pose.position, rotation: v.pose.rotation },
    recipe: decodeAssetRecipeRecord(v.recipe),
  };
}

/** An installed pure compute reader. It receives neither approval, camera
 * state, a supplied profile nor any live World authority. One verified
 * asset pair produces both physical and optical streams or no delivery. */
export async function executeWalkWork(work: WalkWork, telemetry: Telemetry, signal: AbortSignal) {
  const span = telemetry.start("walk-approach.worker", {}, telemetry.extract(work.trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    if (
      work.packet.byteLength > walkInput.maxBytes ||
      (await packetHash(work.packet)) !== work.hash
    )
      throw Error("Changed walk packet");
    const raw = decodeBoundedJson(
      new TextDecoder("utf-8", { fatal: true }).decode(work.packet),
      walkInput,
    );
    if (
      !record(raw) ||
      Object.keys(raw).length !== 4 ||
      raw.catalog !== walkApproachCatalog ||
      !Array.isArray(raw.nonce) ||
      raw.nonce.length !== 4 ||
      !raw.nonce.every(
        (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 0xffffffff,
      )
    )
      throw Error("Unlinked walk packet edition");
    const ground = binding(raw.ground),
      subject = binding(raw.subject);
    const construction = ground.recipe.construction;
    if (
      !record(construction) ||
      !record(construction.plan) ||
      typeof construction.plan.size !== "number"
    )
      throw Error("Missing bound walk survey");
    const kit = await installedSiteReader(walkApproachCatalog);
    signal.throwIfAborted();
    if (!kit || kit.metadata.lock !== raw.catalog) throw Error("Unlinked walk reader");
    // Reuse exactly the supported local Site wire schema rather than a
    // second shallow parser for terrain, roles, options or geometry metadata.
    const checked = payload(
      {
        op: "geometry",
        catalog: raw.catalog,
        request: construction.request,
        plan: construction.plan,
        detail: "near",
        begin: 0,
        end: construction.plan.size,
        firstSurface: 0,
      },
      kit,
    );
    if (checked.op !== "geometry") throw Error("Unexpected walk survey");
    const { plan, request } = checked;
    const native = await reopenWalkApproachSource(
      kit,
      ground,
      subject,
      request,
      plan,
      { geometryBytes: walkGeometryBytes, readbackBytes: walkReadbackBytes },
      signal,
    );
    if (signal.aborted) signal.throwIfAborted();
    const solids = await readSiteSurfaces(native.near, plan, signal, undefined, walkContactBytes);
    if (!solids) throw Error("Missing complete rigid walk source");
    const mesh = { near: native.near, far: native.far, contacts: solids.contacts };
    const measured = verifyBuiltDryLanding(plan, mesh, native.local, native.profile);
    if (measured.kind !== "Measured") throw Error("Unproved worker walk coverage");
    // CPU slices are bounded. Give an already posted cancel its turn before
    // making any buffers visible outside the Worker realm.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
    const transfer = walkBuffers(mesh);
    span.setAttribute(
      "scenurgy.walk.bytes",
      transfer.reduce((n, b) => n + b.byteLength, 0),
    );
    status = "ok";
    return {
      output: {
        kind: "site.walk-approach.result",
        profile: walkProfile,
        hash: work.hash,
        traceId: span.spanContext().traceId,
        catalog: kit.metadata.lock,
        source: ground.recipe.digest,
        subject: subject.recipe.digest,
        mesh,
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
