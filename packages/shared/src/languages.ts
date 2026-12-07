/**
 * Languages a room can use. `piston` is the runtime name Piston expects.
 * TypeScript is converted to JavaScript (types stripped) before it is sent to
 * Piston's Node runtime, so it gets modern Node semantics.
 */
export const LANGUAGES = [
  {
    id: 'javascript',
    label: 'JavaScript',
    monaco: 'javascript',
    piston: 'javascript',
    file: 'main.js',
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    monaco: 'typescript',
    piston: 'javascript',
    file: 'main.js',
  },
  { id: 'python', label: 'Python', monaco: 'python', piston: 'python', file: 'main.py' },
  { id: 'java', label: 'Java', monaco: 'java', piston: 'java', file: 'Main.java' },
  { id: 'cpp', label: 'C++', monaco: 'cpp', piston: 'c++', file: 'main.cpp' },
  { id: 'go', label: 'Go', monaco: 'go', piston: 'go', file: 'main.go' },
] as const;

export type LanguageId = (typeof LANGUAGES)[number]['id'];
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_IDS = LANGUAGES.map((l) => l.id) as [LanguageId, ...LanguageId[]];

export const DEFAULT_LANGUAGE: LanguageId = 'javascript';

export function getLanguage(id: string): Language | undefined {
  return LANGUAGES.find((l) => l.id === id);
}
