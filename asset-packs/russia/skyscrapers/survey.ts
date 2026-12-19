import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import type { Skyscrapers } from "./parameters";
import { block, site } from "./plates";
import { towerPlan } from "./fit";
import { concourse, occupiedStage } from "./interior";
import { loft } from "./loft";
import { podium, details } from "./details";

/** @param p - Validated fabrication dimensions. @param seed - Stable pane lots.
 * @param level - Distance schedule, 0 nearest. @param interactive - Models.
 * @param signal - Cancellation at deck boundaries. @param quality - Near tier.
 * @param fracture - Bundle glass into storey leaves for opt-in damage.
 * @returns One survey. Distance and materials do not affect the foundation. */
export function surveySkyscrapers(
  p: Skyscrapers,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
  fracture = false,
): BuildingSurvey {
  signal?.throwIfAborted();
  const tier = { eco: 2, standard: 3, high: 4, ultra: 5 }[quality];
  if (!tier || ![0, 1, 2].includes(level)) throw Error("Invalid skyscraper detail");
  const d = new Draft(level, seed, interactive),
    plan = p.interior ? towerPlan(p, signal) : undefined,
    base = plan?.base ?? site(p),
    ctx = { p, d, q: level ? 2 - level : tier, individual: !!plan || (interactive && !fracture) },
    bearings: BuildingSurvey["bearings"][number][] = plan ? [] : [podium(ctx, base)];
  const entries = plan ? [concourse(d, p, plan)] : [];
  for (const s of base.shafts) {
    d.group(s.id, "Shaft", [s.x, s.podium, s.z], "building", p.use);
    for (let k = 0; k < s.tiers; k++) {
      signal?.throwIfAborted();
      const b = block(p, s, k);
      d.group(b.id, "TowerBlock", [b.x, b.bottom, s.z], s.id, p.use);
      loft(ctx, b);
      details(ctx, b);
      if (plan) {
        const shaft = plan.shafts[s.index],
          stage = shaft?.stages[k];
        if (!shaft || !stage) throw Error("Missing fitted tower");
        occupiedStage(d, p, shaft, stage, signal);
        continue;
      }
      bearings.push({
        id: b.id + ".core",
        center: [b.x, (b.top + b.bottom) * 0.5, s.z],
        size: [2 * b.w, b.top - b.bottom, 2 * b.d],
      });
    }
  }
  return { d, bearings, area: base.width * base.depth, entries };
}
