import type { CSSProperties } from 'react';
import { TONE_CHIP, toneVars } from '../../lib/tone';
import { cn, initialOf } from '../../lib/utils';

const COLORS = ['#24476c', '#0f766e', '#7e3f9d', '#b45309', '#be185d', '#15803d'];

/** "Khun Ploy" is known by the P: half the list would start with K otherwise */
const TITLE = /^(?:(?:khun|k|kru|mr|mrs|ms|miss|dr|coach|teacher)[\s.]+|(?:คุณ|ครู|นางสาว|นาง|นาย|อาจารย์|ดร\.)\s*)(?=\S)/i;

/** The same person keeps the same colour everywhere */
function colorFor(name: string): string {
  let sum = 0;
  for (const letter of name) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) >>> 0;
  return COLORS[sum % COLORS.length];
}

/** Decoration: the name is always written beside it. */
export function Avatar({ name, size = 'md', className }: { name: string; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={toneVars(colorFor(name)) as CSSProperties}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold',
        size === 'xs' ? 'h-7 w-7 text-xs' : size === 'sm' ? 'h-9 w-9 text-sm' : 'h-11 w-11 text-base',
        TONE_CHIP,
        className
      )}
    >
      {initialOf(name.trim().replace(TITLE, ''))}
    </span>
  );
}
