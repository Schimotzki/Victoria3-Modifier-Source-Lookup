# Vicdata In-Game Modifier Lookup — Architecture & Data Contract (`SCHEMA.md`)

## 1. Architecture Overview
This mod embeds Vicdata's Victoria 3 (`1.15.3`) modifier reverse-lookup directly in-game via **Community Mod Framework (CMF)** without overriding any vanilla HUD, topbar, or sidebar files.

- **Entry**: CMF sidebar button (`vd_lookup_sidebar_button`, icon `gfx/interface/icons/generic_icons/information.dds`) + CMF Unified Keybind (`input_v` / `V`).
- **UI Shell**: Native Victoria 3 fullscreen panel (`gui/vd_lookup_window.gui`) modeled on `fullscreen_block_window` (including `topbar_bg.dds` dark velvet backdrop so `com_fullscreen` hides the Outliner without washing out the topbar).
- **Strict File Separation**:
  - **Hand-written shell** (edit manually):
    - `gui/vd_lookup_window.gui`
    - `localization/{simp_chinese,english}/vd_lookup_l_*.yml`
    - `common/history/global/vd_lookup_global.txt`
    - `common/ideologies/vd_lookup_sidebar_button.txt`
    - `common/scripted_guis/vd_lookup_sidebar_button_sgui.txt`
  - **Auto-generated zone** (whole-file overwrite by `tools/generate_vd_lookup.mjs`):
    - `gui/vd_lookup_generated_entries.gui`
    - `localization/{simp_chinese,english}/vd_lookup_generated_l_*.yml`

## 2. One-Command Regeneration (Game / Vicdata Update)
```powershell
node tools/generate_vd_lookup.mjs
```

### Data Sources Integrated (10 Sources)
1. **Laws & Institution Modifiers** (`database/vic3_1.15.3/laws.json`) — with live `[ObjectsEqual(GetLawType(...), GetPlayer.GetActiveLawFromGroup(...).GetLawType)]` active badge
2. **Law Amendments** (`database/vic3_1.15.3/law_amendments.json`)
3. **Technologies** (`database/vic3_1.15.3/technologies.json`) — with live `[GetTechnology(...).HasResearchedTech(GetPlayer.Self)]` researched badge
4. **Companies** (`database/vic3_1.15.3/companies.json`, prosperity modifiers)
5. **Interest Group Traits** (`database/vic3_1.15.3/interest_group_traits.json` + `interest_groups.json`)
6. **State Traits** (`database/vic3_1.15.3/state_regions.json`, all 225 state traits)
7. **Character Traits** (`database/vic3_1.15.3/character_traits.json`, all 127 traits across all scopes)
8. **Static Modifiers** (`site/versions/1.15.3/data-static-modifiers.js`, with specific event/journal/decision trigger names)
9. **State Decrees** (`game/common/decrees/00_decree.txt`)
10. **Mobilization Options & Ship Modifications** (`mobilization_options.json`, `ship_modifications.json`)

### Authoritative Polarity & Localization Rules
- **Color Polarity**: Loaded directly from vanilla `game/common/modifier_type_definitions/` (`color = good | bad | neutral`).
- **Official Terminology Only**: Uses vanilla `$key$` references and Vicdata 1.15.3 official localized strings (`zh-Hans` / `en`). Never invents terms.
- **Stem Disambiguation**: When the same modifier stem has both `_add` and `_mult`, appends `（固定）`/`（%）` (`(Flat)`/`(%)`) automatically.

## 3. Critical Victoria 3 / CMF Gotchas (Do Not Violate)
1. **Never define a bare `<flag_key>:` loc key for a CMF sidebar button** (`vd_lookup_sidebar_button: "..."`). `Scope.GetFlagName` automatically localizes matching bare keys, causing `GetScriptedGui(Scope.GetFlagName)` to return `nullptr` and hide the button. Define only `_desc` and `_tooltip`.
2. **Never put literal `[...]` square brackets in `.yml` localization strings** (except intentional `[concept_...]`). PdxGui parses `[...]` as script expressions and renders the entire string blank on failure.
3. **UTF-8 with BOM (`\uFEFF`)** is required on all `localization/*/*.yml` and `common/*/*.txt` files.
