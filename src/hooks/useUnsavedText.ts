import { useMemo } from 'react';
import { useToast } from '../components/ui/Toast';
import { useLanguage } from '../i18n';

/**
 * What the worksheet says when typed text could not be saved. The text itself is in the
 * message, so it can be read and copied from there instead of being typed again.
 */
export function useUnsavedText() {
  const { lang } = useLanguage();
  const { toast } = useToast();
  return useMemo(() => {
    const say = (th: string, en: string, draft?: string | null) =>
      toast(`${lang === 'th' ? th : en}${draft?.trim() ? `: “${draft.trim()}”` : ''}`, 'error');
    return {
      notSaved: (draft?: string | null) => say('ยังไม่ได้บันทึก', 'Not saved', draft),
      jobRemoved: (draft?: string | null) =>
        say('งานนี้ถูกลบไปแล้ว จึงไม่ได้บันทึก', 'This job has been removed, so your change was not saved', draft),
      jobHidden: (draft?: string | null) =>
        say('งานนี้ไม่อยู่ในรายการที่กรองไว้แล้ว จึงไม่ได้บันทึก', 'This job is no longer in the filtered list, so your change was not saved', draft),
      sheetChanged: () =>
        say('ตารางเปลี่ยนไประหว่างที่พิมพ์ กรุณาตรวจช่องที่เลือกแล้วลองอีกครั้ง', 'The sheet changed while you were typing. Check the selected cells and try again.')
    };
  }, [lang, toast]);
}
