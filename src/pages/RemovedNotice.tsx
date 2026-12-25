import { Button } from '../shared/components';

export interface RemovedNoticeProps {
  onRejoin: () => void;
  onHome: () => void;
}

export function RemovedNotice({ onRejoin, onHome }: RemovedNoticeProps) {
  return (
    <main className="shell shell--centered">
      <section className="surface empty-state">
        <h1>Host นำคุณออกจากห้องแล้ว</h1>
        <p>ถ้ายังอยากเล่นต่อ กดเข้าห้องใหม่ได้ก่อนเริ่มเกม</p>
        <Button onClick={onRejoin}>เข้าห้องอีกครั้ง</Button>
        <Button onClick={onHome} variant="ghost">กลับหน้าแรก</Button>
      </section>
    </main>
  );
}
