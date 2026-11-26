/** Игровой календарь: 12 месяцев по 30 дней, мандат начинается 1 марта 1-го года. */
export const DAYS_PER_MONTH = 30;
export const DAYS_PER_YEAR = 360;
export const MANDATE_DAYS = DAYS_PER_YEAR * 4;

const MONTHS = [
  'марта', 'апреля', 'мая', 'июня', 'июля', 'августа',
  'сентября', 'октября', 'ноября', 'декабря', 'января', 'февраля',
];

export function formatDate(day: number): string {
  const year = Math.floor(day / DAYS_PER_YEAR) + 1;
  const inYear = day % DAYS_PER_YEAR;
  const month = Math.floor(inYear / DAYS_PER_MONTH);
  const date = (inYear % DAYS_PER_MONTH) + 1;
  return `${date} ${MONTHS[month]}, ${year}-й год мандата`;
}

export function actOf(day: number): number {
  return Math.min(4, Math.floor(day / DAYS_PER_YEAR) + 1);
}
