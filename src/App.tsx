import { useCallback, useEffect, useState } from 'react';
import { Button } from './shared/components';
import { CreateRoomPage, Home, Room } from './pages';

export type Navigate = (destination: string, options?: { replace?: boolean }) => void;

interface BrowserLocation {
  pathname: string;
  search: string;
}

function readBrowserLocation(): BrowserLocation {
  return { pathname: window.location.pathname, search: window.location.search };
}

export function App() {
  const [location, setLocation] = useState(readBrowserLocation);

  useEffect(() => {
    const handleLocationChange = (): void => { setLocation(readBrowserLocation()); };
    window.addEventListener('popstate', handleLocationChange);
    return () => { window.removeEventListener('popstate', handleLocationChange); };
  }, []);

  const navigate = useCallback<Navigate>((destination, options) => {
    if (options?.replace) window.history.replaceState(null, '', destination);
    else window.history.pushState(null, '', destination);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (location.pathname === '/') {
    return <Home navigate={navigate} />;
  }

  if (location.pathname === '/create') {
    return <CreateRoomPage navigate={navigate} search={location.search} />;
  }

  const roomMatch = /^\/room\/([^/]+)\/?$/u.exec(location.pathname);
  if (roomMatch?.[1]) {
    return <Room navigate={navigate} roomCode={decodeURIComponent(roomMatch[1])} />;
  }

  return (
    <main className="shell shell--centered">
      <section className="surface empty-state">
        <span className="eyebrow">404</span>
        <h1>ไม่พบหน้าที่ต้องการ</h1>
        <p>ตรวจสอบลิงก์อีกครั้ง หรือกลับไปเลือกเกมจากหน้าแรก</p>
        <Button onClick={() => { navigate('/'); }}>กลับหน้าแรก</Button>
      </section>
    </main>
  );
}
