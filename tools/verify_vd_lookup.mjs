#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOD_ROOT = process.env.VD_LOOKUP_MOD_ROOT || path.resolve(SCRIPT_DIR, "..");

const OFFICIAL_LANGS = [
  "simp_chinese",
  "english",
  "japanese",
  "korean",
  "russian",
  "german",
  "french",
  "spanish",
  "braz_por",
  "polish",
  "turkish",
];

function checkBraces(relPath) {
  const s = fs.readFileSync(path.join(MOD_ROOT, relPath), "utf8");
  let depth = 0;
  let minDepth = 0;
  let inStr = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '"' && s[i - 1] !== "\\") {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === "#") {
      while (i < s.length && s[i] !== "\n") i += 1;
      continue;
    }
    if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth < minDepth) minDepth = depth;
    }
  }
  return { file: relPath, finalDepth: depth, minDepth };
}

function findIllegalBrackets(text) {
  const bad = [];
  for (const m of text.matchAll(/\[[^\]]*\]/g)) {
    if (!/^\[concept_[a-zA-Z0-9_]+\]$/.test(m[0])) bad.push(m[0]);
  }
  return bad;
}

function extractKeys(text) {
  const keys = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s+([A-Za-z0-9_.-]+):\d*\s*"/);
    if (m) keys.push(m[1]);
  }
  return keys;
}

const braces = [
  checkBraces("gui/vd_lookup_window.gui"),
  checkBraces("gui/vd_lookup_texticons.gui"),
  checkBraces("common/scripted_guis/vd_lookup_data_sgui.txt"),
  checkBraces("common/scripted_guis/vd_lookup_sidebar_button_sgui.txt"),
  checkBraces("common/history/global/vd_lookup_global.txt"),
  checkBraces("common/ideologies/vd_lookup_sidebar_button.txt"),
];

const ymlChecks = [];
let refUiKeys = null;
let refGenCount = null;

for (const lang of OFFICIAL_LANGS) {
  const files = [
    { rel: `localization/${lang}/vd_lookup_l_${lang}.yml`, kind: "ui" },
    { rel: `localization/${lang}/replace/vd_lookup_keybind_l_${lang}.yml`, kind: "keybind" },
    { rel: `localization/${lang}/vd_lookup_generated_l_${lang}.yml`, kind: "generated" },
  ];
  for (const { rel, kind } of files) {
    const full = path.join(MOD_ROOT, rel);
    if (!fs.existsSync(full)) {
      ymlChecks.push({ file: rel, exists: false });
      continue;
    }
    const text = fs.readFileSync(full, "utf8");
    const hasBom = text.charCodeAt(0) === 0xfeff;
    const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/)[0].trim();
    const headerOk = firstLine === `l_${lang}:`;
    const bad = findIllegalBrackets(text);
    const hasForbiddenBareButtonKey = /^\s+vd_lookup_sidebar_button:\d*\s*"/m.test(text);
    const macroLeakRe = /Nbsp|Concept\(|concept_[a-z_]+|Get[A-Z][a-z]+\(|(?:Select)?Localize\(|#tooltip|\bera_[1-5]\b/i;
    const macroLeaks = text
      .split(/\r?\n/)
      .filter((l) => !l.includes("_key:") && !l.trim().startsWith("#") && macroLeakRe.test(l));
    const keys = extractKeys(text);
    let keyParityOk = true;
    if (kind === "ui") {
      if (!refUiKeys) refUiKeys = new Set(keys);
      else keyParityOk = keys.length === refUiKeys.size && keys.every((k) => refUiKeys.has(k));
    } else if (kind === "keybind") {
      keyParityOk = keys.length === 1 && keys[0] === "SETTING_INPUT_ACTION_V";
    } else if (kind === "generated") {
      if (refGenCount === null) refGenCount = keys.length;
      else keyParityOk = keys.length === refGenCount;
    }
    ymlChecks.push({
      file: rel,
      exists: true,
      hasBom,
      headerOk,
      illegalBrackets: bad.length,
      macroLeaks: macroLeaks.length,
      hasForbiddenBareButtonKey,
      keyCount: keys.length,
      keyParityOk,
      sampleBad: bad.slice(0, 3),
      sampleLeak: macroLeaks.slice(0, 2),
    });
  }
}

const oldStaticExists = fs.existsSync(path.join(MOD_ROOT, "gui/vd_lookup_generated_entries.gui"));
const sgui = fs.readFileSync(path.join(MOD_ROOT, "common/scripted_guis/vd_lookup_data_sgui.txt"), "utf8");
const texticons = fs.readFileSync(path.join(MOD_ROOT, "gui/vd_lookup_texticons.gui"), "utf8");

const failedYml = ymlChecks.filter(
  (y) =>
    !y.exists ||
    !y.hasBom ||
    !y.headerOk ||
    y.illegalBrackets > 0 ||
    y.macroLeaks > 0 ||
    y.hasForbiddenBareButtonKey ||
    !y.keyParityOk,
);

const report = {
  languagesChecked: OFFICIAL_LANGS.length,
  ymlFilesChecked: ymlChecks.length,
  ymlAllPassed: failedYml.length === 0,
  failedYml,
  oldStaticGuiDeleted: !oldStaticExists,
  braces,
  counts: {
    texticons: (texticons.match(/^texticon = \{/gm) || []).length,
    metricLoaders: (sgui.match(/^vd_lookup_load_/gm) || []).length,
    catLoaders: (sgui.match(/^vd_lookup_cat_load_/gm) || []).length,
    lawChecks: (sgui.match(/has_law = law_type:/g) || []).length,
    techChecks: (sgui.match(/has_technology_researched = /g) || []).length,
    uiKeysPerLang: refUiKeys ? refUiKeys.size : 0,
    genKeysPerLang: refGenCount || 0,
  },
};

console.log(JSON.stringify(report, null, 2));
if (oldStaticExists) process.exit(1);
if (braces.some((b) => b.finalDepth !== 0 || b.minDepth < 0)) process.exit(1);
if (failedYml.length > 0) process.exit(1);
