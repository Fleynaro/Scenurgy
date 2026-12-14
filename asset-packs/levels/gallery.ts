import { checkedGalleryValues, withGalleryFracture } from "@scenurgy/asset-sdk";
import type {
  GalleryBuilder,
  GalleryField,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { foundry, laboratory, levelExamples, masonry, observatory, reclamation } from "./examples";
import { arcade, catacomb, ice, karst, keep, landing, office, utility, ward } from "./finishes";
import { planLevel } from "./plan/search";
import {
  baseFinish,
  decodeLevel,
  domains,
  extraDomains,
  apertureDomains,
  bedrockDomains,
  doors,
  profiles,
  limits,
} from "./plan/spec";
import type { Finish, LevelIntent } from "./plan/spec";
import { levelModel } from "./shell/assembly";
import { cutaway } from "./shell/cutaway";
import { inspectShell } from "./shell/inspection";

/** @param key - Stable setting. @param label - Human-readable name.
 * @param min - Inclusive lower bound. @param max - Inclusive upper bound.
 * @param step - Inspector granularity; does not quantize World requests.
 * @param group - Collapsible family. @returns Scalar or packed colour picker. */
function slider(
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  group = "Dimensions",
): GalleryField {
  return {
    key,
    label,
    min,
    max,
    step,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  };
}
const select = (key: string, label: string, items: readonly string[]): GalleryField => ({
  key,
  label,
  kind: "select",
  options: items.map((value) => ({ label: value, value })),
  group: "Connections",
});
const inspection = [
  slider("lod", "Detail · 0 near, 2 far", 0, 2, 1, "Inspection"),
  slider("cut", "Retained height · 1 = intact", 0.1, 1, 0.05, "Inspection"),
  slider("seed", "Variation", 0, 65535, 1, "Inspection"),
];
const finishFields = Object.entries(domains).map(([k, [min, max, step, , label]], i) =>
  slider(
    k,
    label,
    min,
    max,
    step,
    max === 0xffffff
      ? "Palette"
      : Object.hasOwn(apertureDomains, k)
        ? "Glazing"
        : Object.hasOwn(bedrockDomains, k)
          ? "Relief & deposits"
          : Object.hasOwn(extraDomains, k)
            ? "Wall & floor finishes"
            : i <= 8
              ? "Material"
              : i <= 12
                ? "Framing"
                : i <= 23
                  ? "Systems"
                  : i <= 28
                    ? "Condition"
                    : "Fabric",
  ),
);
const passageFields = [
  slider("run", "Centre line (m)", 1, 120, 0.1),
  slider("turn", "Bend (°)", -150, 150, 1),
  slider("rise", "Rise (m)", -24, 24, 0.1),
  { key: "stairs", kind: "toggle", label: "Stairs instead of a ramp", group: "Dimensions" },
  slider("width", "Entry width (m)", 2, 9, 0.1),
  slider("height", "Entry height (m)", 2.3, 7, 0.1),
  select("profile", "Entry section", profiles),
  slider("endWidth", "Exit width (m)", 2, 9, 0.1),
  slider("endHeight", "Exit height (m)", 2.3, 7, 0.1),
  select("endProfile", "Exit section", profiles),
  select("door", "Entry door", doors),
  { key: "open", kind: "toggle", label: "Leaves retracted", group: "Connections" },
] satisfies GalleryField[];
const chamberFields = [
  select("shape", "Floor plan", ["box", "round"]),
  slider("width", "Width / diameter (m)", 4, 52, 0.1),
  { ...slider("depth", "Depth (m)", 4, 52, 0.1), visibleWhen: [{ shape: ["box"] }] },
  slider("height", "Height (m)", 2.8, 20, 0.1),
  slider("ports", "Mouths", 0, 8, 1),
  slider("bearing", "Initial heading (°)", -180, 180, 1),
  slider("spacing", "Angular step (°)", 10, 180, 1),
  slider("mouth", "Mouth width (m)", 2, 9, 0.1),
  slider("soffit", "Mouth height (m)", 2.3, 7, 0.1),
  select("profile", "Portal section", profiles),
] satisfies GalleryField[];
const span = {
  run: 16,
  turn: 0,
  rise: 0,
  stairs: false,
  width: 3.8,
  height: 3.2,
  profile: "chamfer",
  endWidth: 3.8,
  endHeight: 3.2,
  endProfile: "chamfer",
  door: "none",
  open: true,
};
const volume = {
  shape: "round",
  width: 15,
  depth: 12,
  height: 5,
  ports: 3,
  bearing: 0,
  spacing: 120,
  mouth: 3.8,
  soffit: 3.2,
  profile: "round",
};
const controls = { cut: 0.65, lod: 0, seed: 34 };
type Variant = readonly [name: string, description: string, values: GalleryValues];

// This documented Models atlas has one actual module per cell, not one
// picture of a complete level. Don't offer it for unsupported module IDs.
const moduleAtlas = new URL("./interiors.jpg", import.meta.url).href;
const photographedModule = new Map([
  ["adapter", 0],
  ["chamber", 1],
  ["stairs", 2],
  ["corridor", 3],
]);

/** One adapter, multiple workshop starting points. A flight can turn into a
 * curved pipe, inclined airlock or taper without changing the implementation.
 * Adjacent volumes constrain the ports but are not returned as phantom rooms. */
class Workshop implements GalleryBuilder {
  readonly category = "Levels";
  readonly tags = ["interior", "sci-fi", "architecture", "modules"];
  readonly heavy = true;
  readonly previewImage?: NonNullable<GalleryBuilder["previewImage"]>;
  readonly fields: readonly GalleryField[];
  readonly previousSettings: NonNullable<GalleryBuilder["previousSettings"]>;
  readonly presets: readonly GalleryPreset[];
  constructor(
    readonly id: string,
    readonly name: string,
    readonly description: string,
    private readonly room: boolean,
    variants: readonly Variant[],
  ) {
    const image = photographedModule.get(id);
    if (image !== undefined)
      this.previewImage = {
        url: moduleAtlas,
        tile: { columns: 2, rows: 2, index: image, aspect: 544 / 332 },
      };
    this.fields = [...inspection, ...(room ? chamberFields : passageFields), ...finishFields];
    // Let the file reader migrate only a complete validated historical
    // schema. Workers still reject incomplete or extra untrusted keys.
    const later = (key: string) =>
      Object.hasOwn(extraDomains, key) && !Object.hasOwn(apertureDomains, key);
    this.previousSettings = [
      {
        fields: this.fields.filter(({ key }) => !Object.hasOwn(extraDomains, key)),
        additions: Object.fromEntries(Object.entries(extraDomains).map(([key, d]) => [key, d[3]])),
      },
      {
        fields: this.fields.filter(({ key }) => !later(key)),
        additions: Object.fromEntries(
          Object.entries(extraDomains)
            .filter(([k]) => later(k))
            .map(([k, d]) => [k, d[3]]),
        ),
      },
    ];
    this.presets = variants.map(([name, description, custom]) => ({
      name,
      description,
      values: { ...baseFinish, ...controls, ...(room ? volume : span), ...custom },
    }));
  }
  /** @param input - Complete editor data. @returns One certified occurrence,
   * @param destructible - Prepare reversible inspection damage.
   * Sectioned after construction and validation only for turntable inspection. */
  async build(input: GalleryValues, destructible = false) {
    const v = checkedGalleryValues(this, input);
    const finish = Object.fromEntries(Object.keys(domains).map((k) => [k, v[k]])) as Finish;
    const seed = Number(v.seed),
      width = Number(v.width),
      height = Number(v.height);
    const placed = this.room
      ? {
          rooms: [
            {
              id: "main",
              at: [0, 0, 0],
              shape: v.shape,
              width,
              height,
              ...(v.shape === "box" ? { depth: v.depth } : {}),
            },
            ...Array.from({ length: Number(v.ports) }, (_, i) => ({
              id: "outer" + String(i),
              shape: "round",
            })),
          ],
          links: Array.from({ length: Number(v.ports) }, (_, i) => ({
            id: "branch" + String(i),
            from: "main",
            to: "outer" + String(i),
            profile: v.profile,
            width: v.mouth,
            height: v.soffit,
            bearing: (Number(v.bearing) + i * Number(v.spacing)) % 360,
            run: 12,
          })),
        }
      : {
          rooms: [
            { id: "entry", shape: "round" },
            { id: "exit", shape: "round" },
          ],
          links: [
            {
              id: "main",
              from: "entry",
              to: "exit",
              bearing: 0,
              width,
              height,
              run: v.run,
              turn: v.turn,
              rise: v.rise,
              stairs: v.stairs,
              profile: v.profile,
              endWidth: v.endWidth,
              endHeight: v.endHeight,
              endProfile: v.endProfile,
              door: v.door,
              ...(v.door === "none" ? {} : { open: v.open }),
            },
          ],
        };
    const plan = planLevel(decodeLevel(JSON.stringify({ seed, finish, ...placed })));
    const model = await levelModel(
      plan,
      detail(v),
      this.room ? "cell.main" : "link.main",
      undefined,
      true,
    );
    const module = this.room ? plan.rooms.find((r) => r.id === "main") : plan.links[0];
    if (!module) throw Error("Missing inspected module");
    const output = inspectShell(cutaway(model, plan, Number(v.cut)), module, Number(v.cut));
    return destructible
      ? { ...output, fracture: (await import("./shell/fracture")).levelFracture(output, plan) }
      : output;
  }
}
/** @param v - Checked scalar values. @returns Concrete discrete representation. */
function detail(v: GalleryValues) {
  return v.lod === 2 ? 2 : v.lod === 1 ? 1 : 0;
}
/** @param intent - Exact authored graph. @param lod - Requested representation.
 * @param cut - Inspector-only section (World always requests 1).
 * @returns The same values consumed by the installed Gallery worker. */
export function levelValues(intent: LevelIntent, lod: number, cut = 1) {
  return { layout: JSON.stringify(intent), lod, cut };
}
/** Editable graph inspector. No example ID reaches build; a new valid
 * document works with the same decoder, solver and shell implementation. */
class Layout implements GalleryBuilder {
  readonly category = "Levels";
  readonly id = "layout";
  readonly name = "Connected level";
  readonly description =
    "Edit an entire sparse level graph. Omitted dimensions and connections are generated.";
  readonly tags = ["rooms", "stairs", "branching", "corridors", "director"];
  readonly heavy = true;
  // The World renders document the same installed named graphs this card
  // builds, not World-only furniture or terrain. Show the assembled views.
  readonly previewImage = new URL("./world/world-interiors.jpg", import.meta.url).href;
  readonly featured = true;
  private readonly historicalFields: GalleryField[] = [
    { key: "layout", label: "Director intent", kind: "json", maxBytes: limits.maxBytes },
    ...inspection.slice(0, 2),
  ];
  readonly fields: GalleryField[] = [
    ...this.historicalFields,
    {
      key: "gateMotion",
      label: "Interactive gate preview",
      kind: "toggle",
      group: "Inspection",
      help: "Turn off to inspect the same fixed closed/open meshes used by signed World layouts.",
    },
  ];
  // Imported inspector presets get the live preview; an exact old worker
  // request still denotes the independently verified signed World projection.
  readonly previousSettings = [
    {
      fields: this.historicalFields,
      additions: { gateMotion: true },
      alsoDestructible: true as const,
    },
  ];
  readonly presets = [
    {
      name: "Independent bulkheads",
      description:
        "A short hub mounts the same split bulkhead on two different bearings. Each opens independently.",
      values: {
        gateMotion: true,
        ...levelValues(
          {
            seed: 372,
            finish: laboratory,
            rooms: [
              { id: "hub", at: [0, 0, 0], shape: "round", width: 10, height: 3.8 },
              { id: "east" },
              { id: "north" },
            ],
            links: [
              {
                id: "alpha",
                from: "hub",
                to: "east",
                bearing: 0,
                profile: "square",
                run: 9,
                width: 3.3,
                door: "split",
                open: false,
              },
              {
                id: "beta",
                from: "hub",
                to: "north",
                bearing: 90,
                profile: "square",
                run: 9,
                width: 3.3,
                door: "split",
                open: false,
              },
            ],
          },
          1,
          0.7,
        ),
      },
    },
    ...levelExamples.map((e) => ({
      name: e.title,
      description: e.description,
      values: { ...levelValues(e.intent, 1, 0.55), gateMotion: true },
    })),
  ];
  async build(input: GalleryValues, destructible = false) {
    const v = checkedGalleryValues(this, { gateMotion: false, ...input }),
      plan = planLevel(decodeLevel(String(v.layout)));
    const first = plan.rooms[0];
    if (!first) throw Error("Missing layout entry");
    const output = inspectShell(
      cutaway(
        await levelModel(plan, detail(v), undefined, undefined, v.gateMotion === true),
        plan,
        Number(v.cut),
      ),
      first,
      Number(v.cut),
    );
    return destructible
      ? { ...output, fracture: (await import("./shell/fracture")).levelFracture(output, plan) }
      : output;
  }
}
// Starting values only; changing a socket, pitch or rail never invokes
// a different builder. Separate wall heights from chamber dimensions.
const square = { profile: "square", endProfile: "square" };
const arch = { profile: "arch", endProfile: "arch" };
const vault = { profile: "vault", endProfile: "vault" };
const plain = { ...square, width: 3.6, endWidth: 3.6, height: 3.1, endHeight: 3.1 };
const box = {
  shape: "box",
  ports: 2,
  spacing: 180,
  profile: "square",
  width: 12,
  depth: 9,
  height: 4,
};
const buildings = [
  new Workshop("corridor", "Passage", "Set sections, bend and fitted services.", false, [
    [
      "Engineering spine",
      "Four exposed utility pipes on each wall.",
      { ...foundry, width: 4.4, endWidth: 4.4, run: 18 },
    ],
    [
      "Research arc",
      "Lightweight curved laboratory lining.",
      { ...laboratory, profile: "arch", endProfile: "arch", run: 19, turn: 64 },
    ],
    [
      "Flooded canopy",
      "A damaged line reclaimed by vines.",
      { ...reclamation, turn: -42, profile: "round", endProfile: "round" },
    ],
    [
      "Glazed skywalk",
      "A square-to-chamfer bridge with low rails, alternating tapered glazing and exposed sky beyond.",
      {
        ...laboratory,
        run: 20,
        width: 5.2,
        endWidth: 4.6,
        height: 4.1,
        endHeight: 3.7,
        profile: "square",
        endProfile: "chamfer",
        passageWindows: 1,
        windowSpan: 0.94,
        windowTaper: 0.39,
        alternateTaper: 1,
        windowSill: 0.29,
        windowHead: 0.81,
        glass: 0.13,
        glassTint: 0x8fe0eb,
        turn: 26,
        rib: 0x2f3742,
        wall: 0x58616c,
        cut: 0.9,
      },
    ],
    [
      "Stone vault",
      "A non-metallic study using the same landmarks.",
      { ...masonry, profile: "vault", endProfile: "vault", height: 4, endHeight: 4 },
    ],
    [
      "Limestone bend",
      "An eroded bend with calcite deposits. Re-cut the two portals or the wet seam pattern.",
      {
        ...karst,
        ...arch,
        run: 17,
        turn: -52,
        width: 5.4,
        endWidth: 4.2,
        height: 4.8,
        endHeight: 4.2,
        cut: 0.85,
      },
    ],
    [
      "Ice fissure",
      "Narrow handoff from a rounded tube to a tall vault, with longer pendants.",
      {
        ...ice,
        profile: "round",
        endProfile: "vault",
        turn: 29,
        width: 5.5,
        endWidth: 4.3,
        height: 5,
        endHeight: 6,
        cut: 0.8,
      },
    ],
    [
      "Dungeon gallery",
      "Travertine blocks, stone ribs, worn paving and missing facing.",
      { ...keep, ...arch, turn: 34, height: 4, endHeight: 4 },
    ],
    [
      "Catacombs",
      "Two tiers of empty arched recesses, deep joints and creeping roots.",
      {
        ...catacomb,
        ...arch,
        width: 4.3,
        endWidth: 4.3,
        height: 4.7,
        endHeight: 4.7,
        run: 14,
        turn: -14,
        cut: 0.8,
      },
    ],
    [
      "Gilded cloister",
      "Pointed blind arches in a high vaulted gallery; checkerboard pavement.",
      { ...arcade, ...vault, width: 5.8, endWidth: 5.8, height: 6, endHeight: 6, cut: 0.85 },
    ],
    [
      "Apartment corridor",
      "Painted two-tone plaster and small tiles, without equipment.",
      { ...landing, ...plain, width: 2.7, endWidth: 2.7 },
    ],
    [
      "Hospital ward",
      "Washable wall lining, protective rails, shallow panel grid and side glazing.",
      { ...ward, ...plain, run: 18, cut: 0.85 },
    ],
    [
      "Office promenade",
      "A long single-sided ribbon of glazing with warm veneer panels on the opposite wall.",
      { ...office, ...plain, width: 4, endWidth: 4, turn: 22, cut: 0.8 },
    ],
    [
      "Mill service floor",
      "Red bonded masonry behind pipes and clerestory lights.",
      { ...utility, ...square, width: 5.5, endWidth: 5.5, height: 5, endHeight: 5, cut: 0.85 },
    ],
    [
      "Reclaimed clinic",
      "The same wall rails, but with missing lamps, wet paving and hanging growth.",
      {
        ...ward,
        ...plain,
        damage: 0.64,
        abandonment: 0.79,
        overgrowth: 0.87,
        vineLength: 2.25,
        wetness: 0.56,
        unglazed: 0.74,
        cut: 0.85,
      },
    ],
  ]),
  new Workshop(
    "adapter",
    "Section adapter",
    "Loft continuously between different aperture profiles.",
    false,
    [
      [
        "Dock converter",
        "A square spine narrowing into an observation tube.",
        {
          ...laboratory,
          profile: "square",
          endProfile: "round",
          width: 4.8,
          endWidth: 3.4,
          run: 15,
          turn: 46,
        },
      ],
      [
        "Cargo reducer",
        "An inclined drop into a tall vault.",
        {
          ...foundry,
          profile: "chamfer",
          endProfile: "vault",
          endHeight: 5.2,
          rise: -1.5,
          turn: -25,
        },
      ],
      [
        "Excavated adit",
        "A squared service entry cut into an unfinished curved bed.",
        {
          ...karst,
          profile: "square",
          endProfile: "round",
          height: 4.1,
          endHeight: 5,
          width: 4,
          endWidth: 6,
          turn: 38,
          run: 14,
          overhead: 1,
          lamps: 1,
          lightWidth: 0.27,
        },
      ],
      [
        "Quarry arcade",
        "A pointed entrance opening onto a rectangular brick access.",
        {
          ...keep,
          profile: "vault",
          endProfile: "square",
          height: 5,
          endHeight: 3.8,
          width: 4.1,
          endWidth: 5.2,
          turn: -33,
        },
      ],
    ],
  ),
  new Workshop(
    "gate",
    "Bulkhead",
    "Operable bulkheads with independent moving leaves and fixed control pads.",
    false,
    doors.slice(1).map((door, i) => [
      door + " door",
      "Solid partition with two labelled push pads. Use its runtime opening control without rebuilding.",
      {
        run: 1.4,
        door,
        open: false,
        cut: 1,
        profile: i === 1 ? "round" : "chamfer",
        endProfile: i === 1 ? "round" : "chamfer",
        pipes: 0,
        overhead: 0,
      },
    ]),
  ),
  new Workshop(
    "stairs",
    "Deck connector",
    "Fit a straight or curved flight, or switch to a ramp.",
    false,
    [
      [
        "Bridge climb",
        "A 4.2 m rise between two decks.",
        { run: 12, stairs: true, rise: 4.2, turn: 52 },
      ],
      [
        "Vault descent",
        "Stairs curve down to a lower hall.",
        { ...masonry, profile: "arch", endProfile: "vault", stairs: true, rise: -4.8, turn: -72 },
      ],
      [
        "Tenement half-flight",
        "Worn treads and twin rails under suspended lights.",
        {
          ...landing,
          ...plain,
          run: 8,
          stairs: true,
          rise: 3.1,
          chairRail: 0.09,
          abandonment: 0.49,
          windowBias: 1,
        },
      ],
      [
        "Crypt descent",
        "A turning flight with narrow rubble shoulders and overhead mineral seams.",
        {
          ...karst,
          ...arch,
          run: 12,
          turn: 49,
          stairs: true,
          rise: -3.5,
          height: 4,
          endHeight: 4,
          drips: 0.5,
        },
      ],
    ],
  ),
  new Workshop(
    "chamber",
    "Hall & junction",
    "Set room dimensions, glazing, mouth count and headings.",
    true,
    [
      ["Observation drum", "A circular hall with three passages.", observatory],
      [
        "Four ways",
        "Crossing on two orthogonal axes.",
        { ...foundry, width: 9, depth: 9, shape: "box", ports: 4, spacing: 90, profile: "chamfer" },
      ],
      [
        "Transfer T",
        "A single-sided offshoot.",
        {
          ...laboratory,
          width: 10,
          depth: 9,
          shape: "box",
          ports: 3,
          spacing: 90,
          profile: "square",
        },
      ],
      [
        "Oblique fork",
        "Non-orthogonal branches.",
        { width: 17, ports: 4, bearing: -23, spacing: 73 },
      ],
      [
        "Panoramic orbit",
        "A circular observation belt. The exterior is deliberately empty; lower rings and a segmented upper frame belong to the shell.",
        {
          ...observatory,
          width: 24,
          height: 7,
          ports: 2,
          spacing: 180,
          glassTint: 0x4fbfcf,
          windows: 1,
          glass: 0.12,
          windowSill: 0.26,
          windowHead: 0.76,
          windowSpan: 0.95,
          windowTaper: 0.09,
          light: 0x53edf0,
          overhead: 0,
          rings: 4,
          lamps: 1,
          cut: 0.85,
        },
      ],
      [
        "Panoramic hangar",
        "A tall empty hall wrapped in glass.",
        {
          shape: "box",
          width: 29,
          depth: 19,
          height: 9,
          ports: 2,
          spacing: 180,
          windows: 0.89,
          rings: 0,
        },
      ],
      [
        "Karst chamber",
        "Folded roof and wet deposits gathered around three non-orthogonal sockets.",
        { ...karst, profile: "arch", height: 6.5, width: 14, ports: 3, spacing: 109, cut: 0.85 },
      ],
      [
        "Ice well",
        "A cold seam crossing a high cavity. No exterior terrain or sky is added.",
        { ...ice, ...box, profile: "round", height: 6.1, ports: 1, cut: 0.85 },
      ],
      [
        "Vaulted crypt",
        "Empty recesses line both sides of a two-mouth stone chamber.",
        { ...catacomb, ...box, profile: "arch", height: 5.2, cut: 0.8 },
      ],
      [
        "Gothic chapter hall",
        "Tall reveals and broad checker paving with ornamental golden wedges.",
        { ...arcade, ...box, profile: "vault", height: 7.5, soffit: 5, ports: 1, cut: 0.9 },
      ],
      [
        "Day ward",
        "Clean paint, low protection rails and bright ceiling bays.",
        { ...ward, ...box, height: 3.9, ports: 1, cut: 0.8 },
      ],
      [
        "Workshop floor",
        "A high workshop with clerestory panes above course work.",
        { ...utility, ...box, width: 18, depth: 12, height: 6.2, mouth: 5, soffit: 4, cut: 0.85 },
      ],
    ],
  ),
  new Layout(),
] satisfies GalleryBuilder[];
export default Object.freeze(
  buildings.map((card) =>
    withGalleryFracture(card, { buildEnabled: (values) => card.build(values, true) }),
  ),
);
