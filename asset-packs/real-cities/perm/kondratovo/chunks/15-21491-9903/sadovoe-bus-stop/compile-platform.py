"""Add only the visible pavement around the public shelter, from published controls."""
import argparse
import json
import runpy
from pathlib import Path

from shapely import make_valid
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / "archive-inventory.json"
TOOLS = runpy.run_path(str(HERE.parents[1] / "sadovoe-ring-corridor" / "compile-connector.py"))
COVER, TRI = TOOLS["LIB"]["archive_cover"], TOOLS["triangle_data"]
OUT = HERE / "platform.generated.json"


def compile_data():
    survey = json.loads((HERE / "survey.json").read_text(encoding="utf8"))
    page = json.loads(SRC.read_text(encoding="utf8"))
    assert page["key"] == survey["tile"]
    by_id = {f["id"]: f for f in page["streets"]}
    assert by_id[survey["road"]]["kind"] == "road" and by_id[survey["walk"]]["kind"] == "walk"
    assert by_id["209743"]["kind"] == "parking"  # independently preserved forecourt
    cell = box(4 * 96, -3 * 96, 5 * 96, -2 * 96)
    platform = Polygon(survey["platform"])
    bay = make_valid(Polygon(survey["bay"]))
    assert platform.is_valid and cell.covers(platform) and cell.covers(bay)
    assert platform.intersection(bay).area < 0.00001
    # Ground additions cannot duplicate the surveyed road ribbon or lot. The
    # sidewalk and its ordinary width remain present under the shelter site.
    pads = platform.difference(COVER(page["streets"], platform))
    roadway = bay.difference(unary_union([platform, COVER(page["streets"], bay)]))
    # Discard disconnected cut-outs across the actual main carriageway.
    # Only ground that meets the documented boarding edge is a bus bay.
    roadway = unary_union([p for p in TOOLS["LIB"]["polys"](roadway)
                           if p.boundary.intersection(platform.boundary).length > .05])
    assert pads.area > 25 and 20 < roadway.area < 150
    return {"platform": TRI(pads), "bay": TRI(roadway)}


if __name__ == "__main__":
    app = argparse.ArgumentParser(description=__doc__)
    app.add_argument("--check", action="store_true")
    data = json.dumps(compile_data(), separators=(",", ":")) + "\n"
    if app.parse_args().check:
        if OUT.read_text(encoding="utf8") != data:
            raise SystemExit("Observed transit ground does not match the fixed source archive")
    else:
        OUT.write_text(data, encoding="utf8")
