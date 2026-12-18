"""Compile two reviewed pavement wings without relocating the archived streets.

Profiles are distance along the original archival centreline, left and right
metres from that centreline. The local offsets are material/geometric evidence
from dated street views, not as-built curb specifications. No images or network
access are needed to regenerate these purely geometric complements.
"""
import argparse
import json
import math
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import GeometryCollection, LineString, Point, Polygon
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
TILE = HERE.parent / "15-21491-9903" / "archive-inventory.json"
OUTPUT = HERE / "central-aprons.generated.json"
# Distance and widths from the fixed source road, not shifted to match the photograph.
# At the transitions these measured/estimated widths taper into the existing road profile.
PROFILES = (
    ("4939183", "13565979", (390.33, -189.92), (
        (-18, 3.70, 3.70), (-12, 5.25, 5.15), (-6, 5.85, 5.75),
        (0, 6.20, 5.85), (4, 6.10, 5.90), (13, 5.55, 5.30), (22, 3.70, 3.70),
    )),
    ("13248060", "3495707", (376.64, -173.42), (
        (0, 10.65, 12.90), (4, 10.60, 13.25), (9, 10.20, 13.10),
        (14, 7.65, 8.30), (21, 4.35, 4.65), (26, 3.25, 3.25),
    )),
)
SOURCE_TILE = "15/21491/9903"


def metres(pts):
    """Convert imported fixed centimetre coordinates to the ENU metre plane."""
    return [(e / 100, n / 100) for e, n in pts]


def shift(pt, n, amount):
    """Translate a centre point by amount along a unit normal, all in ENU metres."""
    return (pt[0] + n[0] * amount, pt[1] + n[1] * amount)


def width(cls):
    """Mirror the archive ribbon widths used by area/draw.ts, in metres."""
    return 12 if cls in ("1", "2") else 9.3 if cls in ("3", "4") else 7.4 if cls in ("5", "6") else 6.5 if cls == "7" else 4.2


def ribbon(pts, w):
    """Recreate the actual archive renderer's strip and convex bevel coverage.

    A GEOS round buffer would disagree at bends and ends and either leave tiny
    holes or overlap the original rasterised road. Reuse the quad footprint
    and outside-only corner join instead of adding a second road on top.
    """
    parts = []
    previous = None
    for a, b in zip(pts, pts[1:]):
        de, dn = b[0] - a[0], b[1] - a[1]
        m = math.hypot(de, dn)
        if m < 0.035:
            continue
        normal = (-dn / m, de / m)
        parts.append(Polygon([shift(a, normal, w / 2), shift(b, normal, w / 2),
                              shift(b, normal, -w / 2), shift(a, normal, -w / 2)]))
        if previous:
            turn = previous[0] * normal[1] - previous[1] * normal[0]
            if abs(turn) > 0.001:
                edge = -w / 2 if turn > 0 else w / 2
                parts.append(Polygon([shift(a, previous, edge), a, shift(a, normal, edge)]))
        previous = normal
    return parts


def archive_cover(features, interest):
    """Get only intersecting rendered pavement, raised footway and mapped land.

    Empty crosswalk axes are display hints rather than pavement. They do not
    mask measured coverage and are replaced independently by their exact IDs.
    """
    shapes = []
    for f in features:
        if f["kind"] in ("road", "walk"):
            w = width(f["cls"]) if f["kind"] == "road" else 1.6
            for line in f.get("lines", []):
                pts = metres(line)
                if LineString(pts).distance(interest) <= w / 2:
                    shapes.extend(ribbon(pts, w))
        elif f["kind"] in ("green", "parking"):
            for p in f.get("polys", []):
                rings = [metres(r) for r in p["rings"]]
                shape = Polygon(rings[0], rings[1:])
                if shape.intersects(interest):
                    shapes.append(shape)
    return unary_union(shapes)


def survey_envelope(axis, anchor, rows):
    """Construct one tapered two-sided footprint following an unchanged source axis.

    Width transitions are interpolated between observed bands. Using the
    centred chord normal at a table knot avoids an abrupt angle at a road
    bend; first/last offsets still use the adjacent original tangent. The
    source distances were chosen within visible photos; do not extrapolate.
    """
    base = axis.project(Point(anchor))
    left, right = [], []
    for distance, l, r in rows:
        along = base + distance
        if not 0 <= along <= axis.length:
            raise ValueError("Profile distance leaves its source centreline")
        center = axis.interpolate(along)
        a = axis.interpolate(max(0, along - 0.35))
        b = axis.interpolate(min(axis.length, along + 0.35))
        de, dn = b.x - a.x, b.y - a.y
        m = math.hypot(de, dn)
        if m < 1e-6:
            raise ValueError("Missing source direction")
        n = (-dn / m, de / m)
        left.append(shift((center.x, center.y), n, l))
        right.append(shift((center.x, center.y), n, -r))
    return make_valid(Polygon(left + right[::-1]))


def polys(geometry):
    """Keep area-bearing polygons, not touching lines or points."""
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        if geometry.area > 0.0001:
            yield geometry
    else:
        for piece in getattr(geometry, "geoms", ()):
            yield from polys(piece)


def compile_aprons():
    """Emit disjoint support triangles with explicit source ownership.

    Remove source pavement and walk ribbons and mapped polygons first. The
    second apron also removes the first complement so shared land is drawn
    once, even when the two certified game cells build concurrently.
    """
    archive = json.loads(TILE.read_text(encoding="utf-8"))
    if archive["key"] != SOURCE_TILE:
        raise ValueError("Mismatch between expected and input source tile")
    used = GeometryCollection()
    data = {}
    for crossing, road, anchor, rows in PROFILES:
        f = next(f for f in archive["streets"] if f["id"] == road and f["kind"] == "road")
        line = LineString(metres(f["lines"][0]))
        footprint = survey_envelope(line, anchor, rows)
        wing = footprint.difference(archive_cover(archive["streets"], footprint)).difference(used)
        tr = []
        for polygon in polys(wing):
            for triangle in constrained_delaunay_triangles(polygon).geoms:
                points = tuple((round(e * 1000), round(n * 1000)) for e, n in triangle.exterior.coords[:3])
                twice = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(points, points[1:] + points[:1]))
                if abs(twice) > 40:
                    # Rotate/canonicalise; Survey supplies exact upward winding.
                    tr.append(sorted(points))
        data[crossing] = dict(road=road, unit="ENUmm", areaM2=round(wing.area, 3), triangles=sorted(tr))
        used = unary_union([used, wing])
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if committed complement geometry differs.")
    args = parser.parse_args()
    result = json.dumps(compile_aprons(), separators=(",", ":")) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != result:
            raise SystemExit("Outdated observed pavement complements")
    else:
        OUTPUT.write_text(result, encoding="utf-8")
