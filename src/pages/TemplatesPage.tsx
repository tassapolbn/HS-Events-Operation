import { useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, LayoutTemplate, Trash2 } from 'lucide-react';
import { useTemplates, useTemplateMutations } from '../hooks/useTemplates';
import { useDepartments } from '../hooks/useDepartments';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useLanguage } from '../i18n';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Input, Select } from '../components/ui/Input';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { IconButton } from '../components/ui/IconButton';
import { LoadProblem } from '../components/ui/LoadProblem';
import { Skeleton, SkeletonGroup } from '../components/ui/Skeleton';
import { CAMPUSES, CAMPUS_NAMES, departmentIcon } from '../lib/constants';
import { TONE_CHIP, toneVars } from '../lib/tone';
import { cn, formatDate } from '../lib/utils';
import type { Campus, EventTemplate } from '../types';

export function TemplatesPage() {
  const { t, lang, deptName } = useLanguage();
  const { toast } = useToast();
  const { profile } = useAuth();
  const { campusFilter } = useCampus();
  const navigate = useNavigate();
  const { data: templates, isLoading, refetch } = useTemplates();
  const { data: departments } = useDepartments();
  const { deleteTemplate, createEventFromTemplate } = useTemplateMutations();

  const [useTarget, setUseTarget] = useState<EventTemplate | null>(null);
  const [newDate, setNewDate] = useState('');
  const [campus, setCampus] = useState<Campus>(campusFilter ?? 'HSC');
  const [deleteTarget, setDeleteTarget] = useState<EventTemplate | null>(null);

  const createFromTemplate = async () => {
    if (!useTarget || !newDate || !profile || !departments) return;
    try {
      const eventId = await createEventFromTemplate.mutateAsync({
        template: useTarget,
        eventDate: newDate,
        departments,
        userId: profile.id,
        overrides: { campus }
      });
      setUseTarget(null);
      setNewDate('');
      navigate(`/events/${eventId}`);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  return (
    <div className="animate-page-in space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">{t('templates.title')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('templates.subtitle')}</p>
      </div>

      {isLoading ? (
        <SkeletonGroup>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
          </div>
        </SkeletonGroup>
      ) : !templates ? (
        <LoadProblem onRetry={refetch} />
      ) : templates.length === 0 ? (
        <EmptyState icon={LayoutTemplate} message={t('templates.noTemplates')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template, i) => {
            // Whose work the template brings along, in the order the departments are listed everywhere
            const jobs = new Map<string, number>();
            for (const task of template.data.tasks) jobs.set(task.department_code, (jobs.get(task.department_code) ?? 0) + 1);
            const involved = (departments ?? []).filter((dept) => jobs.has(dept.code));
            return (
              <Card
                key={template.id}
                style={{ animationDelay: `${Math.min(i, 7) * 40}ms` }}
                className="group/card flex animate-page-in flex-col p-5 transition-[box-shadow,border-color] duration-200 hover:border-slate-300 hover:shadow-lift dark:hover:border-slate-700"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-gold-300">
                    <LayoutTemplate aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h2 className="font-bold leading-snug text-slate-900 dark:text-white">{template.name}</h2>
                    {template.description && (
                      <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-snug text-slate-500 dark:text-slate-400">{template.description}</p>
                    )}
                  </div>
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    label={`${t('templates.deleteTemplate')}: ${template.name}`}
                    onClick={() => setDeleteTarget(template)}
                    className="-mr-2 -mt-1.5"
                  />
                </div>

                {involved.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {involved.map((dept) => {
                      const Icon = departmentIcon(dept.icon);
                      return (
                        <li
                          key={dept.id}
                          style={toneVars(dept.color) as CSSProperties}
                          className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-2 pr-2.5 text-xs font-semibold', TONE_CHIP)}
                        >
                          <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{deptName(dept)}</span>
                          <span className="font-bold tabular-nums">{jobs.get(dept.code)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="mb-4 mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  <span>{template.data.tasks.length} {t('templates.tasksIncluded')}</span>
                  {(template.data.sessions?.length ?? 0) > 0 && (
                    <span>{template.data.sessions?.length} {t('templates.sessionsIncluded')}</span>
                  )}
                  <span>{formatDate(template.created_at, lang, 'd MMM yyyy')}</span>
                </p>
                {/* Gold only on the card being looked at: a page of gold buttons has no main one */}
                <Button
                  variant="outline"
                  onClick={() => { setUseTarget(template); setNewDate(''); setCampus(campusFilter ?? 'HSC'); }}
                  className="mt-auto w-full group-focus-within/card:border-gold-400 group-focus-within/card:bg-gold-300 group-focus-within/card:text-navy-900 group-hover/card:border-gold-400 group-hover/card:bg-gold-300 group-hover/card:text-navy-900 dark:group-focus-within/card:border-gold-400 dark:group-focus-within/card:bg-gold-400 dark:group-focus-within/card:text-navy-900 dark:group-hover/card:border-gold-400 dark:group-hover/card:bg-gold-400 dark:group-hover/card:text-navy-900"
                >
                  <CalendarPlus className="h-4 w-4" /> {t('templates.useTemplate')}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={!!useTarget}
        onClose={() => setUseTarget(null)}
        title={useTarget?.name ?? ''}
        subtitle={t('templates.newEventDate')}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setUseTarget(null)}>{t('common.cancel')}</Button>
            <Button variant="gold" onClick={createFromTemplate} disabled={!newDate} loading={createEventFromTemplate.isPending}>
              {createEventFromTemplate.isPending ? t('templates.creating') : t('templates.createEvent')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select label={t('campus.label')} value={campus} onChange={(e) => setCampus(e.target.value as Campus)}>
            {CAMPUSES.map((c) => <option key={c} value={c}>{c} - {CAMPUS_NAMES[c]}</option>)}
          </Select>
          <Input label={t('templates.newEventDate')} type="date" required value={newDate} onChange={(e) => setNewDate(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTemplate.mutateAsync(deleteTarget.id);
            setDeleteTarget(null);
            toast(t('common.deletedSuccess'));
          }
        }}
        title={t('templates.deleteConfirm')}
        loading={deleteTemplate.isPending}
      />
    </div>
  );
}
