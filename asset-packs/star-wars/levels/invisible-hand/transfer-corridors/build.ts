import { need } from "./safe";
import { buildModule, type Run, type Socket } from "@scenurgy/levels-pack";
import { transferControls, type Detail, type TransferControls } from "./controls";
import { planTransferCorridor, lining, checkTransferRun, transferDegrees } from "./plan";
import { transferChart, type Bay } from "./chart";
import { Skin, type Kit } from "./surface";
import { servicePanel } from "./service-panel";
import { portalRib } from "./portal-rib";
import { shoulderGrille } from "./shoulder-grille";
import { inlayDeck } from "./inlay-deck";
import { ceiling } from "./crown";
import { assemble } from "./assembly";
export { verifyTransfer } from "./assembly";
export { planTransferCorridor, continueTransfer, checkTransferRun } from "./plan";
export { transferControls, serviceRun, type TransferControls, type Detail } from "./controls";
export { checkTransferMate, type Mount, type Kit } from "./surface";
export { transferCorridorSymbols } from "./identity";

/** @param run - Exact native Levels sweep, optionally taken from a larger
 * route plan. @param lod - Requested representation. @param changes -
 * Independent surface and panel controls. @returns Both end frames (the
 * neighbours' room orientations), real contacts and open passage ports. */
export async function buildTransferRun(
  run: Run,
  lod: Detail = 0,
  changes: Partial<TransferControls> = {},
) {
  checkTransferRun(run);
  // Report the admitted path, not the unqualified editor defaults. This
  // matters for an inherited remote socket or a pre-planned tapered arm.
  const c = transferControls({
    ...changes,
    lod,
    length: run.length,
    turn: transferDegrees(run.turn),
    rise: run.b.at[1] - run.a.at[1],
    stairs: !!run.steps,
    width: run.a.width,
    height: run.a.height,
    profile: run.a.profile,
    endWidth: run.b.width,
    endHeight: run.b.height,
    endProfile: run.b.profile,
  });
  const r = { ...run, finish: lining(c) },
    chart = transferChart(r),
    w = new Skin("transfer." + r.id, c, lod);
  const shell = await buildModule(r, 0, lod);
  const draws = w.render(() => {
    for (const [i, bay] of chart.bands.entries()) {
      const id = "bay." + String(i);
      portalRib(w, id + ".hoop", bay);
      for (const side of [-1, 1]) {
        const s = id + (side === 1 ? ".starboard" : ".port");
        servicePanel(w, s + ".panel", bay, side);
        shoulderGrille(w, s + ".grille", bay, side);
      }
      ceiling(w, id + ".roof", bay);
    }
    for (const [i, b] of chart.floors.entries())
      inlayDeck(w, "deck." + String(i), b, false, !!r.steps);
  });
  return { ...(await assemble(w, draws, shell)), run: r, entrance: r.a, exit: r.b, c };
}
/** @param lod - Visual detail. @param changes - Independent path and skin
 * edits. @param entrance - Source room socket. @returns A native open sweep. */
export async function buildTransferCorridor(
  lod: Detail = 0,
  changes: Partial<TransferControls> = {},
  entrance?: Socket,
) {
  return buildTransferRun(planTransferCorridor(changes, entrance), lod, changes);
}
/** @param kind - Individual, independently configurable kit item. @param lod -
 * Requested representation. @param changes - Geometry and finish controls.
 * @param receiving - Optional real curved/tapered bay and its side.
 * @returns Unmounted version with independently testable mating interface. */
export async function buildTransferPart(
  kind: Kit,
  lod: Detail = 0,
  changes: Partial<TransferControls> = {},
  receiving?: { bay: Bay; side: number },
) {
  const c = transferControls({ ...changes, lod }),
    w = new Skin("transfer." + kind, c, lod);
  const bay =
    receiving?.bay ??
    need(
      transferChart(
        planTransferCorridor({
          ...c,
          length: c.pitch,
          rise: 0,
          stairs: false,
          turn: 0,
          endWidth: c.width,
          endHeight: c.height,
          endProfile: c.profile,
        }),
      ).bands[0],
    );
  const side = receiving?.side ?? -1;
  if (side !== 1 && side !== -1) throw RangeError("A receiving side must be −1 or +1");
  const draws = w.render(() => {
    switch (kind) {
      case "panel":
        servicePanel(w, "panel", bay, side, true);
        break;
      case "grille":
        shoulderGrille(w, "grille", bay, side, true);
        break;
      case "deck":
        inlayDeck(w, "deck", bay, true);
        break;
      case "rib":
        portalRib(w, "rib", bay, true);
        break;
    }
  });
  return { ...(await assemble(w, draws)), c };
}
export { transferChart, type Bay } from "./chart";
