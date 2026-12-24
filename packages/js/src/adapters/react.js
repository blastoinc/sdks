export function createErrorBoundary(React, client) {
  return class BlastoErrorBoundary extends React.Component {
    state = { failed: false }

    static getDerivedStateFromError() { return { failed: true } }

    componentDidCatch(error, info) {
      client.captureException(error, { componentStack: info.componentStack })
    }

    render() { return this.state.failed ? this.props.fallback ?? null : this.props.children }
  }
}
