export interface Tone {
  solid: string;
  onSolid: string;
  icon: string;
  soft: string;
  ink: string;
  bar: string;
  softDark: string;
  inkDark: string;
  barDark: string;
  /** A block on a navy panel */
  stage: string;
  /** A thin stripe or a dot on a navy panel, which needs more light to be seen */
  stageBar: string;
}

const NAVY = '#0e1f31';
const WHITE = '#ffffff';
const cache = new Map<string, Tone>();

function normalize(color: string | null | undefined): string {
  if (!color || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color)) return '#1a3c5e';
  const hex = color.toLowerCase();
  return hex.length === 4 ? '#' + [...hex.slice(1)].map(c => c + c).join('') : hex;
}

function channels(color: string): number[] {
  const hex = normalize(color);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

function luminance(color: string): number {
  const [r, g, b] = channels(color).map(channel => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mix(color: string, target: string, amount: number): string {
  const to = channels(target);
  return '#' + channels(color).map((c, i) => Math.round(c + (to[i] - c) * amount).toString(16).padStart(2, '0')).join('');
}

function readable(color: string, target: string, backgrounds: string[], ratio: number): string {
  // A fixed number of small steps also guarantees an end for every input.
  for (let step = 0; step <= 100; step++) {
    const candidate = mix(color, target, step / 100);
    if (backgrounds.every(background => contrast(candidate, background) >= ratio)) return candidate;
  }
  return target;
}

export function toneOf(color: string | null | undefined): Tone {
  const solid = normalize(color);
  const saved = cache.get(solid);
  if (saved) return saved;
  const soft = mix(solid, WHITE, 0.88);
  const softDark = mix('#0f172a', solid, 0.26);
  const whiteContrast = contrast(WHITE, solid);
  const tone: Tone = {
    solid,
    onSolid: whiteContrast >= 4.5 || whiteContrast > contrast(NAVY, solid) ? WHITE : NAVY,
    // Line drawings need 3:1 contrast, less than text.
    icon: whiteContrast >= 3 ? WHITE : NAVY,
    soft,
    ink: readable(solid, NAVY, [soft, WHITE], 4.5),
    bar: readable(solid, NAVY, ['#e2e8f0'], 3),
    softDark,
    inkDark: readable(solid, WHITE, [softDark], 4.5),
    barDark: readable(solid, WHITE, ['#1e293b'], 3),
    stage: readable(solid, WHITE, ['#1a3c5e'], 1.35),
    stageBar: readable(solid, WHITE, ['#1a3c5e'], 3)
  };
  cache.set(solid, tone);
  return tone;
}

export function toneVars(color: string | null | undefined): Record<string, string> {
  const tone = toneOf(color);
  return {
    '--tone': tone.solid,
    '--tone-on': tone.onSolid,
    '--tone-icon': tone.icon,
    '--tone-soft': tone.soft,
    '--tone-ink': tone.ink,
    '--tone-bar': tone.bar,
    '--tone-soft-dark': tone.softDark,
    '--tone-ink-dark': tone.inkDark,
    '--tone-bar-dark': tone.barDark
  };
}

export const TONE_CHIP = 'bg-[color:var(--tone-soft)] text-[color:var(--tone-ink)] dark:bg-[color:var(--tone-soft-dark)] dark:text-[color:var(--tone-ink-dark)]';
