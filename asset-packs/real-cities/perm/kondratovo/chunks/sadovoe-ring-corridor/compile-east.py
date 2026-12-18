"""Read only the signed local source tile; compile three small dated complements.

The photo bounds the paved turn and the path lips. Subtract original ribbons
and mapped land instead of replacing the fixed road, park or footway layout.
No photo dependency is needed to reproduce these typed render surfaces.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import Point, Polygon, box

HERE = Path(__file__).resolve().parent
TILE = HERE.parent / "15-21491-9903" / "archive-inventory.json"
OUT = HERE / "east.generated.json"
LIB = runpy.run_path(str(HERE / "compile-connector.py"))

# The recorded drive 14816743 exits through the open south verge. The photographed
# turn has a flattened inner corner and a triangular planted island on its east.
# Within game cell x3-z-4, the small turn fan tapers back to the source road.
TURN = (
    (317.80, -378.79), (322.12, -379.01), (327.80, -379.42),
    (335.38, -380.06), (335.29, -380.85), (334.38, -381.47),
    (333.30, -382.29), (332.82, -383.45), (331.84, -383.88),
    (328.23, -383.88), (326.25, -383.65), (325.09, -383.32),
    (323.53, -383.80), (322.04, -383.89), (320.83, -382.56),
    (320.06, -381.18), (319.12, -380.33), (318.26, -379.62),
)


def ramp_at(end, heading, length=0.91, width=1.60):
    """A continuation from the actual clipped pedestrian ribbon, not a new axis."""
    ve = (heading[0] - end[0], heading[1] - end[1])
    l = math.hypot(*ve)
    h = (ve[0] / l, ve[1] / l)
    v = (-h[1] * width / 2, h[0] * width / 2)
    front = (end[0] - length * h[0], end[1] - length * h[1])
    return Polygon([(p[0] + v[0]*s, p[1] + v[1]*s)
                    for p, s in ((end, 1), (front, 1), (front, -1), (end, -1))])


def compile_data():
    a = json.loads(TILE.read_text(encoding="utf-8"))
    source = {f["id"]: f for f in a["streets"]}
    clip = box(288., -384., 384., -288.)
    keep = LIB["LIB"]["archive_cover"]
    path = LIB["LIB"]["metres"]
    tri = LIB["triangle_data"]
    def ends(id):
        return path(source[id]["lines"][0])[:2]
    base_road = [f for f in a["streets"] if f["kind"] == "road"]
    # Trim the lip where it reaches the existing carriageway; keep the measured
    # path start and the original stream geometry in both modes.
    east_lips = []
    for id in ("18383457", "2104644"):
        end, toward_walk = ends(id)
        g = ramp_at(end, toward_walk).intersection(clip)
        lip = g.difference(keep(a["streets"], g))
        east_lips.append({"path": id, "top": end, "direction": toward_walk, **tri(lip)})
    junction = Polygon(TURN).intersection(clip)
    occupied = keep(a["streets"], junction)
    fan = junction.difference(occupied)
    for lip in east_lips:
        end, toward_walk = ends(lip["path"])
        fan = fan.difference(ramp_at(end, toward_walk))
    if not 17 < fan.area < 70 or any(r["areaM2"] <= 0.005 for r in east_lips):
        raise ValueError("Expected a compact supported turn and two small path lips")
    for e in ((332.64, -380.98), (323.70, -382.80), (325.80, -382.5)):
        p = Point(e)
        if keep(base_road, p).union(fan).distance(p) > 0.03:
            raise ValueError("Turn fan does not connect to the source driving surface")
    return {"date": "2025-09-15", "cell": "x3-z-4", "driveFan": tri(fan), "lips": east_lips}


if __name__ == "__main__":
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("--check", action="store_true")
    s = json.dumps(compile_data(), separators=(",", ":")) + "\n"
    if cmd.parse_args().check:
        if s != OUT.read_text(encoding="utf-8"):
            raise SystemExit("Generated east corridor does not match the source")
    else:
        OUT.write_text(s, encoding="utf-8")
