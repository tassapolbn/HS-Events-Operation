import { useEffect, useRef, type RefObject } from 'react';
import type { FieldValues, UseFormReset } from 'react-hook-form';

/**
 * Fills a form from a saved record and remembers what it was filled with.
 * Until something is typed the form follows the record. From then on a refresh, or a
 * colleague's save, never replaces what is in the form.
 */
export function useFormStart<Values extends FieldValues>(
  /** The record in the form; null while the form is closed or the record is loading */
  recordId: string | null,
  /** The form's values for the record as it is saved now */
  saved: Values | null,
  isDirty: boolean,
  reset: UseFormReset<Values>
): RefObject<Values | null> {
  const start = useRef<Values | null>(null);
  const previous = useRef<{ recordId: string; content: string } | null>(null);
  const content = JSON.stringify(saved);

  useEffect(() => {
    if (recordId === null || content === 'null') {
      start.current = null;
      previous.current = null;
      return;
    }
    if (previous.current?.recordId === recordId && (isDirty || previous.current.content === content)) return;
    const values = JSON.parse(content) as Values;
    start.current = values;
    previous.current = { recordId, content };
    reset(values);
  }, [recordId, content, isDirty, reset]);

  return start;
}
