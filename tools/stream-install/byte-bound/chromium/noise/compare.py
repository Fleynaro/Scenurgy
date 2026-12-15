"""A3/A4: two stock-only flights. This is a scatter check, not a null-hypothesis test."""
import hashlib
import json
import sys
from pathlib import Path

if not __debug__:
    raise SystemExit("Run with assertions enabled")
d = Path(__file__).resolve().parent
root = Path(sys.argv[1])


def load(path):
    return json.loads(path.read_text())


policy_path = d / "contract.json"
policy = load(policy_path)
base = load(d / policy["scenario"])
first = load(d.parent / "gaps/attribution.json")
flight = load(root / "all.json")
gaps = load(root / "gaps.json")
assert not (root / "B").exists()
assert flight["pin"] == base["pin"] == gaps["pin"] == policy["base"]
assert flight["tree"] == base["tree"] == policy["sourceTree"]
assert flight["scenario"] == base["scenario"]
assert flight["scenario"]["chromium"] == policy["chromium"]
assert flight["scenario"]["renderer"] == policy["renderer"]
assert [t["name"] for t in flight["trials"]] == policy["names"]
assert [t["name"] for t in gaps["trials"]] == policy["names"]
assert [t["name"] for t in first["trials"][:2]] == ["A1","B1"]


def metrics(t,s):
    assert s["name"] == t["name"]
    leg = s["centreLeg"]
    assert leg["target"] == policy["target"]
    assert leg["approach"]["dist"]["n"] == policy["approachUpdates"]
    matched = s["matchedCentre"]
    assert matched["dist"]["n"] == len(policy["steadyOrdinals"])
    assert set(matched["phaseMs"]) == {"free"}
    assert matched["peak"]["requests"] == []
    return dict(steadyMax=matched["dist"]["max"], steadySum=matched["phaseMs"]["free"],
                pendingP95=leg["conditional"]["inside"]["p95"], startup=t["startupMs"])


def differences(rows):
    a,b = rows
    return {k:round(abs(b[k]-a[k]),1) for k in a}


reference = differences([metrics(t,s) for t,s in zip(base["trials"][:2],first["trials"][:2])])
assert reference == policy["absoluteDifferencesMs"]
observed = []
for t,s in zip(flight["trials"],gaps["trials"]):
    assert t["bundle"] == policy["buildA"]
    assert t["jobs"] == policy["replies"]
    assert len(t["holdMs"]) == policy["crossings"]
    # verify the ordinal gate, in addition to the exact check in gaps/analyse.py
    ids = s["centreLeg"]["conditional"]["steadyOrdinals"]
    assert all(i in ids for i in policy["steadyOrdinals"])
    observed.append(metrics(t,s))
delta = differences(observed)
steal = [t["hostStealPct"] for t in flight["trials"]]
lo,hi = policy["firstPairStealBandPct"]
spread = round(abs(steal[1]-steal[0]),2)
stable = spread <= policy["maxHostStealSpreadPP"]
sameBand = stable and all(lo <= value <= hi for value in steal)
pressure = ("matchedBand" if sameBand else "lowerBand" if stable and max(steal) < lo
            else "mismatched")
record = dict(policySha256=hashlib.sha256(policy_path.read_bytes()).hexdigest(),
              hostStealPct=steal, spreadPP=spread, pressure=pressure,
              referenceDifferenceMs=reference, readingsMs=observed,
              measuredDifferenceMs=delta,
              meetsOrExceeds={k:v>=reference[k] for k,v in delta.items()},
              trials=flight["trials"],
              slices=[dict(name=x["name"], all=x["overall"]["dist"],
                           inside=x["conditional"]["inside"],
                           centreLeg=x["centreLeg"]["conditional"],
                           matched=x["matchedCentre"]["dist"],
                           maxGap=x["overall"]["peak"]) for x in gaps["trials"]])
print(json.dumps(record,indent=2))
