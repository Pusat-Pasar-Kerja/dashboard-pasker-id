import { Component, type ReactNode } from 'react'

/** Keeps a failure inside its own part of the page. It tries again when `retryOn` changes. */
export class ErrorBoundary extends Component<
  { fallback: ReactNode; retryOn?: unknown; children: ReactNode },
  { failed: boolean; tried: unknown }
> {
  override state = { failed: false, tried: this.props.retryOn }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(
    props: { retryOn?: unknown },
    state: { failed: boolean; tried: unknown },
  ) {
    return props.retryOn === state.tried ? null : { failed: false, tried: props.retryOn }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
