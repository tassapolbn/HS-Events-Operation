import { Suspense, useEffect, type ReactElement } from 'react';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Outlet, Route, createRoutesFromElements, matchRoutes, useRoutes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CampusProvider } from './contexts/CampusContext';
import { ThemeProvider, useLightModeOnly } from './contexts/ThemeContext';
import { LanguageProvider } from './i18n';
import { ToastProvider } from './components/ui/Toast';
import { preloadEditor } from './components/editor/LazyRichTextEditor';
import { BootDone, BootScreen } from './components/ui/BootScreen';
import { PageSkeleton } from './components/ui/Skeleton';
import { lazyPage, preloadQuietly } from './lib/lazyPage';
import { reportProblem } from './lib/problemReporting';
import { fileFacts } from './lib/problemLog';

// Every page is a file of its own, so that a phone opening the board does not
// also download the office pages and the text editor
const AppLayout = lazyPage(() => import('./components/layout/AppLayout').then((file) => file.AppLayout));
const LoginPage = lazyPage(() => import('./pages/LoginPage').then((file) => file.LoginPage));
const ResetPasswordPage = lazyPage(() => import('./pages/ResetPasswordPage').then((file) => file.ResetPasswordPage));
const DisplayPickerPage = lazyPage(() => import('./pages/DisplayPickerPage').then((file) => file.DisplayPickerPage));
const DisplayBoardPage = lazyPage(() => import('./pages/DisplayBoardPage').then((file) => file.DisplayBoardPage));
const UsersPage = lazyPage(() => import('./pages/UsersPage').then((file) => file.UsersPage));
const DashboardPage = lazyPage(() => import('./pages/DashboardPage').then((file) => file.DashboardPage));
const EventsPage = lazyPage(() => import('./pages/EventsPage').then((file) => file.EventsPage));
const EventFormPage = lazyPage(() => import('./pages/EventFormPage').then((file) => file.EventFormPage));
const EventDetailPage = lazyPage(() => import('./pages/EventDetailPage').then((file) => file.EventDetailPage));
const RequestsPage = lazyPage(() => import('./pages/RequestsPage').then((file) => file.RequestsPage));
const RequestFormPage = lazyPage(() => import('./pages/RequestFormPage').then((file) => file.RequestFormPage));
const RequestDetailPage = lazyPage(() => import('./pages/RequestDetailPage').then((file) => file.RequestDetailPage));
const CalendarPage = lazyPage(() => import('./pages/CalendarPage').then((file) => file.CalendarPage));
const TemplatesPage = lazyPage(() => import('./pages/TemplatesPage').then((file) => file.TemplatesPage));
const ArchivePage = lazyPage(() => import('./pages/ArchivePage').then((file) => file.ArchivePage));
const MyDepartmentPage = lazyPage(() => import('./pages/MyDepartmentPage').then((file) => file.MyDepartmentPage));
const ContactsPage = lazyPage(() => import('./pages/ContactsPage').then((file) => file.ContactsPage));
const NotFoundPage = lazyPage(() => import('./pages/NotFoundPage').then((file) => file.NotFoundPage));

const queryClient = new QueryClient({
  // Anything that fails to load or save is also reported for admins to see
  queryCache: new QueryCache({
    onError: (error, query) => {
      reportProblem('load', error, { data: String(query.queryKey[0] ?? '') });
    }
  }),
  mutationCache: new MutationCache({
    onError: (error, variables, _result, mutation) => {
      const upload = mutation.meta?.problem === 'upload';
      const file = upload ? (variables as { file?: File } | undefined)?.file : undefined;
      reportProblem(upload ? 'upload' : 'save', error, fileFacts(file));
    }
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true
    }
  }
});

/** Pages for everybody. While somebody is still choosing or typing, what comes next is fetched. */
function PublicPages({ next }: { next: Array<{ preload: () => Promise<unknown> }> }) {
  useEffect(() => preloadQuietly(next), [next]);
  return (
    <>
      <Outlet />
      <BootDone />
    </>
  );
}

/** The board is always light, also while it is on its way */
function BoardPages() {
  useLightModeOnly();
  return (
    <Suspense fallback={<BootScreen />}>
      <Outlet />
      <BootDone />
    </Suspense>
  );
}

function RequireAuth() {
  const { session, loading, isEventsTeam, isAdmin } = useAuth();
  const signedIn = Boolean(session);
  useEffect(() => {
    if (loading || !signedIn) return;
    // What people open most comes first
    return preloadQuietly([
      EventsPage, EventDetailPage, CalendarPage, MyDepartmentPage, RequestsPage, RequestDetailPage, DashboardPage, ContactsPage,
      ...(isEventsTeam ? [preloadEditor, EventFormPage, RequestFormPage, TemplatesPage, ArchivePage] : []),
      ...(isAdmin ? [UsersPage] : [])
    ]);
  }, [loading, signedIn, isEventsTeam, isAdmin]);
  if (loading) return <BootScreen />;
  if (!session) return <Navigate to="/login" replace />;
  return (
    <>
      <Outlet />
      <BootDone />
    </>
  );
}

function RequireAdmin() {
  const { isAdmin, loading, profile } = useAuth();
  if (loading || !profile) return <PageSkeleton />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

function RequireEventsTeam() {
  const { isEventsTeam, loading, profile } = useAuth();
  if (loading || !profile) return <PageSkeleton />;
  if (!isEventsTeam) return <Navigate to="/" replace />;
  return <Outlet />;
}

const routes = createRoutesFromElements(
  <>
    <Route element={<PublicPages next={[AppLayout, DashboardPage]} />}>
      <Route path="/login" element={<LoginPage />} />
      {/* Where a password reset link lands. No sign in required: the
          link itself carries a one-off recovery session. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
    </Route>
    {/* Public display board: no sign in required. One board, per-campus links. */}
    <Route element={<PublicPages next={[DisplayBoardPage]} />}>
      <Route path="/display" element={<DisplayPickerPage />} />
    </Route>
    <Route element={<BoardPages />}>
      <Route path="/display/hsc" element={<DisplayBoardPage campus="HSC" />} />
      <Route path="/display/hsn" element={<DisplayBoardPage campus="HSN" />} />
    </Route>
    {/* Legacy links keep working */}
    <Route path="/display/events" element={<Navigate to="/display" replace />} />
    <Route path="/display/requests" element={<Navigate to="/display" replace />} />
    <Route element={<RequireAuth />}>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route element={<RequireAdmin />}>
          <Route path="/users" element={<UsersPage />} />
        </Route>
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/requests/:id" element={<RequestDetailPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/my-department" element={<MyDepartmentPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route element={<RequireEventsTeam />}>
          <Route path="/events/new" element={<EventFormPage />} />
          <Route path="/events/:id/edit" element={<EventFormPage />} />
          <Route path="/requests/new" element={<RequestFormPage />} />
          <Route path="/requests/:id/edit" element={<RequestFormPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/archive" element={<ArchivePage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Route>
  </>
);

// The files of the page in the address are asked for together, at once
for (const { route } of matchRoutes(routes, window.location) ?? []) {
  const page = (route.element as ReactElement | undefined)?.type as { preload?: () => Promise<unknown> } | undefined;
  page?.preload?.().catch(() => undefined);
}

function Pages() {
  return <Suspense fallback={<BootScreen />}>{useRoutes(routes)}</Suspense>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <CampusProvider>
            <ToastProvider>
              <BrowserRouter>
                <Pages />
              </BrowserRouter>
            </ToastProvider>
            </CampusProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
