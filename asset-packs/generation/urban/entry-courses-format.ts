/** Versioned opt-in visual data, independent of Gallery colour maps and meshes. */
export const ENTRY_TEXELS = 9;
export const ENTRY_BYTES = ENTRY_TEXELS * 4;
export const ENTRY_OWNER_LIMIT = 64;
/** Both live and staging owners share this scene cap, in addition to the lease ledger. */
export const ENTRY_SCENE_LIMIT = 128;

const pair = (a: Uint8Array, i: number) => (Number(a[i]) << 8) | Number(a[i + 1]);

/**
 * @param raw - One exact, privately owned linear RGBA8 atlas, one frontage per scanline.
 * @returns Count of checked rows (not the number of authored floors), or zero on malformed data.
 */
export function entryAtlasRows(raw: unknown): number {
  if (
    !(raw instanceof Uint8Array) ||
    !(raw.buffer instanceof ArrayBuffer) ||
    raw.byteLength !== raw.buffer.byteLength ||
    !raw.length ||
    raw.length % ENTRY_BYTES ||
    raw.length > ENTRY_BYTES * ENTRY_OWNER_LIMIT
  )
    return 0;
  for (let h = 0; h < raw.length; h += ENTRY_BYTES) {
    const pitch = Number(raw[h + 3]);
    if (raw[h] !== 1 || pitch < 1 || pitch > 12) return 0;
    let any = false;
    for (let row = 0; row < 2; row++) {
      const mode = Number(raw[h + 1 + row]);
      const base = h + 4 + row * 16;
      if (!mode) {
        for (let i = base; i < base + 16; i++) if (raw[i]) return 0;
        continue;
      }
      any = true;
      const guardLo = pair(raw, base);
      const guardHi = pair(raw, base + 2);
      if ((mode !== 1 && mode !== 2) || guardLo >= guardHi) return 0;
      let end = 0;
      for (let j = 0; j < 2; j++) {
        const lo = pair(raw, base + 4 + j * 4);
        const hi = pair(raw, base + 6 + j * 4);
        const count = Number(raw[base + 12 + j * 2]);
        const glass = Number(raw[base + 13 + j * 2]);
        if (!count) {
          if (lo || hi || glass) return 0;
          continue;
        }
        if (
          mode !== 1 ||
          count > 12 ||
          glass < 1 ||
          glass > 230 ||
          lo >= hi ||
          lo < end ||
          (lo < guardHi && hi > guardLo)
        )
          return 0;
        end = hi;
      }
    }
    if (!any) return 0;
  }
  return raw.length / ENTRY_BYTES;
}
