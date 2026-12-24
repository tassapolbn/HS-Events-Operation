import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookUser, Check, Copy, Mail, Pencil, Phone, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { useCopy } from '../hooks/useCopy';
import { useSavedContactMutations, useSavedContacts, type SavedContactInput } from '../hooks/useSavedContacts';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { IconButton } from '../components/ui/IconButton';
import { Input } from '../components/ui/Input';
import { LoadProblem } from '../components/ui/LoadProblem';
import { Modal } from '../components/ui/Modal';
import { SearchField } from '../components/ui/SearchField';
import { PageSkeleton } from '../components/ui/Skeleton';
import { findDuplicate, matchesContact, type SavedContact } from '../lib/savedContacts';

const EMPTY: SavedContactInput = { name: '', role: '', phone: '', email: '' };

/**
 * The saved contacts: people and suppliers the Events team asks often. Anyone
 * signed in can look a number up here; the Events team keeps the list, and
 * ticks people from it into an event instead of typing them again.
 */
export function ContactsPage() {
  const { t } = useLanguage();
  const { profile, isEventsTeam } = useAuth();
  const { toast } = useToast();
  const { data, isLoading, refetch } = useSavedContacts();
  const { create, update, remove } = useSavedContactMutations();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  // The top bar search opens this page on a contact
  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setQuery(q);
  }, [searchParams]);
  const [editing, setEditing] = useState<SavedContact | 'new' | null>(null);
  const [draft, setDraft] = useState<SavedContactInput>(EMPTY);
  const [toDelete, setToDelete] = useState<SavedContact | null>(null);
  // A number to call is a link on a phone; at a desk people need it on the clipboard
  const { copied, copy } = useCopy();
  const copyDetail = async (text: string, message: string) => {
    const done = await copy(text);
    toast(done ? message : t('common.errorGeneric'), done ? 'success' : 'error');
  };

  const list = data ?? [];
  const shown = list.filter((item) => matchesContact(item, query));
  const editingId = editing && editing !== 'new' ? editing.id : undefined;
  const duplicate = draft.name.trim() ? findDuplicate(list, draft, editingId) : undefined;

  const openEditor = (item: SavedContact | 'new') => {
    setEditing(item);
    setDraft(item === 'new' ? EMPTY : { name: item.name, role: item.role, phone: item.phone, email: item.email });
  };

  const save = async () => {
    if (!draft.name.trim() || !profile) return;
    try {
      if (editing === 'new') await create.mutateAsync({ input: draft, userId: profile.id });
      else if (editing) await update.mutateAsync({ id: editing.id, input: draft });
      toast(t('common.savedSuccess'));
      setEditing(null);
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  if (isLoading) return <PageSkeleton />;

  return (
    <div className="animate-page-in space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-800 dark:text-white lg:text-3xl">{t('contacts.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('contacts.subtitle')}</p>
        </div>
        {isEventsTeam && data && (
          <Button variant="gold" onClick={() => openEditor('new')}>
            <Plus className="h-4 w-4" /> {t('contacts.add')}
          </Button>
        )}
      </div>

      {!data ? (
        <LoadProblem onRetry={refetch} />
      ) : (
        <>
          <SearchField label={t('contacts.searchPlaceholder')} value={query} onChange={setQuery} className="sm:max-w-md" />

          {list.length === 0 ? (
            <EmptyState icon={BookUser} message={t('contacts.empty')} />
          ) : shown.length === 0 ? (
            <EmptyState icon={BookUser} message={t('common.noResults')} />
          ) : (
            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((item, i) => (
                <Card key={item.id} style={{ animationDelay: `${Math.min(i, 7) * 40}ms` }} className="animate-page-in overflow-hidden">
                  <div className="flex items-center gap-3 p-4 pr-3" data-saved-contact={item.id}>
                    <Avatar name={item.name} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold leading-snug text-slate-900 dark:text-white">{item.name}</p>
                      {item.role && <p className="mt-0.5 text-[0.8125rem] leading-snug text-slate-500 dark:text-slate-400">{item.role}</p>}
                    </div>
                    {isEventsTeam && (
                      <div className="flex shrink-0 self-start">
                        <IconButton icon={Pencil} label={`${t('common.edit')} ${item.name}`} onClick={() => openEditor(item)} />
                        <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${item.name}`} onClick={() => setToDelete(item)} />
                      </div>
                    )}
                  </div>
                  {item.phone && (
                    <ContactLine
                      icon={Phone}
                      href={`tel:${item.phone.replace(/\s+/g, '')}`}
                      text={item.phone}
                      copyLabel={`${t('contacts.copyPhone')}: ${item.phone}`}
                      copied={copied === item.phone}
                      onCopy={() => void copyDetail(item.phone, t('contacts.phoneCopied'))}
                    />
                  )}
                  {item.email && (
                    <ContactLine
                      icon={Mail}
                      href={`mailto:${item.email}`}
                      text={item.email}
                      copyLabel={`${t('contacts.copyEmail')}: ${item.email}`}
                      copied={copied === item.email}
                      onCopy={() => void copyDetail(item.email, t('contacts.emailCopied'))}
                    />
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('contacts.add') : t('contacts.edit')}
        size="sm"
        onConfirm={save}
        confirmDisabled={!draft.name.trim()}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</Button>
            <Button variant="gold" onClick={save} disabled={!draft.name.trim()} loading={create.isPending || update.isPending}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={t('events.contactName')}
            required
            autoFocus
            maxLength={120}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            hint={duplicate ? t('contacts.duplicateHint') : undefined}
          />
          <Input
            label={t('contacts.role')}
            placeholder={t('contacts.rolePlaceholder')}
            maxLength={120}
            value={draft.role}
            onChange={(event) => setDraft({ ...draft, role: event.target.value })}
          />
          <Input
            label={t('events.contactPhone')}
            type="tel"
            inputMode="tel"
            maxLength={60}
            value={draft.phone}
            onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
          />
          <Input
            label={t('events.contactEmail')}
            type="email"
            maxLength={200}
            value={draft.email}
            onChange={(event) => setDraft({ ...draft, email: event.target.value })}
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('contacts.editHint')}</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await remove.mutateAsync(toDelete.id);
          } catch {
            toast(t('common.errorGeneric'), 'error');
          }
          setToDelete(null);
        }}
        title={t('contacts.deleteConfirm')}
        message={t('contacts.deleteHint')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
      />
    </div>
  );
}

/** A number or an address: press it to call or write, or copy it */
function ContactLine({ icon: Icon, href, text, copyLabel, copied, onCopy }: {
  icon: LucideIcon; href: string; text: string; copyLabel: string; copied: boolean; onCopy: () => void;
}) {
  return (
    <div className="flex items-center border-t border-slate-100 pr-3 dark:border-slate-800">
      <a
        href={href}
        className="group/line flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 text-sm font-semibold text-navy-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:text-gold-300 dark:hover:bg-slate-800/50 dark:focus-visible:ring-gold-400"
      >
        <span className="flex w-11 shrink-0 justify-center"><Icon aria-hidden="true" className="h-4 w-4 text-slate-400 transition-colors group-hover/line:text-current" /></span>
        <span className="min-w-0 break-words tabular-nums [overflow-wrap:anywhere]">{text}</span>
      </a>
      <IconButton
        key={copied ? 'copied' : 'copy'}
        icon={copied ? Check : Copy}
        label={copyLabel}
        tone={copied ? 'good' : 'plain'}
        onClick={onCopy}
        className={copied ? 'animate-tick-pop' : undefined}
      />
    </div>
  );
}
