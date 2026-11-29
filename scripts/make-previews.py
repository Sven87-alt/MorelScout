"""Generate responsive WebP previews without modifying gallery originals."""
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]


def main():
    originals = sorted([
        *ROOT.glob("photos/*.jpg"),
        *(path for path in ROOT.glob("bilder/**/*") if path.suffix.lower() in {".jpg", ".png"}),
    ])
    for path in originals:
        with Image.open(path) as source:
            original = ImageOps.exif_transpose(source).convert("RGB")
            relative = path.relative_to(ROOT)
            for width in (210, 420):
                height = round(original.height * width / original.width)
                output = ROOT / "previews" / "v1" / str(width) / relative.with_suffix(".webp")
                output.parent.mkdir(parents=True, exist_ok=True)
                original.resize((width, height), Image.Resampling.LANCZOS).save(
                    output, "WEBP", quality=88, method=6
                )


if __name__ == "__main__":
    main()
