import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer, type WebSocketClient } from 'vite';
import type * as FakeFirebase from '../../support/fakeFirebase';

type Fake = typeof FakeFirebase;

interface Call {
  id: number;
  uid: string | null;
  op: string;
  path: string;
  value?: unknown;
  expected?: string;
  listenerId?: number;
}

export interface PlaythroughServer {
  url: string;
  db: Fake['fakeDb'];
  close(): Promise<void>;
}

const root = fileURLToPath(new URL('../../..', import.meta.url));

function answerCalls(server: ViteDevServer, fake: Fake): void {
  const { asUser, fakeDb, firebaseDatabase, get, onDisconnect, onValue, ref, set, update } = fake;
  const stops = new WeakMap<WebSocketClient, Map<number, () => void>>();

  const run = async (call: Call, client: WebSocketClient): Promise<Record<string, unknown>> => {
    const target = ref(firebaseDatabase, call.path);
    const listenerId = call.listenerId ?? 0;
    const own = stops.get(client) ?? new Map<number, () => void>();
    stops.set(client, own);

    switch (call.op) {
      case 'get':
        return { value: (await asUser(call.uid, () => get(target))).val() };
      case 'set':
        await asUser(call.uid, () => set(target, call.value));
        return {};
      case 'update':
        await asUser(call.uid, () => update(target, call.value as Record<string, unknown>));
        return {};
      case 'commit': {
        await asUser(call.uid, () => get(target));
        const current = fakeDb.read(call.path);
        if (JSON.stringify(current) !== call.expected) return { conflict: true, value: current };
        await asUser(call.uid, () => set(target, call.value));
        return {};
      }
      case 'listen':
        await asUser(call.uid, () => {
          own.set(listenerId, onValue(
            target,
            (snapshot) => { client.send('db:change', { listenerId, value: snapshot.val() }); },
            (error) => { client.send('db:change', { listenerId, error: error.message }); },
          ));
          return Promise.resolve();
        });
        return {};
      case 'unlisten':
        own.get(listenerId)?.();
        own.delete(listenerId);
        return {};
      case 'onDisconnect':
        await asUser(call.uid, () => onDisconnect(target).set(call.value));
        return {};
      case 'cancelOnDisconnect':
        await asUser(call.uid, () => onDisconnect(target).cancel());
        return {};
      default:
        throw new Error(`unknown call: ${call.op}`);
    }
  };

  server.ws.on('db:call', (call: Call, client: WebSocketClient) => {
    run(call, client).then(
      (reply) => { client.send('db:reply', { id: call.id, ...reply }); },
      (error: unknown) => {
        client.send('db:reply', { id: call.id, error: error instanceof Error ? error.message : String(error) });
      },
    );
  });
}

/** Serves the real app, with src/lib/firebase replaced by the shared in-memory database. */
export async function startPlaythroughServer(): Promise<PlaythroughServer> {
  const server = await createServer({
    root,
    configFile: false,
    appType: 'spa',
    base: '/party-board-games/',
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
    resolve: {
      alias: [{
        find: /^(\.{1,2}\/)+lib\/firebase$/u,
        replacement: fileURLToPath(new URL('./browserFirebase.ts', import.meta.url)),
      }],
    },
  });
  const fake = (await server.ssrLoadModule('/tests/support/fakeFirebase.ts')) as Fake;
  answerCalls(server, fake);
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('The dev server did not report its address');
  return { url, db: fake.fakeDb, close: () => server.close() };
}
