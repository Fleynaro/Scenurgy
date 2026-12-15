"""Partition an existing record; no probe changes and no replacement of overall metrics."""
import json
import math
import sys
from pathlib import Path

if not __debug__:
    raise SystemExit("Keep assertions enabled")
root = Path(sys.argv[1])
summary = json.loads((root / (sys.argv[2] if len(sys.argv) > 2 else "all.json")).read_text())


def dist(xs):
    if not xs:
        return None
    assert all(x >= 0 and math.isfinite(x) for x in xs)
    ys = sorted(xs)
    def rank(p):
        return round(ys[math.ceil(p*len(ys))-1], 1)
    return dict(n=len(xs), p50=rank(.50), p95=rank(.95), p99=rank(.99), max=rank(1))


def split(trial):
    folder = root / trial["name"]
    rows = json.loads((folder / "flight.json").read_text())["rows"]
    intervals = json.loads((folder / "clocks.json").read_text())["client"]["intervals"]
    updates = [r for r in rows if r["name"] == "tick"]
    swaps = [r for r in rows if r["name"] == "commit"]
    frames = [(a,b) for kind,a,b,_ in intervals if kind == "frame"]
    draws = [(a,b) for kind,a,b,_ in intervals if kind == "draw"]
    assert len(swaps) == 4 and len(frames) == len(updates)
    assert all(a <= tick["at"] <= b for tick,(a,b) in zip(updates,frames))
    assert all(frames[i][1] <= frames[i+1][0] for i in range(len(frames)-1))

    def containing(a,b):
        frame, = [i for i,(l,r) in enumerate(frames) if l <= a <= b <= r]
        return frame
    targets = [w["page"] for w in summary["scenario"]["windows"]][1:]
    assert len(targets) == 4
    # Match the live update to its frame, regardless of the order of
    # tick and commit instrumentation inside that callback.
    endings = [containing(s["at"],s["at"]) for s in swaps]
    assert endings[-1] == len(frames)-1
    labels = []
    for page,end in enumerate(endings):
        start = len(labels)
        first = next(i for i in range(start,end+1) if updates[i]["blocked"])
        assert all(updates[i]["blocked"] for i in range(first,end+1))
        assert abs(swaps[page]["at"] - updates[first]["at"] - trial["holdMs"][page]) < .2
        # The dt on first contact includes the approach; it is not time
        # already spent held. Keep intervals whole, assigning to end frames.
        labels.extend((page,"approach" if i <= first else "guard") for i in range(start,end+1))
    assert len(labels) == len(updates)
    index = [containing(a,b) for a,b in draws]
    data = dict(
        ticks=[(labels[i],t["dt"]) for i,t in enumerate(updates)],
        callbacks=[(labels[i],frames[i][0]-frames[i-1][0]) for i in range(1,len(frames))],
        submissions=[(labels[index[i]],draws[i][1]-draws[i-1][1]) for i in range(1,len(draws))],
    )
    for key, samples in data.items():
        assert dist([v for _,v in samples]) == trial[key]
    def group(page=None,phase=None):
        return {key:dist([v for (p,g),v in xs if (page is None or page == p) and (phase is None or phase == g)])
                for key,xs in data.items()}
    def cuts(page=None):
        return dict(all=group(page), approach=group(page,"approach"), guard=group(page,"guard"))
    return dict(name=trial["name"], aggregate=cuts(), legs=[dict(target=t,**cuts(i)) for i,t in enumerate(targets)])


print(json.dumps(dict(pin=summary["pin"], trials=[split(t) for t in summary["trials"]]),indent=2))
