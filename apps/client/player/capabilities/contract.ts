import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { PlayerCapability, ReviewedPlayerRequest } from "@scenurgy/player-sdk";

export * from "@scenurgy/player-sdk";

/** An admitted draft and the independently installed adapter responsible for it. */
export interface EditablePlayerRequest {
  /** Host installation used to obtain the independent grant. */
  readonly capability: PlayerCapability;
  /** Source command and its checked root. */
  readonly request: ReviewedPlayerRequest;
}

/** @param request - Previously admitted bytes from a launch whose root has been consumed.
 * @returns An editable command for a fresh host-issued root. Replace only the three top-level
 * address strings. Authored references, revision preconditions, whitespace and exact decimal
 * tokens remain intact. All actions on these bytes must pass ordinary admission again. */
export function renewPlayerDraft(request: ReviewedPlayerRequest) {
  const suffix = crypto.randomUUID(),
    context = allocatePlayerDraft(request.seed, suffix);
  const address = new Map<string, string>([
    ["world", context.identity.world],
    ["timeline", context.identity.timeline],
    ["commandId", "player:generate-" + suffix],
  ]);
  let depth = 0,
    replacement: string | undefined;
  // Complete JSON strings are single tokens, including escaped quotes, brackets and keys.
  // Admission already checked the grammar and required each address to be a string.
  const command = request.command.replace(
    /("(?:[^"\\]|\\.)*")(\s*:)?|[{}[\]]/gu,
    (token: string, quoted: string | undefined, colon: string | undefined) => {
      if (quoted === undefined) depth += token === "{" || token === "[" ? 1 : -1;
      else if (depth === 1) {
        if (colon) replacement = address.get(JSON.parse(quoted) as string);
        else if (replacement !== undefined) {
          const value = JSON.stringify(replacement);
          replacement = undefined;
          return value;
        }
      }
      return token;
    },
  );
  return { context, command };
}
