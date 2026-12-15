import { entryChart, threshold } from "@scenurgy/buildings-pack/houses/facade/entry-chart";
import type { House } from "@scenurgy/buildings-pack/houses/parameters";
import { ENTRY_BYTES, ENTRY_OWNER_LIMIT } from "./entry-courses-format";

/** Owner-local append-only upload data. An empty field does not enlarge old packets. */
export class EntryCourses {
  private readonly bytes: number[] = [];

  /**
   * @param p - Finished ordinary house with an untapered front and validated native controls.
   * @param pitch - Current integer legacy periods along the full front.
   * @returns One-based address, zero for ordinary legacy rendering. This allocates no Draft.
   */
  add(p: House, pitch: number): number {
    const slot = this.bytes.length / ENTRY_BYTES + 1;
    if (slot > ENTRY_OWNER_LIMIT || pitch < 1 || pitch > 12) return 0;
    const record = new Uint8Array(ENTRY_BYTES);
    record[0] = 1;
    record[3] = pitch;
    /** @param i - Offset of the RG byte pair. @param u - Front-wall station in metres. */
    function point(i: number, u: number) {
      const bits = Math.round(65535 * Math.min(1, Math.max(0, 0.5 + u / p.width)));
      record[i] = bits >>> 8;
      record[i + 1] = bits & 255;
    }
    for (let floor = 0; floor < Math.min(p.floors, 2); floor++) {
      const door = threshold(p, "front", floor);
      if (!door) continue;
      const i = 4 + floor * 16;
      point(i, door.clear[0]);
      point(i + 2, door.clear[1]);
      let row: ReturnType<typeof entryChart>;
      try {
        row = entryChart(p, floor);
      } catch (error) {
        // Historically Horizon admitted a shell recipe even if its private
        // room plan could not fit. Protect the known door, not fictitious rooms.
        if (!(error instanceof RangeError)) throw error;
        record[1 + floor] = 2;
        continue;
      }
      if (row.kind !== "chart" || row.runs.some((r) => r.count > 12)) {
        record[1 + floor] = 2;
        continue;
      }
      record[1 + floor] = 1;
      for (const [j, run] of row.runs.entries()) {
        point(i + 4 + j * 4, run.lo);
        point(i + 6 + j * 4, run.hi);
        record[i + 12 + j * 2] = run.count;
        record[i + 13 + j * 2] = Math.round((255 * (run.width * run.count)) / (run.hi - run.lo));
      }
    }
    if (!record[1] && !record[2]) return 0;
    this.bytes.push(...record);
    return slot;
  }

  /** @returns Independent transferable storage, one RGBA8 atlas per completed owner. */
  finish() {
    return this.bytes.length ? new Uint8Array(this.bytes) : undefined;
  }
}
