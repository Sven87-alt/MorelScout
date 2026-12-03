"""Stream target-family candidates from a GBIF SIMPLE_CSV ZIP."""

import argparse
import pathlib
import re
import zipfile

from import_gbif_morels import ALIASES, LORCHELS

FAMILY_NAMES = {"Morchellaceae", "Discinaceae"}
GENUS_NAMES = {"Morchella", "Verpa", "Disciotis", "Paradiscina"} | LORCHELS
NAMES = FAMILY_NAMES | GENUS_NAMES | set(ALIASES)
PATTERN = re.compile(rb"\t(?:" + b"|".join(re.escape(name.encode("ascii")) for name in sorted(NAMES)) + rb")(?=[\t ])", re.I)


def scan(archive, candidates):
    with zipfile.ZipFile(archive) as source:
        entries = [entry for entry in source.infolist() if not entry.is_dir()]
        if len(entries) != 1 or not entries[0].filename.endswith(".csv"):
            raise ValueError("Expected one GBIF SIMPLE_CSV member")
        with source.open(entries[0]) as data, candidates.open("wb") as target:
            header = data.readline()
            if not header.startswith(b"gbifID\tdatasetKey\toccurrenceID\t"):
                raise ValueError("Unexpected GBIF header")
            target.write(header)
            carry = b""
            rows = kept = chunks = 0
            while block := data.read(32 * 1024 * 1024):
                combined = carry + block
                end = combined.rfind(b"\n") + 1
                carry = combined[end:]
                rows += combined.count(b"\n", 0, end)
                previous = -1
                for match in PATTERN.finditer(combined, 0, end):
                    if match.start() < previous:
                        continue
                    start = combined.rfind(b"\n", 0, match.start()) + 1
                    previous = combined.find(b"\n", match.end()) + 1
                    target.write(combined[start:previous])
                    kept += 1
                chunks += 1
                if chunks % 100 == 0:
                    target.flush()
                    print(rows, kept, flush=True)
            if carry:
                raise ValueError("Unexpected final record without newline")
    print("COMPLETE", rows, kept, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=pathlib.Path)
    parser.add_argument("candidates", type=pathlib.Path)
    args = parser.parse_args()
    scan(args.archive, args.candidates)
