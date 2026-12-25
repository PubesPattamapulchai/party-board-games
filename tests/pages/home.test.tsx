import { describe, expect, it, vi } from 'vitest';
import { Home } from '../../src/pages/Home';
import { ErrorBoundary } from '../../src/shared/components/ErrorBoundary';
import { render } from '../support/html';

it('lets a player enter a room code on the first page', () => {
  const view = render(<Home navigate={vi.fn()} />);
  expect(view.html).toMatch(/<label[^>]*>รหัสห้อง<input/u);
  expect(view.buttons).toContain('เข้าห้อง');
});

describe('ErrorBoundary', () => {
  it('shows its children while nothing is wrong', () => {
    expect(render(<ErrorBoundary><p>เกม</p></ErrorBoundary>).text).toBe('เกม');
  });

  it('offers a way out after an error instead of a blank page', () => {
    const boundary = new ErrorBoundary({ children: 'เกม' });
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    const view = render(<>{boundary.render()}</>);
    expect(view.text).toContain('เกิดข้อผิดพลาด');
    expect(view.text).not.toContain('เกม');
    expect(view.buttons).toEqual(['ลองใหม่', 'กลับหน้าแรก']);
  });
});
