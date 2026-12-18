'use client';

import { Component, type ReactNode } from 'react';
import { Button } from './ui';

interface Props {
  name: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Isolates unexpected runtime errors (e.g. malformed shared Yjs data) to a single panel. */
export class PanelErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm text-ink-soft"
        >
          <p>The {this.props.name} panel ran into an error.</p>
          <Button
            variant="secondary"
            className="h-8 text-xs"
            onClick={() => this.setState({ hasError: false })}
          >
            Reload panel
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
