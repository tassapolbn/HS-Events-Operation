/**
 * Things the search box can do as well as find: open a page, create
 * something, change a setting. No React here, so matching can be tested.
 */

export type QuickActionGroup = 'create' | 'go' | 'setting';

export interface QuickAction {
  id: string;
  group: QuickActionGroup;
  label: string;
  /** Other words people may type for it, in both languages */
  keywords: string;
}

/** Actions where every typed word is found in the name or the other words */
export function matchActions<T extends QuickAction>(actions: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return actions;
  return actions.filter((action) => {
    const text = `${action.label} ${action.keywords}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
