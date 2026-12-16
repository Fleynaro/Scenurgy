"""Link only already reviewed, native-generated comparison images in item READMEs.

Run from an Ara feature checkout AFTER an actual visual gate. This helper does
not render, fetch, infer review status, or write generated image bytes.
"""
from hashlib import sha256
from json import loads
from pathlib import Path, PurePosixPath
from sys import argv


def check(ok, message):
    if not ok:
        raise ValueError(message)


def main(root, receipt):
    layout = loads((root / "tools/ara-wardrobe/review-matrix.json").read_text(encoding="utf-8"))
    record = loads(receipt.read_text(encoding="utf-8"))
    current = {x["id"]: x for x in record["sheets"]}
    expected = {x["id"] for x in layout["sheets"]}
    check(len(current) == len(record["sheets"]) and set(current) == expected,
          "Expected exactly one checked receipt for each selected source ID")
    pending = []
    for spec in layout["sheets"]:
        id, path = spec["id"], PurePosixPath(spec["acceptedImage"])
        check(len(path.parts) == 5 and path.name == id + ".jpg", "Unexpected reviewed image path")
        reviewed = current[id]
        captures = reviewed["frames"]
        check(reviewed.get("reviewed") is True and len(captures) == 6 and
              reviewed["outfit"] == spec["ids"] and reviewed["camera"] == layout["camera"],
              "Not a checked native capture series: " + id)
        expected_people = [dict(layout["base"], **{k:v for k,v in f.items() if k!="id"}, lod="near")
                           for f in layout["figures"]]
        check([row["values"] for row in captures] == expected_people and
              all(row["state"]=="captured-review-required" and len(row["imageSha256"])==64
                  for row in captures), "Inconsistent scale, outfitting or pose series: " + id)
        image = root / path
        check(image.is_file() and not image.is_symlink() and 2048 <= image.stat().st_size <= 5_242_880,
              "Missing, invalid, or oversized trusted image: " + id)
        binary = image.read_bytes()
        check(binary[:2]==b"\xff\xd8" and binary[-2:]==b"\xff\xd9" and
              sha256(binary).hexdigest()==reviewed["sheetSha256"], "Image checksum mismatch: " + id)
        target = image.with_suffix("") / "README.md"
        check(target.is_file() and not target.is_symlink(), "Missing item README: " + id)
        previous = target.read_text(encoding="utf-8")
        marker = "<!-- ara-comparison:"+id+" -->"
        line = "![Same original "+spec["title"]+" on six body builds](../"+id+".jpg)"
        if line in previous:
            continue
        check(previous.count(marker)==1, "Image slot must be unique: " + id)
        pending.append((target, previous.replace(marker,marker+"\n\n"+line,1)))
    for readme, text in pending:
        readme.write_text(text, encoding="utf-8")


if __name__=="__main__":
    check(len(argv)==3,"Usage: link-reviewed.py SCENURGY_CHECKOUT ACCEPTED_SHEETS_RECEIPT")
    main(Path(argv[1]).resolve(), Path(argv[2]).resolve())
