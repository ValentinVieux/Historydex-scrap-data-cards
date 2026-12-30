// Émission des `cardTranslations` (locales non-source) vers InstantDB, depuis les
// cartes générées en amont (display.locales.<loc> rempli par le skill translate-cards).
//
// - Locales cibles = SOURCE UNIQUE : <repo app>/lib/i18n/supported-locales.json
//   (repo app localisé par appRepoDir(), surchargeable par SUPPORTED_LOCALES_JSON). Toute locale non-`source` est une cible de traduction.
// - Mapping LocaleText (schéma scrap) → ligne `cardTranslations` (schéma app) :
//   wherePrompt/whenPrompt {pre,verb,post} → where/whenConsigne* ; placeLabel (lieu
//   précis, bonne réponse OÙ du recap Historien) est poussé tel quel — ce n'est PAS
//   le pays : cardTranslations.country = countryName(countryCode, locale) (exonyme localisé).
// - `status:'machine'` = état final (l'humain ne relit que le FR ; la garde LLM du
//   skill est le QA des traductions).
// - Validation (validateTranslatedLocale) = défense en profondeur AVANT écriture :
//   champs non vides, invariant lead-in ponctuelle/periodique, contrat d'espaces.

import fs from "node:fs";
import path from "node:path";
import type { Card } from "../../schemas/card.schema.js";
import { appRepoDir } from "./app-dir.js";
import { countryName } from "./country-en.js";
import { normalizeForSearch } from "./normalize.js";

export type LocaleText = Card["display"]["locales"]["fr"];

export type CardTranslationRow = {
  locale: string;
  dexNum: string;
  normalizedTitle: string;
  title: string;
  country: string;
  placeLabel: string;
  whereVerb: string;
  whereConsignePre: string;
  whereConsignePost: string;
  whenPromptVerb: string;
  whenPromptPre: string;
  whenPromptPost: string;
  blurb: string;
  body: string;
  status: string;
  sourceContentVersion: number;
  timeDisplayLabel?: string;
  // Brève description visible pendant l'énigme (optionnel : backfill progressif).
  teaser?: string;
};

const SOURCE_LOCALE = "fr";

// ── Locales cibles (source unique = JSON côté app, chemin frère) ─────────────
type LocaleEntry = { code: string; name?: string; native?: string; source?: boolean };

export function loadSupportedLocales(): LocaleEntry[] {
  // SUPPORTED_LOCALES_JSON : pointer un worktree de l'app (branche pas encore mergée).
  // Sinon : repo app localisé par appRepoDir() (HISTORYDEX_APP_DIR, ../app/historydex, ../Historydex).
  const p =
    process.env.SUPPORTED_LOCALES_JSON ??
    path.join(appRepoDir(), "lib", "i18n", "supported-locales.json");
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as LocaleEntry[];
  } catch {
    // Repli défensif si le repo frère est introuvable.
    return [
      { code: "fr", source: true },
      { code: "en" },
    ];
  }
}

/** Codes des locales À TRADUIRE (toutes les non-source). */
export function targetLocales(): string[] {
  return loadSupportedLocales()
    .filter((l) => !l.source && l.code !== SOURCE_LOCALE)
    .map((l) => l.code);
}

// ── Validation structurelle (cf. app/historydex/lib/i18n/translationQuality.ts) ──
type TemporalTag = "ponctuelle" | "periodique";

export const WHEN_LEAD_INS: Record<string, Record<TemporalTag, string>> = {
  fr: { ponctuelle: "Quand", periodique: "Vers quelle période" },
  en: { ponctuelle: "When", periodique: "Around what period" },
  es: { ponctuelle: "¿Cuándo", periodique: "¿En qué período" },
  de: { ponctuelle: "Wann", periodique: "In welchem Zeitraum" },
  it: { ponctuelle: "Quando", periodique: "In quale periodo" },
  pt: { ponctuelle: "Quando", periodique: "Em que período" },
  "pt-PT": { ponctuelle: "Quando", periodique: "Em que período" },
  pl: { ponctuelle: "Kiedy", periodique: "W jakim okresie" },
  nl: { ponctuelle: "Wanneer", periodique: "In welke periode" },
  // tr/ja/ko = SOV : le mot interrogatif suit le sujet → « contient », pas « commence par ».
  tr: { ponctuelle: "ne zaman", periodique: "hangi dönemde" },
  ja: { ponctuelle: "いつ", periodique: "どの時代" },
  ko: { ponctuelle: "언제", periodique: "어느 시기" },
  // Vague 2026-11 (miroir exact de l'app). Interrogatif EN TÊTE sauf mention :
  ru: { ponctuelle: "Когда", periodique: "В какой период" },
  uk: { ponctuelle: "Коли", periodique: "У який період" },
  cs: { ponctuelle: "Kdy", periodique: "V jakém období" },
  el: { ponctuelle: "Πότε", periodique: "Σε ποια περίοδο" },
  ro: { ponctuelle: "Când", periodique: "În ce perioadă" },
  id: { ponctuelle: "Kapan", periodique: "Pada periode apa" },
  sv: { ponctuelle: "När", periodique: "Under vilken period" },
  da: { ponctuelle: "Hvornår", periodique: "I hvilken periode" },
  nb: { ponctuelle: "Når", periodique: "I hvilken periode" },
  fi: { ponctuelle: "Milloin", periodique: "Millä aikakaudella" },
  // ar/he : interrogatif en tête ; arabe comparé SANS tashkīl (« أيّ » = « أي »).
  ar: { ponctuelle: "متى", periodique: "في أي فترة" },
  he: { ponctuelle: "מתי", periodique: "באיזו תקופה" },
  // Hongrois : sujet possible avant l'interrogatif (« Ez az emlékmű mikor épült? ») → « contient ».
  hu: { ponctuelle: "mikor", periodique: "melyik korszakban" },
  // Vietnamien : « khi nào » en tête vise le futur → amorce « Vào năm nào » (en quelle année).
  vi: { ponctuelle: "Vào năm nào", periodique: "Vào thời kỳ nào" },
  // Chinois : interrogatif après le sujet (« 这座纪念碑是什么时候建造的？ »).
  "zh-Hans": { ponctuelle: "什么时候", periodique: "哪个时期" },
  // Vague 2026-12 (miroir de app/historydex/lib/i18n/translationQuality.ts).
  "zh-Hant": { ponctuelle: "什麼時候", periodique: "哪個時期" },
  // Thaï : « เมื่อไร » tombe en fin de phrase → amorce en tête « ในปีใด » (en quelle année).
  th: { ponctuelle: "ในปีใด", periodique: "ในช่วงเวลาใด" },
  // Hindi = SOV : « कब » suit le sujet → « contient ».
  hi: { ponctuelle: "कब", periodique: "किस काल में" },
  ms: { ponctuelle: "Bilakah", periodique: "Pada zaman apakah" },
  ca: { ponctuelle: "Quan", periodique: "En quin període" },
  sk: { ponctuelle: "Kedy", periodique: "V akom období" },
  hr: { ponctuelle: "Kada", periodique: "U kojem razdoblju" },
};

// Miroir de app/historydex/lib/i18n/translationQuality.ts (LEAD_IN_INSIDE / NO_WORD_SPACING).
const LEAD_IN_INSIDE = new Set(["tr", "ja", "ko", "zh-Hans", "hu", "zh-Hant", "hi"]);
const NO_WORD_SPACING = new Set(["ja", "zh-Hans", "zh-Hant", "th"]);

// Diacritiques facultatifs retirés avant la comparaison du lead-in (arabe : tashkīl
// U+064B–U+065F + alef suscrit U+0670 ; hébreu : points/cantillation U+0591–U+05C7).
const OPTIONAL_MARKS: Record<string, RegExp> = {
  ar: /[\u064B-\u065F\u0670]/g,
  he: /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g,
};
function leadInText(pre: string, locale: string): string {
  const marks = OPTIONAL_MARKS[locale];
  return marks ? pre.replace(marks, "") : pre;
}

const WORD_END = /[\p{L}\p{N}]$/u;
const WORD_START = /^[\p{L}\p{N}]/u;

function spacingIssues(axis: string, pre: string, verb: string, post: string, spaced = true): string[] {
  const issues: string[] = [];
  const s = `${pre}${verb}${post}`;
  if (s.includes("  ")) issues.push(`${axis} double space: "${s.trim()}"`);
  if (!spaced) return issues;
  if (WORD_END.test(pre) && WORD_START.test(verb)) issues.push(`${axis} verb glued to pre: "${s.trim()}"`);
  if (WORD_END.test(verb) && WORD_START.test(post)) issues.push(`${axis} verb glued to post: "${s.trim()}"`);
  return issues;
}

function nonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

/** Valide une LocaleText traduite. ok=false ⇒ NE PAS écrire (à re-traduire). */
export function validateTranslatedLocale(
  loc: LocaleText,
  tag: TemporalTag,
  locale: string,
): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const required: [string, unknown][] = [
    ["title", loc.title], ["blurb", loc.blurb], ["body", loc.body],
    ["placeLabel", loc.placeLabel], ["timeDisplayLabel", loc.timeDisplayLabel],
    ["wherePrompt.pre", loc.wherePrompt?.pre], ["wherePrompt.verb", loc.wherePrompt?.verb], ["wherePrompt.post", loc.wherePrompt?.post],
    ["whenPrompt.pre", loc.whenPrompt?.pre], ["whenPrompt.verb", loc.whenPrompt?.verb], ["whenPrompt.post", loc.whenPrompt?.post],
  ];
  for (const [name, v] of required) if (!nonEmpty(v)) issues.push(`empty/missing: ${name}`);

  const leadIns = WHEN_LEAD_INS[locale];
  if (!leadIns) {
    issues.push(`locale '${locale}' missing from WHEN_LEAD_INS — add its lead-ins`);
  } else {
    const pre = leadInText(typeof loc.whenPrompt?.pre === "string" ? loc.whenPrompt.pre : "", locale);
    const inside = LEAD_IN_INSIDE.has(locale);
    const ok = inside ? pre.toLocaleLowerCase(locale).includes(leadIns[tag]) : pre.trimStart().startsWith(leadIns[tag]);
    if (!ok) {
      issues.push(`whenPrompt.pre must ${inside ? "contain" : "start with"} "${leadIns[tag]}" for ${tag} (${locale}); got "${pre.slice(0, 28)}…"`);
    }
  }

  const spaced = !NO_WORD_SPACING.has(locale);
  issues.push(...spacingIssues("WHEN", loc.whenPrompt?.pre ?? "", loc.whenPrompt?.verb ?? "", loc.whenPrompt?.post ?? "", spaced));
  issues.push(...spacingIssues("WHERE", loc.wherePrompt?.pre ?? "", loc.wherePrompt?.verb ?? "", loc.wherePrompt?.post ?? "", spaced));

  return { ok: issues.length === 0, issues };
}

// ── Mapping LocaleText → ligne cardTranslations ──────────────────────────────

/** La LocaleText d'une locale donnée, ou null si absente/non remplie. */
export function localeTextOf(card: Card, locale: string): LocaleText | null {
  const locales = card.display.locales as unknown as Record<string, LocaleText | null | undefined>;
  return locales[locale] ?? null;
}

export function buildTranslationRow(card: Card, locale: string, loc: LocaleText): CardTranslationRow {
  // Pays = exonyme localisé dans la locale cible (Intl) ; repli sur le nom de lieu
  // traduit de la locale si pas de countryCode (ex. océan, région diffuse, Jérusalem-Est au statut
  // contesté) — le nom canonique FR seulement en dernier recours.
  const country = countryName(card.canonical.place.countryCode, locale) ?? (loc.placeLabel || card.canonical.place.placeCanonicalName);
  const row: CardTranslationRow = {
    locale,
    dexNum: card.dexNum,
    normalizedTitle: normalizeForSearch(loc.title),
    title: loc.title,
    country,
    placeLabel: loc.placeLabel,
    whereVerb: loc.wherePrompt.verb,
    whereConsignePre: loc.wherePrompt.pre,
    whereConsignePost: loc.wherePrompt.post,
    whenPromptVerb: loc.whenPrompt.verb,
    whenPromptPre: loc.whenPrompt.pre,
    whenPromptPost: loc.whenPrompt.post,
    blurb: loc.blurb,
    body: loc.body,
    status: "machine",
    sourceContentVersion: card.editorial.contentVersion,
  };
  if (nonEmpty(loc.timeDisplayLabel)) row.timeDisplayLabel = loc.timeDisplayLabel;
  if (nonEmpty(loc.teaser)) row.teaser = loc.teaser;
  return row;
}
