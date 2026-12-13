import type { Vec3 } from "@scenurgy/contracts";
import type { SiteGeometry, SiteItem } from "@scenurgy/settlement-pack";
import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { curved, fans } from "./branches";
import { embedCircuit, supportedNetwork } from "./circuit";
import { nodeId, type CircuitFit } from "./circulation";
import { buildWing } from "./project";
import { tolerance } from "./readback";
import { circulationOperation } from "./survey-network";

const operation = "rooms:footprint";
type Pins = NonNullable<NonNullable<SiteItem["topology"]>["footprints"]>;
type Pin = Pins["nodes"][number];

/** @param pin - An already unit-normalized owner-local demand.
 * @returns Whether the ordinary 8 m station pitch, 2.6 m radius parcel
 * reserve and at least 74 cm beside the widest 3.12 m mouth still hold.
 * One disk has ONE nominal diameter. Never round, clamp or silently
 * discard a differing depth, even below mesh quantization tolerance. */
function fits(pin: Pin) {
  return (
    pin.widthM >= 4.6 &&
    pin.widthM <= 5.2 &&
    pin.depthM >= 4.6 &&
    pin.depthM <= 5.2 &&
    (pin.profile === "box" || (pin.profile === "round" && pin.widthM === pin.depthM))
  );
}

/** @param pins - Named local demands, authenticated against the source graph.
 * @returns The same bounded graph search as the orthogonal supplier, with
 * terminals filtered BEFORE committing an entry or flight. Its existing
 * single circular chamber can only occupy a free horizontal endpoint here.
 * There is no post-fit resize or second station search. */
function stationFit(pins: Pins): CircuitFit {
  return (graph, seed, floors, probe) => {
    const network = supportedNetwork(graph);
    if (!network || pins.operation !== operation || !pins.nodes.every(fits))
      throw RangeError("Incompatible station footprint");
    const footprints = new Map(pins.nodes.map((pin) => [pin.node, pin]));
    const disks = pins.nodes.filter((pin) => pin.profile === "round");
    if (disks.length > 1) throw RangeError("Only one circular endpoint is available");
    const terminals: readonly string[] = graph.nodes.filter(
      (id) =>
        network.neighbours.get(id)?.length === 1 &&
        (disks.length ? disks[0]?.node === id : !footprints.has(id)),
    );
    if (!terminals.length) throw RangeError("No compatible terminal");
    // The same free endpoint must survive *both* the incoming street
    // shoulder and the independent pair of rectangular stair bearings.
    const roots = network.roots.filter((r) => terminals.some((id) => id !== r));
    const flights = network.flights.filter((e) =>
      terminals.some((id) => id !== e.from && id !== e.to),
    );
    const placed = embedCircuit(graph, seed, floors, () => ({ ...network, roots, flights }), {
      probe,
    });
    const available = (id: string) => id !== placed.root && id !== placed.primary?.to;
    const drum =
      terminals.includes(placed.drum) && available(placed.drum)
        ? placed.drum
        : terminals.find(available);
    if (!drum) throw RangeError("No measured circular endpoint");
    return { ...placed, drum, through: false, footprints };
  };
}

/** @param mesh - Indexed structural floors. @param item - Original demands.
 * @returns Independent geometric acceptance, in the stock reader's local
 * X/Z axes. The ordinary circulation reader has already proven that rims
 * close, every sector faces up, each landing is served and each corridor
 * reaches its named neighbour. Here check the actual dimensions as well;
 * a different, still-walkable building is not a witness for this request. */
function measured(item: SiteItem, mesh: SiteGeometry) {
  const topology = item.topology,
    pins = topology?.footprints;
  if (!topology || !pins || pins.operation !== operation) return false;
  const cells = fans(mesh, /^cell\.(n_[^.]+)\.floor\.deck$/u);
  if (!cells) return false;
  for (const pin of pins.nodes) {
    const fan = cells.get(nodeId(pin.node));
    if (!fits(pin) || !fan || curved(fan) !== (pin.profile === "round")) return false;
    const [x, , z] = fan.at;
    if (pin.profile === "box") {
      const corners = new Set<number>();
      for (const [u, , v] of fan.rim) {
        if (
          Math.abs(2 * Math.abs(u - x) - pin.widthM) > tolerance ||
          Math.abs(2 * Math.abs(v - z) - pin.depthM) > tolerance
        )
          return false;
        corners.add(Number(u > x) + 2 * Number(v > z));
      }
      if (corners.size !== 4) return false;
      continue;
    }

    // A round chamber uses a regular circumscribed 48-gon. The inner
    // diameter is 2 * apothem, NOT the clipped outline's bounding box.
    // Two corners on the single mouth chord may be cuts through edges;
    // every other corner must lie on the native polygon's outer circle.
    // In particular, do not compare to an inscribed or bounding-box disk.
    const links = topology.graph.edges.filter((e) => e.from === pin.node || e.to === pin.node);
    const approach = links[0];
    if (links.length !== 1 || !approach || approach.to !== pin.node) return false;
    const other = cells.get(nodeId(approach.from));
    if (!other || other.at[1] !== fan.at[1]) return false;
    const sign = (n: number) => (Math.abs(n) < tolerance ? 0 : Math.sign(n));
    const dx = sign(other.at[0] - x),
      dz = sign(other.at[2] - z);
    if (Math.abs(dx) + Math.abs(dz) !== 1) return false;
    const forward = ([u, , v]: Vec3) => (u - x) * dx + (v - z) * dz;
    const chord = Math.max(...fan.rim.map(forward));
    const apothem = pin.widthM / 2;
    const rimRadius = apothem / Math.cos(Math.PI / 48);
    let cuts = 0;
    for (const p of fan.rim) {
      const radial = Math.hypot(p[0] - x, p[2] - z);
      if (Math.abs(forward(p) - chord) <= tolerance) {
        if (radial < apothem - tolerance || radial > rimRadius + tolerance) return false;
        cuts++;
      } else if (Math.abs(radial - rimRadius) > tolerance) return false;
    }
    if (cuts !== 2 || chord >= apothem || chord < 1) return false;
  }
  return true;
}

/** @param pack - The retained resident-capable roster.
 * @param plain - Its exact cardinal graph provider. @returns One installed
 * alternative to that reader. Other recipes cannot absorb a footprint
 * demand merely because they share the main circulation operation. */
export function withFootprints(pack: SiteProviderPack, plain: SiteProviderLink): SiteProviderPack {
  const version = "1.17.0";
  const row: SiteProviderLink = {
    ...plain,
    version,
    graphFootprint: operation,
    build(frame, item, ...args) {
      const pins = item.topology?.footprints;
      if (!pins) {
        plain.build(frame, item, ...args);
        return;
      }
      buildWing(
        true,
        true,
        0,
        circulationOperation,
        stationFit(pins),
        true,
        true,
      )(frame, item, ...args);
    },
    verify(item, mesh) {
      return plain.verify(item, mesh) && (!item.topology?.footprints || measured(item, mesh));
    },
  };
  const length = { kind: "number", dimension: "length" } as const;
  return {
    ...pack,
    version,
    symbols: [
      ...pack.symbols,
      {
        id: operation,
        kind: "operation",
        label: "Require a named chamber footprint",
        signature: {
          args: [{ kind: "entity" }, { kind: "text" }, { kind: "text" }, length, length],
          result: { kind: "boolean" },
        },
      },
    ],
    recipes: pack.recipes.map((recipe) => (recipe === plain ? row : recipe)),
    usage: {
      ...pack.usage,
      [operation]:
        "Require (owner, local circulation node, box or round, width, depth). Both lengths are 4.6–5.2 m in local X/Z. Use one round horizontal terminal with equal lengths, rectangular landings and at most two floors.",
    },
  };
}
