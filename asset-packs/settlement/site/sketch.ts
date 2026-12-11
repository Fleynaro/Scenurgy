import type { Cell, SiteForm, SiteLink, SiteSample, SiteStyle } from "./model";

/** Minimum service offered by stock. The choice of a physical implementation is deferred. */
export type SiteGoal =
  | "shelter"
  | "trade"
  | "rest"
  | "work"
  | "gather"
  | "landing"
  | "storage"
  | "sleep"
  | "light"
  | "shade"
  | "waterSource"
  | "explore"
  | "moor";
export interface SketchItem {
  readonly id: string;
  readonly form: SiteForm | SiteGoal;
  readonly pin?: Cell;
  readonly style?: SiteStyle;
  readonly floors?: number;
  readonly region?: readonly [number, number, number, number];
}
/** Form state only. The gateway receives public roles, geometry and typed predicates. */
export interface SiteSketch {
  readonly size: number;
  readonly cellSize: number;
  readonly style: SiteStyle;
  readonly relief: number;
  readonly vegetation: number;
  readonly rivers: number;
  readonly lakes: number;
  readonly samples: readonly SiteSample[];
  readonly items: readonly SketchItem[];
  readonly links: readonly SiteLink[];
}
