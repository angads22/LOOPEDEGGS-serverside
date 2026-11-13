import { Component, type ReactNode } from "react"

/**
 * For parts a page can do without (the hero's 3D scene, the dot grids). If one fails,
 * because its chunk didn't download or the GPU refused a WebGL context, the fallback
 * (or nothing) is shown in its place, instead of the error taking down the whole page.
 */
export class ErrorBoundary extends Component<{ fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children
  }
}
