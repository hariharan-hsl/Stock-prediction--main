import { Component } from 'react';
import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import './ErrorBoundary.css';

/**
 * Graceful error boundary: isolates unexpected rendering errors to a single panel
 * instead of unmounting the entire dashboard. "Try again" resets local state.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      const { label = 'This panel', minHeight = 220 } = this.props;
      return (
        <div className="error-boundary glass-card" style={{ minHeight }} role="alert">
          <FiAlertTriangle size={26} className="error-boundary-icon" />
          <h4>{label} couldn't be displayed</h4>
          <p>The rest of StockPulse is unaffected. You can retry this section.</p>
          <button type="button" className="btn btn-sm" onClick={this.handleReset}>
            <FiRefreshCw size={13} />
            <span>Try again</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
