"""Build the two static GitHub Pages downloads from the reviewed Skill sources."""

import argparse
import os
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills/content-publisher"
OUTPUT = ROOT / "docs/downloads"
REPO = "https://github.com/riemann-chow-product/content-publisher/blob/main/"

# Only ship public files. Never collect arbitrary files from a local Skill installation.
FILES = {
    "SKILL.md": SKILL / "SKILL.md",
    "skill.js": SKILL / "skill.js",
    "references/setup.md": SKILL / "references/setup.md",
    "references/config.md": SKILL / "references/config.md",
    "references/troubleshooting.md": SKILL / "references/troubleshooting.md",
    "examples/article.md": ROOT / "docs/article.md",
    "examples/sketch.json": ROOT / "examples/sketch.json",
    "examples/sketch-explainer.json": ROOT / "examples/sketch-explainer.json",
    "examples/sketch-feedback.json": ROOT / "examples/sketch-feedback.json",
    "examples/sketch-report.json": ROOT / "examples/sketch-report.json",
    "LICENSE": ROOT / "LICENSE",
}


def downloads():
    archive = BytesIO()
    prompt = standalone = FILES["SKILL.md"].read_text(encoding="utf-8")
    for name, source in FILES.items():
        # Resolve repository-relative links for offline ZIP and single-file imports.
        link = Path(os.path.relpath(source, SKILL)).as_posix()
        url = REPO + source.relative_to(ROOT).as_posix()
        prompt = prompt.replace(f"]({link})", f"]({name})")
        standalone = standalone.replace(f"]({link})", f"]({url})")

    with ZipFile(archive, "w") as bundle:
        for name, source in FILES.items():
            # Fixed timestamp, mode and uncompressed data keep builds byte-identical.
            entry = ZipInfo("content-publisher/" + name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            text = prompt if name == "SKILL.md" else source.read_text(encoding="utf-8")
            bundle.writestr(entry, text.encode("utf-8"))
    yield OUTPUT / "content-publisher.zip", archive.getvalue()
    yield OUTPUT / "SKILL.md", standalone.encode("utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail on missing or stale downloads")
    args = parser.parse_args()
    for path, data in downloads():
        if args.check:
            if not path.is_file() or path.read_bytes() != data:
                raise SystemExit(f"Stale {path.name}. Run python3 scripts/package-skill.py")
        else:
            OUTPUT.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(path.relative_to(ROOT))
