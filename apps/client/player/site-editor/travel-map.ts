import { journeyFeedback, type JourneyEnds } from "./endpoints";
import { siteVectorCells } from "@scenurgy/settlement-pack";
import type { SiteSketch, SketchCourse, SketchPassage } from "@scenurgy/settlement-pack";
import type { MapReview } from "./vector-review";

/** @param s - Author's survey, not an inferred street graph.
 * @param road - Committed coverage. @param p - Explicit interval.
 * @returns Ordered grid indices for the exact slice. The painter's union
 * loses direction at bends. Reuse its metre DDA per segment rather than
 * assuming an integer approximation has the same corner ties. */
function stations(s: SiteSketch, road: SketchCourse, p: SketchPassage) {
  const result: number[] = [];
  const direction = Math.sign(p.last - p.first);
  for (let i = p.first; i !== p.last; i += direction) {
    const a = road.vertices[i],
      b = road.vertices[i + direction];
    if (!a || !b) return [];
    const cells = [...siteVectorCells(s, { ...road, vertices: [a, b] })];
    if (cells[0] !== a[1] * s.size + a[0]) cells.reverse();
    if (result.length) cells.shift();
    result.push(...cells);
  }
  return result;
}

/** @param ends - Installed endpoint eligibility for measured sections only.
 * @returns A bounded local overlay and conservative conflict check.
 * A possible three-cell start is not a promise of grade, room, deck
 * assignment, direction, geometry or a native walkable path. */
export function createTravelReview(ends?: JourneyEnds) {
  let previous:
    | { road: SketchCourse; interval: SketchPassage; size: number; step: number; path: number[] }
    | undefined;
  return (
    s: SiteSketch,
    masks: MapReview["cells"],
    paint: MapReview["paint"],
    issues: string[],
  ) => {
    const trip = s.links.find((l) => l.along);
    const interval = trip?.along;
    const road = interval && s.courses?.find((c) => c.id === interval.course && c.layer === "road");
    if (
      road &&
      (!previous ||
        previous.road !== road ||
        previous.interval !== interval ||
        previous.step !== s.cellSize ||
        previous.size !== s.size)
    ) {
      previous = {
        road,
        interval,
        size: s.size,
        step: s.cellSize,
        path: stations(s, road, interval),
      };
    }
    const section = interval && road ? previous?.path : undefined;
    let sectionIssue: string | undefined;
    if (section && new Set(section).size !== section.length) {
      sectionIssue =
        "The required road section revisits a cell. Choose a shorter section or change the course.";
      issues.push(sectionIssue);
    }
    if (ends && trip) {
      const { issue } = journeyFeedback(s, trip, ends);
      if (issue) {
        issues.push(issue);
        sectionIssue ??= issue;
      }
    }
    for (const deck of s.decks ?? []) {
      const allowed = deck.zones.map((id) => masks.get("zone." + id));
      const open = (i: number) =>
        allowed.every((mask) => mask?.has(i)) && paint.get(i)?.road !== 0 && !paint.get(i)?.exclude;
      const follows = trip?.via === deck.id ? section : undefined;
      // At least one wet station must have two open neighbours in a
      // straight line. For a mandatory road the three must be consecutive
      // on that section, never merely present somewhere along the stroke.
      const possible = follows
        ? follows.some((i, index) => {
            const a = follows[index - 1],
              b = follows[index + 1];
            return (
              a !== undefined &&
              b !== undefined &&
              i - a === b - i &&
              open(a) &&
              open(i) &&
              open(b) &&
              paint.get(i)?.water !== 0
            );
          })
        : [...(allowed[0] ?? [])].some(
            (i) =>
              open(i) &&
              paint.get(i)?.water !== 0 &&
              ((i % s.size > 0 && i % s.size < s.size - 1 && open(i - 1) && open(i + 1)) ||
                (open(i - s.size) && open(i + s.size))),
          );
      if (!possible) {
        const detail =
          deck.id +
          (follows
            ? ": the required road section cannot fit this bridge and its landings in the selected regions."
            : ": no straight span fits its regions. Allow a channel and two open road approaches.");
        issues.push(detail);
        if (follows) sectionIssue ??= detail;
      }
    }
    return { ...(section && { section }), ...(sectionIssue && { sectionIssue }) };
  };
}
