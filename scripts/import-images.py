#!/usr/bin/env python3
"""Create metadata-free web copies from an extracted MorelScout image package."""
import json
from pathlib import Path, PurePosixPath
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageOps

repo = Path(__file__).resolve().parent.parent


def load_assignments():
    rows = json.loads((repo / "bildzuordnung.json").read_text(encoding="utf-8"))
    paths = set()
    for row in rows:
        path = PurePosixPath(row["pfad"])
        if (
            path.parts != ("bilder", *row["gruppe"].split("/"), row["datei"])
            or any(part in ("..", ".") for part in path.parts)
            or path.suffix.lower() not in (".jpg", ".jpeg", ".png")
            or path in paths
        ):
            raise ValueError(f"Invalid or duplicate assignment: {path}")
        paths.add(path)
    if len(paths) != 40:
        raise ValueError("Expected exactly 40 image assignments")
    return rows


def image_copy(source, target):
    with Image.open(source) as original:
        oriented = ImageOps.exif_transpose(original)
        oriented.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        mode = "RGBA" if target.suffix == ".png" and (
            "A" in oriented.getbands() or "transparency" in oriented.info
        ) else "RGB"
        pixels = oriented.convert(mode)
        clean = Image.new(mode, pixels.size)
        clean.paste(pixels)
        target.parent.mkdir(parents=True, exist_ok=True)
        options = {"quality": 86, "progressive": True} if target.suffix != ".png" else {}
        clean.save(target, optimize=True, **options)
        with Image.open(target) as exported:
            if exported.getexif() or exported.info.get("xmp"):
                raise ValueError(f"Unexpected metadata in {target}")


def main(source_root):
    rows = load_assignments()
    missing = [row["pfad"] for row in rows if not (source_root / row["pfad"]).is_file()]
    if missing:
        print(f"{len(missing)} files missing:", file=sys.stderr)
        print("\n".join(missing), file=sys.stderr)
        return 1
    with TemporaryDirectory() as directory:
        staged = Path(directory)
        for row in rows:
            path = row["pfad"]
            image_copy(source_root / path, staged / path)
        for row in rows:
            path = row["pfad"]
            target = repo / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((staged / path).read_bytes())
    catalog = json.dumps(rows, ensure_ascii=False, indent=2)
    (repo / "package-images.js").write_text(f"export const packageImages = {catalog};\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/import-images.py EXTRACTED_PACKAGE")
    sys.exit(main(Path(sys.argv[1])))
