'use client';

import { useRef } from 'react';

/**
 * Accessible pointer- and keyboard-draggable split pane divider.
 * Double-click resets the pane to its default size.
 */
export function SplitHandle({
  orientation,
  label,
  onDelta,
  onReset,
  className = '',
}: {
  /** 'vertical' divides left/right panes; 'horizontal' divides top/bottom panes. */
  orientation: 'vertical' | 'horizontal';
  label: string;
  /** Signed pixel delta along the drag axis. */
  onDelta: (delta: number) => void;
  onReset: () => void;
  className?: string;
}) {
  const lastPos = useRef<number | null>(null);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPos.current = orientation === 'vertical' ? event.clientX : event.clientY;
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (lastPos.current === null) return;
    const pos = orientation === 'vertical' ? event.clientX : event.clientY;
    const delta = pos - lastPos.current;
    if (delta !== 0) {
      lastPos.current = pos;
      onDelta(delta);
    }
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (lastPos.current === null) return;
    lastPos.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 64 : 24;
    if (orientation === 'vertical') {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onDelta(-step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onDelta(step);
      }
    } else {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        onDelta(-step);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        onDelta(step);
      }
    }
    if (event.key === 'Home') {
      event.preventDefault();
      onReset();
    }
  }

  const isVertical = orientation === 'vertical';

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={orientation}
      aria-label={label}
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
