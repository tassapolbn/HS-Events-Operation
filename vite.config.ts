import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Netlify names each build after its commit (COMMIT_REF); local builds get a timestamp
const buildEnv = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const BUILD_ID = buildEnv.COMMIT_REF || `local-${Date.now().toString(36)}`;

/** Writes version.json, which open display boards check to notice a new release */
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
    }
  };
}

/**
 * Which file a module goes into: the libraries, the text editor, and one file
 * with what every page shares. Everything else travels with the page that uses
 * it (see src/App.tsx), instead of in dozens of tiny files.
 */
function fileFor(id: string): string | undefined {
  const path = id.replace(/\\/g, '/');
  if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run\/router)\//.test(path)) return 'vendor';
  if (/\/node_modules\/@supabase\//.test(path)) return 'supabase';
  if (/\/node_modules\/(@tiptap\/|prosemirror-)/.test(path)) return 'editor';
  if (/\/node_modules\/(@tanstack|lucide-react|date-fns|clsx)\//.test(path)) return 'shared';
  if (/\/src\/(lib|hooks|i18n|contexts|components\/ui)\//.test(path)) return 'shared';
  return undefined;
}

export default defineConfig({
  plugins: [react(), versionFile()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID)
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: fileFor,
        experimentalMinChunkSize: 12_000
      }
    }
  }
});
