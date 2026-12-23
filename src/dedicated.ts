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
