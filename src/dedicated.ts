import type { Memorial } from './types';

/** People added by hand because the imported list does not contain them. */
export const ADDED_PEOPLE: Memorial[] = [
  ['mahsa-amini', 'مهسا امینی', 'Mahsa Amini'],
  ['nika-shakarami', 'نیکا شاکرمی', 'Nika Shakarami'],
  ['hadis-najafi', 'حدیث نجفی', 'Hadis Najafi'],
  ['kian-pirfalak', 'کیان پیرفلک', 'Kian Pirfalak'],
  ['mehran-samak', 'مهران سماک', 'Mehran Samak'],
  ['raham-barjasteh', 'رهام برجسته', 'Raham Barjasteh'],
  ['azarnoosh-khorasani', 'آذرنوش خراسانی', 'Azarnoosh Khorasani'],
  ['diana-bahadori', 'دیانا بهادری', 'Diana Bahadori'],
  ['alireza-sepahi', 'علیرضا سپاهی', 'Alireza Sepahi'],
  // Father and daughter share one star.
  ['shiva-ali-javid', 'شیوا و علی جاوید', 'Shiva Javid, Ali Javid', 'شیوا جاوید', 'علی جاوید'],
].map(([slug, name_fa, name_en, ...aliases]) => ({
  id: `noor-${slug}`,
  source_id: `noor-${slug}`,
  name_fa,
  name_en,
  aliases,
  verification_status: 'added by the Noor team; not part of the imported list',
}));

/** Records already in the imported list that also carry a dedicated star. */
const DEDICATED_IN_LIST = [
  'government-list-row-120', // ملینا اسدی
  'government-list-row-2456', // علی محمدصادقی
  'government-list-row-2241', // جواد کاظمی
  'government-list-row-2944', // طاها هوشیار باغبانانی
  'government-list-row-11', // سپهر ابراهیمی
  'government-list-row-2205', // عباس قنبری
];

const dedicated = new Set([...ADDED_PEOPLE.map((person) => String(person.source_id)), ...DEDICATED_IN_LIST]);

/** Dedicated stars shine larger and in gold. */
export function hasDedicatedStar(sourceId: string) {
  return dedicated.has(sourceId);
}

/** Portraits of the people remembered in the film. */
const PHOTOS: Record<string, string> = {
  'government-list-row-120': 'melina',
  'government-list-row-2456': 'ali',
  'noor-azarnoosh-khorasani': 'azar',
  'noor-kian-pirfalak': 'kian',
  'government-list-row-2241': 'javad',
  'noor-raham-barjasteh': 'raham',
  'government-list-row-2944': 'taha',
  'noor-nika-shakarami': 'nika',
  'noor-diana-bahadori': 'diana',
  'government-list-row-11': 'sepehr',
  'noor-shiva-ali-javid': 'javid',
  'noor-hadis-najafi': 'hadis',
  'noor-mahsa-amini': 'mahsa',
  'noor-alireza-sepahi': 'alireza',
  'noor-mehran-samak': 'samak',
  'government-list-row-2205': 'abbas',
};

/** Records in the list carry `"photo":1` when `photos/<source_id>.webp` exists. The portrait is requested only when the card opens. */
export function photoOf(person: Memorial) {
  const id = String(person.source_id);
  const photo = PHOTOS[id] || (person.has_portrait ? id : '');
  return photo && `${import.meta.env.BASE_URL}photos/${photo}.webp`;
}
