/** The `|` word-boundary token of `ref-v3`. */
export const WORD_BOUNDARY = "|";
const LEGACY_TO_ATOMIC = {
    "َ": "a", "ِ": "i", "ُ": "u", "ا": "A", "ۦ": "I", "ۥ": "U",
    "ٲ": "ء", "۾": "م", "۪": "A", "ـ": "A",
};
const SHORT_FOR_LONG = { A: "a", I: "i", U: "u" };
/** Convert legacy labels to the reference inventory. Atomic labels already in that inventory are preserved. */
export function normalizePhonemesForReference(phonemes, index) {
    if (index.inventoryId !== "tilawa-atomic-v3" || [...phonemes].every((p) => index.tokens.has(p)))
        return phonemes;
    const out = [];
    for (const raw of phonemes) {
        const p = LEGACY_TO_ATOMIC[raw] ?? raw;
        if (!index.tokens.has(p) || p === index.boundary)
            continue;
        if (SHORT_FOR_LONG[p] && out.at(-1) === SHORT_FOR_LONG[p])
            out.pop();
        if (out.at(-1) !== p)
            out.push(p);
    }
    return out.join("") || phonemes;
}
export function pageRange(asset, page) {
    const p = asset.pages[page - 1];
    if (!Number.isInteger(page) || !p)
        throw new Error(`No Madani page ${page}`);
    return { from: { surah: p[0], ayah: p[1] }, to: { surah: p[2], ayah: p[3] } };
}
const GRAM_SIZE = 4;
/**
 * The connected form opened the way the word is said after a pause. The previous word's assimilated ending doubles
 * this word's first consonant in connected speech (وجوهٌ يومئذ: يييَومَءِذِن); a reader who stops between the two
 * starts it plainly, with the rest still joined to what follows (يَومَءِذِن). The isolated form keeps the plain onset.
 */
function plainOnset(connected, iso) {
    if (!connected || !iso || connected[0] !== iso[0])
        return undefined;
    const run = (s) => { let n = 1; while (s[n] === s[0])
        n++; return n; };
    const extra = run(connected) - run(iso);
    return extra > 0 ? connected.slice(extra) : undefined;
}
export function loadReferenceIndex(asset) {
    if (isV3(asset))
        return loadV3(asset);
    const words = [];
    const wordForms = [];
    const isolatedWordForms = [];
    const wordText = [];
    let phonemes = "";
    for (const ayah of asset.ayahs) {
        const base = phonemes.length;
        ayah.w.forEach((text, i) => {
            const end = i + 1 < ayah.o.length ? ayah.o[i + 1] : ayah.p.length;
            words.push({ surah: ayah.s, ayah: ayah.a, word: i + 1, start: base + ayah.o[i], end: base + end });
            const connected = ayah.p.slice(ayah.o[i], end);
            wordForms.push([...new Set([connected, ayah.iso[i], plainOnset(connected, ayah.iso[i])].filter((p) => !!p))]);
            isolatedWordForms.push(ayah.iso[i]);
            wordText.push(text);
        });
        phonemes += ayah.p;
    }
    return finish(asset.version, asset.inventory.id, asset.inventory.tokens, phonemes, words, { wordForms, isolatedWordForms, wordText });
}
const isV3 = (a) => "compact_tokens" in a.inventory;
function loadV3(asset) {
    const words = [];
    const wordForms = [];
    const isolatedWordForms = [];
    const waqfForms = [];
    const waslForms = [];
    const wordText = [];
    const aux = { gem: "", madd: "", tafkheem: "", ghunna: "", qalqalah: "" };
    const keys = Object.keys(aux);
    let phonemes = "";
    for (const ayah of asset.ayahs) {
        ayah.w.forEach((text, i) => {
            // `p` puts `|` between words; the word is everything up to it.
            const end = i + 1 < ayah.o.length ? ayah.o[i + 1] - 1 : ayah.p.length;
            const connected = ayah.p.slice(ayah.o[i], end);
            const start = phonemes.length;
            phonemes += connected;
            for (const k of keys)
                aux[k] += ayah.aux[k].slice(ayah.o[i], end);
            words.push({ surah: ayah.s, ayah: ayah.a, word: i + 1, start, end: phonemes.length });
            const last = i === ayah.w.length - 1;
            const wasl = last && ayah.we && ayah.we !== connected ? ayah.we : undefined;
            wordForms.push([...new Set([connected, ...(ayah.waqf[i] ?? []), ...(ayah.iso[i] ?? []), ...(wasl ? [wasl] : [])].filter(Boolean))]);
            isolatedWordForms.push(ayah.iso[i]?.[0] ?? connected);
            waqfForms.push([...(ayah.waqf[i] ?? [])]);
            waslForms.push(wasl);
            wordText.push(text);
        });
    }
    return finish(asset.version, asset.inventory.id, asset.inventory.compact_tokens, phonemes, words, {
        wordForms, isolatedWordForms, wordText, boundary: WORD_BOUNDARY, waqfForms, waslForms, aux,
    });
}
function finish(version, inventoryId, tokens, phonemes, words, extra) {
    const grams = new Map();
    for (let i = 0; i + GRAM_SIZE <= phonemes.length; i++) {
        const g = phonemes.slice(i, i + GRAM_SIZE);
        const list = grams.get(g);
        if (list)
            list.push(i);
        else
            grams.set(g, [i]);
    }
    const starts = words.map((w) => w.start);
    const wordAt = (offset) => {
        let lo = 0;
        let hi = starts.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (starts[mid] <= offset)
                lo = mid;
            else
                hi = mid - 1;
        }
        return lo;
    };
    return { version, inventoryId, tokens: new Set(tokens), phonemes, words, ...extra, gramSize: GRAM_SIZE, grams, wordAt };
}
