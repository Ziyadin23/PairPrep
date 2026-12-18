/**
 * Loads Monaco from the npm package (self-hosted, no CDN) with only the editor
 * core and syntax highlighting for the room languages. Import this module only
 * in the browser.
 */
import 'monaco-editor/esm/vs/editor/edcore.main.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/go/go.contribution.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';

declare global {
  interface Window {
    MonacoEnvironment?: { getWorker: (workerId: string, label: string) => Worker };
  }
}

window.MonacoEnvironment = {
  getWorker: () =>
    new Worker(new URL('monaco-editor/esm/vs/editor/editor.worker.js', import.meta.url), {
      type: 'module',
    }),
};

monaco.editor.defineTheme('pairprep-ink', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#18212b',
    'editor.lineHighlightBackground': '#1f2a36',
    'editorLineNumber.foreground': '#6b7a8c',
    'editorLineNumber.activeForeground': '#b8c4d0',
    'editorGutter.background': '#18212b',
  },
});

monaco.editor.defineTheme('pairprep-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#ffffff',
    'editor.lineHighlightBackground': '#f4f6f7',
    'editorLineNumber.foreground': '#596573',
    'editorLineNumber.activeForeground': '#18212b',
    'editorGutter.background': '#ffffff',
  },
});

export { monaco };
