import os
import json
import zipfile

MOD_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
META_PATH = os.path.join(MOD_DIR, ".metadata", "metadata.json")
DIST_DIR = os.path.join(MOD_DIR, "dist")
PACKAGE_NAME = "MSL"

with open(META_PATH, "r", encoding="utf-8-sig") as f:
    meta = json.load(f)

version = meta.get("version", "1.1.0")
os.makedirs(DIST_DIR, exist_ok=True)
zip_path = os.path.join(DIST_DIR, f"{PACKAGE_NAME}_v{version}.zip")

include_dirs = [".metadata", "common", "gui", "localization"]
include_files = ["thumbnail.png"]

file_count = 0
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for rel_file in include_files:
        full = os.path.join(MOD_DIR, rel_file)
        if os.path.exists(full):
            zf.write(full, arcname=os.path.join(PACKAGE_NAME, rel_file))
            file_count += 1
        else:
            print(f"WARN: missing {rel_file}")

    for rel_dir in include_dirs:
        base = os.path.join(MOD_DIR, rel_dir)
        if not os.path.isdir(base):
            continue
        for root, _, files in os.walk(base):
            for fn in sorted(files):
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, MOD_DIR)
                zf.write(full, arcname=os.path.join(PACKAGE_NAME, rel))
                file_count += 1

# Clean up temporary probe script if present
probe_p = os.path.join(MOD_DIR, "tools", "probe_assets.py")
if os.path.exists(probe_p):
    os.remove(probe_p)

size_bytes = os.path.getsize(zip_path)
print(f"Packaged {zip_path}: {file_count} files, {size_bytes:,} bytes ({size_bytes / 1024:.1f} KB)")
with zipfile.ZipFile(zip_path, "r") as zf:
    for name in zf.namelist():
        print("  -", name)
