/** One connected draw-level subassembly in the geometry-only reference table. */
export interface SourcePart {
  /** Stable pickable assembly ID, independent of vertex/index ordering. */
  readonly id: string;
  /** Anatomical owning region in the named occurrence graph. */
  readonly parent: string;
  /** Semantic type distinct from physical substance or rendered finish. */
  readonly kind: string;
  /** Material class; only the class is retained, not source pixels. */
  readonly finish: string;
  /** Native joint for rigid stock; an empty ID leaves the fitted blend active. */
  readonly rigid: string;
  /** Recipe key for chart projection and authored paint, not a stored source UV. */
  readonly chart: string;
  /** Flat xyz positions in nominal 1.82 m rest space. */
  readonly p: readonly number[];
  /** Flat xyz unit normals in the same frame and split-vertex order. */
  readonly n: readonly number[];
  /** Ordered CCW triangle indices into the split vertex arrays. */
  readonly i: readonly number[];
  /** One source-index/weight list per split vertex; normalized again after native remapping. */
  readonly w: readonly (readonly (readonly [bone: number, weight: number])[])[];
  /** Complete ordered semantic ownership by index offsets and counts, never byte offsets. */
  readonly ranges: readonly (readonly [
    owner: string,
    type: string,
    firstIndex: number,
    indexCount: number,
  ])[];
}