// Latin reading aid generated from the Uthmani word already in corpus.json (Tanzil text, CC BY 3.0;
// see NOTICE.md). This is not Tanzil's en.transliteration file, which is non-commercial only.
// Pedagogical, not a scholarly standard: shadda is doubled, sun letters assimilate, madd is a long vowel.

const LET: Record<string, string> = {
  "ء": "ʾ", "أ": "ʾ", "ؤ": "ʾ", "إ": "ʾ", "ئ": "ʾ",
  "ا": "a", "آ": "ā", "ٱ": "a",
  "ب": "b", "ة": "h", "ت": "t", "ث": "th", "ج": "j", "ح": "ḥ", "خ": "kh",
  "د": "d", "ذ": "dh", "ر": "r", "ز": "z", "س": "s", "ش": "sh",
  "ص": "ṣ", "ض": "ḍ", "ط": "ṭ", "ظ": "ẓ", "ع": "ʿ", "غ": "gh",
  "ف": "f", "ق": "q", "ك": "k", "ل": "l", "م": "m", "ن": "n",
  "ه": "h", "و": "w", "ى": "ā", "ي": "y",
};
const SUN = new Set("تثدذرزسشصضطظلن");
const SHORT: Record<string, string> = { "َ": "a", "ِ": "i", "ُ": "u" };
const TANWEEN: Record<string, string> = { "ً": "an", "ٌ": "un", "ٍ": "in" };
const MARKS = new Set(["َ", "ِ", "ُ", "ً", "ٌ", "ٍ", "ْ", "ّ", "ٰ", "ٓ", "ٔ", "ٕ", "ـ", "۟", "ۢ", "ۥ", "ۦ", "ۭ", "ۨ", "۪", "\u200f", "\u200e"]);

export type WordRow = [string, string, string] | string[];

export function uthmani(w: WordRow | undefined): string {
  if (!w) return "";
  return (w[2] || w[1] || w[0] || "").replace(/[\u200f\u200e]/g, "");
}

type Syl = { cons: string; shadda: boolean; vow: string; dagger: boolean; maddah: boolean; sukun: boolean; raw: string };

function tokens(ar: string): Syl[] {
  const s = ar.normalize("NFC");
  const out: Syl[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (!ch || (MARKS.has(ch) && !(ch in LET)) || ch === " ") { i++; continue; }
    if (!(ch in LET)) { i++; continue; }
    const syl: Syl = { cons: ch, shadda: false, vow: "", dagger: false, maddah: false, sukun: false, raw: ch };
    i++;
    while (i < s.length && MARKS.has(s[i]) && !(s[i] in LET)) {
      const m = s[i];
      if (m === "ّ") syl.shadda = true;
      else if (m === "ْ") syl.sukun = true;
      else if (m === "ٰ") syl.dagger = true;
      else if (m === "ٓ") syl.maddah = true;
      else if (m in SHORT) syl.vow = SHORT[m];
      else if (m in TANWEEN) syl.vow = TANWEEN[m];
      else if (m === "ۭ" && !syl.vow) syl.vow = "un";
      i++;
    }
    out.push(syl);
  }
  return out;
}

function isLongMater(syl: Syl, vow: string): boolean {
  if (syl.shadda || syl.sukun) return false;
  if (vow === "a" && (syl.cons === "ا" || syl.cons === "ى") && !syl.vow) return true;
  if (vow === "i" && syl.cons === "ي" && !syl.vow) return true;
  if (vow === "u" && syl.cons === "و" && !syl.vow) return true;
  return false;
}

export function romanize(ar: string): string {
  const tok = tokens(ar);
  if (!tok.length) return "";
  // Allah: (wasla)? + lam + lam+shadda + ha
  const allah = (() => {
    const i = tok[0].cons === "ٱ" || (tok[0].cons === "ا" && !tok[0].vow) ? 1 : 0;
    if (tok[i]?.cons !== "ل" || tok[i + 1]?.cons !== "ل" || !tok[i + 1].shadda || tok[i + 2]?.cons !== "ه") return null;
    const v = tok[i + 2].vow || (tok[i + 2].dagger ? "ā" : "");
    const end = v === "i" ? "i" : v === "u" ? "u" : v === "a" ? "a" : v === "ā" ? "ā" : "";
    // prefix: lillāhi vs allāhi
    if (i === 0 && tok[0].cons === "ل" && tok[0].vow === "i") return "lillāh" + end;
    return "allāh" + end;
  })();
  if (allah) return allah;

  const parts: string[] = [];
  let i = 0;
  let lastWasSunArt = false;
  // wa- / fa- / bi- / li- / ka- as a prefix particle if it's a single letter + vowel and the rest is a new word-like article or alif
  // kept simple: hyphen before a following alif wasla or before lā
  // Definite article at the start (optionally after a one-letter prefix already consumed).
  const eatArticle = (): boolean => {
    if (i >= tok.length) return false;
    const a = tok[i];
    if ((a.cons === "ٱ" || (a.cons === "ا" && !a.vow && !a.shadda)) && tok[i + 1]?.cons === "ل") {
      const lam = tok[i + 1];
      const next = tok[i + 2];
      i += 2;
      // Lam with shadda is alladhī-type (al- + doubled l), not a sun letter.
      if (lam.shadda) {
        parts.push("a");
        i -= 1; // leave the shadda-lam to be emitted as "ll..."
        return true;
      }
      if (next && SUN.has(next.cons) && (next.shadda || lam.sukun)) {
        const sun = LET[next.cons] || "";
        parts.push("a" + sun + "-");
        lastWasSunArt = true;
        return true;
      }
      parts.push("al-");
      return true;
    }
    return false;
  };

  // Only وَ and فَ are split as proclitics (wa-lā, wa-iyyāka). bi-/li-/ka- stay attached unless an article follows.
  if (tok[0] && "وف".includes(tok[0].cons) && tok[0].vow === "a" && !tok[0].shadda && tok.length > 1) {
    const pref = (LET[tok[0].cons] || "") + tok[0].vow + "-";
    i = 1;
    eatArticle();
    parts.unshift(pref);
  } else if (tok[0] && "بلأكإ".includes(tok[0].cons) && tok[0].vow && !tok[0].shadda && tok.length > 1 &&
      (tok[1].cons === "ٱ" || (tok[1].cons === "ا" && tok[2]?.cons === "ل"))) {
    const pref = (LET[tok[0].cons] || "") + tok[0].vow + "-";
    i = 1;
    eatArticle();
    parts.unshift(pref);
  } else {
    eatArticle();
  }

  // If a sun article was eaten, the next token is the sun letter itself — still emit it (with shadda already in "ar-")
  const skipSunOnce = parts.length > 0 && /-$/.test(parts[parts.length - 1] || parts[0] || "") && tok[i] && SUN.has(tok[i].cons);

  while (i < tok.length) {
    const s = tok[i];
    const next = tok[i + 1];
    // wasla / bare alif used only as a carrier: skip if we already have a vowel or at a junction
    if ((s.cons === "ٱ" || (s.cons === "ا" && !s.vow && !s.dagger && !s.maddah && !s.shadda)) && parts.length) {
      i++; continue;
    }
    if (s.cons === "ٱ" && s.vow) {
      // ٱهْدِنَا: wasla with no written kasra... actually ٱه has no vowel on wasla, kasra is implied. tokens: ٱ, ه+sukun, د+i, ن+ā
    }
    let body = "";
    if (s.cons === "آ") body = "ā";
    else if (s.cons === "ا" && (s.maddah || s.dagger)) body = "ā";
    else if (s.cons === "ا" && !s.vow) body = parts.length ? "" : "a";
    else if (s.cons === "ٱ" && !s.vow) {
      // implied i after hamzat wasl in verbs like ihdinā, otherwise a
      body = "";
      if (!parts.length) {
        // peek next: if next has sukun, often i (ihdinā, unẓur is u...). Default i for kasra-pattern, a otherwise.
        // ٱهْدِ: ha sukun then dal kasra → i
        body = "i";
      }
    } else {
      body = LET[s.cons] || "";
    }
    if (skipSunOnce && i === (parts.join("").endsWith("-") ? i : i) && SUN.has(s.cons) && parts.some((p) => p.endsWith("-"))) {
      // article already included the sun letter sound; still emit the letter (ar-raḥmān)
      // If we already put "ar-" then emit "raḥmāni" starting with r — good.
    }
    const afterSun = lastWasSunArt && SUN.has(s.cons);
    if (s.shadda && body && !/^[aiuāīū]$/.test(body) && !afterSun) body = body + body;
    if (afterSun) lastWasSunArt = false;
    let vow = s.dagger ? "ā" : s.vow;
    if (s.maddah && (vow === "a" || !vow)) vow = "ā";
    // long vowel letter after this one
    if (next && vow && isLongMater(next, vow === "ā" ? "a" : vow)) {
      vow = vow === "i" ? "ī" : vow === "u" ? "ū" : "ā";
      i += 1; // consume mater
    }
    // ʿalayhim: ya + sukun after a is 'ay' already (y + sukun, previous vow a)
    parts.push(body + (s.sukun ? "" : vow));
    i += 1;
  }
  let text = parts.join("").replace(/--+/g, "-").replace(/^-|-$/g, "");
  text = text.replace(/aā/g, "ā").replace(/iī/g, "ī").replace(/uū/g, "ū");
  // hamza at start before a vowel: drop the ʾ (iyyāka, anʿamta)
  text = text.replace(/^ʾ(?=[aiuāīū])/u, "");
  text = text.replace(/-ʾ(?=[aiuāīū])/gu, "-");
  // lillāhi already handled; fix wa- joining
  text = text.replace(/waʾ/g, "wa-");
  text = text.replace(/faʾ/g, "fa-");
  // wa-lā: وَلَا is wa + lā; hyphen looks nicer
  text = text.replace(/^wa(?=lā)/, "wa-");
  return text;
}

export function ayahLatin(words: WordRow[]): string[] {
  return words.map((w) => romanize(uthmani(w)));
}

/** s:a:word0 → romanization, filled from corpus.json when Latin letters are turned on. */
export async function loadLatin(url: string): Promise<Map<string, string>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`corpus: HTTP ${res.status}`);
  const corpus = await res.json() as { surahs: { n: number; ayahs: { n: number; w: WordRow[] }[] }[] };
  const map = new Map<string, string>();
  for (const s of corpus.surahs) {
    for (const a of s.ayahs) {
      a.w.forEach((w, i) => map.set(`${s.n}:${a.n}:${i}`, romanize(uthmani(w))));
    }
  }
  return map;
}
