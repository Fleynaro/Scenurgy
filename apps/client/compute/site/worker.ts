import {
  fitFrontierBlocks,
  issuedDensePages,
  executeSiteOperation,
  SignedPlanTrace,
  checkDistricts,
  planSiteFrontier,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { siteForLock } from "../../composition/site-installation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import {
  record,
  regionalPageInputLimits,
  regionalPageProfile,
  regionalWindowProfile,
  type SiteJob,
} from "./wire";
import { buildRegionalPage } from "./regional-page-output";
import { planRegionalWindowField } from "./regional-window-plan";
import { examineRegionalTerrain } from "./regional-reconnaissance";
import { regionalWindowEnvelopeBytes } from "./regional-window-reply";
import { canonicalHash, canonicalJson, decodeBoundedJson, freezeData } from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { buildSiteRowPage, verifySite, type Cell } from "@scenurgy/settlement-pack";
import { trialRegionalCrossing } from "@scenurgy/settlement-pack/regional-discovery";
import { projectRegionalContinuation, siteSeed } from "@scenurgy/settlement-pack/specialists";
import type { Telemetry } from "@scenurgy/telemetry";
import { crossingBufferLimit } from "./crossing-intent";
import {
  geometryBytes,
  packetHash,
  payload,
  siteOutputBytes,
  frontierSource,
  frontierPacketBytes,
  frontierOwnerHeaderBytes,
  densePageBytes,
} from "./packet";

// One digest per immutable, deployment-owned installation in this worker.
// Never retain a plan, native buffer, World snapshot, mutable embedding kit or
// failed proof. A new worker or a new edition always performs a full audit.
const verified = new WeakMap<SiteInstallation, string>();

// A single signed survey per worker, not one map entry per address or visited World.
// This owns only a bounded decoded source and the compiled boundary graph. No output
// buffers survive transfer. The worker closes with its World; failed or externally
// linked jobs cannot install an entry or read one from another installation.
interface Region {
  readonly kit: SiteInstallation;
  readonly source: string;
  readonly field: SiteFrontier;
}
let region: Region | undefined;

/** No more than three already demanded owners share a transfer. Partition
 * the output budget before admitting even the first surface; the mesh writer
 * charges 32-bit indices and attribution before allocating their arrays. */
function groupPages(
  scope: Region,
  cells: readonly Cell[],
  transfer: ArrayBuffer[],
  signal: AbortSignal,
) {
  const { field } = scope;
  const unshared = issuedDensePages(field) ? densePageBytes : siteOutputBytes;
  const allowance = Math.min(unshared, Math.floor(siteOutputBytes / cells.length));
  // Every block reserves the largest exact header in this job before any
  // indexed geometry is allocated. The old uniform share is unchanged;
  // a tightly packed mixed group may take the existing split path instead.
  const header = Math.max(
    ...cells.map((cell) => frontierOwnerHeaderBytes(field.growth?.plots(cell).length ?? 0)),
  );
  const blocks = fitFrontierBlocks(field, cells, cells.length * (allowance - header), signal);
  if (!blocks) return;
  const pages = blocks.map((block) => {
    if (frontierPacketBytes(block.geometry) > allowance)
      throw Error("Grouped transfer allowance exceeded");
    return { ...block, source: scope.source };
  });
  // Do not transfer abandoned halves, even when just the last one failed.
  for (const page of pages)
    for (const b of page.geometry?.batches ?? [])
      for (const v of [b.positions, b.normals, b.colors, b.indices]) {
        if (!(v.buffer instanceof ArrayBuffer)) throw Error("Shared continuation storage");
        transfer.push(v.buffer);
      }
  return pages;
}

/** Verify the page identity and independently establish its whole-survey proof before touching native buffers.
 * @param job - Bounded transport. @param telemetry - Worker trace owner. @param signal - Job fence.
 * @returns One result with owned transferable buffers. An oversize strip is subdivided by the host. */
export async function executeSiteWork(
  job: SiteJob,
  telemetry: Telemetry,
  signal: AbortSignal,
  installation?: SiteInstallation,
) {
  const span = telemetry.start("site.worker", {}, telemetry.extract(job.trace));
  let outcome: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const portable = job.profile !== undefined;
    if (portable && job.packet.byteLength > regionalPageInputLimits.maxBytes)
      throw Error("Portable terrain source exceeds its byte allowance");
    if ((await packetHash(job.packet)) !== job.hash) throw Error("Mismatched site work digest");
    const raw = decodeBoundedJson(
      new TextDecoder("utf-8", { fatal: true }).decode(job.packet),
      portable ? regionalPageInputLimits : undefined,
    );
    if (!record(raw)) throw Error("Unlinked site packet edition or credit profile");
    const profile =
      raw.op === "frontier.regional-page"
        ? regionalPageProfile
        : raw.op === "frontier.regional-window"
          ? regionalWindowProfile
          : undefined;
    if (job.profile !== profile) throw Error("Unlinked site packet edition or credit profile");
    // A test or embedding host can supply its own independently linked installation.
    // It still cannot use an unpinned packet to authorize that installation's extensions.
    const kit = installation ?? (await siteForLock(raw.catalog));
    if (
      installation &&
      (raw.catalog === undefined ? (await siteForLock(undefined)).metadata.lock : raw.catalog) !==
        installation.metadata.lock
    )
      throw Error("Unlinked site packet edition");
    const input = payload(raw, kit);
    if (input.op === "geometry" && input.passage && !kit.promenades)
      throw Error("Unlinked course inspection");
    const compact = input.op === "frontier.read" || input.op === "frontier.group";
    if (!compact && input.request.crossings && !kit.reaches)
      throw Error("Unlinked site deck edition");
    if (!compact && input.request.items.some((item) => !kit.stock.form(item.form)))
      throw Error("Unlinked site packet stock");
    let value: unknown;
    const transfer: ArrayBuffer[] = [];
    if (input.op === "frontier.regional-page" || input.op === "frontier.regional-window") {
      const { recipe, intent, intentHash, request, plan, ir } = input;
      const origin =
        input.op === "frontier.regional-page" ? input.intent.scope.origin : input.intent.origin;
      const { digest, ...metadata } = recipe;
      const [sourceCheck, reviewed, originalCommand, seed] = await Promise.all([
        hashAssetRecipe(metadata),
        canonicalHash(intent),
        ir && canonicalHash(ir, { ...regionalPageInputLimits, maxBytes: 64 * 1024 }),
        siteSeed(origin.seed, kit.pin.version),
      ]);
      signal.throwIfAborted();
      if (
        sourceCheck !== digest ||
        reviewed !== intentHash ||
        (ir
          ? originalCommand !== recipe.dependencyFingerprint
          : input.op !== "frontier.regional-window" || !input.window.reconnaissance) ||
        seed !== request.seed
      )
        throw Error("Changed portable survey, charter or page identity");
      const charter = ir && projectRegionalContinuation(ir, kit, plan);
      // After charter proof, reconstruct a small field without installing
      // or reading the primary memo, another journal or a new owner.
      const field = () => {
        const found = planSiteFrontier(request, plan, kit.stock, kit);
        if (found.kind !== "Planned") throw Error("Invalid portable survey");
        return found;
      };
      if (input.op === "frontier.regional-window") {
        // A detached unchartered observation cannot silently bypass an
        // existing protected directive, or be decoded as an authored window.
        let readback;
        if (input.window.reconnaissance) {
          if (charter)
            throw Error("Unchartered terrain scout conflicts with the original directive");
          readback = await examineRegionalTerrain(origin, field(), digest, input.window, signal);
        } else {
          if (!charter || !("kind" in charter))
            throw Error("Window requires the retained scoped charter");
          readback = await planRegionalWindowField(charter, field(), digest, input.window, signal);
        }
        const packed = new TextEncoder().encode(
          canonicalJson(readback, {
            ...regionalPageInputLimits,
            maxBytes: regionalWindowEnvelopeBytes(input.window),
          }),
        ).buffer;
        signal.throwIfAborted();
        transfer.push(packed);
        value = { kind: "Window", source: digest, review: intentHash, packed };
      } else {
        if (
          !charter ||
          "kind" in charter ||
          canonicalJson(charter.regions) !== canonicalJson(input.intent.scope.regions)
        )
          throw Error("Page is not within the retained singleton charter");
        const block = buildRegionalPage(field(), input.intent, signal);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
        if (block)
          for (const draw of block.geometry?.batches ?? [])
            for (const stream of [draw.positions, draw.indices, draw.normals, draw.colors]) {
              if (!(stream.buffer instanceof ArrayBuffer)) throw Error("Shared portable stream");
              transfer.push(stream.buffer);
            }
        value = block
          ? { kind: "Page", source: digest, review: intentHash, block }
          : { kind: "BudgetExceeded", source: digest, review: intentHash };
      }
    } else if (input.op === "frontier.crossing") {
      // Portable inspection is intentionally incapable of installing,
      // replacing or depending on realm zero's ordinary signed source.
      const { recipe, review, reviewHash, request, plan, intent } = input;
      const { digest, ...owner } = recipe;
      const [stock, approval, seed] = await Promise.all([
        hashAssetRecipe(owner),
        canonicalHash(review),
        siteSeed(intent.scope.origin.seed, kit.pin.version),
      ]);
      signal.throwIfAborted();
      if (stock !== digest || approval !== reviewHash || seed !== request.seed)
        throw Error("Crossing review differs from the bound terrain owner");
      const field = planSiteFrontier(request, plan, kit.stock, kit);
      if (field.kind !== "Planned") throw Error("Invalid crossing source");
      let trial = await trialRegionalCrossing(intent.scope, field, digest, review.request, signal);
      // Tessellation is a bounded synchronous slice. Give an already queued
      // cancel its turn before ownership of any result can transfer.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
      if (trial.kind === "Candidate") {
        for (const { geometry } of trial.receipts)
          for (const b of geometry.batches)
            for (const v of [b.positions, b.normals, b.colors, b.indices]) {
              if (!(v.buffer instanceof ArrayBuffer)) throw Error("Shared preview storage");
              transfer.push(v.buffer);
            }
        if (transfer.length > crossingBufferLimit) {
          transfer.length = 0;
          trial = { kind: "Refused", reason: "BudgetExceeded" };
        } else {
          span.setAttribute("scenurgy.site.preview_samples", trial.samples);
          span.setAttribute("scenurgy.site.preview_mesh_bytes", trial.bytes);
        }
      }
      value = { reviewHash, source: digest, trial };
    } else if (input.op === "plan") {
      const decisions =
        input.request.frontages && span.isRecording() ? new SignedPlanTrace() : undefined;
      const assignment = await executeSiteOperation(
        kit,
        // Decoding gave this job its own plain-data snapshot. Freeze it before
        // any transient local geometry evidence can be reused across poses.
        freezeData(input.request),
        signal,
        input.observation,
        decisions,
      );
      if (assignment.kind === "Witness" && assignment.plan.feeders)
        span.setAttribute("scenurgy.site.dry_approaches", assignment.plan.feeders.length);
      if (assignment.kind === "Witness" && assignment.plan.tributary)
        span.setAttribute(
          "scenurgy.site.signed_spring_stations",
          assignment.plan.tributary.cells.length - 1,
        );
      if (assignment.kind === "Witness" && assignment.plan.avenue)
        span.setAttribute(
          "scenurgy.site.signed_street_stations",
          assignment.plan.avenue.cells.length - 2,
        );
      value = assignment;
      canonicalJson(value);
      signal.throwIfAborted();
      if (decisions)
        span.addEvent("site.signed-plan", {
          "scenurgy.site.signed.result":
            assignment.kind === "Witness" ? assignment.kind : assignment.reason,
          ...decisions.attributes(),
        });
    } else if (input.op === "frontier" || compact) {
      let next: Region | undefined;
      if (input.op === "frontier") {
        const field = planSiteFrontier(input.request, input.plan, kit.stock, kit);
        if (field.kind === "Unresolved") throw Error(field.detail);
        const source = await frontierSource(kit.metadata.lock, input.request, input.plan);
        signal.throwIfAborted();
        next = { kit, field, source };
      } else if (!installation && region?.kit === kit && region.source === input.source) {
        next = region;
      }
      span.setAttribute("scenurgy.site.frontier_read", compact);
      span.setAttribute("scenurgy.site.frontier_miss", !next);
      if (!next) {
        value = "source-missing";
      } else {
        const cells = input.op === "frontier.group" ? input.cells : [input.cell];
        const pages = groupPages(next, cells, transfer, signal);
        if (input.op === "frontier.group") {
          value = pages ?? "split";
          span.setAttribute("scenurgy.site.group_size", cells.length);
        } else {
          const block = pages?.[0];
          if (!block) throw Error("Continuation transfer allowance exceeded");
          value = block;
        }
        signal.throwIfAborted();
        if (!installation && input.op === "frontier") region = next;
      }
    } else {
      // Row splits and LOD changes depend on exactly the same geometry proof.
      // Derive its identity here, after packet admission: the sender cannot
      // supply a token or ask to omit any plan, role, cell or constraint. A
      // different slice still has its own authenticated transport identity.
      const proof = installation
        ? undefined
        : await canonicalHash({
            catalog: kit.metadata.lock,
            request: input.request,
            plan: input.plan,
          });
      signal.throwIfAborted();
      const reuse = proof !== undefined && verified.get(kit) === proof;
      span.setAttribute("scenurgy.site.reused_verification", reuse);
      if (!reuse) {
        if (
          !verifySite(input.request, input.plan, kit.stock) ||
          !checkDistricts(input.request, input.plan, kit)
        )
          throw Error("Unverified site recipe");
        if (proof !== undefined) verified.set(kit, proof);
      }
      const geometry = buildSiteRowPage(
        input.plan,
        input.detail,
        input.begin,
        input.end,
        {
          firstSurface: input.firstSurface,
          maxBytes: siteOutputBytes,
        },
        kit.stock,
      );
      if (geometry === "split") {
        span.setAttribute("scenurgy.site.geometry_split", true);
        value = geometry;
      } else {
        if (geometryBytes(geometry.batches) > siteOutputBytes)
          throw Error("Geometry page charge exceeded");
        // This content address authenticates a transfer, not a route. The host
        // still has to extract its own physical contact, measure and walk it.
        if (input.passage) {
          const { courseGeometryDigest } = await import(
            "@scenurgy/settlement-pack/specialists/course"
          );
          value = { geometry, digest: await courseGeometryDigest(input.passage, geometry) };
        } else value = geometry;
        for (const b of geometry.batches)
          for (const data of [b.positions, b.normals, b.colors, b.indices]) {
            if (!(data.buffer instanceof ArrayBuffer))
              throw Error("Shared storage cannot be transferred");
            transfer.push(data.buffer);
          }
      }
    }
    signal.throwIfAborted();
    span.setAttribute("scenurgy.site.operation", input.op);
    outcome = "ok";
    return {
      output: {
        kind: "site.result",
        version: 1,
        hash: job.hash,
        traceId: span.spanContext().traceId,
        value,
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
