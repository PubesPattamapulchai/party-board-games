import { useCallback, useEffect, useState } from 'react';
import { Button } from './shared/components';
import { CreateRoomPage, Home, Room } from './pages';
import { parseRoomPath } from './shared/utils/routes';

export type Navigate = (destination: string, options?: { replace?: boolean }) => void;

interface BrowserLocation {
  pathname: string;
  search: string;
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/u, '');
const fallbackRouteParameter = '__route';

function readBrowserLocation(): BrowserLocation {
  const searchParameters = new URLSearchParams(window.location.search);
  const fallbackRoute = searchParameters.get(fallbackRouteParameter);

  if (fallbackRoute?.startsWith('/')) {
    searchParameters.delete(fallbackRouteParameter);
    const search = searchParameters.toString();
    return { pathname: fallbackRoute, search: search ? `?${search}` : '' };
  }

  const pathname = window.location.pathname.startsWith(basePath)
    ? window.location.pathname.slice(basePath.length) || '/'
    : window.location.pathname;
  return { pathname, search: window.location.search };
}

export function App() {
  const [location, setLocation] = useState(readBrowserLocation);

  useEffect(() => {
    const searchParameters = new URLSearchParams(window.location.search);
    const fallbackRoute = searchParameters.get(fallbackRouteParameter);
    if (!fallbackRoute?.startsWith('/')) return;

    searchParameters.delete(fallbackRouteParameter);
    const search = searchParameters.toString();
    window.history.replaceState(
      null,
      '',
      `${basePath}${fallbackRoute}${search ? `?${search}` : ''}${window.location.hash}`,
    );
  }, []);

  useEffect(() => {
    const handleLocationChange = (): void => { setLocation(readBrowserLocation()); };
    window.addEventListener('popstate', handleLocationChange);
    return () => { window.removeEventListener('popstate', handleLocationChange); };
  }, []);

  const navigate = useCallback<Navigate>((destination, options) => {
    const target = `${basePath}${destination}`;
    if (options?.replace) window.history.replaceState(null, '', target);
    else window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (location.pathname === '/') {
    return <Home navigate={navigate} />;
  }

  if (location.pathname === '/create') {
    return <CreateRoomPage navigate={navigate} search={location.search} />;
  }

  const roomCode = parseRoomPath(location.pathname);
  if (roomCode) {
    return <Room navigate={navigate} roomCode={roomCode} />;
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
