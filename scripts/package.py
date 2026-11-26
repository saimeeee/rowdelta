"""Create the offline distribution with Python 3's standard library."""
import argparse
from pathlib import Path
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
REQUIRED = (
    "index.html", "assets/app.js", "assets/core.js", "assets/demo.js", "assets/style.css",
    "cli.js", "package.json", "LICENSE", "README.md", "README.zh-CN.md",
    "docs/workspace.png", "scripts/package.py",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path, default=ROOT / "rowdelta.zip")
    output = parser.parse_args().output.resolve()
    if output.suffix.lower() != ".zip":
        parser.error("Choose a .zip output path.")
    files = {ROOT / name for name in REQUIRED}
    for directory in ("assets", "examples", "test"):
        files.update(path for path in (ROOT / directory).rglob("*") if path.is_file())
    for path in files:
        if not path.is_file():
            parser.error("Missing distribution input: " + str(path))
    output.parent.mkdir(parents=True, exist_ok=True)
    if output in files or any(folder in output.parents for folder in (ROOT / "assets", ROOT / "examples", ROOT / "test")):
        parser.error("Choose an output path outside the distribution inputs.")
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        working = Path(staging) / "rowdelta.zip"
        with zipfile.ZipFile(working, "w") as archive:
            for path in sorted(files):
                name = path.relative_to(ROOT).as_posix()
                item = zipfile.ZipInfo("rowdelta/" + name, date_time=(2026, 1, 1, 0, 0, 0))
                item.create_system = 3
                item.external_attr = (0o100755 if name == "cli.js" else 0o100644) << 16
                data = path.read_bytes()
                if path.suffix != ".png":
                    data = data.replace(b"\r\n", b"\n")
                archive.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        working.replace(output)
    print(output)


if __name__ == "__main__":
    main()
