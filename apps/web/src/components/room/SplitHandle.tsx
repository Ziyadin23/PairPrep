'use client';

import { useRef } from 'react';
import { clamp } from '@/lib/layout';

/**
 * Accessible pointer- and keyboard-draggable split pane divider for the pane
 * before it (left or above), or after it with `reverse`. Double-click resets it.
 */
export function SplitHandle({
  orientation,
  label,
  value,
  min,
  max,
  reverse = false,
  pixelsPerUnit = () => 1,
  onResize,
  onReset,
  className = '',
}: {
  /** 'vertical' divides left/right panes; 'horizontal' divides top/bottom panes. */
  orientation: 'vertical' | 'horizontal';
  label: string;
  /** The pane's current size and its limits, in pixels unless `pixelsPerUnit` says otherwise. */
  value: number;
  min: number;
  max: number;
  reverse?: boolean;
  pixelsPerUnit?: () => number;
  onResize: (value: number) => void;
  onReset: () => void;
  className?: string;
}) {
  // Sizes follow from where the drag began, so the divider stays under the pointer
  // even after the pointer went past a limit and came back.
  const drag = useRef<{ position: number; value: number } | null>(null);
  const isVertical = orientation === 'vertical';

  const resizeBy = (from: number, pixels: number) => {
    const units = (reverse ? -pixels : pixels) / pixelsPerUnit();
    onResize(clamp(from + units, min, max));
  };

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { position: isVertical ? event.clientX : event.clientY, value };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const position = isVertical ? event.clientX : event.clientY;
    resizeBy(drag.current.value, position - drag.current.position);
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 64 : 24;
    if (event.key === 'Home') {
      event.preventDefault();
      onReset();
    } else if (event.key === (isVertical ? 'ArrowLeft' : 'ArrowUp')) {
      event.preventDefault();
      resizeBy(value, -step);
    } else if (event.key === (isVertical ? 'ArrowRight' : 'ArrowDown')) {
      event.preventDefault();
      resizeBy(value, step);
    }
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={`shrink-0 touch-none select-none transition-colors hover:bg-marker-blue/40 focus-visible:bg-marker-blue/60 ${
        isVertical
          ? 'w-1.5 cursor-col-resize bg-board-edge/70'
          : 'h-1.5 cursor-row-resize bg-panel-line'
      } ${className}`}
    />
  );
}
