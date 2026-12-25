const LAYOUT_KEY = 'pairprep:layout';

/** Sizes of the resizable panes, remembered in this browser. Widths are in pixels. */
export interface LayoutSizes {
  problemWidth: number;
  sideWidth: number;
  /** The editor's share of the height it splits with the output pane. */
  editorRatio: number;
}

export const DEFAULT_LAYOUT: LayoutSizes = { problemWidth: 380, sideWidth: 320, editorRatio: 0.64 };
export const PANEL_LIMITS = {
  problemWidth: { min: 260, max: 560 },
  sideWidth: { min: 260, max: 480 },
  editorRatio: { min: 0.25, max: 0.8 },
} as const;
/** The editor column keeps at least this width, dividers included. */
const MIN_EDITOR_WIDTH = 332;

export function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

export function loadLayout(): LayoutSizes {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT;
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const saved = JSON.parse(raw) as Partial<LayoutSizes>;
    const read = (key: keyof LayoutSizes) =>
      clamp(saved[key] ?? DEFAULT_LAYOUT[key], PANEL_LIMITS[key].min, PANEL_LIMITS[key].max);
    return {
      problemWidth: read('problemWidth'),
      sideWidth: read('sideWidth'),
      editorRatio: read('editorRatio'),
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function saveLayout(layout: LayoutSizes): void {
  try {
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage errors.
  }
}

/**
 * The side panel widths to show in a window of this width. Widths saved in a
 * larger window are reduced, each by its share, so the editor always has room.
 */
export function fitPanels(
  layout: LayoutSizes,
  windowWidth: number,
  shown: { problem: boolean; side: boolean },
): Pick<LayoutSizes, 'problemWidth' | 'sideWidth'> {
  const { problemWidth, sideWidth } = layout;
  const used = (shown.problem ? problemWidth : 0) + (shown.side ? sideWidth : 0);
  const excess = used + MIN_EDITOR_WIDTH - windowWidth;
  if (excess <= 0) return { problemWidth, sideWidth };
  const spareProblem = shown.problem ? problemWidth - PANEL_LIMITS.problemWidth.min : 0;
  const spareSide = shown.side ? sideWidth - PANEL_LIMITS.sideWidth.min : 0;
  const share = Math.min(1, excess / Math.max(1, spareProblem + spareSide));
  return {
    problemWidth: Math.floor(problemWidth - spareProblem * share),
    sideWidth: Math.floor(sideWidth - spareSide * share),
  };
}
