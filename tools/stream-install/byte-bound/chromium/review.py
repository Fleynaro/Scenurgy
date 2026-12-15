"""Offline comparison of signed browser flights on one immutable world tree."""
import hashlib
import json
import math
import sys
from pathlib import Path

if not __debug__:
    raise SystemExit("Keep assertions enabled")
root = Path(sys.argv[1])
trials = sys.argv[2:]
assert trials in (["A3", "A4"], ["A1", "B1"], ["B2", "A2"], ["A1", "B1", "B2", "A2"])
tools = Path(__file__).resolve().parents[2]


def load(path):
    return json.loads(path.read_text())


ref = load(tools / "centre-prefix/record.json")
checks = load(tools / "centre-split/summary.json")
assert ref["pin"] == checks["base"] == "52c3e2f89e6d8570aa42b0c9630760afb3dd0e04"


def stats(xs):
    assert xs and all(math.isfinite(x) and x >= 0 for x in xs)
    vals = sorted(xs)
    def rank(p):
        return round(vals[math.ceil(len(vals) * p) - 1], 1)
    return dict(n=len(vals), p50=rank(.50), p95=rank(.95), p99=rank(.99), max=rank(1))


def gaps(intervals, kind, edge):
    times = [s[edge] for s in intervals if s[0] == kind]
    return stats([b-a for a, b in zip(times, times[1:])])


def pressure(folder):
    lines = (folder / "load").read_text().splitlines()
    def cpu(row):
        return [int(x) for x in row.split()[1:9]]
    delta = [b-a for a, b in zip(cpu(lines[1]), cpu(lines[4]))]
    return dict(start=lines[0], end=lines[3], hostStealPct=round(100*delta[7]/sum(delta), 2))


def metrics(name):
    path = root / name
    stages = load(path / "breakdown.json")
    report = load(path / "summary.json")
    run = load(path / "flight.json")
    population = load(path / "process-pss.json")
    samples = report["samples"]
    summary = report["summary"]
    windows = report["common"]["windows"]
    assert stages["pin"] == ref["pin"]
    assert stages["scenario"] == report["common"]
    # Keep all four crossing views and the endpoint PNG in the matching gate.
    manifest = {line.split()[1]: line.split()[0] for line in (root / "build.sha256").read_text().splitlines()}
    bundle = [manifest[f"{name[0]}/browser/{file}.js"] for file in ("app","generation.worker")]
    assert report["common"]["bundle"] == bundle
    for k, v in ref["scenario"].items():
        # Bundles must match the frozen manifest for this variant, not
        # the old probe with additional per-group instrumentation.
        if k == "bundle":
            continue
        assert report["common"][k] == v, (name, k, report["common"][k], v)
    assert run["png"] == hashlib.sha256((path / "end.png").read_bytes()).hexdigest()
    assert run["variant"] == "A" and not run["errors"]
    assert [s["epoch"] for s in samples] == [2,3,4,5]
    assert all(not s["hits"] and not s["preview"] for s in samples)
    assert all(s["episodes"] > 0 for s in samples)
    assert all(s["glActivation"]["bufferData"] == 0 for s in samples)
    assert all(s["glActivation"]["texImage2D"] == 0 for s in samples)
    jobs = sorted(stages["observations"], key=lambda j: j["id"])
    assert [j["id"] for j in jobs] == list(range(1,34))
    slots, centres = [], []
    for i, page in enumerate(checks["pages"]):
        window = windows[i]
        assert window["page"] == [page["page"]["x"], page["page"]["z"]]
        assert window["bytes"] == page["bytes"] and sum(window["classes"].values()) == page["instances"]
        centre, *crops = [job for job in jobs if job["epoch"] == i+1]
        assert centre["page"] == window["page"] and not centre["crop"] and centre["slot"] == 1
        assert centre["instances"] == page["centralInstances"]
        assert all(j["crop"] and j["slot"] in (1,2) for j in crops)
        assert [(j["page"], j["instances"]) for j in crops] == [
            ([int(n) for n in c["key"].split(":")], c["instances"]) for c in checks["claims"][i]]
        slots.append("".join(str(j["slot"]) for j in crops))
        centres.append({k:centre[k] for k in ("id","roundTrip","service","compute","inbound","outbound")})
    clocks = load(path / "clocks.json")["client"]["intervals"]
    tick = stats([r["dt"] for r in run["rows"] if r["name"] == "tick"])
    assert tick["n"] == summary["tick"]["n"]
    assert abs(tick["max"] - summary["tick"]["max"]) < .15
    holds = [s["clipped"] for s in samples]
    assert abs(sum(holds)-summary["totals"]["clipped"]) < .3
    assert population["complete"] and population["samples"] > 0
    # Inclusive frame callbacks are not all draws. Use the end of scene.render
    # for submission gaps, not the gap between animation callbacks or GPU polls.
    return dict(name=name, bundle=bundle, **pressure(path), slots=slots, jobs=len(jobs),
        startupMs=summary["startup"], bootCentre=centres[0], bootGateway=summary["initial"]["workerRequest"],
        flightToLastGpuReady=summary["flight"], holdMs=holds, hold=stats(holds),
        totalHold=round(sum(holds),1), ticks=tick, callbacks=gaps(clocks,"frame",1),
        submissions=gaps(clocks,"draw",2), warmCentres=centres[1:],
        warmCentreService=round(sum(j["service"] for j in centres[1:]),1),
        guardToCommit=[p["guardToCommit"] for p in stages["phases"]],
        stages={k:v["wall"] for k,v in stages["totals"].items()},
        maxOverlapBytes=max(s["overlapBytes"] for s in samples),
        pssMiB=summary["pssMiB"], roleMiB=summary["rolesAtPeakMiB"], pssSamples=summary["pssSamples"],
        heapMiB=summary["heapMiB"])


result = dict(pin=ref["pin"], tree=checks["tree"], scenario={k:v for k,v in ref["scenario"].items() if k!="bundle"},
              trials=[metrics(t) for t in trials])
print(json.dumps(result,indent=2))
