import assert from 'node:assert/strict';
import { romanize, uthmani, ayahLatin } from '../src/translit.ts';
import { readFileSync } from 'node:fs';

const expect = {
  'بِسْمِ': 'bismi',
  'ٱللَّهِ': 'allāhi',
  'ٱلرَّحْمَـٰنِ': 'ar-raḥmāni',
  'ٱلرَّحِيمِ': 'ar-raḥīmi',
  'ٱلْحَمْدُ': 'al-ḥamdu',
  'لِلَّهِ': 'lillāhi',
  'رَبِّ': 'rabbi',
  'ٱلْعَـٰلَمِينَ': 'al-ʿālamīna',
  'مَـٰلِكِ': 'māliki',
  'يَوْمِ': 'yawmi',
  'ٱلدِّينِ': 'ad-dīni',
  'إِيَّاكَ': 'iyyāka',
  'نَعْبُدُ': 'naʿbudu',
  'وَإِيَّاكَ': 'wa-iyyāka',
  'نَسْتَعِينُ': 'nastaʿīnu',
  'ٱهْدِنَا': 'ihdinā',
  'ٱلصِّرَٰطَ': 'aṣ-ṣirāṭa',
  'ٱلْمُسْتَقِيمَ': 'al-mustaqīma',
  'صِرَٰطَ': 'ṣirāṭa',
  'ٱلَّذِينَ': 'alladhīna',
  'أَنْعَمْتَ': 'anʿamta',
  'عَلَيْهِمْ': 'ʿalayhim',
  'غَيْرِ': 'ghayri',
  'ٱلْمَغْضُوبِ': 'al-maghḍūbi',
  'وَلَا': 'wa-lā',
  'ٱلضَّآلِّينَ': 'aḍ-ḍāllīna',
  'لَا': 'lā',
  'فِيهِ': 'fīhi',
};
let bad = 0;
for (const [ar, want] of Object.entries(expect)) {
  const got = romanize(ar);
  if (got !== want) { console.log(`  ${ar} => ${got}  (want ${want})`); bad++; }
}
assert.equal(uthmani(['x', 'y', 'بِسْمِ']), 'بِسْمِ');
const corpus = JSON.parse(readFileSync(new URL('../public/corpus.json', import.meta.url), 'utf8'));
const fatiha = corpus.surahs[0].ayahs.map((a) => ayahLatin(a.w));
assert.equal(fatiha[0][0], 'bismi');
assert.equal(fatiha[0][1], 'allāhi');
assert.ok(fatiha.flat().every((x) => x && /^[ʾʿa-zāīūḥṣḍṭẓ\-\s]+$/i.test(x)), 'latin only');
// every word in the first 10 surahs produces something non-empty
let empty = 0, n = 0;
for (const s of corpus.surahs.slice(0, 10)) for (const a of s.ayahs) for (const w of a.w) {
  n++; if (!romanize(uthmani(w))) empty++;
}
console.log(`translit: ${Object.keys(expect).length - bad}/${Object.keys(expect).length} pinned words, ${empty} empty of ${n} in the first 10 surahs`);
assert.equal(bad, 0, `${bad} pinned mismatches`);
assert.equal(empty, 0, 'no empty romanizations');
console.log('translit tests ok');
