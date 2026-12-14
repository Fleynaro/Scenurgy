import { hillsideLimits } from "@scenurgy/nature-pack/landscape";
import { contourField, contourLift } from "../../builders/site/contour";
import { elevation } from "../../builders/site/landscape";
import { Stock } from "../../builders/site/stream";
import { woodland } from "../../builders/site/woodland";
import type { SiteSurveySpecialist } from "../../site/assessment";
import type { Cell, SitePlan } from "../../site/model";

type CrownIssue =
  | {
      readonly reason: "Unsupported";
      readonly cause: "BuriedCrown";
      readonly at: Cell;
      readonly detail: "near" | "far";
      readonly depth: number;
    }
  | { readonly reason: "BudgetExceeded"; readonly cause: "CanopyInspection"; readonly at: Cell };

/** @param p - Complete retained post-state, never a partly rendered page.
 * @param fan - Direction-aware dry domain if installed.
 * @returns First observed severe dry pocket outside the 1.10 growth envelope.
 * The plan doesn't carry a licence to turn an authored forest into bare
 * rock. Reject the proposal instead of silently removing a resident.
 * This narrow screen does NOT certify arbitrary coverage over a water cut,
 * all triangle interiors, or autonomous pages not yet requested. */
export function hillsideIssue(p: SitePlan, fan?: "sectors/v1"): CrownIssue | undefined {
  const { size: n, tiles, cellSize: pitch } = p;
  const contours = contourField(p, 1);
  // A station spans at most .408 pitch before adaptation; either incident
  // axis can contribute to an uphill run. Inspect exceptional cliffs where
  // even the contracted square can climb the entire capped leader height.
  const cliff = hillsideLimits.leader / (2 * 0.408 * hillsideLimits.width);
  let left = 64; // bounded pairs of independent 244/low-face resident builds
  for (let z = 1; z < n - 1; z++)
    for (let x = 1; x < n - 1; x++) {
      const t = tiles[z * n + x];
      if (!t || t.water || t.excluded || t.road || t.bridge || !t.vegetation) continue;
      let high = t.y,
        dry = true;
      for (let j = -1; j <= 1; ++j)
        for (let i = -1; i <= 1; ++i) {
          const q = tiles[(z + j) * n + x + i];
          if (!q || q.water || q.road || q.bridge || q.excluded) dry = false;
          else high = Math.max(high, q.y);
        }
      if (!dry || high - t.y < cliff) continue;
      const at: Cell = [x, z];
      if (left-- === 0) return { reason: "BudgetExceeded", cause: "CanopyInspection", at };
      for (const detail of ["near", "far"] as const) {
        let depth = 0;
        const stock = new Stock(
          {
            detail,
            face(_owner, part, material, _color, corners) {
              if (material !== "leaf" || part.includes(":shrub:") || part.includes(":tuft:"))
                return;
              // Frame translation is centred on the retained survey; no material
              // transforms or proxy bounds are involved. Re-read only real leaves.
              for (const [u, h, v] of corners) {
                const a = u / pitch + (n - 1) / 2,
                  b = v / pitch + (n - 1) / 2;
                depth = Math.max(
                  depth,
                  elevation(p, a, b) + (contours ? contourLift(contours, a, b) : 0) - h,
                );
              }
            },
          },
          null,
          [0, 0, 0],
        );
        woodland(stock, p, x, z, t, at, elevation, "woodland/v5", contours, 1, fan);
        if (depth > 0.001)
          return { reason: "Unsupported", cause: "BuriedCrown", at, detail, depth };
      }
    }
  return;
}

/** The ordinary shared proof gate sees exactly the same independent
 * rejection during generation and receipt readback. No candidate edits.
 * @param version - Historical lock or current directional reader.
 * @param fan - Sector law used by the same resident edition. */
function inspection(version: string, fan?: "sectors/v1"): SiteSurveySpecialist {
  return {
    id: "habitat:canopy",
    version,
    description: "Check both resident tiers in extreme dry crown pockets",
    project(_request, plan) {
      const issue = hillsideIssue(plan, fan);
      if (!issue) return;
      return {
        goals: [],
        methods: new Map(),
        check: () => ({ kind: "Unresolved", reason: issue.reason }),
      };
    },
  };
}

export const hillsideAssessment = inspection("1.0.0");
export const shoulderAssessment = inspection("1.1.0", "sectors/v1");
