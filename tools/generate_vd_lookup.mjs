#!/usr/bin/env node
/**
 * Generate Victoria 3 in-game Modifier Lookup Panel auto-generated files
 * for ALL 11 official Victoria 3 languages from ALL 10 Victoria 3 1.15.3 / Vicdata sources
 * + authoritative vanilla `common/modifier_type_definitions/` polarity/format rules
 * + vanilla `game/localization/<lang>/` official terminology.
 *
 * Sources covered:
 *   1. Laws & Institution Modifiers (laws.json)
 *   2. Law Amendments (law_amendments.json)
 *   3. Technologies (technologies.json)
 *   4. Companies Prosperity Modifiers (companies.json)
 *   5. Interest Group Traits (interest_group_traits.json + interest_groups.json)
 *   6. State Traits (state_regions.json -> all 225 state traits)
 *   7. Character Traits (character_traits.json -> all 127 traits across all scopes)
 *   8. Static Modifiers (site/versions/1.15.3/data-static-modifiers.js)
 *   9. State Decrees (game/common/decrees/00_decree.txt)
 *  10. Mobilization Options & Ship Modifications (mobilization_options.json, ship_modifications.json)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadAuthoritativeModifierTypeDefinitions } from "file:///D:/Bot/Vic3/vic3database/scripts/lib/modifier-type-definitions.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const VICDATA_DB_DIR = process.env.VICDATA_1153_DIR || "D:/Bot/Vic3/vic3database/database/vic3_1.15.3";
const VICDATA_SITE_DIR = process.env.VICDATA_SITE_1153_DIR || "D:/Bot/Vic3/vic3database/site/versions/1.15.3";
const VIC3_GAME_DIR = process.env.VIC3_GAME_DIR || "D:/SteamLibrary/steamapps/common/Victoria 3/game";
const VIC3_LOC_ROOT = process.env.VIC3_LOC_ROOT || `${VIC3_GAME_DIR}/localization`;
const VIC3_MOD_DEFS_DIR =
  process.env.VIC3_MOD_DEFS_DIR ||
  `${VIC3_GAME_DIR}/common/modifier_type_definitions`;
const VIC3_DECREES_FILE =
  process.env.VIC3_DECREES_FILE ||
  `${VIC3_GAME_DIR}/common/decrees/00_decree.txt`;
const MOD_ROOT = process.env.VD_LOOKUP_MOD_ROOT || path.resolve(SCRIPT_DIR, "..");
const MIN_SOURCES = Number(process.env.VD_LOOKUP_MIN_SOURCES || 2);
const MAX_EVENT_STATIC_PER_METRIC = Number(process.env.VD_LOOKUP_MAX_EVENT_STATIC || 25);

const LANG_CONFIGS = [
  {
    v3Lang: "simp_chinese",
    siteCode: "zh-Hans",
    isZh: true,
    eraWord: "时代",
    flatSuffix: "（固定）",
    pctSuffix: "（%）",
    yesNo: ["是", "否"],
    techCat: { production: "生产", military: "军事", society: "社会" },
    approval: { loyal: "忠诚 (+10)", happy: "满意 (+5)", neutral: "中立", unhappy: "不满 (-5)", angry: "愤怒 (-10)" },
    ctScope: {
      character: "角色自身效果",
      command: "统帅/军队效果",
      country: "国家统治者效果",
      interest_group: "利益集团领袖效果",
      agitator: "鼓动者效果",
      executive: "公司高管效果",
    },
    staticCtx: {
      system: "系统内置",
      decision: "决议",
      journal: "日志条目",
      other_script: "脚本触发",
      event: "事件触发",
      unreferenced: "静态修正",
    },
    fmtLawActive: (lg, nameRef) => `${lg}法律：通过「${nameRef}」生效`,
    fmtLawInst: (lg) => `${lg}机构：每级机构生效`,
    fmtLawAmend: (parentRef) => (parentRef ? `法律修正案（${parentRef}）` : "法律修正案"),
    fmtTech: (cat, era) => `${cat}科技 · ${era}`,
    fmtCompany: () => "公司繁荣度达到 100 生效",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef}（${igRef}）` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`好感度 ${op} ${app}`);
      return parts.length ? `利益集团特质：${parts.join(" · ")}` : "利益集团特质";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `地区特质（${count} 个地区：${samples.join("、")}）`
        : `地区特质（共 ${count} 个地区，如 ${samples.join("、")} 等）`,
    fmtCharTrait: (scopeText) => `角色特质 · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `静态修正 · ${ctx}：${titles.slice(0, 2).map((t) => `「${t}」`).join("、")}${titles.length > 2 ? " 等" : ""}`
        : `静态修正 · ${ctx}`,
    fmtDecree: (cost) => `地区法令：消耗 ${cost} @aut!权威力`,
    fmtMob: () => "军队动员选项：启用后对所属部队生效",
    fmtShip: () => "舰船改装模块：装备于对应舰型生效",
  },
  {
    v3Lang: "english",
    siteCode: "en",
    isZh: false,
    eraWord: "Era",
    flatSuffix: " (Flat)",
    pctSuffix: " (%)",
    yesNo: ["Yes", "No"],
    techCat: { production: "Production", military: "Military", society: "Society" },
    approval: { loyal: "Loyal (+10)", happy: "Happy (+5)", neutral: "Neutral", unhappy: "Unhappy (-5)", angry: "Angry (-10)" },
    ctScope: {
      character: "Character Effect",
      command: "Commander Effect",
      country: "Ruler Country Effect",
      interest_group: "IG Leader Effect",
      agitator: "Agitator Effect",
      executive: "Executive Effect",
    },
    staticCtx: {
      system: "System Built-in",
      decision: "Decision",
      journal: "Journal Entry",
      other_script: "Script",
      event: "Event",
      unreferenced: "Static Modifier",
    },
    fmtLawActive: (lg, nameRef) => `${lg} Law: Active with ${nameRef}`,
    fmtLawInst: (lg) => `${lg} Institution: Per institution level`,
    fmtLawAmend: (parentRef) => (parentRef ? `Law Amendment (${parentRef})` : "Law Amendment"),
    fmtTech: (cat, era) => `${cat} Tech · ${era}`,
    fmtCompany: () => "Active at 100 Prosperity",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Approval ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `IG Trait: ${parts.join(" · ")}` : "IG Trait";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `State Trait (${count} states: ${samples.join(", ")})`
        : `State Trait (${count} states, e.g. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Character Trait · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Static Modifier · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? ", etc." : ""}`
        : `Static Modifier · ${ctx}`,
    fmtDecree: (cost) => `State Decree: Costs ${cost} @aut! Authority`,
    fmtMob: () => "Mobilization Option: Active for assigned armies",
    fmtShip: () => "Ship Modification: Active on equipped ship class",
  },
  {
    v3Lang: "japanese",
    siteCode: "ja",
    isZh: true,
    eraWord: "時代",
    flatSuffix: "（固定）",
    pctSuffix: "（%）",
    yesNo: ["はい", "いいえ"],
    techCat: { production: "生産", military: "軍事", society: "社会" },
    approval: { loyal: "忠誠 (+10)", happy: "満足 (+5)", neutral: "中立", unhappy: "不満 (-5)", angry: "憤慨 (-10)" },
    ctScope: {
      character: "キャラクター自身の効果",
      command: "指揮官・部隊効果",
      country: "統治者の国家効果",
      interest_group: "利益集団指導者効果",
      agitator: "扇動者効果",
      executive: "企業経営者効果",
    },
    staticCtx: {
      system: "システム内蔵",
      decision: "ディシジョン",
      journal: "ジャーナル記事",
      other_script: "スクリプト",
      event: "イベント",
      unreferenced: "静的補正",
    },
    fmtLawActive: (lg, nameRef) => `${lg}の法律：「${nameRef}」施行時に有効`,
    fmtLawInst: (lg) => `${lg}の制度：制度レベルごとに適用`,
    fmtLawAmend: (parentRef) => (parentRef ? `法律修正案（${parentRef}）` : "法律修正案"),
    fmtTech: (cat, era) => `${cat}技術 · ${era}`,
    fmtCompany: () => "企業繁栄度 100 で有効",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef}（${igRef}）` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`支持度 ${op} ${app}`);
      return parts.length ? `利益集団特性：${parts.join(" · ")}` : "利益集団特性";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `州特性（${count}州：${samples.join("、")}）`
        : `州特性（全${count}州：${samples.join("、")} ほか）`,
    fmtCharTrait: (scopeText) => `人物特性 · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `静的補正 · ${ctx}：${titles.slice(0, 2).map((t) => `「${t}」`).join("、")}${titles.length > 2 ? " ほか" : ""}`
        : `静的補正 · ${ctx}`,
    fmtDecree: (cost) => `布告：${cost} @aut!権力を消費`,
    fmtMob: () => "動員オプション：配備した陸軍に適用",
    fmtShip: () => "艦船改修：装備した艦種に適用",
  },
  {
    v3Lang: "korean",
    siteCode: "ko",
    isZh: false,
    eraWord: "시대",
    flatSuffix: " (고정)",
    pctSuffix: " (%)",
    yesNo: ["예", "아니오"],
    techCat: { production: "생산", military: "군사", society: "사회" },
    approval: { loyal: "충성 (+10)", happy: "행복 (+5)", neutral: "중립", unhappy: "불만 (-5)", angry: "분노 (-10)" },
    ctScope: {
      character: "인물 효과",
      command: "지휘관 효과",
      country: "통치자 국가 효과",
      interest_group: "이해 집단 지도자 효과",
      agitator: "선동가 효과",
      executive: "기업 경영자 효과",
    },
    staticCtx: {
      system: "시스템 내장",
      decision: "결단",
      journal: "일지 항목",
      other_script: "스크립트",
      event: "이벤트",
      unreferenced: "정적 수정치",
    },
    fmtLawActive: (lg, nameRef) => `${lg} 법: ${nameRef} 시행 시 적용`,
    fmtLawInst: (lg) => `${lg} 기관: 기관 단계별 적용`,
    fmtLawAmend: (parentRef) => (parentRef ? `법률 개정안 (${parentRef})` : "법률 개정안"),
    fmtTech: (cat, era) => `${cat} 기술 · ${era}`,
    fmtCompany: () => "기업 번영도 100 도달 시 적용",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`지지도 ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `이해 집단 특성: ${parts.join(" · ")}` : "이해 집단 특성";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `주 특성 (${count}개 주: ${samples.join(", ")})`
        : `주 특성 (총 ${count}개 주: ${samples.join(", ")} 등)`,
    fmtCharTrait: (scopeText) => `인물 특성 · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `정적 수정치 · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? " 등" : ""}`
        : `정적 수정치 · ${ctx}`,
    fmtDecree: (cost) => `칙령: ${cost} @aut!권위 소모`,
    fmtMob: () => "동원 옵션: 배치된 군대에 적용",
    fmtShip: () => "함선 개조: 장착한 함급에 적용",
  },
  {
    v3Lang: "russian",
    siteCode: "ru",
    isZh: false,
    eraWord: "Эпоха",
    flatSuffix: " (фикс.)",
    pctSuffix: " (%)",
    yesNo: ["Да", "Нет"],
    techCat: { production: "Производство", military: "Армия", society: "Общество" },
    approval: { loyal: "Лояльность (+10)", happy: "Довольство (+5)", neutral: "Нейтралитет", unhappy: "Недовольство (-5)", angry: "Гнев (-10)" },
    ctScope: {
      character: "Эффект персонажа",
      command: "Эффект командира",
      country: "Эффект правителя",
      interest_group: "Эффект лидера ЗГ",
      agitator: "Эффект агитатора",
      executive: "Эффект руководителя",
    },
    staticCtx: {
      system: "Системный",
      decision: "Решение",
      journal: "Запись в дневнике",
      other_script: "Скрипт",
      event: "Событие",
      unreferenced: "Стат. модификатор",
    },
    fmtLawActive: (lg, nameRef) => `Закон (${lg}): действует при ${nameRef}`,
    fmtLawInst: (lg) => `Институт (${lg}): за каждый уровень`,
    fmtLawAmend: (parentRef) => (parentRef ? `Поправка к закону (${parentRef})` : "Поправка к закону"),
    fmtTech: (cat, era) => `${cat} · ${era}`,
    fmtCompany: () => "Активно при процветании компании 100",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Одобрение ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `Черта ЗГ: ${parts.join(" · ")}` : "Черта ЗГ";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Черта области (${count} обл.: ${samples.join(", ")})`
        : `Черта области (${count} обл., напр. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Черта персонажа · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Стат. модификатор · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? " и др." : ""}`
        : `Стат. модификатор · ${ctx}`,
    fmtDecree: (cost) => `Указ: стоит ${cost} @aut! авторитета`,
    fmtMob: () => "Вариант мобилизации: действует для назначенных армий",
    fmtShip: () => "Модификация корабля: действует для оснащённого класса",
  },
  {
    v3Lang: "german",
    siteCode: "de",
    isZh: false,
    eraWord: "Ära",
    flatSuffix: " (Fest)",
    pctSuffix: " (%)",
    yesNo: ["Ja", "Nein"],
    techCat: { production: "Produktion", military: "Militär", society: "Gesellschaft" },
    approval: { loyal: "Loyal (+10)", happy: "Zufrieden (+5)", neutral: "Neutral", unhappy: "Unzufrieden (-5)", angry: "Wütend (-10)" },
    ctScope: {
      character: "Charaktereffekt",
      command: "Befehlshabereffekt",
      country: "Herrschereffekt",
      interest_group: "IG-Anführereffekt",
      agitator: "Agitatoreffekt",
      executive: "Vorstandseffekt",
    },
    staticCtx: {
      system: "System",
      decision: "Entscheidung",
      journal: "Journaleintrag",
      other_script: "Skript",
      event: "Ereignis",
      unreferenced: "Stat. Modifikator",
    },
    fmtLawActive: (lg, nameRef) => `${lg}-Gesetz: Aktiv mit ${nameRef}`,
    fmtLawInst: (lg) => `${lg}-Institution: Pro Institutionsstufe`,
    fmtLawAmend: (parentRef) => (parentRef ? `Gesetzesänderung (${parentRef})` : "Gesetzesänderung"),
    fmtTech: (cat, era) => `${cat}-Technik · ${era}`,
    fmtCompany: () => "Aktiv bei 100 Wohlstand",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Zustimmung ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `IG-Eigenschaft: ${parts.join(" · ")}` : "IG-Eigenschaft";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Staatseigenschaft (${count} Staaten: ${samples.join(", ")})`
        : `Staatseigenschaft (${count} Staaten, z. B. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Charaktereigenschaft · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Stat. Modifikator · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? " u. a." : ""}`
        : `Stat. Modifikator · ${ctx}`,
    fmtDecree: (cost) => `Erlass: Kostet ${cost} @aut! Autorität`,
    fmtMob: () => "Mobilisierungsoption: Aktiv für zugewiesene Armeen",
    fmtShip: () => "Schiffsmodifikation: Aktiv für ausgerüstete Schiffsklasse",
  },
  {
    v3Lang: "french",
    siteCode: "fr",
    isZh: false,
    eraWord: "Ère",
    flatSuffix: " (Fixe)",
    pctSuffix: " (%)",
    yesNo: ["Oui", "Non"],
    techCat: { production: "Production", military: "Militaire", society: "Société" },
    approval: { loyal: "Loyal (+10)", happy: "Heureux (+5)", neutral: "Neutre", unhappy: "Mécontent (-5)", angry: "En colère (-10)" },
    ctScope: {
      character: "Effet de personnage",
      command: "Effet de commandant",
      country: "Effet du dirigeant",
      interest_group: "Effet de chef de GI",
      agitator: "Effet d'agitateur",
      executive: "Effet de dirigeant de compagnie",
    },
    staticCtx: {
      system: "Système",
      decision: "Décision",
      journal: "Entrée de journal",
      other_script: "Script",
      event: "Événement",
      unreferenced: "Modificateur statique",
    },
    fmtLawActive: (lg, nameRef) => `Loi (${lg}) : actif avec ${nameRef}`,
    fmtLawInst: (lg) => `Institution (${lg}) : par niveau d'institution`,
    fmtLawAmend: (parentRef) => (parentRef ? `Amendement de loi (${parentRef})` : "Amendement de loi"),
    fmtTech: (cat, era) => `Technologie ${cat} · ${era}`,
    fmtCompany: () => "Actif à 100 de prospérité",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Approbation ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `Trait de GI : ${parts.join(" · ")}` : "Trait de GI";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Trait d'État (${count} États : ${samples.join(", ")})`
        : `Trait d'État (${count} États, ex. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Trait de personnage · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Modificateur statique · ${ctx} : ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? ", etc." : ""}`
        : `Modificateur statique · ${ctx}`,
    fmtDecree: (cost) => `Décret : coûte ${cost} @aut! Autorité`,
    fmtMob: () => "Option de mobilisation : actif pour les armées assignées",
    fmtShip: () => "Modification de navire : actif sur la classe équipée",
  },
  {
    v3Lang: "spanish",
    siteCode: "es",
    isZh: false,
    eraWord: "Era",
    flatSuffix: " (Fijo)",
    pctSuffix: " (%)",
    yesNo: ["Sí", "No"],
    techCat: { production: "Producción", military: "Ejército", society: "Sociedad" },
    approval: { loyal: "Leal (+10)", happy: "Feliz (+5)", neutral: "Neutral", unhappy: "Infeliz (-5)", angry: "Enfadado (-10)" },
    ctScope: {
      character: "Efecto de personaje",
      command: "Efecto de comandante",
      country: "Efecto de gobernante",
      interest_group: "Efecto de líder de GI",
      agitator: "Efecto de agitador",
      executive: "Efecto de ejecutivo",
    },
    staticCtx: {
      system: "Sistema",
      decision: "Decisión",
      journal: "Entrada de diario",
      other_script: "Script",
      event: "Evento",
      unreferenced: "Modificador estático",
    },
    fmtLawActive: (lg, nameRef) => `Ley (${lg}): activa con ${nameRef}`,
    fmtLawInst: (lg) => `Institución (${lg}): por nivel de institución`,
    fmtLawAmend: (parentRef) => (parentRef ? `Enmienda de ley (${parentRef})` : "Enmienda de ley"),
    fmtTech: (cat, era) => `Tecnología de ${cat} · ${era}`,
    fmtCompany: () => "Activo con 100 de prosperidad",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Aprobación ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `Rasgo de GI: ${parts.join(" · ")}` : "Rasgo de GI";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Rasgo de estado (${count} estados: ${samples.join(", ")})`
        : `Rasgo de estado (${count} estados, ej. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Rasgo de personaje · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Modificador estático · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? ", etc." : ""}`
        : `Modificador estático · ${ctx}`,
    fmtDecree: (cost) => `Decreto: cuesta ${cost} @aut! Autoridad`,
    fmtMob: () => "Opción de movilización: activa para ejércitos asignados",
    fmtShip: () => "Modificación de barco: activa en la clase equipada",
  },
  {
    v3Lang: "braz_por",
    siteCode: "pt-BR",
    isZh: false,
    eraWord: "Era",
    flatSuffix: " (Fixo)",
    pctSuffix: " (%)",
    yesNo: ["Sim", "Não"],
    techCat: { production: "Produção", military: "Militares", society: "Sociedade" },
    approval: { loyal: "Leal (+10)", happy: "Feliz (+5)", neutral: "Neutro", unhappy: "Infeliz (-5)", angry: "Furioso (-10)" },
    ctScope: {
      character: "Efeito de personagem",
      command: "Efeito de comandante",
      country: "Efeito do governante",
      interest_group: "Efeito de líder de GI",
      agitator: "Efeito de agitador",
      executive: "Efeito de executivo",
    },
    staticCtx: {
      system: "Sistema",
      decision: "Decisão",
      journal: "Entrada de diário",
      other_script: "Script",
      event: "Evento",
      unreferenced: "Modificador estático",
    },
    fmtLawActive: (lg, nameRef) => `Lei (${lg}): ativa com ${nameRef}`,
    fmtLawInst: (lg) => `Instituição (${lg}): por nível de instituição`,
    fmtLawAmend: (parentRef) => (parentRef ? `Emenda de lei (${parentRef})` : "Emenda de lei"),
    fmtTech: (cat, era) => `Tecnologia (${cat}) · ${era}`,
    fmtCompany: () => "Ativo com 100 de prosperidade",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Aprovação ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `Traço de GI: ${parts.join(" · ")}` : "Traço de GI";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Traço de estado (${count} estados: ${samples.join(", ")})`
        : `Traço de estado (${count} estados, ex. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Traço de personagem · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Modificador estático · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? ", etc." : ""}`
        : `Modificador estático · ${ctx}`,
    fmtDecree: (cost) => `Decreto: custa ${cost} @aut! Autoridade`,
    fmtMob: () => "Opção de mobilização: ativa para exércitos designados",
    fmtShip: () => "Modificação de navio: ativa na classe equipada",
  },
  {
    v3Lang: "polish",
    siteCode: "pl",
    isZh: false,
    eraWord: "Epoka",
    flatSuffix: " (Stałe)",
    pctSuffix: " (%)",
    yesNo: ["Tak", "Nie"],
    techCat: { production: "Produkcja", military: "Wojsko", society: "Społeczeństwo" },
    approval: { loyal: "Lojalna (+10)", happy: "Zadowolona (+5)", neutral: "Neutralna", unhappy: "Niezadowolona (-5)", angry: "Wściekła (-10)" },
    ctScope: {
      character: "Efekt postaci",
      command: "Efekt dowódcy",
      country: "Efekt władcy",
      interest_group: "Efekt lidera GI",
      agitator: "Efekt agitatora",
      executive: "Efekt zarządcy",
    },
    staticCtx: {
      system: "Systemowy",
      decision: "Decyzja",
      journal: "Wpis w dzienniku",
      other_script: "Skrypt",
      event: "Wydarzenie",
      unreferenced: "Statyczny modyfikator",
    },
    fmtLawActive: (lg, nameRef) => `Prawo (${lg}): aktywne z ${nameRef}`,
    fmtLawInst: (lg) => `Instytucja (${lg}): za każdy poziom instytucji`,
    fmtLawAmend: (parentRef) => (parentRef ? `Poprawka do prawa (${parentRef})` : "Poprawka do prawa"),
    fmtTech: (cat, era) => `Technologia (${cat}) · ${era}`,
    fmtCompany: () => "Aktywne przy 100 dobrobytu firmy",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Poparcie ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `Cecha GI: ${parts.join(" · ")}` : "Cecha GI";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Cecha stanu (${count} stany: ${samples.join(", ")})`
        : `Cecha stanu (${count} stanów, np. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Cecha postaci · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Statyczny modyfikator · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? " itd." : ""}`
        : `Statyczny modyfikator · ${ctx}`,
    fmtDecree: (cost) => `Rozporządzenie: kosztuje ${cost} @aut! Zwierzchnictwa`,
    fmtMob: () => "Opcja mobilizacji: aktywna dla przypisanych armii",
    fmtShip: () => "Modyfikacja okrętu: aktywna dla wyposażonej klasy",
  },
  {
    v3Lang: "turkish",
    siteCode: "tr",
    isZh: false,
    eraWord: "Çağ",
    flatSuffix: " (Sabit)",
    pctSuffix: " (%)",
    yesNo: ["Evet", "Hayır"],
    techCat: { production: "Üretim", military: "Ordu", society: "Topluluk" },
    approval: { loyal: "Sadık (+10)", happy: "Mutlu (+5)", neutral: "Tarafsız", unhappy: "Mutsuz (-5)", angry: "Öfkeli (-10)" },
    ctScope: {
      character: "Karakter Etkisi",
      command: "Komutan Etkisi",
      country: "Hükümdar Etkisi",
      interest_group: "ÇG Lideri Etkisi",
      agitator: "Kışkırtıcı Etkisi",
      executive: "Yönetici Etkisi",
    },
    staticCtx: {
      system: "Sistem",
      decision: "Karar",
      journal: "Günlük Kaydı",
      other_script: "Betik",
      event: "Olay",
      unreferenced: "Statik Değiştirici",
    },
    fmtLawActive: (lg, nameRef) => `Kanun (${lg}): ${nameRef} ile etkin`,
    fmtLawInst: (lg) => `Kurum (${lg}): kurum seviyesi başına`,
    fmtLawAmend: (parentRef) => (parentRef ? `Kanun Değişikliği (${parentRef})` : "Kanun Değişikliği"),
    fmtTech: (cat, era) => `${cat} Teknolojisi · ${era}`,
    fmtCompany: () => "100 Refah seviyesinde etkin",
    fmtIgName: (nameRef, igRef) => (igRef ? `${nameRef} (${igRef})` : nameRef),
    fmtIgCond: (igRef, op, app) => {
      const parts = [];
      if (igRef) parts.push(igRef);
      if (op && app) parts.push(`Onay ${op === "≥" ? ">=" : "<="} ${app}`);
      return parts.length ? `ÇG Özelliği: ${parts.join(" · ")}` : "ÇG Özelliği";
    },
    fmtStateTrait: (count, samples) =>
      count <= 3
        ? `Vilayet Özelliği (${count} vilayet: ${samples.join(", ")})`
        : `Vilayet Özelliği (${count} vilayet, ör. ${samples.join(", ")})`,
    fmtCharTrait: (scopeText) => `Karakter Özelliği · ${scopeText}`,
    fmtStaticMod: (ctx, titles) =>
      titles.length > 0
        ? `Statik Değiştirici · ${ctx}: ${titles.slice(0, 2).join(", ")}${titles.length > 2 ? " vb." : ""}`
        : `Statik Değiştirici · ${ctx}`,
    fmtDecree: (cost) => `Hüküm: ${cost} @aut! Otorite harcar`,
    fmtMob: () => "Seferberlik Seçeneği: atanan ordularda etkin",
    fmtShip: () => "Gemi Modifikasyonu: donatılan gemi sınıfında etkin",
  },
];

// High-frequency gameplay metrics pinned at the top of the directory (and top of their category tabs)
const PINNED_METRICS = [
  "state_working_adult_ratio_add",
  "state_market_access_price_impact",
  "state_construction_mult",
  "building_construction_sector_throughput_add",
  "building_group_bg_manufacturing_throughput_add",
  "building_throughput_add",
  "country_authority_add",
  "country_authority_mult",
  "country_bureaucracy_mult",
  "country_bureaucracy_add",
  "country_influence_mult",
  "country_influence_add",
  "country_loan_interest_rate_mult",
  "country_loan_interest_rate_add",
  "country_minting_mult",
  "country_minting_add",
  "country_tech_spread_mult",
  "country_weekly_innovation_max_add",
  "state_education_access_add",
  "state_birth_rate_mult",
  "state_mortality_mult",
  "state_radicals_from_sol_change_mult",
  "state_radicals_from_political_movements_mult",
  "state_loyalists_from_sol_change_mult",
  "state_infrastructure_mult",
  "state_tax_capacity_mult",
  "state_tax_capacity_add",
  "state_trade_advantage_mult",
  "country_max_companies_add",
  "unit_offense_mult",
  "unit_defense_mult",
  "unit_army_offense_mult",
  "unit_army_defense_mult",
];
const PINNED_RANK = new Map(PINNED_METRICS.map((k, idx) => [k, idx]));

const DEBUG_EXCLUDE_RE = /(^|_)debug(_|$)|^test_|_test$|cheat|dummy|qa_|dev_only/i;
const REPETITIVE_CULTURE_STATIC_RE =
  /_(cultural_acceptance|fervor_target|standard_of_living)_modifier_(positive|negative)$/;
const RAW_SCRIPT_KEY_RE = /^[a-z0-9_]+(\.\d+|_[a-z0-9_]+)+$/;

function isDebugEntity(key, sourceFile) {
  return DEBUG_EXCLUDE_RE.test(String(key || "")) || DEBUG_EXCLUDE_RE.test(String(sourceFile || ""));
}

function isUsableTitle(str) {
  if (!str || typeof str !== "string") return false;
  const t = str.trim();
  if (!t) return false;
  if (/[\[\]]/.test(t)) return false;
  if (RAW_SCRIPT_KEY_RE.test(t)) return false;
  return true;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function loadGlobalJs(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(filePath, "utf8"), ctx);
  return Object.values(ctx.window)[0];
}

function loadVanillaLangMap(v3Lang) {
  const map = new Map();
  const baseDir = path.join(VIC3_LOC_ROOT, v3Lang);
  if (!fs.existsSync(baseDir)) return map;

  const normalFiles = [];
  const replaceFiles = [];
  function walk(dir, inReplace) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, inReplace || ent.name.toLowerCase() === "replace");
      } else if (ent.name.endsWith(".yml")) {
        if (inReplace) replaceFiles.push(full);
        else normalFiles.push(full);
      }
    }
  }
  walk(baseDir, false);

  const parseFile = (filePath, overwrite) => {
    const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_.-]+):\d*\s*"((?:[^"\\]|\\.)*)"/);
      if (!m) continue;
      if (overwrite || !map.has(m[1])) {
        map.set(m[1], m[2]);
      }
    }
  };

  for (const f of normalFiles.sort()) parseFile(f, false);
  for (const f of replaceFiles.sort()) parseFile(f, true);
  return map;
}

function parseDecreesFile(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const decrees = [];
  let depth = 0;
  let cur = null;
  let inModifier = false;
  let modDepth = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    if (depth === 0) {
      const m = line.match(/^([a-zA-Z0-9_]+)\s*=\s*\{/);
      if (m) {
        cur = { key: m[1], texture: "", cost: 100, modifiers: [] };
        decrees.push(cur);
      }
    } else if (cur) {
      if (depth === 1) {
        const tex = line.match(/^texture\s*=\s*"([^"]+)"/);
        if (tex) cur.texture = tex[1];
        const cost = line.match(/^cost\s*=\s*([0-9.]+)/);
        if (cost) cur.cost = Number(cost[1]);
        if (/^modifier\s*=\s*\{/.test(line)) {
          inModifier = true;
          modDepth = depth + 1;
        }
      } else if (inModifier && depth === modDepth) {
        const kv = line.match(/^([a-zA-Z0-9_]+)\s*=\s*([-+]?[0-9.]+|yes|no)/i);
        if (kv) {
          const valRaw = kv[2];
          const val = valRaw.toLowerCase() === "yes" ? 1 : valRaw.toLowerCase() === "no" ? 0 : Number(valRaw);
          cur.modifiers.push({ key: kv[1], value: val, value_raw: valRaw });
        }
      }
    }

    for (const ch of line) {
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (inModifier && depth < modDepth) inModifier = false;
        if (depth === 0) cur = null;
      }
    }
  }
  return decrees;
}

function resolveVanillaText(raw, vanilla, depth = 0) {
  if (!raw || typeof raw !== "string" || depth > 5) return String(raw ?? "");
  let s = raw;
  // 1. Replace [Nbsp] with a normal space & known defines (00_defines.txt: INDIVIDUALS_PER_POP_INFRASTRUCTURE = 100000)
  s = s.replace(/\[Nbsp\]/gi, " ");
  s = s.replace(/\[GetDefine\(\s*'NPops'\s*,\s*'INDIVIDUALS_PER_POP_INFRASTRUCTURE'\s*\)(?:\|[^\]]*)?\]/gi, "100K");
  // 2. Strip Russian/vanilla tooltippable_name & #tooltip:...,...,... wrapper prefixes before expanding inner expressions
  s = s.replace(/#tooltippable_name\s*/gi, "");
  s = s.replace(/#tooltip:[^\s]+\s*/gi, "");
  // 3. Replace [Concept('concept_xxx', 'Display Text')] -> Display Text
  s = s.replace(/\[Concept\(\s*'[^']*'\s*,\s*'([^']*)'\s*\)(?:\|[^\]]*)?\]/gi, "$1");
  s = s.replace(/\[Concept\(\s*"[^"]*"\s*,\s*"([^"]*)"\s*\)(?:\|[^\]]*)?\]/gi, "$1");
  // 4. Replace [GetXxx('key', ...).GetName / .GetCustom(...)] -> vanilla.get('key')
  s = s.replace(
    /\[Get[A-Za-z]+\(\s*'([A-Za-z0-9_.-]+)'[^)]*\)\.[A-Za-z0-9_'(,)\s|]+\]/g,
    (m, key) => vanilla.get(key) || key,
  );
  // 5. Replace [concept_xxx] or [concept_xxx|l] -> vanilla.get('concept_xxx') (with known vanilla alias fallback)
  s = s.replace(/\[(concept_[A-Za-z0-9_]+)(?:\|[^\]]*)?\]/g, (m, key) => {
    const val = vanilla.get(key) || (key === "concept_war_exhaustion" ? vanilla.get("concept_war_support") : undefined);
    return val ? val : key;
  });
  // 6. Expand $key$ references ONLY when their target contains dynamic macros/brackets/tooltips;
  //    keep clean vanilla entity references ($law_...$, $STATE_...$, etc.) intact so third-party
  //    localization/translation mods (e.g. 牛奶汉化 / Traditional Chinese mods) apply automatically!
  s = s.replace(/\$([A-Za-z0-9_.-]+)(?:\|[^$]*)?\$/g, (m, key) => {
    if (key.startsWith("vd_lookup_")) return m;
    const val = vanilla.get(key);
    if (val === undefined) return m;
    if (key.startsWith("concept_") || /[\[\]$]|#tooltip|#(?:bold|italic|tooltippable)/i.test(val)) return val;
    return m;
  });
  // Strip Paradox inline style tags (keep #P/#N/#V color wrappers used by our formatter)
  s = s.replace(/#(?:bold|italic|tooltippable|header|title|lore|high|low|yellow|white|grey|g|r|b)\s*/gi, "");
  // Strip orphan #! when no #P/#N/#V opening exists in the string
  if (!/#[PNV]\s/.test(s)) {
    s = s.replace(/#!/g, "");
  }
  // Recurse if unresolved macro tags or $concept_*$ references remain after expansion
  if (s !== raw && (/\[(?:Nbsp|Concept|Get[A-Za-z]+|concept_)/i.test(s) || /\$concept_[A-Za-z0-9_]+/.test(s))) {
    return resolveVanillaText(s, vanilla, depth + 1);
  }
  return s;
}

function sanitizeLoc(str, isZh = true) {
  let s = String(str ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\s+/g, " ")
    .trim();
  // Replace any remaining square-bracket sequence with parentheses so PdxGui never errors
  s = s.replace(/\[([^\]]*)\]/g, (match, inner) => {
    if (/^concept_[a-zA-Z0-9_]+$/.test(inner)) return match;
    return isZh ? `（${inner}）` : `(${inner})`;
  });
  // Only strip stray unmatched brackets; keep valid [concept_...] untouched
  s = s.replace(/\[(?!(?:concept_[a-zA-Z0-9_]+\]))/g, "").replace(/(?<!concept_[a-zA-Z0-9_]+)\]/g, "");
  return s;
}

function sanitizeId(key) {
  return String(key).replace(/[^a-zA-Z0-9_]/g, "_");
}

function validDds(p) {
  if (!p || typeof p !== "string") return "";
  const clean = p.replace(/\\/g, "/").trim();
  return clean.toLowerCase().endsWith(".dds") && clean.startsWith("gfx/") ? clean : "";
}

const ddsDimCache = new Map();
function getDdsFitSize(relPath, maxBox = 30) {
  if (ddsDimCache.has(relPath)) return ddsDimCache.get(relPath);
  let w = 0;
  let h = 0;
  try {
    const full = path.join(VIC3_GAME_DIR, relPath);
    if (fs.existsSync(full)) {
      const fd = fs.openSync(full, "r");
      const buf = Buffer.alloc(20);
      const n = fs.readSync(fd, buf, 0, 20, 0);
      fs.closeSync(fd);
      if (n >= 20 && buf.toString("ascii", 0, 4) === "DDS ") {
        h = buf.readUInt32LE(12);
        w = buf.readUInt32LE(16);
      }
    }
  } catch {
    // Fallback to square if unreadable
  }
  let fitW = maxBox;
  let fitH = maxBox;
  if (w > 0 && h > 0) {
    const scale = Math.min(maxBox / w, maxBox / h);
    fitW = Math.max(12, Math.round(w * scale));
    fitH = Math.max(12, Math.round(h * scale));
  }
  const res = { w, h, fitW, fitH, offsetY: Math.max(0, Math.round((fitH - 12) / 2)) };
  ddsDimCache.set(relPath, res);
  return res;
}

const POSITIVE_GOOD_OVERRIDES = new Set(["state_market_access_price_impact"]);
const POSITIVE_BAD_FALLBACK_RE =
  /mortality|radical|turmoil|infamy|interest_rate|incoherence|pollution|attrition|devastation|unrest|casualties|kill_rate|minimum_expected_sol|expected_sol|bureaucracy_population_base_cost|_cost_mult$|_cost_add$|_cost_factor_mult$|support_separatism_strength/i;

function getPolarity(modKey, modDefs) {
  if (POSITIVE_GOOD_OVERRIDES.has(modKey)) return "good";
  const def = modDefs.get(modKey);
  if (def && def.color) {
    if (def.color === "good") return "good";
    if (def.color === "bad") return "bad";
    if (POSITIVE_BAD_FALLBACK_RE.test(modKey) && !/resistance|reduction|decay|recovery/i.test(modKey)) {
      return "bad";
    }
    return "neutral";
  }
  if (POSITIVE_BAD_FALLBACK_RE.test(modKey) && !/resistance|reduction|decay|recovery/i.test(modKey)) {
    return "bad";
  }
  return "good";
}

function formatNumericValue(numVal, modKey, modDefs, fallbackStr, langCfg) {
  if (fallbackStr && String(fallbackStr).trim()) {
    return String(fallbackStr).trim();
  }
  if (typeof numVal !== "number" || !Number.isFinite(numVal)) {
    return String(numVal ?? "");
  }
  const def = modDefs.get(modKey);
  if (def?.boolean) {
    return numVal ? langCfg.yesNo[0] : langCfg.yesNo[1];
  }
  const isPercent = def ? Boolean(def.percent) : /_mult$|throughput_add$|market_access_price_impact$/i.test(modKey);
  const sign = numVal > 0 ? "+" : "";
  if (isPercent) {
    const pct = Math.round(numVal * 10000) / 100;
    return `${sign}${pct}%`;
  }
  const rounded = Math.round(numVal * 100) / 100;
  return `${sign}${rounded}`;
}

function getDirection(numVal, modKey, modDefs) {
  if (typeof numVal !== "number" || Number.isNaN(numVal) || numVal === 0) {
    return "neu";
  }
  const pol = getPolarity(modKey, modDefs);
  if (pol === "neutral") return "neu";
  const isGood = pol === "bad" ? numVal < 0 : numVal > 0;
  return isGood ? "pos" : "neg";
}

function formatColoredValue(rawValStr, numVal, modKey, modDefs, langCfg) {
  const valStr = sanitizeLoc(formatNumericValue(numVal, modKey, modDefs, rawValStr, langCfg), langCfg.isZh);
  const dir = getDirection(numVal, modKey, modDefs);
  if (dir === "neu") return `#V ${valStr}#!`;
  return dir === "pos" ? `#P ${valStr}#!` : `#N ${valStr}#!`;
}

function classifyMetric(modKey) {
  const k = modKey.toLowerCase();
  if (
    k.startsWith("unit_") ||
    k.startsWith("military_") ||
    k.startsWith("battle_") ||
    k.startsWith("ship_") ||
    k.includes("conscription") ||
    k.includes("army") ||
    k.includes("navy") ||
    k.includes("ship_") ||
    k.includes("battalion") ||
    k.includes("flotilla") ||
    k.includes("offense") ||
    k.includes("defense") ||
    k.includes("morale") ||
    k.includes("mobilization") ||
    k.includes("supply_") ||
    k.includes("command_limit") ||
    k.includes("infamy") ||
    k.includes("diplomatic_play") ||
    k.includes("war_exhaustion") ||
    k.includes("kill_rate") ||
    k.includes("recovery_rate") ||
    k.includes("devastation")
  ) {
    return "military";
  }
  if (
    k.startsWith("building_") ||
    k.startsWith("goods_") ||
    k.includes("throughput") ||
    k.includes("investment_pool") ||
    k.includes("construction") ||
    k.includes("infrastructure") ||
    k.includes("trade_") ||
    k.includes("tariff") ||
    k.includes("subvention") ||
    k.includes("minting") ||
    k.includes("loan_") ||
    k.includes("tax_") ||
    k.includes("company") ||
    k.includes("charter") ||
    k.includes("dividends") ||
    k.includes("wage") ||
    k.includes("market_") ||
    k.includes("gold_")
  ) {
    return "economy";
  }
  if (
    k.includes("working_adult") ||
    k.includes("birth_rate") ||
    k.includes("mortality") ||
    k.includes("education") ||
    k.includes("literacy") ||
    k.includes("radical") ||
    k.includes("loyalist") ||
    k.includes("assimilation") ||
    k.includes("conversion") ||
    k.includes("migration") ||
    k.includes("standard_of_living") ||
    k.includes("sol_") ||
    k.includes("pop_") ||
    k.includes("pol_str") ||
    k.includes("welfare") ||
    k.includes("dependent") ||
    k.includes("qualification") ||
    k.includes("pollution") ||
    k.includes("acceptance")
  ) {
    return "pop";
  }
  return "country";
}

function main() {
  const modDefs = loadAuthoritativeModifierTypeDefinitions([VIC3_MOD_DEFS_DIR]);
  const zh = readJson(path.join(VICDATA_DB_DIR, "locales/zh-Hans.json"));
  const en = readJson(path.join(VICDATA_DB_DIR, "locales/en.json"));
  const laws = readJson(path.join(VICDATA_DB_DIR, "laws.json"));
  const lawGroups = readJson(path.join(VICDATA_DB_DIR, "law_groups.json"));
  const lawAmendments = readJson(path.join(VICDATA_DB_DIR, "law_amendments.json"));
  const techs = readJson(path.join(VICDATA_DB_DIR, "technologies.json"));
  const companies = readJson(path.join(VICDATA_DB_DIR, "companies.json"));
  const igTraits = readJson(path.join(VICDATA_DB_DIR, "interest_group_traits.json"));
  const igs = readJson(path.join(VICDATA_DB_DIR, "interest_groups.json"));
  const stateRegions = readJson(path.join(VICDATA_DB_DIR, "state_regions.json"));
  const charTraits = readJson(path.join(VICDATA_DB_DIR, "character_traits.json"));
  const mobOptions = readJson(path.join(VICDATA_DB_DIR, "mobilization_options.json"));
  const shipMods = readJson(path.join(VICDATA_DB_DIR, "ship_modifications.json"));
  const decrees = parseDecreesFile(VIC3_DECREES_FILE);

  const smRaw = loadGlobalJs(path.join(VICDATA_SITE_DIR, "data-static-modifiers.js"));
  const smVal = Array.isArray(smRaw) ? smRaw : Object.values(smRaw || {})[0];
  const staticModifiers = Array.isArray(smVal) ? smVal : smVal?.static_modifiers || smVal?.items || [];

  const searchIndex = loadGlobalJs(path.join(VICDATA_SITE_DIR, "search-index.js"));
  const searchTrigZh = new Map();
  const searchTrigEn = new Map();
  for (const item of searchIndex?.entries || []) {
    if (item.kind !== "event" && item.kind !== "journal" && item.kind !== "decision") continue;
    const k = `${item.kind}:${item.key}`;
    const nZh = item.names?.["zh-Hans"];
    const nEn = item.names?.en;
    if (isUsableTitle(nZh)) searchTrigZh.set(k, nZh.trim());
    if (isUsableTitle(nEn)) searchTrigEn.set(k, nEn.trim());
  }

  // Load all 11 official vanilla localization maps + static-modifier site bundles
  const langRuntime = new Map();
  for (const cfg of LANG_CONFIGS) {
    const vanilla = loadVanillaLangMap(cfg.v3Lang);
    const smLocPath = path.join(VICDATA_SITE_DIR, `locale-static-modifiers.${cfg.siteCode}.js`);
    const smLocRaw = loadGlobalJs(smLocPath);
    const smLocChunk = smLocRaw?.messages ? smLocRaw : Object.values(smLocRaw || {})[0];
    const smMessages = smLocChunk?.messages || smLocChunk || {};
    const lawGroupName = new Map();
    for (const lg of lawGroups) {
      const fromJson =
        cfg.v3Lang === "simp_chinese"
          ? zh[lg.loc?.name]
          : cfg.v3Lang === "english"
            ? en[lg.loc?.name]
            : null;
      lawGroupName.set(lg.key, fromJson || vanilla.get(lg.key) || `$${lg.key}$`);
    }
    langRuntime.set(cfg.v3Lang, { cfg, vanilla, smMessages, lawGroupName });
  }

  function resolveTriggerTitle(rt, kind, entityKey) {
    const { cfg, vanilla } = rt;
    const candidates = kind === "event" ? [`${entityKey}.t`, entityKey] : [entityKey, `${entityKey}.t`];
    for (const k of candidates) {
      const rawVal = vanilla.get(k);
      if (!rawVal) continue;
      const val = resolveVanillaText(rawVal, vanilla);
      if (isUsableTitle(val)) return val.trim();
    }
    const tk = `${kind}:${entityKey}`;
    if (cfg.v3Lang === "simp_chinese" && searchTrigZh.has(tk)) return searchTrigZh.get(tk);
    if (cfg.v3Lang === "english" && searchTrigEn.has(tk)) return searchTrigEn.get(tk);
    return "";
  }

  const traitToIg = new Map();
  for (const ig of igs) {
    for (const tr of ig.base_traits || []) {
      if (tr?.key && !traitToIg.has(tr.key)) traitToIg.set(tr.key, ig.key);
    }
  }

  const byMod = new Map();
  const modLabelZh = new Map();
  const modLabelEn = new Map();

  function addEntry(modKey, modLocName, valZh, valEn, numVal, entry) {
    if (!modKey) return;
    if (!modLabelZh.has(modKey) && modLocName && zh[modLocName]) {
      modLabelZh.set(modKey, zh[modLocName]);
    }
    if (!modLabelEn.has(modKey) && modLocName && en[modLocName]) {
      modLabelEn.set(modKey, en[modLocName]);
    }
    if (!byMod.has(modKey)) byMod.set(modKey, []);
    byMod.get(modKey).push({
      ...entry,
      icon: validDds(entry.icon),
      numVal: typeof numVal === "number" && Number.isFinite(numVal) ? numVal : Number(numVal),
      valZh: valZh || "",
      valEn: valEn || "",
    });
  }

  // 1. Laws & Institution Modifiers
  for (const law of laws) {
    if (isDebugEntity(law.key, law.source_file)) continue;
    const nameRef = `$${law.key}$`;
    const lawBadge = law.key && law.group_key ? { type: "law", key: law.key, groupKey: law.group_key } : null;
    for (const m of law.modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "law",
        tag: "vd_lookup_tag_law",
        icon: law.icon,
        sortKey: en[law.loc?.name] || law.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtLawActive(rt.lawGroupName.get(law.group_key) || law.group_key, nameRef),
        liveBadge: lawBadge,
        priority: 1,
      });
    }
    for (const m of law.institution_modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "law",
        tag: "vd_lookup_tag_law",
        icon: law.icon,
        sortKey: en[law.loc?.name] || law.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtLawInst(rt.lawGroupName.get(law.group_key) || law.group_key),
        liveBadge: lawBadge,
        priority: 1,
      });
    }
  }

  // 2. Law Amendments
  for (const am of lawAmendments) {
    if (isDebugEntity(am.key, am.source_file)) continue;
    const parentRef = am.parent_law ? `$${am.parent_law}$` : "";
    for (const m of am.modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "law",
        tag: "vd_lookup_tag_law",
        icon: am.icon || "",
        sortKey: en[am.loc?.name] || am.key,
        resolveName: (rt) => {
          if (rt.cfg.v3Lang === "simp_chinese" && zh[am.loc?.name]) return zh[am.loc.name];
          if (rt.cfg.v3Lang === "english" && en[am.loc?.name]) return en[am.loc.name];
          return rt.vanilla.get(am.key) || `$${am.key}$`;
        },
        resolveCond: (rt) => rt.cfg.fmtLawAmend(parentRef),
        priority: 1,
      });
    }
  }

  // 3. Technologies
  const ERA_ROMAN = { era_1: "I", era_2: "II", era_3: "III", era_4: "IV", era_5: "V" };
  for (const tech of techs) {
    if (isDebugEntity(tech.key, tech.source_file)) continue;
    const nameRef = `$${tech.key}$`;
    const techBadge = tech.key ? { type: "tech", key: tech.key } : null;
    for (const m of tech.modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "tech",
        tag: "vd_lookup_tag_tech",
        icon: tech.icon,
        sortKey: en[tech.loc?.name] || tech.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => {
          const cat = rt.cfg.techCat[tech.category] || tech.category || "";
          const roman = ERA_ROMAN[tech.era] || "";
          const era = roman ? `${rt.cfg.eraWord} ${roman}` : rt.cfg.eraWord;
          return rt.cfg.fmtTech(cat, era);
        },
        liveBadge: techBadge,
        priority: 1,
      });
    }
  }

  // 4. Companies (Prosperity Modifiers)
  for (const comp of companies) {
    if (isDebugEntity(comp.key, comp.source_file)) continue;
    const nameRef = `$${comp.key}$`;
    for (const m of comp.prosperity_modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "company",
        tag: "vd_lookup_tag_company",
        icon: comp.icon,
        sortKey: en[comp.loc?.name] || comp.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtCompany(),
        priority: 1,
      });
    }
  }

  // 5. Interest Group Traits
  for (const tr of igTraits) {
    if (isDebugEntity(tr.key, tr.source_file)) continue;
    const nameRef = `$${tr.key}$`;
    const igKey = traitToIg.get(tr.key);
    const igRef = igKey ? `$${igKey}$` : "";
    for (const m of tr.modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "ig_trait",
        tag: "vd_lookup_tag_ig_trait",
        icon: tr.icon,
        sortKey: en[tr.loc?.name] || tr.key,
        resolveName: (rt) => rt.cfg.fmtIgName(nameRef, igRef),
        resolveCond: (rt) => {
          if (tr.min_approval) return rt.cfg.fmtIgCond(igRef, "≥", rt.cfg.approval[tr.min_approval] || tr.min_approval);
          if (tr.max_approval) return rt.cfg.fmtIgCond(igRef, "≤", rt.cfg.approval[tr.max_approval] || tr.max_approval);
          return rt.cfg.fmtIgCond(igRef, "", "");
        },
        priority: 1,
      });
    }
  }

  // 6. State Traits (all 225 from state_regions.json)
  const stateTraitMap = new Map();
  const stateTraitRegions = new Map();
  for (const sr of stateRegions) {
    const srNameRef = `$${sr.key}$`;
    for (const t of sr.traits || sr.state_traits || []) {
      if (!t?.key || isDebugEntity(t.key, "")) continue;
      if (!stateTraitMap.has(t.key)) stateTraitMap.set(t.key, t);
      if (!stateTraitRegions.has(t.key)) stateTraitRegions.set(t.key, []);
      stateTraitRegions.get(t.key).push(srNameRef);
    }
  }
  for (const [tKey, trait] of stateTraitMap.entries()) {
    const nameRef = `$${tKey}$`;
    const regions = stateTraitRegions.get(tKey) || [];
    const sampleRefs = regions.slice(0, 3);
    for (const m of trait.modifiers || []) {
      addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
        filter: "state_trait",
        tag: "vd_lookup_tag_state_trait",
        icon: trait.icon,
        sortKey: en[trait.loc?.name] || tKey,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtStateTrait(regions.length, sampleRefs),
        priority: 1,
      });
    }
  }

  // 7. Character Traits (all 127 across all scopes)
  for (const ct of charTraits) {
    if (isDebugEntity(ct.key, ct.source_file)) continue;
    const nameRef = `$${ct.key}$`;
    const modGroups = ct.modifiers && typeof ct.modifiers === "object" ? ct.modifiers : {};
    for (const [scopeKey, modList] of Object.entries(modGroups)) {
      if (!Array.isArray(modList)) continue;
      for (const m of modList) {
        addEntry(m.key, m.loc?.name, m.loc?.value && zh[m.loc.value], m.loc?.value && en[m.loc.value], m.value, {
          filter: "char_trait",
          tag: "vd_lookup_tag_char_trait",
          icon: ct.texture,
          sortKey: en[ct.loc?.name] || ct.key,
          resolveName: () => nameRef,
          resolveCond: (rt) => rt.cfg.fmtCharTrait(rt.cfg.ctScope[scopeKey] || scopeKey),
          priority: 1,
        });
      }
    }
  }

  // 8. Static Modifiers
  const staticPriority = { system: 1, decision: 1, journal: 2, other_script: 2, event: 3, unreferenced: 4 };
  const eventStaticCountByMod = new Map();
  const sortedStatic = [...staticModifiers].sort((a, b) => {
    const ka = (a.source_kinds && a.source_kinds[0]) || "unreferenced";
    const kb = (b.source_kinds && b.source_kinds[0]) || "unreferenced";
    return (staticPriority[ka] || 9) - (staticPriority[kb] || 9);
  });

  const srcOrder = { decision: 1, journal: 2, event: 3 };
  for (const sm of sortedStatic) {
    const sk = (sm.source_kinds && sm.source_kinds[0]) || "unreferenced";
    if (sk === "unreferenced") continue;
    if (isDebugEntity(sm.key, sm.source_file)) continue;
    if (REPETITIVE_CULTURE_STATIC_RE.test(sm.key)) continue;

    const sortedSources = [...(sm.sources || [])].sort(
      (a, b) => (srcOrder[a.kind] || 9) - (srcOrder[b.kind] || 9),
    );
    const enFallbackName = langRuntime.get("english").smMessages[`staticModifier:${sm.key}.name`] || sm.key;

    for (const eff of sm.effects || []) {
      if (!eff?.key) continue;
      if (sk === "event") {
        const cur = eventStaticCountByMod.get(eff.key) || 0;
        if (cur >= MAX_EVENT_STATIC_PER_METRIC) continue;
        eventStaticCountByMod.set(eff.key, cur + 1);
      }
      addEntry(eff.key, null, null, null, eff.value, {
        filter: "static_mod",
        tag: "vd_lookup_tag_static_mod",
        icon: sm.icon_raw || "",
        sortKey: enFallbackName,
        resolveName: (rt) =>
          rt.smMessages[`staticModifier:${sm.key}.name`] ||
          rt.vanilla.get(sm.key) ||
          `$${sm.key}$`,
        resolveCond: (rt) => {
          const ctx = rt.cfg.staticCtx[sk] || rt.cfg.staticCtx.unreferenced;
          const titles = [];
          const seen = new Set();
          for (const src of sortedSources) {
            if (!src?.kind || !src?.entityKey) continue;
            const t = resolveTriggerTitle(rt, src.kind, src.entityKey);
            if (t && !seen.has(t)) {
              seen.add(t);
              titles.push(t);
            }
          }
          return rt.cfg.fmtStaticMod(ctx, titles);
        },
        priority: staticPriority[sk] || 3,
      });
    }
  }

  // 9. State Decrees (from vanilla common/decrees/00_decree.txt)
  for (const dec of decrees) {
    if (isDebugEntity(dec.key, "")) continue;
    const nameRef = `$${dec.key}$`;
    for (const m of dec.modifiers || []) {
      addEntry(m.key, null, null, null, m.value, {
        filter: "other",
        tag: "vd_lookup_tag_decree",
        icon: dec.texture,
        sortKey: langRuntime.get("english").vanilla.get(dec.key) || dec.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtDecree(dec.cost),
        priority: 1,
      });
    }
  }

  // 10a. Mobilization Options (unit_modifiers)
  for (const mob of mobOptions) {
    if (isDebugEntity(mob.key, mob.source_file)) continue;
    const nameRef = `$${mob.key}$`;
    for (const m of mob.unit_modifiers || []) {
      addEntry(m.key, m.loc?.name, null, null, m.value, {
        filter: "other",
        tag: "vd_lookup_tag_mob",
        icon: mob.icon?.source || "",
        sortKey: en[mob.loc?.name] || mob.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtMob(),
        priority: 1,
      });
    }
  }

  // 10b. Ship Modifications (modifiers)
  for (const smod of shipMods) {
    if (isDebugEntity(smod.key, smod.source_file)) continue;
    const nameRef = `$${smod.key}$`;
    for (const m of smod.modifiers || []) {
      addEntry(m.key, m.loc?.name, null, null, m.value, {
        filter: "other",
        tag: "vd_lookup_tag_ship",
        icon: smod.icon?.source || "",
        sortKey: en[smod.loc?.name] || smod.key,
        resolveName: () => nameRef,
        resolveCond: (rt) => rt.cfg.fmtShip(),
        priority: 1,
      });
    }
  }

  // Filter & sort metrics: pinned high-frequency gameplay metrics first, then source count descending
  const metrics = [...byMod.entries()]
    .filter(([k, list]) => list.length >= MIN_SOURCES || PINNED_RANK.has(k))
    .sort((a, b) => {
      const pa = PINNED_RANK.has(a[0]) ? PINNED_RANK.get(a[0]) : 9999;
      const pb = PINNED_RANK.has(b[0]) ? PINNED_RANK.get(b[0]) : 9999;
      if (pa !== pb) return pa - pb;
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return a[0].localeCompare(b[0]);
    });

  // Precompute stem _add/_mult disambiguation pairs and per-language normalized metric label counts
  const stemKinds = new Map();
  for (const [modKey] of metrics) {
    if (modKey.endsWith("_add") || modKey.endsWith("_mult")) {
      const stem = modKey.replace(/_(add|mult)$/, "");
      if (!stemKinds.has(stem)) stemKinds.set(stem, new Set());
      stemKinds.get(stem).add(modKey.endsWith("_mult") ? "mult" : "add");
    }
  }

  function getRawMetricLabel(rt, modKey) {
    let raw = "";
    if (rt.cfg.v3Lang === "simp_chinese") {
      raw = modLabelZh.get(modKey) || rt.vanilla.get(modKey) || `$${modKey}$`;
    } else if (rt.cfg.v3Lang === "english") {
      raw = modLabelEn.get(modKey) || rt.vanilla.get(modKey) || `$${modKey}$`;
    } else {
      raw = rt.vanilla.get(modKey) || modLabelEn.get(modKey) || `$${modKey}$`;
    }
    return resolveVanillaText(raw, rt.vanilla);
  }

  function normalizeForDupCheck(raw, isZh) {
    return sanitizeLoc(raw, isZh)
      .replace(/@[a-z_]+!/gi, "")
      .replace(/\s+/g, "")
      .toLowerCase()
      .trim();
  }

  for (const rt of langRuntime.values()) {
    const normCount = new Map();
    for (const [modKey] of metrics) {
      const n = normalizeForDupCheck(getRawMetricLabel(rt, modKey), rt.cfg.isZh);
      normCount.set(n, (normCount.get(n) || 0) + 1);
    }
    rt.normCount = normCount;
    rt.lines = [
      `\uFEFFl_${rt.cfg.v3Lang}:`,
      " # AUTO-GENERATED FROM VICDATA/VIC3 1.15.3 (ALL 10 SOURCES, ALL 11 VANILLA LANGUAGES) — DO NOT HAND-EDIT.",
      "",
    ];
  }

  // Register unique DDS icons -> compact proportional texticon IDs (@viN!)
  const DEFAULT_ICON = "gfx/interface/icons/generic_icons/information.dds";
  const iconToId = new Map();
  const iconList = [];
  function getTextIconId(relPath) {
    const p = relPath && fs.existsSync(path.join(VIC3_GAME_DIR, relPath)) ? relPath : DEFAULT_ICON;
    if (iconToId.has(p)) return iconToId.get(p);
    const id = `vi${iconList.length}`;
    iconToId.set(p, id);
    iconList.push({ id, path: p, ...getDdsFitSize(p, 30) });
    return id;
  }
  getTextIconId(DEFAULT_ICON);

  const catBuckets = { pinned: [], all: [], country: [], economy: [], pop: [], military: [] };

  for (let i = 0; i < metrics.length; i += 1) {
    const [modKey, entries] = metrics[i];
    const mFlag = `vm${i + 1}`;
    const cat = classifyMetric(modKey);
    const isPinned = PINNED_RANK.has(modKey);
    catBuckets.all.push(mFlag);
    catBuckets[cat].push(mFlag);
    if (isPinned) catBuckets.pinned.push(mFlag);

    const hasStemPair =
      (modKey.endsWith("_add") || modKey.endsWith("_mult")) &&
      (stemKinds.get(modKey.replace(/_(add|mult)$/, ""))?.size || 0) > 1;

    for (const rt of langRuntime.values()) {
      const raw = getRawMetricLabel(rt, modKey);
      let label = sanitizeLoc(raw, rt.cfg.isZh);
      const dup = (rt.normCount.get(normalizeForDupCheck(raw, rt.cfg.isZh)) || 0) > 1;
      if (hasStemPair || dup) {
        if (modKey.endsWith("_mult")) label += rt.cfg.pctSuffix;
        else if (modKey.endsWith("_add")) label += rt.cfg.flatSuffix;
      }
      rt.lines.push(` ${mFlag}_lbl: "${label} (${entries.length})"`);
      rt.lines.push(` ${mFlag}_key: "Key: ${modKey}"`);
    }
  }

  for (const rt of langRuntime.values()) rt.lines.push("");

  const sguiLines = [
    "# AUTO-GENERATED FILE — DO NOT HAND-EDIT IN PRODUCTION.",
    "# Data-driven datamodel loaders for Vicdata In-Game Modifier Lookup (v1.1).",
    "",
    "vd_lookup_is_law_active = {",
    "\tscope = country",
    "\tsaved_scopes = { item_flag }",
    "\tis_shown = {",
    "\t\tis_target_in_global_variable_list = {",
    "\t\t\tname = vd_lookup_active_laws",
    "\t\t\ttarget = scope:item_flag",
    "\t\t}",
    "\t}",
    "}",
    "",
    "vd_lookup_is_tech_done = {",
    "\tscope = country",
    "\tsaved_scopes = { item_flag }",
    "\tis_shown = {",
    "\t\tis_target_in_global_variable_list = {",
    "\t\t\tname = vd_lookup_done_techs",
    "\t\t\ttarget = scope:item_flag",
    "\t\t}",
    "\t}",
    "}",
    "",
    "vd_lookup_is_owned = {",
    "\tscope = country",
    "\tsaved_scopes = { item_flag }",
    "\tis_shown = {",
    "\t\tOR = {",
    "\t\t\tis_target_in_global_variable_list = {",
    "\t\t\t\tname = vd_lookup_active_laws",
    "\t\t\t\ttarget = scope:item_flag",
    "\t\t\t}",
    "\t\t\tis_target_in_global_variable_list = {",
    "\t\t\t\tname = vd_lookup_done_techs",
    "\t\t\t\ttarget = scope:item_flag",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "}",
    "",
    "vd_lookup_clear_all = {",
    "\tscope = country",
    "\teffect = {",
    "\t\tclear_global_variable_list = vd_lookup_metrics",
    "\t\tclear_global_variable_list = vd_lookup_items",
    "\t\tclear_global_variable_list = vd_lookup_active_laws",
    "\t\tclear_global_variable_list = vd_lookup_done_techs",
    "\t\tremove_global_variable = vd_lookup_active_metric",
    "\t}",
    "}",
    "",
  ];

  for (const [catName, mFlags] of Object.entries(catBuckets)) {
    sguiLines.push(`vd_lookup_cat_load_${catName} = {`);
    sguiLines.push("\tscope = country");
    sguiLines.push("\teffect = {");
    sguiLines.push("\t\tclear_global_variable_list = vd_lookup_metrics");
    for (const mf of mFlags) {
      sguiLines.push(`\t\tadd_to_global_variable_list = { name = vd_lookup_metrics target = flag:${mf} }`);
    }
    sguiLines.push("\t}");
    sguiLines.push("}");
    sguiLines.push("");
  }

  let totalEntries = 0;
  const tagCounts = {};
  let defaultMetricBody = [];

  for (let i = 0; i < metrics.length; i += 1) {
    const [modKey, entries] = metrics[i];
    const mFlag = `vm${i + 1}`;
    const pol = getPolarity(modKey, modDefs);

    entries.sort((a, b) => {
      const va = Number.isFinite(a.numVal) ? (pol === "bad" ? -a.numVal : a.numVal) : -999999;
      const vb = Number.isFinite(b.numVal) ? (pol === "bad" ? -b.numVal : b.numVal) : -999999;
      if (vb !== va) return vb - va;
      if ((a.priority || 5) !== (b.priority || 5)) return (a.priority || 5) - (b.priority || 5);
      return String(a.sortKey).localeCompare(String(b.sortKey));
    });

    const loadLines = [
      "\t\tclear_global_variable_list = vd_lookup_items",
      "\t\tclear_global_variable_list = vd_lookup_active_laws",
      "\t\tclear_global_variable_list = vd_lookup_done_techs",
      `\t\tset_global_variable = { name = vd_lookup_active_metric value = flag:${mFlag} }`,
    ];

    entries.forEach((e) => {
      totalEntries += 1;
      tagCounts[e.tag] = (tagCounts[e.tag] || 0) + 1;
      const eid = `ve${totalEntries}`;
      const icoId = getTextIconId(e.icon);
      const dir = getDirection(e.numVal, modKey, modDefs);

      for (const rt of langRuntime.values()) {
        const rawVal =
          rt.cfg.v3Lang === "simp_chinese" ? e.valZh : rt.cfg.v3Lang === "english" ? e.valEn : "";
        const colored = formatColoredValue(rawVal, e.numVal, modKey, modDefs, rt.cfg);
        const nameText = sanitizeLoc(resolveVanillaText(e.resolveName(rt), rt.vanilla), rt.cfg.isZh);
        const condText = sanitizeLoc(resolveVanillaText(e.resolveCond(rt), rt.vanilla), rt.cfg.isZh);

        rt.lines.push(` ${eid}_tag: "$${e.tag}$"`);
        rt.lines.push(` ${eid}_ico: "@${icoId}!"`);
        rt.lines.push(` ${eid}_src: "${e.filter}"`);
        rt.lines.push(` ${eid}_dir: "${dir}"`);
        rt.lines.push(` ${eid}_name: "${nameText}"`);
        rt.lines.push(` ${eid}_val: "${colored}"`);
        rt.lines.push(` ${eid}_cond: "${condText}"`);
      }

      loadLines.push(`\t\tadd_to_global_variable_list = { name = vd_lookup_items target = flag:${eid} }`);
      if (e.liveBadge?.type === "law") {
        loadLines.push(
          `\t\tif = { limit = { has_law = law_type:${e.liveBadge.key} } add_to_global_variable_list = { name = vd_lookup_active_laws target = flag:${eid} } }`,
        );
      } else if (e.liveBadge?.type === "tech") {
        loadLines.push(
          `\t\tif = { limit = { has_technology_researched = ${e.liveBadge.key} } add_to_global_variable_list = { name = vd_lookup_done_techs target = flag:${eid} } }`,
        );
      }
    });

    if (i === 0) defaultMetricBody = loadLines;

    sguiLines.push(`vd_lookup_load_${mFlag} = {`);
    sguiLines.push("\tscope = country");
    sguiLines.push("\teffect = {");
    sguiLines.push(...loadLines);
    sguiLines.push("\t}");
    sguiLines.push("}");
    sguiLines.push("");
  }

  sguiLines.push("vd_lookup_open_init = {");
  sguiLines.push("\tscope = country");
  sguiLines.push("\teffect = {");
  sguiLines.push("\t\tif = {");
  sguiLines.push("\t\t\tlimit = { NOT = { has_global_variable_list = vd_lookup_metrics } }");
  for (const id of catBuckets.pinned) {
    sguiLines.push(`\t\t\tadd_to_global_variable_list = { name = vd_lookup_metrics target = flag:${id} }`);
  }
  sguiLines.push("\t\t}");
  sguiLines.push("\t\tif = {");
  sguiLines.push("\t\t\tlimit = { NOT = { has_global_variable = vd_lookup_active_metric } }");
  for (const line of defaultMetricBody) {
    sguiLines.push(`\t${line}`);
  }
  sguiLines.push("\t\t}");
  sguiLines.push("\t}");
  sguiLines.push("}");
  sguiLines.push("");

  const texticonLines = [
    "# AUTO-GENERATED FILE — DO NOT HAND-EDIT IN PRODUCTION.",
    `# Proportional texticons (${iconList.length} unique DDS textures) sized from native DDS headers.`,
    "",
  ];
  for (const ic of iconList) {
    texticonLines.push("texticon = {");
    texticonLines.push(`\ticon = ${ic.id}`);
    texticonLines.push("\ticonsize = {");
    texticonLines.push(`\t\tsize = { ${ic.fitW} ${ic.fitH} }`);
    texticonLines.push(`\t\toffset = { 0 ${ic.offsetY} }`);
    texticonLines.push(`\t\tfontsize = 18`);
    texticonLines.push(`\t\ttexture = "${ic.path}"`);
    texticonLines.push("\t}");
    texticonLines.push("}");
  }
  texticonLines.push("");

  const oldStaticGui = path.join(MOD_ROOT, "gui/vd_lookup_generated_entries.gui");
  if (fs.existsSync(oldStaticGui)) fs.unlinkSync(oldStaticGui);

  fs.writeFileSync(path.join(MOD_ROOT, "gui/vd_lookup_texticons.gui"), texticonLines.join("\n"), "utf8");
  fs.writeFileSync(path.join(MOD_ROOT, "common/scripted_guis/vd_lookup_data_sgui.txt"), sguiLines.join("\n"), "utf8");

  const locStats = {};
  for (const rt of langRuntime.values()) {
    const outDir = path.join(MOD_ROOT, "localization", rt.cfg.v3Lang);
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, `vd_lookup_generated_l_${rt.cfg.v3Lang}.yml`);
    const content = rt.lines.join("\n") + "\n";
    fs.writeFileSync(outFile, content, "utf8");
    locStats[rt.cfg.v3Lang] = {
      vanillaKeysLoaded: rt.vanilla.size,
      bytes: Buffer.byteLength(content, "utf8"),
    };
  }

  console.log(
    JSON.stringify(
      {
        languagesGenerated: LANG_CONFIGS.length,
        metrics: metrics.length,
        totalEntries,
        uniqueTextIcons: iconList.length,
        tagCounts,
        categories: {
          pinned: catBuckets.pinned.length,
          country: catBuckets.country.length,
          economy: catBuckets.economy.length,
          pop: catBuckets.pop.length,
          military: catBuckets.military.length,
        },
        locStats,
      },
      null,
      2,
    ),
  );
}

main();
