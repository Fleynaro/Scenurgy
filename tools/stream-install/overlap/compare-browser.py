"""Compare only flights with identical world, command list and fixed view."""
import json
from pathlib import Path
import sys

if not __debug__:
    raise SystemExit("Keep Python assertions enabled")
root=Path(sys.argv[1])
suffix=sys.argv[2] if len(sys.argv)>2 else ""
rows=[]
bundles={}
identity=None
for arm in ("A1","B1","B2","A2"):
    folder=root/(arm[0]+suffix+arm[1])
    metrics=json.loads((folder/"metrics.json").read_text())
    record=json.loads((folder/"record.json").read_text())
    assert record["pin"]=="a3ac8af56739595dfd8b10547f0e4aec7260f53e"
    assert metrics.pop("arm")==arm[0]
    common=record["scenario"]
    # Code must differ across arms and remain identical within an arm.
    code=common.pop("bundle")
    assert code==metrics.pop("bundle")
    assert bundles.setdefault(arm[0],code)==code
    if identity is None:
        identity=common
    assert common==identity,(arm,[k for k in identity if identity[k]!=common[k]])
    assert record["repliesIncludingInitial"]==33
    assert len(metrics["lead"])==(4 if arm[0]=="B" else 0)
    assert all(f["workerReplies"]>0 and not f["cacheHits"] for f in record["phases"])
    assert all(t>0 for t in metrics["lead"])
    details=[dict(page=f["page"],centre=f["centre"]["wall"],ownerTail=f["owners"]["wall"],
                  hold=f["clipped"],guardToCommit=f["guardToCommit"],overlapBytes=f["maxOverlap"])
             for f in record["phases"]]
    rows.append(dict(trial=arm,**metrics,details=details))
assert bundles["A"]!=bundles["B"]
print(json.dumps(dict(pin=record["pin"],scenario=identity,bundles=bundles,rows=rows),indent=2))
