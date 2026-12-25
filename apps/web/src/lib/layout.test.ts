import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, fitPanels, type LayoutSizes } from './layout';

const both = { problem: true, side: true };
const widest: LayoutSizes = { ...DEFAULT_LAYOUT, problemWidth: 560, sideWidth: 480 };

describe('fitPanels', () => {
  it('keeps the chosen widths when there is room', () => {
    expect(fitPanels(widest, 1920, both)).toEqual({ problemWidth: 560, sideWidth: 480 });
    expect(fitPanels(DEFAULT_LAYOUT, 1280, both)).toEqual({ problemWidth: 380, sideWidth: 320 });
  });

  it('leaves room for the editor in every window with side-by-side panels', () => {
    for (let width = 1024; width <= 1500; width += 17) {
      const { problemWidth, sideWidth } = fitPanels(widest, width, both);
      expect(width - problemWidth - sideWidth).toBeGreaterThanOrEqual(332);
      expect(problemWidth).toBeGreaterThanOrEqual(260);
      expect(sideWidth).toBeGreaterThanOrEqual(260);
    }
  });

  it('ignores a panel that is closed', () => {
    const { problemWidth } = fitPanels(widest, 1024, { problem: true, side: false });
    expect(problemWidth).toBe(560);
  });
});
