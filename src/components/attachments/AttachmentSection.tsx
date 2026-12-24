import { useRef, useState } from 'react';
import { TaskPhotos } from '../display/TaskPhotos';
import { FileText, FileSpreadsheet, Image as ImageIcon, File as FileIcon, Presentation, Trash2, Download, Eye, UploadCloud, ExternalLink } from 'lucide-react';
import { useAttachments, useAttachmentMutations, getSignedUrl, downloadAttachment } from '../../hooks/useAttachments';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Spinner } from '../ui/Spinner';
import { MAX_FILE_SIZE, cn, formatFileSize, getFileKind } from '../../lib/utils';
import { attachmentAccept, canAttach, fileType, isAppleMobile, needsConversion } from '../../lib/fileTypes';
import { reportProblem } from '../../lib/problemReporting';
import { fileFacts } from '../../lib/problemLog';
import type { Attachment, EntityType } from '../../types';

/** A picture to convert may start out bigger than the 20 MB a stored file is allowed */
const MAX_PICTURE_BEFORE_CONVERSION = 60 * 1024 * 1024;

const ACCEPT = attachmentAccept(
  typeof navigator !== 'undefined' && isAppleMobile(navigator.userAgent, navigator.maxTouchPoints)
);

function kindIcon(mime: string) {
  const kind = getFileKind(mime);
  if (kind === 'image') return <ImageIcon className="h-5 w-5 text-purple-500" />;
  if (kind === 'pdf') return <FileText className="h-5 w-5 text-red-500" />;
  if (mime.includes('spreadsheet')) return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
  if (mime.includes('presentation') || mime === 'application/vnd.ms-powerpoint') return <Presentation className="h-5 w-5 text-orange-500" />;
  if (kind === 'office') return <FileText className="h-5 w-5 text-sky-600" />;
  return <FileIcon className="h-5 w-5 text-slate-400" />;
}

interface AttachmentSectionProps {
  entityType: EntityType;
  entityId: string | undefined;
  /** Whether the current user may upload and delete files */
  canManage: boolean;
  compact?: boolean;
}

export function AttachmentSection({ entityType, entityId, canManage, compact }: AttachmentSectionProps) {
  const { t } = useLanguage();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { data: attachments, isLoading } = useAttachments(entityType, entityId);
  const { upload, remove } = useAttachmentMutations(entityType, entityId);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<{ attachment: Attachment; url: string } | null>(null);
  const [toDelete, setToDelete] = useState<Attachment | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !profile || !entityId) return;
    for (const file of Array.from(files)) {
      const type = fileType(file);
      if (!canAttach(type)) {
        toast(`${file.name}: ${t('attachments.unsupported')}`, 'error');
        reportProblem('upload', `File type not accepted: ${type || 'unknown'}`, fileFacts(file));
        continue;
      }
      if (file.size > (needsConversion(type) ? MAX_PICTURE_BEFORE_CONVERSION : MAX_FILE_SIZE)) {
        toast(`${file.name}: ${t('attachments.tooLarge')}`, 'error');
        reportProblem('upload', 'File larger than 20 MB', fileFacts(file));
        continue;
      }
      try {
        await upload.mutateAsync({ file, userId: profile.id });
      } catch (error) {
        const unreadable = error instanceof Error && error.name === 'UnreadablePictureError';
        toast(`${file.name}: ${t(unreadable ? 'attachments.cannotConvert' : 'attachments.uploadFailed')}`, 'error');
      }
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const openPreview = async (attachment: Attachment) => {
    try {
      const url = await getSignedUrl(attachment.storage_path);
      setPreview({ attachment, url });
    } catch {
      toast(t('common.errorGeneric'), 'error');
    }
  };

  const previewKind = preview ? getFileKind(preview.attachment.mime_type) : null;
  const officeViewerUrl = preview
    ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(preview.url)}`
    : '';

  return (
    <div ref={rootRef} tabIndex={-1} className="space-y-3 focus:outline-none">
      {canManage && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 transition-colors',
            compact ? 'py-4' : 'py-7',
            dragOver
              ? 'border-gold-400 bg-gold-50 dark:bg-gold-950/30'
              : 'border-slate-300 hover:border-navy-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-gold-400 dark:hover:bg-slate-800/50'
          )}
        >
          <UploadCloud className="h-6 w-6 text-slate-400" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {upload.isPending ? t('attachments.uploading') : t('attachments.drop')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('attachments.hint')}</p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      )}

      {/* Pictures are shown, not just listed: a photo is attached precisely
          because the words do not say which thing is meant. */}
      {attachments && attachments.length > 0 && (
        <TaskPhotos
          files={attachments}
          size={compact ? 'sm' : 'md'}
          className="mt-0"
          onOpen={(file) => {
            const found = attachments.find((item) => item.id === file.id);
            if (found) void openPreview(found);
          }}
        />
      )}

      {isLoading && entityId ? (
        <Spinner className="py-4" />
      ) : attachments && attachments.length > 0 ? (
        <ul className="space-y-2">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900"
            >
              {kindIcon(attachment.mime_type)}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{attachment.file_name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{formatFileSize(attachment.size_bytes)}</p>
              </div>
              <button
                type="button"
                onClick={() => openPreview(attachment)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-navy-700 dark:hover:bg-slate-800 dark:hover:text-gold-300"
                title={t('common.preview')}
              >
                <Eye className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => downloadAttachment(attachment)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-navy-700 dark:hover:bg-slate-800 dark:hover:text-gold-300"
                title={t('common.download')}
              >
                <Download className="h-4 w-4" />
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setToDelete(attachment)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                  title={t('common.delete')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !canManage && <p className="text-sm italic text-slate-500 dark:text-slate-400">{t('attachments.noFiles')}</p>
      )}

      {/* In-app preview */}
      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview?.attachment.file_name ?? ''}
        size="xl"
        footer={
          preview && (
            <>
              <a href={preview.url} target="_blank" rel="noopener noreferrer">
                <Button type="button" variant="outline" size="sm">
                  <ExternalLink className="h-4 w-4" /> {t('attachments.openTab')}
                </Button>
              </a>
              <Button type="button" size="sm" onClick={() => preview && downloadAttachment(preview.attachment)}>
                <Download className="h-4 w-4" /> {t('common.download')}
              </Button>
            </>
          )
        }
      >
        {preview && (
          <div className="flex min-h-[55vh] items-center justify-center">
            {previewKind === 'image' && (
              <img src={preview.url} alt={preview.attachment.file_name} className="max-h-[70vh] w-auto rounded-xl object-contain" />
            )}
            {previewKind === 'pdf' && (
              <iframe title={preview.attachment.file_name} src={preview.url} className="h-[70vh] w-full rounded-xl border border-slate-200 dark:border-slate-700" />
            )}
            {previewKind === 'office' && (
              <div className="w-full">
                <p className="mb-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('attachments.previewNotAvailable')}</p>
                <iframe title={preview.attachment.file_name} src={officeViewerUrl} className="h-[65vh] w-full rounded-xl border border-slate-200 dark:border-slate-700" />
              </div>
            )}
            {previewKind === 'other' && <p className="text-sm text-slate-500 dark:text-slate-400">{t('attachments.previewNotAvailable')}</p>}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) {
            try {
              await remove.mutateAsync(toDelete);
              setToDelete(null);
              // The deleted row's bin button is gone, so focus lands on the section when no surviving dialog took it.
              requestAnimationFrame(() => {
                const active = document.activeElement;
                if (!active || active === document.body) rootRef.current?.focus();
              });
            } catch {
              toast(t('common.errorGeneric'), 'error');
            }
          }
        }}
        title={t('attachments.deleteConfirm')}
        loading={remove.isPending}
      />
    </div>
  );
}
