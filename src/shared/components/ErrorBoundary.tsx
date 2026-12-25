import { Component, type ReactNode } from 'react';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

/** Shows a way out instead of a blank page when a screen cannot be drawn. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="shell shell--centered">
        <section className="surface empty-state" role="alert">
          <h1>เกิดข้อผิดพลาด</h1>
          <p>หน้านี้แสดงผลไม่ได้ ลองใหม่แล้วกลับเข้าห้องเดิมได้</p>
          <Button onClick={() => { window.location.reload(); }}>ลองใหม่</Button>
          <Button onClick={() => { window.location.assign(import.meta.env.BASE_URL); }} variant="ghost">
            กลับหน้าแรก
          </Button>
        </section>
      </main>
    );
  }
}
