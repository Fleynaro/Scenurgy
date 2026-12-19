/** Coordinates +X left, +Y up, +Z forwards. Source-unit tuples are not metres until bound. */
export type Point = readonly [number, number, number];
export type Weight = readonly [id: string, amount: number];
export interface StockRow {
  id: string;
  positions: readonly Point[];
  normals: readonly Point[];
  joints: readonly (readonly number[])[];
  weights: readonly (readonly number[])[];
  sections: readonly (readonly number[])[];
}
export interface Survey {
  version: 1;
  sourcePin: string;
  joints: readonly string[];
  binds: Readonly<Record<string, Point>>;
  stock: readonly StockRow[];
}
