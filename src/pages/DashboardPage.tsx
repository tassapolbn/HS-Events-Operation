import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, ClipboardList, Inbox, Megaphone, Plus, TrendingUp, type LucideIcon } from 'lucide-react';
import { useCalendarData } from '../hooks/useCalendar';
import { useDashboard } from '../hooks/useDashboard';
import { useDepartments } from '../hooks/useDepartments';
import { useNow } from '../hooks/useNow';
import { useAuth } from '../contexts/AuthContext';
import { useCampus } from '../contexts/CampusContext';
import { useLanguage } from '../i18n';
import { Button, LinkButton } from '../components/ui/Button';
import { Card, CardBody, CardHeader, CardLink, CardTitle } from '../components/ui/Card';
import { CountUp } from '../components/ui/CountUp';
import { ListHeading } from '../components/ui/ListHeading';
import { LoadProblem } from '../components/ui/LoadProblem';
import { ProgressBar } from '../components/ui/Progress';
import { ActivityCard } from '../components/dashboard/ActivityCard';
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton';
import { ProblemLogCard } from '../components/dashboard/ProblemLogCard';
import { TodayStage } from '../components/dashboard/TodayStage';
import { WorkloadCard } from '../components/dashboard/WorkloadCard';
import { EventCard } from '../components/events/EventCard';
import { DashboardAnnouncements } from '../components/announcements/DashboardAnnouncements';
import { AnnouncementsManager } from '../components/announcements/AnnouncementsManager';
import { schoolToday } from '../lib/archive';
import { todayTomorrowAlerts } from '../lib/calendarDays';
import { shiftDay } from '../lib/eventDays';
import { todaySchedule } from '../lib/todaySchedule';
import { fillTemplate } from '../lib/utils';

/** Upcoming events listed here; the rest are on the Events page */
const MOST_UPCOMING = 6;

function FigureTile({ to, icon: Icon, label, value, look }: { to: string; icon: LucideIcon; label: string; value: number; look: string }) {
  return (
    <Card interactive className="group flex items-center gap-3 p-4">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${look}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <CountUp value={value} className="block text-2xl font-extrabold leading-tight text-slate-900 dark:text-white" />
        <CardLink to={to} className="block text-xs font-medium leading-snug text-slate-500 dark:text-slate-400">{label}</CardLink>
      </span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-300 transition-transform duration-200 group-hover:translate-x-0.5 dark:text-slate-600 max-sm:hidden" />
    </Card>
  );
}

const headingLink = "relative before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] rounded text-xs font-semibold text-navy-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-400";

export function DashboardPage() {
  const { t } = useLanguage();
  const { isEventsTeam, isAdmin } = useAuth();
  const { campusFilter } = useCampus();
  const now = useNow(30_000);
  const today = schoolToday(now);
  const { data, isLoading, refetch } = useDashboard(campusFilter);
  // The same question as the bar under the header on the other pages, so it is already answered
  const { data: calendar, isLoading: calendarLoading } = useCalendarData(today, shiftDay(today, 1), campusFilter);
  const { data: departments } = useDepartments();
  const [managingAnnouncements, setManagingAnnouncements] = useState(false);

  // Without the calendar the events themselves still say what is on, only not their sessions
  const alerts = useMemo(
    () => todayTomorrowAlerts(calendar?.events ?? data?.nearbyEvents ?? [], calendar?.sessions ?? [], today),
    [calendar, data, today]
  );
  const tasks = useMemo(() => (data?.nearbyEvents ?? []).flatMap((event) => event.event_tasks), [data]);
  const schedule = useMemo(
    () => todaySchedule({ entries: alerts.find((alert) => alert.offset === 0)?.entries ?? [], tasks, now }),
    [alerts, tasks, now]
  );

  if (!data && !isLoading) return <LoadProblem onRetry={refetch} />;
  if (!data || calendarLoading) return <DashboardSkeleton />;

  const jobs = data.pendingTasks + data.completedTasks;
  const actions: ReactNode = isEventsTeam && (
    <>
      <LinkButton to="/events/new" variant="gold" size="sm"><Plus className="h-4 w-4" /> {t('dashboard.quickCreateEvent')}</LinkButton>
      <LinkButton to="/requests/new" variant="stage" size="sm"><Plus className="h-4 w-4" /> {t('dashboard.quickCreateRequest')}</LinkButton>
      <Button variant="stage" size="sm" onClick={() => setManagingAnnouncements(true)}>
        <Megaphone className="h-4 w-4" /> {t('announcements.title')}
      </Button>
    </>
  );

  return (
    <div className="animate-page-in space-y-6">
      <TodayStage
        today={today}
        now={now}
        schedule={schedule}
        tomorrow={alerts.find((alert) => alert.offset === 1)?.entries ?? []}
        nextEvent={data.upcomingEvents[0] ?? null}
        departments={departments ?? []}
        actions={actions}
      />

      {/* Notices from the Events team, for today and this campus */}
      <DashboardAnnouncements campus={campusFilter} />
      {isEventsTeam && <AnnouncementsManager open={managingAnnouncements} onClose={() => setManagingAnnouncements(false)} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <FigureTile to="/calendar" icon={CalendarDays} label={t('dashboard.todaysEvents')} value={data.todayEvents.length} look="bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-navy-100" />
        <FigureTile to="/events" icon={TrendingUp} label={t('dashboard.upcomingEvents')} value={data.upcomingEvents.length} look="bg-gold-100 text-gold-800 dark:bg-gold-950/60 dark:text-gold-300" />
        <Card className="col-span-2 flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {t('dashboard.jobs')}
                <span className="ml-2 text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {jobs === 0 ? t('dashboard.noJobs') : fillTemplate(t('dashboard.doneOf'), { done: data.completedTasks, total: jobs })}
                </span>
              </span>
              {data.pendingTasks > 0 && <span className="text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{fillTemplate(t('dashboard.left'), { n: data.pendingTasks })}</span>}
            </p>
            <ProgressBar
              value={data.completedTasks}
              max={jobs}
              color="#059669"
              label={fillTemplate(t('dashboard.doneOf'), { done: data.completedTasks, total: jobs })}
              className="mt-2.5"
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {data.todayEvents.length > 0 && (
            <section className="space-y-3">
              <ListHeading
                live
                label={t('dashboard.todaysEvents')}
                count={data.todayEvents.length}
                action={<Link to="/calendar" className={headingLink}>{t('dashboard.calendar')}</Link>}
              />
              {data.todayEvents.map((event, i) => <EventCard key={event.id} event={event} departments={departments ?? []} today={today} compact index={i} />)}
            </section>
          )}
          <section className="space-y-3">
            <ListHeading
              label={t('dashboard.upcomingEvents')}
              count={data.upcomingEvents.length}
              action={<Link to="/events" className={headingLink}>{t('common.viewAll')}</Link>}
            />
            {data.upcomingEvents.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">{t('dashboard.noUpcoming')}</p>
            ) : (
              data.upcomingEvents.slice(0, MOST_UPCOMING).map((event, i) => (
                <EventCard key={event.id} event={event} departments={departments ?? []} today={today} compact index={data.todayEvents.length + i} />
              ))
            )}
          </section>
        </div>

        <div className="space-y-6">
          {!isEventsTeam && (
            <Card>
              <CardHeader><CardTitle>{t('nav.myDepartment')}</CardTitle></CardHeader>
              <CardBody>
                <LinkButton to="/my-department" variant="outline" className="w-full"><Inbox className="h-4 w-4" /> {t('myDept.title')}</LinkButton>
              </CardBody>
            </Card>
          )}
          <WorkloadCard departments={departments ?? []} workload={data.workload} />
          {/* Problems people met in the app, for whoever looks after it */}
          {isAdmin && <ProblemLogCard />}
          {isEventsTeam && <ActivityCard now={now} />}
        </div>
      </div>
    </div>
  );
}
