import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @param draws - The uncut optical streams of a fitted room.
 * @param peel - A decision over complete, stable semantic occurrences.
 * @returns Only the inspection index arrays change; the same vertex, UV,
 * finish, normal and per-feature slot ownership records remain in force. */
function layer(draws: readonly GalleryMesh[], peel: (part: string) => boolean) {
  return draws.flatMap((m) => {
    const kept = m.surfaces?.filter((r) => !peel(r.part));
    if (!kept?.length) return [];
    if (kept.length === m.surfaces?.length) return [m];
    const indices = m.indices.slice(
      0,
      kept.reduce((n, r) => n + r.indexCount, 0),
    );
    let next = 0;
    const surfaces = kept.map((r) => {
      indices.set(m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), next);
      const firstIndex = next;
      next += r.indexCount;
      return { ...r, firstIndex };
    });
    return [{ ...m, indices, surfaces }];
  });
}

/** @param draws - Fitted bay. @param closed - A closed launch gate must
 * remain legible. In an open bay remove the near outer lip and fascia.
 * Unlike a close-up cut, keep the load-carrying transverse gantries and the
 * lower wall belt, so neither the cranes nor the corridor mouths float. */
export function deckView(draws: readonly GalleryMesh[], closed: boolean) {
  return layer(
    draws,
    (part) =>
      /(?:^|\.)main\.roof\.(?:skin|sheet)(?:\.|$)/u.test(part) ||
      /(?:^|\.)main\.side\.starboard\.\d+\.upper(?:\.|$)/u.test(part) ||
      /^fixture\.tanks\.1(?:\.|$)/u.test(part) ||
      (!closed && /(?:^|\.)main\.forward(?:\.|$)/u.test(part)),
  );
}

/** The visor/belt is what distinguishes this room from a flat platform at
 * ship scale. Peel just the roof cassette, not the raked window perimeter. */
export const bridgeView = (draws: readonly GalleryMesh[]) =>
  layer(draws, (part) => /(?:^|\.)bridge\.roof(?:\.|$)/u.test(part));
