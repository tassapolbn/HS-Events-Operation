import { CheckCircle2 } from 'lucide-react';
import type { DashboardData } from '../../hooks/useDashboard';
import { useLanguage } from '../../i18n';
import { departmentIcon } from '../../lib/constants';
import { fillTemplate } from '../../lib/utils';
import type { Department } from '../../types';
import { Card, CardBody, CardHeader, CardTitle } from '../ui/Card';
import { ProgressBar } from '../ui/Progress';

/** How far each department is with everything on its list, the most left to do first */
export function WorkloadCard({ departments, workload }: { departments: Department[]; workload: DashboardData['workload'] }) {
  const { t, deptName } = useLanguage();
  const rows = departments
    .map((dept) => ({ dept, ...(workload[dept.id] ?? { open: 0, done: 0 }) }))
    .sort((a, b) => b.open - a.open || a.dept.sort_order - b.dept.sort_order);

  return (
    <Card>
      <CardHeader><CardTitle>{t('dashboard.departmentWorkload')}</CardTitle></CardHeader>
      <CardBody>
        <ul className="space-y-4">
          {rows.map(({ dept, open, done }) => {
            const Icon = departmentIcon(dept.icon);
            const total = open + done;
            const summary = total === 0 ? t('dashboard.noJobs') : fillTemplate(t('dashboard.doneOf'), { done, total });
            return (
              <li key={dept.id}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: dept.color }}>
                    <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{deptName(dept)}</span>
                    <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{summary}</span>
                  </span>
                  {open > 0 ? (
                    <span className="shrink-0 text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">{fillTemplate(t('dashboard.left'), { n: open })}</span>
                  ) : total > 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('dashboard.clear')}
                    </span>
                  ) : null}
                </div>
                <ProgressBar value={done} max={total} color={dept.color} size="sm" label={`${deptName(dept)}: ${summary}`} className="mt-2" />
              </li>
            );
          })}
        </ul>
      </CardBody>
    </Card>
  );
}
