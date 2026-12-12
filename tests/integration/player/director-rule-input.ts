import { siteType, supportRelation } from "@scenurgy/settlement-pack";
import { author } from "@scenurgy/contracts";
import type { Cell, SiteStyle } from "@scenurgy/settlement-pack";
import { incompatiblePin } from "./director-precision-input";

export const workInstruction =
  "Provide a place to work, and give the seat it requires a warm finish.";
export const conflictInstruction =
  "Provide a place to work and put its required seat inside the protected strip.";
export const paintAt: Cell = [2, 16];
export const warm: SiteStyle = { period: 0.29, richness: 0.83, hue: 38 };
export const workRole = { id: "workstation", type: siteType("work"), reuse: "new" } as const;
const member = author.variable("seat");
const unsafe = "unsafe-seat-location";

/** A literal test interpretation in terms of real installed operations. The
 * workstation's provider, pose and supporting seat are not supplied. */
export function seatRule(conflict: boolean, id = "local:refineSeat") {
  return {
    id,
    match: {
      type: siteType("rest"),
      as: "seat",
      within: { ref: workRole.id },
      via: supportRelation,
    },
    derive: [
      conflict
        ? author.require("pin", "site:at", member, author.shape(unsafe))
        : author.require("finish", "site:finish", member, warm.period, warm.richness, warm.hue),
    ],
  };
}

/** @param conflict - True proposes an explicit rule that conflicts only when
 * the Work provider derives its seat. @returns Owned edits, never World bytes. */
export function workInterpretation(conflict: boolean) {
  const text = conflict ? conflictInstruction : workInstruction;
  const source = { start: 0, end: text.length };
  return {
    kind: "proposal",
    assumptions: [],
    edits: [
      { target: "entities", value: workRole, source },
      {
        target: "constraints",
        value: author.require("work-service", "site:use.work", author.ref(workRole.id)),
        source,
      },
      ...(conflict
        ? [
            {
              target: "shapes",
              name: unsafe,
              value: {
                kind: "point",
                position: [(incompatiblePin[0] + 0.5) * 4, 0, (incompatiblePin[1] + 0.5) * 4],
              },
              source,
            },
          ]
        : []),
      { target: "rules", value: seatRule(conflict), source },
    ],
  };
}
