import { clsx, type ClassValue } from 'clsx';
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { enGB } from 'date-fns/locale/en-GB';
import { th } from 'date-fns/locale/th';
import DOMPurify from 'dompurify';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

const locales = { en: enGB, th };

export type Lang = 'en' | 'th';

export function formatDate(value: string | Date | null | undefined, lang: Lang, pattern = 'EEE d MMM yyyy'): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? parseISO(value) : value;
  // Named months are for readers; numeric data dates stay Gregorian.
  const displayPattern = lang === 'th' && pattern.includes('MMM')
    ? pattern.replace(/yyyy/g, "'" + (date.getFullYear() + 543) + "'")
    : pattern;
  return format(date, displayPattern, { locale: locales[lang] });
}

/**
 * A day, or a range of days for an event that runs over several:
 * "Tue 28 Oct – Fri 31 Oct 2026". The year is written once when both days share it.
 */
export function formatDateRange(
  start: string,
  end: string | null | undefined,
  lang: Lang,
  pattern = 'EEE d MMM yyyy'
): string {
  if (!end || end <= start) return formatDate(start, lang, pattern);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const startPattern = sameYear ? pattern.replace(/\s*y+\s*/g, ' ').trim() : pattern;
  return `${formatDate(start, lang, startPattern)} – ${formatDate(end, lang, pattern)}`;
}

export function formatTime(value: string | Date | null | undefined, lang: Lang): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? parseISO(value) : value;
  return format(date, 'HH:mm', { locale: locales[lang] });
}

export function formatDateTime(value: string | Date | null | undefined, lang: Lang): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? parseISO(value) : value;
  return formatDate(date, lang, 'd MMM yyyy HH:mm');
}

/** "18 minutes ago" for the last 24 hours, the date and time for anything older */
export function timeAgo(value: string | Date | null | undefined, lang: Lang, now: number = Date.now()): string {
  if (!value) return '-';
  const minutes = Math.floor((now - (typeof value === 'string' ? parseISO(value) : value).getTime()) / 60_000);
  if (minutes < 1) return lang === 'th' ? 'เมื่อสักครู่' : 'just now';
  if (minutes < 60) return lang === 'th' ? `${minutes} นาทีที่แล้ว` : `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return lang === 'th' ? `${hours} ชั่วโมงที่แล้ว` : `${hours} hour${hours === 1 ? '' : 's'} ago`;
  return formatDateTime(value, lang);
}

/** ISO string -> value usable in <input type="datetime-local"> */
export function toDateTimeLocal(value: string | null | undefined): string {
  if (!value) return '';
  const date = parseISO(value);
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/** datetime-local input value -> ISO string (or null) */
export function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

/** Combine a date (yyyy-MM-dd) and time (HH:mm) into an ISO string */
export function combineDateTime(date: string, time: string | null): string | null {
  if (!date || !time) return null;
  return new Date(`${date}T${time}:00`).toISOString();
}

/** Extract HH:mm from an ISO string */
export function extractTime(value: string | null): string | null {
  if (!value) return null;
  return format(parseISO(value), 'HH:mm');
}

/** Whole days between two yyyy-MM-dd dates (to minus from) */
export function dayDiff(from: string, to: string): number {
  if (!from || !to) return 0;
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

/** Move a yyyy-MM-dd date by a number of days */
export function shiftDate(date: string, days: number): string {
  if (!date) return date;
  if (days === 0) return date;
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

/** Extract the local yyyy-MM-dd date from an ISO string */
export function extractDate(value: string | null): string | null {
  if (!value) return null;
  return format(parseISO(value), 'yyyy-MM-dd');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Links in task notes open in a new tab, without giving that page access to this one
if (typeof DOMPurify.addHook === 'function') {
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'a', 'h1', 'h2', 'h3', 'span', 'div'],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'style', 'class']
  });
}

export function isRichTextEmpty(html: string): boolean {
  if (!html) return true;
  const stripped = html.replace(/<[^>]*>/g, '').trim();
  return stripped.length === 0;
}

/** Fill {placeholders} in a translated string, e.g. fillTemplate('{n} selected', { n: 3 }) */
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export type FileKind = 'image' | 'pdf' | 'office' | 'other';

export function getFileKind(mimeType: string): FileKind {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    mimeType === 'application/vnd.ms-powerpoint'
  )
    return 'office';
  return 'other';
}

export const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/** True while someone is typing in a field outside this part of the page, so nothing may pull the keyboard away */
export function typingElsewhere(box: HTMLElement | null): boolean {
  const field = document.activeElement;
  return !!field && !box?.contains(field) && field.matches('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="dialog"] *');
}

export function randomId(): string {
  return crypto.randomUUID();
}

/** Darken a hex color by a factor (0..1). Used for gradient headers. */
export function darkenColor(hex: string, factor = 0.72): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const parts = [0, 2, 4].map((i) => {
    const channel = Math.round(parseInt(clean.slice(i, i + 2), 16) * factor);
    return Math.max(0, Math.min(255, channel)).toString(16).padStart(2, '0');
  });
  return `#${parts.join('')}`;
}

/** Lighten a hex color by mixing it toward white. Used for dark mode labels. */
export function lightenColor(hex: string, amount = 0.5): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const parts = [0, 2, 4].map((i) => {
    const channel = parseInt(clean.slice(i, i + 2), 16);
    const mixed = Math.round(channel + (255 - channel) * amount);
    return Math.max(0, Math.min(255, mixed)).toString(16).padStart(2, '0');
  });
  return `#${parts.join('')}`;
}

/** Pick dark-navy or white text for good contrast on a solid hex background. */
export function readableTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#0e1f31' : '#ffffff';
}

/** A leading Thai vowel belongs to the consonant after it. */
export function initialOf(name: string): string {
  const letters = Array.from(name.trim());
  return (/[\u0e40-\u0e44]/.test(letters[0] ?? '') ? letters[1] : letters[0])?.toUpperCase() || '?';
}
