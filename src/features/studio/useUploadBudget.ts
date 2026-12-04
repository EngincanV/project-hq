// The studio's storage budget as an upload rule for the Markdown editor and the set galleries: refuses an image that
// would take the studio over its budget (with what to do instead) and warns once it reaches the warning level.
import { useMemo } from 'react';
import { useLang, useMessages } from '../../i18n';
import { useStorage } from '../../storage';
import type { UploadGuard } from '../../components/markdown/assets';
import { calendarLocale } from '../planner/useCalendar';
import { checkStudioBudget, formatBytes, noteStudioWrite } from './budget';
import { studioMessages } from './messages';

export function useUploadBudget(slug: string): UploadGuard {
  const storage = useStorage();
  const t = useMessages(studioMessages);
  const [lang] = useLang();
  return useMemo(() => {
    const locale = calendarLocale(lang);
    return {
      async allow(file) {
        const check = await checkStudioBudget(storage, slug, file.size);
        const budget = formatBytes(check.usage.budget, locale);
        if (!check.ok) return { ok: false, message: t.budgetOver(file.name, formatBytes(check.usage.bytes, locale), budget) };
        if (!check.warn) return { ok: true };
        const percent = Math.round(((check.usage.bytes + file.size) / check.usage.budget) * 100);
        return { ok: true, warning: t.budgetWarn(percent, budget) };
      },
      stored(path, size) {
        noteStudioWrite(storage, slug, path, size);
      },
    };
  }, [storage, slug, t, lang]);
}
