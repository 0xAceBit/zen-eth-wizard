import { Component, ReactNode } from 'react';

type Props = { children: ReactNode; label?: string };
type State = { failed: boolean };

/** Keeps a failing panel from breaking the whole page. Shows a small note instead. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Panel failed: ${this.props.label ?? 'unknown'}`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card p-4 mt-4 text-xs text-textSecondary">
          {this.props.label ?? 'This panel'} is unavailable right now. The rest of the page still works.
        </div>
      );
    }
    return this.props.children;
  }
}
