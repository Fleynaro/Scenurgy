import { author, canonicalJson } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { furnishing } from "../../../apps/client/player/capabilities/furnishing.player";

/**
 * @param variant - A single form change, or two incompatible hard Director roots.
 * @returns A separately reviewed public command, without selecting poses or owner IDs.
 * Each sibling gets an independent empty World. Reusing the input address here
 * keeps the orientation field the only semantic delta between the two form cases.
 */
export async function readingRoom(variant: "Face away" | "Face table" | "conflict") {
  const primary = await furnishing.author(
    "91275361",
    "7250cd72-d964-4cf3-a6f3-ead2e1dabcf2",
    new Map([
      ["seat-count", "5"],
      ["base-style", "trestle"],
      ["seat-style", "upholstered"],
      ["wood", "oak"],
      ["accent", "walnut"],
      ["orientation", variant === "conflict" ? "Face table" : variant],
    ]),
  );
  if (variant !== "conflict") return primary;
  // Two mandatory opposites cannot be satisfied by suppressing a default.
  // Both refer to the *same* assignment and use the normal Director review.
  const source = JSON.parse(primary.command) as GenerationDraft;
  const station = author.ref("worktop"),
    member = author.ref("seat1");
  return furnishing.review(
    primary,
    canonicalJson({
      ...source,
      constraints: [
        ...source.constraints,
        author.require("toward", p.toward, station, member),
        author.require("away", p.away, station, member),
      ],
    }),
  );
}
