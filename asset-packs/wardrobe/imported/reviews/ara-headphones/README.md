# Ara · Over-ear headphones

This is Ara’s original six-component over-ear model: two rigid shells, two
soft seals, an arch and a crown pad. The two stock finish groups come from
[the official pinned exporter](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/core/garments/trades.ts)
under [its character-export license](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE).
The CC0 reference wearer is used to export the accessory only. No reference
body, raw GLB, upstream textures, rig, or bundled Ara runtime is shipped.

The illustrated accessory uses the same source triangle/UV islands on every
wearer. Each seal and cup travel together to the matching real ear; the
original arch is re-seated on the crown while keeping its end connections.
The accessory follows the character’s own Head joint. Shell and pad colours
and roughness are independent PBR finishes; they create no new geometry.
Neither body nor hair are hidden, rescaled or replaced.

The original signed atlas and export receipt are stored unchanged. Ara's
source includes a redundant terminal centre on each of the two pad loops:
the exporter uses different one-sided frames for that repeated station,
then appends the first station again. Native import uses its existing
bit-identical closing ring for that redundant strip, leaving all 480
surviving triangles per ear on their authored UV chart. Twenty
folded triangles per seal reduce to zero area; no new positions or faces,
rescaling or winding reversal are introduced. Both seals have 240 physical
vertices and 720 oppositely paired edges after geometric welding, with
zero boundary edges. XYZ bounds and XY/XZ silhouettes are bit-identical.
Removing the extra seam corner affects only the YZ silhouette by at most
0.286 mm. The hair, casing, pads' remaining profiles and arch are unchanged.

Verified native fitting scope: adult Ara head shapes
with explicitly selected **Buzz** or **Bald** hair only. The original ears
and ear-cup assembly are untouched. For Buzz, the arch and crown pad use
the same small lift against the actual rendered hair surface; the first
two stations at both cup joints stay still. Extra travel is limited to
10 mm in bind space. A larger hair shape is rejected, and neither hair
nor scalp are hidden or replaced. Crop, Bun and Ponytail are not supported. To fit an existing character in Models,
select Buzz or Bald explicitly before equipping the headset. A standalone
headphone card uses an already-installed compatible Ara mannequin preset
only for its own preview; opening or editing another character never
changes that character's hairstyle.
The proof measures both actual ears, the crown contact and its original
seams, with bind, interpolated Walk and head-turn Wave frames from Models.
The rigid uncorrected original stock on the same head is the control.
No headset-and-hat stacking or special fictional skull compatibility is
claimed. Visual acceptance should include the genuine six-character sheet.
