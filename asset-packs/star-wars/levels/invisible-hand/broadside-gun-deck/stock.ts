import type { AssetConstruction, AttachmentPort, GalleryMesh } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { CutList } from "../../../props/shared/stock";
import { boxContact } from "../contact";
import { fixed } from "../../shared/assembly";
import { patina } from "../main-hangar/material";
import { mainHangarDefaults } from "../main-hangar/controls";
import { coating, family, key, local, type Module, type Paint, type Role } from "./identity";
import type { BroadsideControls, Detail } from "./plan";

/** The pack keeps opaque metal and actual transmission distinct. Two thin pane faces
 * meet a net opacity g: each has alpha 1−sqrt(1−g), not g applied twice. */
function finishes(c: BroadsideControls) {
  const plate = (
    rgb: number,
    metallic = 0.32,
    emission = c.fill,
    roughness = 0.86 - 0.55 * c.gloss,
  ) => {
    const color: Vec3 = [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255];
    return { color, metallic, roughness, emission, weathering: metallic ? c.wear : 0 };
  };
  return {
    skin: plate(c.armour),
    iron: plate(c.rim),
    silver: plate(c.band, 0.51),
    ink: plate(0x1e252f, 0.14),
    trim: plate(0x6f7377, 0.43),
    tread: plate(c.deck, 0.42),
    inset: plate(0x454c53, 0.27),
    gold: plate(0xa58753, 0.32),
    warm: plate(c.warm, 0, 1.38 * c.gain, 0.29),
    cold: plate(c.edge, 0, 1.52 * c.gain, 0.26),
    scarlet: plate(c.red, 0, c.gain, 0.3),
    pane: { ...plate(c.pane, 0, 0.53, 0.13), opacity: 1 - Math.sqrt(1 - c.tint) },
  };
}
type Grain = ReturnType<typeof patina>;
/** One deterministic metal chart per build, not one RGBA tile per bay. */
export function metalChart(c: BroadsideControls, lod: Detail) {
  return patina(
    { ...mainHangarDefaults, seed: c.seed, wear: c.wear, depth: c.pitch, flightClosed: true },
    lod,
  );
}
function dummy(module: Module): AttachmentPort {
  // CutList is also used by freestanding props. Replace its provisional root
  // port with only the actual installation frames deposited on this panel.
  return {
    id: local("face"),
    part: local(module),
    contract: parseSymbol("star-wars:hand.deckMount", "/broadside"),
    version: 1,
    pose: fixed,
    tolerance: 0.0001,
    required: true,
  };
}
export class Panel extends CutList<Module, Role, Paint> {
  readonly hosts: AttachmentPort[] = [];
  constructor(kind: Module) {
    super(kind, [1, 1, 1], {
      type: (m) => key(family[m]),
      mount: dummy,
      symbol: key,
      substances: coating,
    });
  }
  /** Only the finished tread and the underside of the roof host dressing.
   * Frames are local to this strip; the occurrence later adds the bay offset. */
  host(name: string, at: Vec3, pose = fixed) {
    if (this.kind !== "floor" && this.kind !== "roof") throw RangeError("No load surface on panel");
    const top = this.kind === "roof";
    const port: AttachmentPort = {
      ...dummy(this.kind),
      id: local(name),
      contract: parseSymbol(
        top ? "star-wars:main.crane-seat" : "star-wars:hand.deckMount",
        "/broadside",
      ),
      pose: { position: at, rotation: top ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2] : pose.rotation },
    };
    this.hosts.push(port);
    return port;
  }
  /** Create a single requested LOD. Every range resolves to a pre-existing
   * semantic plate, lamp or glazed facet, even when the draw is shared. */
  finish(c: BroadsideControls, lod: Detail, grain: Grain) {
    const base = super.describe(),
      ports = this.hosts.map((h) => h.id);
    const construction: AssetConstruction = {
      ...base,
      attachments: this.hosts,
      slots: base.slots.map((s) =>
        s.appearance === key("finish.pane")
          ? { ...s, optical: { kind: "transmissive", transmittance: 1 - c.tint } }
          : s,
      ),
      lods: base.lods.map((l) => ({ ...l, ports, deviation: [0, 0.12, 0.36][l.level] ?? 0 })),
    };
    const slots = new Map(construction.slots.map((s) => [s.id, s]));
    const paint = finishes(c);
    const styles = new Map(Object.keys(paint).map((p) => [key("finish." + p), paint[p as Paint]]));
    const meshes = this.build(lod).map((b): GalleryMesh => {
      const first = b.surfaces[0],
        slot = first && slots.get(first.slot);
      if (!slot || !slot.appearance) throw Error("Unbound broadside finish");
      const style = styles.get(slot.appearance);
      if (!style) throw Error("Missing broadside material");
      const surfaces = b.surfaces.map((s) => {
        const item = slots.get(s.slot);
        if (!item || item.appearance !== slot.appearance)
          throw Error("Invalid batched panel owner");
        return { ...s, part: item.part };
      });
      return {
        part: this.kind,
        material: slot.appearance,
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces,
        ...style,
        ...(style.metallic && c.wear > 0 ? grain(b) : {}),
      };
    });
    return { construction, meshes, contact: boxContact(construction) };
  }
}

/** One read-only copy of the room's brushed-metal atlas is shared with its
 * installed art. Sculpt diffuse gradients into the pod on placement: in the
 * space preview there is no ground bounce or shadow map, so vary reflected
 * fill across rounded surfaces instead of attaching hundreds of point lights. */
export function underSoffit(mesh: GalleryMesh, chart: Grain): GalleryMesh {
  const { surfaces, normals, positions, indices } = mesh;
  if (
    !surfaces ||
    !normals ||
    mesh.material.endsWith(".crimson") ||
    mesh.material.endsWith(".lamp") ||
    mesh.material.endsWith(".glass")
  )
    return mesh;
  const map = chart({
    id: local(mesh.part),
    positions,
    indices,
    normals,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  });
  const k = mesh.material.endsWith(".steel") ? 1.13 : 1;
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
    const x = positions[i] ?? 0,
      y = positions[i + 1] ?? 0,
      z = positions[i + 2] ?? 0;
    const u = normals[i] ?? 0,
      v = normals[i + 1] ?? 0,
      w = normals[i + 2] ?? 0;
    const rim = 0.21 + 0.79 * Math.max(0, -0.48 * u + 0.78 * v + 0.34 * w);
    const top = Math.min(1, 0.34 + 0.27 * y);
    const edge = 0.65 + 0.35 * Math.abs(Math.cos(0.66 * x + 0.65 * z));
    const shade = k * (0.31 + 0.58 * rim + 0.18 * top) * edge;
    for (let a = 0; a < 3; a++) map.colors[j + a] = Math.min(1, shade * (1 + 0.038 * a));
  }
  return { ...mesh, ...map };
}
