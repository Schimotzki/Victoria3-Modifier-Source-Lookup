# [1.15] Victoria 3: Modifier Source Lookup (`MSL`)

<p align="center">
  <a href="#english"><strong>English</strong></a> ·
  <a href="#简体中文"><strong>简体中文</strong></a> ·
  <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=3865251181"><strong>Steam Workshop</strong></a> ·
  <a href="https://www.vic3database.org"><strong>Vic3database.org</strong></a> ·
  <a href="LICENSE"><strong>License: MITNC-1.1</strong></a>
</p>

<p align="center">
  <img src="thumbnail.png" alt="Victoria 3 Modifier Source Lookup (MSL)" width="880" />
</p>

---

<a id="english"></a>

## English

### Overview

**Modifier Source Lookup (`MSL`)** (`id: com.vic3database.modifier_lookup`, `v1.1.0`) is an in-game modifier reverse-lookup panel for **Victoria 3 (`1.15.*`)**, built on data from [Vic3database.org](https://www.vic3database.org) and integrated via **Community Mod Framework (CMF)**.

Press **`V`** or click the left sidebar information button to check every vanilla source of any modifier without alt-tabbing out of the game.

### Screenshots

<p align="center">
  <img src="screenshots/01_en_panel_influence.jpg" alt="English in-game lookup panel" width="880" />
</p>

### Key Features

- **597 Metrics & 7,107 Vanilla Sources (`1.15.3`)**: Covers Laws & Institutions, Law Amendments, Technologies, Company Prosperity Bonuses, Interest Group Traits, State Traits, Character Traits, Static Modifiers (with their Decision, Journal Entry, or Event names), State Decrees, Mobilization Options, and Ship Modifications.
- **Live Country State Markers & One-Click Filter**: Highlights laws currently enacted and technologies already researched by your country (`Active` / `Researched`), with an **Owned Only** toggle button in the top bar to filter down to active/researched sources immediately.
- **Fast Categorized Navigation**: Browse left-side categories (`Common`, `All`, `Country`, `Economy`, `Pops`, `Military` — defaults to 31 common metrics) and filter on the right by source type or positive/negative effect.
- **Native Visual Polarity & Proportions**: Positive/negative value colors strictly follow vanilla `modifier_type_definitions` polarity rules, and all icons preserve their original aspect ratios.
- **All 11 Official Game Languages**: Full native localization (UTF-8 BOM) for English, Simplified Chinese, Japanese, Korean, Russian, German, French, Spanish, Brazilian Portuguese, Polish, and Turkish. Entity names retain vanilla `$key$` references for automatic compatibility with third-party translation mods.
- **Zero Vanilla Overwrites & Zero Save Footprint**: Built strictly on CMF hooks; dynamic entry lists populate on open and clear on close. Safe to add to existing saves mid-campaign.

### Requirements & Load Order

1. Subscribe to and enable **Community Mod Framework (CMF)**.
2. Place **[1.15] MSL - Modifier Source Lookup** **after** CMF in the Paradox Launcher load order.
3. In-game, press **`V`** or click the sidebar information icon to toggle the panel.

### Repository Layout & Build Pipeline

| Path | Description |
| :--- | :--- |
| `.metadata/` | Paradox Launcher mod metadata (`metadata.json`) |
| `common/` | CMF sidebar button registration, global setup, and scripted GUI data (`vd_lookup_data_sgui.txt`) |
| `gui/` | Native fullscreen UI window (`vd_lookup_window.gui`) and compact texticon definitions |
| `localization/` | Complete 11-language UI, keybind (`replace/`), and generated lookup entries |
| `screenshots/` | Steam Workshop ready 1440p screenshots |
| `tools/` | Data generator (`generate_vd_lookup.mjs`), validator (`verify_vd_lookup.mjs`), thumbnail renderer (`build_thumbnail.py`), and release packager (`package_release.mjs`) |
| `SCHEMA.md` | Architecture and CMF/PdxGui technical notes |
| `WORKSHOP_DESCRIPTION.md` | 12-language Steam Workshop BBCode descriptions |

#### Regenerate & Verify Locally

```powershell
# Optional environment overrides for local game & Vicdata paths:
# $env:VIC3_GAME_DIR = "D:/SteamLibrary/steamapps/common/Victoria 3/game"
# $env:VICDATA_1153_DIR = "D:/Bot/Vic3/vic3database/database/vic3_1.15.3"
# $env:VICDATA_SITE_1153_DIR = "D:/Bot/Vic3/vic3database/site/versions/1.15.3"

node tools/generate_vd_lookup.mjs
node tools/verify_vd_lookup.mjs
node tools/package_release.mjs
```

---

<a id="简体中文"></a>

## 简体中文

### 简介

**修正来源反查面板（Modifier Source Lookup / `MSL`）**（`id: com.vic3database.modifier_lookup`，`v1.1.0`）是一款面向《维多利亚 3》（`1.15.*`）的游戏内修正来源反查工具，数据整理自 [Vic3database.org](https://www.vic3database.org)，基于 **Community Mod Framework (CMF)** 接入。

在游戏中按快捷键 **`V`** 或点击左侧栏信息图标即可打开面板，无需切出游戏即可速查任意指标的全部原版来源。

### 实机预览

<p align="center">
  <img src="screenshots/02_zh_panel_construction.jpg" alt="简体中文游戏内反查面板" width="880" />
</p>

### 主要特性

- **597 项指标 · 7,107 条原版来源（`1.15.3`）**：覆盖法律与机构、法律修正案、科技、公司繁荣度加成、利益集团特质、地区特质、角色特质、静态修正（标注对应决议、日志条目或事件名称）、地区法令、军队动员选项与舰船改装。
- **实时状态标注 + 一键筛选**：自动标注当前国家已颁布的法律与已研发的科技（「生效中 / 已研发」），顶栏提供**「仅看生效/已研」**开关按钮，可一键只看当前已解锁来源。
- **分类与多维筛选**：左侧按「常用 / 全部 / 国家 / 经济 / 人口 / 军事」分类浏览（默认打开 31 项高频常用指标），右侧支持按来源类型与增益/惩罚筛选。
- **原版极性配色与原生图标比例**：数值红绿着色严格读取原版 `modifier_type_definitions` 极性规则，所有图标保持原始宽高比不拉伸。
- **全 11 种官方语言原生本地化**：完整内置游戏全部 11 种官方语言（简中、英、日、韩、俄、德、法、西、葡、波、土，UTF-8 BOM），并保留原版实体 `$key$` 引用，自动兼容牛奶汉化、繁体中文等第三方语言 Mod。
- **零原版文件覆盖 · 零存档残留**：完全基于 CMF 钩子实现，仅在打开面板时加载当前列表、关闭时清空临时列表，支持中途加入已有存档。

### 前置依赖与加载顺序

1. 订阅并启用 **Community Mod Framework (CMF)**。
2. 在启动器加载顺序中将本 Mod 放在 **CMF 之后**。
3. 游戏内按 **`V`** 键或点击左侧栏信息图标即可开关面板。

### 本地重建与校验

```powershell
# 可通过环境变量指定本机游戏与 Vic3database 数据目录：
# $env:VIC3_GAME_DIR = "D:/SteamLibrary/steamapps/common/Victoria 3/game"
# $env:VICDATA_1153_DIR = "D:/Bot/Vic3/vic3database/database/vic3_1.15.3"
# $env:VICDATA_SITE_1153_DIR = "D:/Bot/Vic3/vic3database/site/versions/1.15.3"

node tools/generate_vd_lookup.mjs
node tools/verify_vd_lookup.mjs
node tools/package_release.mjs
```

---

## License & IP Notice

- This repository is licensed under the **[MIT + No Capture License (`MITNC-1.1`)](LICENSE)** (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`).
  - `NC` stands for **No Capture** (not NonCommercial): individuals, modders, developers, and non-excluded organizations remain completely free to use, modify, fork, and distribute this work under MIT-style terms.
  - All rights (including text and data mining rights under EU Directive 2019/790 Art. 4(3)) are expressly reserved against Excluded Parties engaging in asymmetric research restrictions or asymmetric VIP gating, as defined in [`LICENSE`](LICENSE).
- **Victoria 3** is a trademark and copyright of Paradox Interactive AB. No proprietary game binaries or vanilla art assets are redistributed here.
- Requires **Community Mod Framework (CMF)** by the Victoria 3 Modding Co-op.
