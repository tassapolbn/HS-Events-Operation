import { Suspense } from 'react';
import { lazyPage } from '../../lib/lazyPage';
import { cn } from '../../lib/utils';
import { Skeleton } from '../ui/Skeleton';
import type { RichTextEditorProps } from './RichTextEditor';

const Editor = lazyPage<RichTextEditorProps>(() => import('./RichTextEditor').then((file) => file.RichTextEditor));

/** The editor is the heaviest part of the app, and most people only read */
export const preloadEditor = { preload: Editor.preload };

/** The text editor, fetched when somebody writes. Until then a box of the same size stands in its place. */
export function RichTextEditor(props: RichTextEditorProps) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className={cn('rounded-xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900', props.className)}>
          <div className="flex h-[41px] items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-700 [@media(pointer:coarse)]:h-[49px]">
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="min-h-[110px]" />
        </div>
      }
    >
      <Editor {...props} />
    </Suspense>
  );
}
