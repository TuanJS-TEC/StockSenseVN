import { Component } from 'react';

// Without this, one render error, or a lazy chunk removed by a new deploy, leaves a blank page.
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="startup-state">
      <div role="alert" style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 16, textAlign: 'center' }}>
        <span>Không hiển thị được trang này. Có thể ứng dụng vừa được cập nhật.</span>
        <button className="btn pri" type="button" onClick={() => window.location.reload()}>Tải lại trang</button>
      </div>
    </main>;
  }
}
