"""Compile only observed ordinary pavement and turf inserts, not new layout.

This second addition is from two opposite 15 September 2025 views of the
same street. The original archive drive, path and lawn polygons stay exact.
No image, external service, full archive or browser is used here.
"""
import argparse
import json
import runpy
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / "15-21491-9903" / "archive-inventory.json"
OUT = HERE / "outbound.generated.json"
LINK = runpy.run_path(str(HERE / "compile-connector.py"))
LIB = LINK["LIB"]
road = (324.91, -376.66), (440.23, -386.51)
west, east = road
grade = (east[1] - west[1])/(east[0] - west[0])
# Mapped road reaches the open shared drive. Local edges come from the
# rounded foot of the lawn in two photos, not assumptions about ownership.
MOUTH = (
    (336.06, -376.52), (337.47, -374.35), (338.99, -372.14), (339.37, -369.21),
    (340.02, -365.61), (339.99, -362.39), (343.51, -362.39), (343.87, -365.53),
    (343.95, -369.26), (344.32, -372.11), (345.12, -374.55), (346.16, -375.38),
    (348.92, -375.66), (350.07, -377.13),
)

# The actual guard bows around the road mouth, then straightens. These
# points mark independent posts and weld seams; it is not a repeating panel
# placed every global grid square. All heights are reconstructed visually.
GUARD = (
    (344.45,-362.87), (344.20,-365.60), (343.96,-368.43), (344.49,-371.08),
    (345.28,-372.68), (347.35,-373.61), (349.83,-374.29), (352.66,-374.92),
    (355.29,-375.02), (357.94,-375.26), (360.62,-375.49), (363.16,-375.68),
    (365.85,-375.97), (368.31,-376.19), (370.96,-376.42),
)
def at(x, off):
    return x, west[1] + (x-west[0])*grade + off


def surface_strip(x1, x2, start, end):
    return Polygon([at(x1, start), at(x2, start), at(x2, end), at(x1, end)])


def compile_outbound():
    base = json.loads(SRC.read_text(encoding="utf-8"))["streets"]
    ids = {f["id"]: f for f in base}
    if ids["11852634"]["lines"][0][-2:] != [[round(e*100),round(n*100)] for e,n in road]:
        raise ValueError("the fixed Sadovoe source road no longer matches")
    for key in ("2709689", "17840231", "10020421", "3689459", "2073293"):
        if key not in ids:
            raise ValueError("reference fragment missing: "+key)

    # The rasterized scene and cell use these native ground profiles; outside
    # observed edge lengths the source remains responsible for the road.
    clamp = box(288., -384., 384., -288.)
    cover = LIB["archive_cover"]
    fan_raw = Polygon(MOUTH).intersection(clamp)
    fan = fan_raw.difference(cover(base, fan_raw))
    north = surface_strip(347.7, 371., 3.245, 5.83)
    south = unary_union([surface_strip(334.4, 346.1, -5.24, -3.246),
                         surface_strip(347.96, 371., -5.86, -3.246)])
    lip = LINK["path_section"](list(GUARD), .44, (371.31, -376.44))
    turf_outline = unary_union([north, south, lip]).intersection(clamp)
    turf = turf_outline.difference(cover(base, turf_outline).union(fan_raw))
    tread = LINK["path_section"](
        [(347.8, -372.18), (351.7, -372.85), (355.2, -373.48),
         (359.5, -373.70), (364.2, -374.43), (367.55, -374.42), (371.0, -374.9)],
        .66, (372.4, -374.95))
    green = cover([ids["3689459"]], tread)
    # Worn soil already on actual grass, not a paved walking route or an
    # overlay on the adjacent kerb, pavement or forecourt plants.
    foot = tread.intersection(green).difference(cover([f for f in base if f["kind"] in ("road","walk","parking")],tread))
    if not (5 < fan.area < 25 and 10 < turf.area < 45 and 10 < foot.area < 19):
        raise ValueError("Incorrectly clipped local road complements")
    tri=LINK["triangle_data"]
    return {"date":"2025-09-15","owner":"x3-z-4","mouth":tri(fan),"turf":tri(turf),"tread":tri(foot),"guard":GUARD}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true")
    data=json.dumps(compile_outbound(),separators=(",",":"))+"\n"
    if parser.parse_args().check:
        if data!=OUT.read_text(encoding="utf-8"):
            raise SystemExit("Eastern Sadovoe geometry does not match its source")
    else:
        OUT.write_text(data,encoding="utf-8")
