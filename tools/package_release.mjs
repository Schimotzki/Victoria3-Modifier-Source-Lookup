#!/usr/bin/env node
/**
 * Package a clean release ZIP of vd_modifier_lookup excluding dev-only files
 * (tools/, SCHEMA.md, WORKSHOP_DESCRIPTION.md, dist/, .git).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOD_ROOT = process.env.VD_LOOKUP_MOD_ROOT || path.resolve(SCRIPT_DIR, "..");
const PACKAGE_NAME = "MSL";
const meta = JSON.parse(fs.readFileSync(path.join(MOD_ROOT, ".metadata/metadata.json"), "utf8"));
const version = meta.version || "1.1.0";
const DIST_DIR = path.join(MOD_ROOT, "dist");
const STAGE_DIR = path.join(DIST_DIR, PACKAGE_NAME);
const ZIP_PATH = path.join(DIST_DIR, `${PACKAGE_NAME}_v${version}.zip`);

const INCLUDE_ITEMS = [".metadata", "common", "gui", "localization", "thumbnail.png"];

fs.rmSync(STAGE_DIR, { recursive: true, force: true });
fs.mkdirSync(STAGE_DIR, { recursive: true });

const copied = [];
const skipped = [];
for (const item of INCLUDE_ITEMS) {
  const src = path.join(MOD_ROOT, item);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(STAGE_DIR, item), { recursive: true });
    copied.push(item);
  } else {
    skipped.push(item);
  }
}

if (fs.existsSync(ZIP_PATH)) fs.unlinkSync(ZIP_PATH);
execFileSync(
  "powershell.exe",
  [
    "-NoProfile",
    "-Command",
    `Compress-Archive -Path '${STAGE_DIR}' -DestinationPath '${ZIP_PATH}' -Force`,
  ],
  { stdio: "inherit" },
);

fs.rmSync(STAGE_DIR, { recursive: true, force: true });

console.log(
  JSON.stringify(
    {
      version,
      zipPath: ZIP_PATH,
      zipBytes: fs.statSync(ZIP_PATH).size,
      included: copied,
      missingOptional: skipped,
    },
    null,
    2,
  ),
);
