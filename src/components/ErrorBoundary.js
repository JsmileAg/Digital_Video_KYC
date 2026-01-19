import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Log error to console but don't show to user for script errors
    const errorStr = error?.message?.toLowerCase() || '';
    const errorInfoStr = JSON.stringify(errorInfo).toLowerCase();
    
    if (errorStr.includes('script error') || 
        errorStr.includes('cdn') || 
        errorStr.includes('mediapipe') ||
        errorStr.includes('jsdelivr') ||
        errorInfoStr.includes('cdn') ||
        errorInfoStr.includes('mediapipe')) {
      // Suppress script errors from CDN (MediaPipe, etc.)
      console.warn('Suppressed script error from external CDN:', error);
      this.setState({ hasError: false, error: null });
      return;
    }
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError && this.state.error && !this.state.error.message?.includes('Script error')) {
      return (
        <div style={{ padding: '20px', textAlign: 'center' }}>
          <h2>Something went wrong</h2>
          <p>{this.state.error.toString()}</p>
          <button onClick={() => this.setState({ hasError: false, error: null })}>
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
