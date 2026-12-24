/** How long until something starts: "in 40 min", "in 7 h 28 min", "in 3 days" */
export function waitLabel(minutes: number, lang: 'en' | 'th'): string {
  const th = lang === 'th';
  // Two days away nobody counts the hours any more
  if (minutes >= 48 * 60) {
    const days = Math.floor(minutes / 1440);
    return th ? `อีก ${days} วัน` : `in ${days} days`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return th ? `อีก ${minutes} นาที` : `in ${minutes} min`;
  if (rest === 0) return th ? `อีก ${hours} ชม.` : `in ${hours} h`;
  return th ? `อีก ${hours} ชม. ${rest} นาที` : `in ${hours} h ${rest} min`;
}
