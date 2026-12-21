import { Component, type ReactNode } from 'react'

/** A map that cannot be drawn (no WebGL on the device) must not take the page with it: the numbers
 *  are the reason the page exists, and they are all outside the canvas. */
export class MapBoundary extends Component<{ children: ReactNode; note: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) return <>{this.props.note}</>
    return this.props.children
  }
}
