# Insider Match Scoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Insider เล่นเป็นแมตช์ตามจำนวนวน ผลัดกันเป็น Master สะสมแต้ม และบอกตอนจบว่าใครแพ้

**Architecture:** กติกาทั้งหมดเป็นฟังก์ชันล้วนใน `match.ts` เครื่อง Host เป็นกรรมการ: อ่านสัญญาณกับโหวต แล้วเปลี่ยน `state` ด้วย transaction เดียวที่มีทั้งผลรอบและแต้มรวม จึงนับซ้ำไม่ได้ ผู้เล่นอื่นเขียนได้แค่สัญญาณ (Master) และโหวตของตัวเอง ซึ่ง rules คุมเวลาและสิทธิ์ งานสร้างของใหม่ข้างของเดิมก่อน แล้วสลับทีเดียวใน Task 6

**Tech Stack:** React 19, TypeScript 6 strict, Vite 8, Firebase Web SDK 12.18, Vitest 5.1.2

**Spec:** `docs/superpowers/specs/2026-12-22-insider-match-scoring-design.md`

## Global Constraints

- ผู้เล่น 4 คนขึ้นไป ไม่มีเพดาน · 1–5 วน ค่าเริ่มต้น 1 · ถาม 5 นาที · โหวต 60 วินาที
- ห้ามเก็บแต้มหรือสิทธิ์ใต้ `players/{uid}`
- RTDB ไม่เก็บ `null`, `{}`, `[]` และ `update()` throw ถ้ามี `undefined`: ห้ามส่ง `undefined` และทุก field ที่อาจว่างต้องเติมตอนอ่านกลับ
- `lib/firebase.ts` เป็นไฟล์เดียวใน `src/` ที่ import แพ็กเกจ `firebase/*`
- ห้ามแก้โฟลเดอร์ `insider/`, `spyfall/`, `werewolf/` ที่ราก และห้ามแตะ `.serena/`
- ข้อความที่ผู้เล่นเห็นเป็นภาษาไทย รวมถึง error ที่ service โยน
- ทุก task จบเมื่อ `npm test`, `npm run typecheck`, `npm run lint` ผ่านครบ
- ทำบน branch `insider-match-scoring` เท่านั้น ห้าม push และห้าม merge (push เข้า `main` จะ deploy เว็บทันที)
- commit message ลงท้ายด้วย `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
- subagent ห้ามใช้ model Fable
- **npm บนเครื่องนี้:** Node อยู่ที่ `%LOCALAPPDATA%\Programs\nodejs-portable\node-v26.13.1-win-x64` (ไม่อยู่ใน PATH) และ npm ที่มากับมันพัง ให้โหลด npm 12.2.3 จาก `https://registry.npmmirror.com/npm/12.2.3` ตรวจ sha512 ลงโฟลเดอร์ชั่วคราว แล้วเรียก `node <tmp>/bin/npm-cli.js … --registry=https://registry.npmmirror.com` การติดตั้งเต็มใช้ราว 2 นาที ห้ามปิดการตรวจ TLS

## Review Focus

1. Host รีเฟรชหลังหมดเวลาโหวต: กลับมาแล้วต้องสรุปรอบจากโหวตที่ส่งทัน ครั้งเดียว → Task 4
2. Host เปิดสองแท็บ: แต้มต้องบวกครั้งเดียว → Task 4
3. คนที่ถูกนำออกแล้วเน็ตหลุดทีหลัง ทิ้งข้อมูลที่ไม่มีชื่อไว้: ห้ามถูกนับเป็นผู้เล่น → Task 4
4. ผู้เล่นชื่อซ้ำกัน: แต้ม โหวต และป้ายแพ้ต้องแยกคนถูก → Task 5
5. Host วางคลังคำสั้นที่มีคำซ้ำและบรรทัดว่าง: นับเฉพาะคำไม่ซ้ำ และบอกว่าขาดกี่คำ → Task 2, 5

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `vitest.config.ts`, `tests/support/fakeFirebase.ts` | ตัวรันเทส และฐานข้อมูลจำลองที่บังคับใช้ `firebase.rules.json` จริง |
| `src/shared/utils/random.ts` | `secureRandom()` ที่เดียว |
| `src/shared/types/insider.ts` | type ทั้งหมดของ Insider แบบแมตช์ |
| `src/games/insider/match.ts` | กติกา: ลำดับ Master, แต้ม, กรรมการ, อันดับ (ไม่มี I/O) |
| `src/shared/services/roomCore.ts` | helper ที่ย้ายจาก `roomService.ts`: path, ตรวจรหัส, ผู้ใช้ |
| `src/shared/services/insiderService.ts` | อ่าน/เขียน Firebase ของ Insider ทั้งหมด |
| `src/games/insider/{SetupPanel,RoundPanels,ResultPanels}.tsx` | หน้าจอ รับ props อย่างเดียว |
| `src/games/insider/useInsiderJudge.ts`, `src/shared/hooks/{useServerClock,useWakeLock}.ts` | เรียกกรรมการบนเครื่อง Host, นาฬิกา server, กันจอดับ |
| ลบใน Task 6 | `src/games/insider/logic.ts`, `src/games/insider/types.ts` และส่วน Insider เดิมใน `roomService.ts`, `types/room.ts` |

---

### Task 1: ชุดเทสและฐานข้อมูลจำลอง

**Files:**
- Create: `vitest.config.ts`, `tests/support/fakeFirebase.ts`, `tests/support/fakeFirebase.test.ts`, `tests/shared/serverClock.test.ts`, `src/shared/utils/random.ts`
- Modify: `package.json`, `package-lock.json`, `tsconfig.json:20`, `eslint.config.js:16`, `src/shared/services/serverClockService.ts:12-15`, `src/shared/services/roomService.ts:285,416-420,1442`

**Interfaces:**
- Produces: `fakeDb: { reset(seed?: unknown): void; signInAs(uid: string | null): void; read(path: string): unknown; write(path: string, value: unknown): void; setServerOffset(ms: number): void }` จาก `tests/support/fakeFirebase.ts` โดย `read`/`write` ข้าม rules แต่ใช้กติกาการเก็บข้อมูลเดียวกัน ไฟล์เดียวกัน export ทุกชื่อที่ `src/lib/firebase.ts` export
- Produces: `asUser<T>(uid: string, task: () => Promise<T>): Promise<T>` จากไฟล์เดียวกัน
- Produces: `secureRandom(): number` จาก `src/shared/utils/random.ts`

- [ ] **Step 1: ติดตั้งและตั้งค่า** `npm install --save-dev --save-exact vitest@5.1.2` เพิ่ม script `"test": "vitest run"` เปลี่ยน `lint` เป็น `eslint src tests vite.config.ts vitest.config.ts` และเพิ่ม `tests`, `vitest.config.ts` ใน `include` ของ tsconfig กับ `files` ของ eslint

```ts
// vitest.config.ts — ทุก import ของ lib/firebase ใน src กลายเป็นตัวจำลอง
resolve: { alias: [{
  find: /^(\.{1,2}\/)+lib\/firebase$/u,
  replacement: fileURLToPath(new URL('./tests/support/fakeFirebase.ts', import.meta.url)),
}] },
test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'] },
```

- [ ] **Step 2: เขียนเทสที่ยังไม่ผ่าน**

```ts
// tests/support/fakeFirebase.test.ts — พฤติกรรมที่ยืนยันกับ SDK จริงแล้ว
it('drops null, {} and [] like RTDB', async () => {
  fakeDb.write('x', { a: {}, b: [], c: null, d: 0, e: false });
  expect(fakeDb.read('x')).toEqual({ d: 0, e: false });
});
it('rejects undefined in update()', async () => {
  await expect(update(ref(firebaseDatabase, 'x'), { a: undefined })).rejects.toThrow('contains undefined');
});
it('enforces firebase.rules.json', async () => {
  fakeDb.reset({ rooms: { ABCD: { hostUid: 'host', gameType: 'insider', state: { status: 'lobby' } } } });
  await expect(asUser('a', () => update(ref(firebaseDatabase, 'rooms/ABCD/state'), { status: 'x' }))).rejects.toThrow('PERMISSION_DENIED');
  await expect(asUser('host', () => update(ref(firebaseDatabase, 'rooms/ABCD/state'), { status: 'x' }))).resolves.toBeUndefined();
});
it('calls onValue again when the value changes', () => { /* onValue ที่ 'x' แล้ว fakeDb.write('x', 1): callback ได้ [null, 1] */ });
it('aborts a transaction when the updater returns undefined', async () => { /* committed === false และข้อมูลเดิมไม่เปลี่ยน */ });

// tests/shared/serverClock.test.ts
it('adds the server offset', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_000 });
  fakeDb.setServerOffset(250);
  await expect(getServerNow()).resolves.toBe(1_250);
});
it('never uses get() for .info paths', async () => { /* spy: get ไม่ถูกเรียก */ });
```

- [ ] **Step 3: รัน** `npm test` คาดว่า FAIL เพราะยังไม่มี `fakeFirebase.ts`

- [ ] **Step 4: เขียน `tests/support/fakeFirebase.ts`** เก็บข้อมูลเป็น tree เดียวใน memory ตัวประเมิน rules เป็นส่วนเดียวที่เทสไม่ได้กำหนดวิธี ให้ใช้แบบนี้ (ต้องมี `eslint-disable` เฉพาะบรรทัด `new Function`)

```ts
// Walk from the root; the first ".read"/".write" that is true grants access (rules cascade).
function allowed(kind: 'read' | 'write', path: string, after: Tree): boolean {
  let node: RuleNode | undefined = rulesFile.rules; const vars: Record<string, string> = {}; let at = '';
  const passes = (): boolean => {
    const rule = node?.[`.${kind}`];
    if (typeof rule !== 'string') return rule === true;
    // RTDB treats == as ===, and an expression that errors counts as false.
    const body = rule.replace(/([^=!<>])==(?!=)/gu, '$1===').replace(/!=(?!=)/gu, '!==');
    try {
      return new Function('auth', 'root', 'data', 'newData', 'now', ...Object.keys(vars), `return (${body});`)(
        uid ? { uid } : null, snap(store, ''), snap(store, at), snap(after, at), Date.now() + offset, ...Object.values(vars)) === true;
    } catch { return false; }
  };
  if (passes()) return true;
  for (const segment of path.split('/').filter(Boolean)) {
    const wildcard = Object.keys(node ?? {}).find((key) => key.startsWith('$'));
    if (node && segment in node) node = node[segment] as RuleNode;
    else if (node && wildcard) { vars[wildcard] = segment; node = node[wildcard] as RuleNode; }
    else return false;
    at += `/${segment}`;
    if (passes()) return true;
  }
  return false;
}
```

`snap` มี `val, exists, child, parent, hasChild, hasChildren, isString, isNumber, isBoolean` การเขียนหลาย path คำนวณ tree หลังเขียนให้ครบก่อน แล้วตรวจทุก path กับ tree นั้น ถ้า path ใดไม่ผ่านต้องไม่เขียนอะไรเลย

- [ ] **Step 5: แก้ของเดิม 4 จุด**
  - `getServerNow(): Promise<number>` ใช้ `onValue` กับ `.info/serverTimeOffset` ครั้งเดียวแล้วเลิกฟัง ตาม[เอกสาร Firebase](https://firebase.google.com/docs/database/web/offline-capabilities) แทน `get()`
  - ย้าย `secureRandom` จาก `roomService.ts` ไป `random.ts` (ของ Insider และ Spyfall ย้ายใน task ของตัวเอง)
  - `roomService.ts:285` เก็บ `ownPrivate.val()` ลงตัวแปรชนิด `unknown` ก่อนใช้ แบบเดียวกับ `readInsiderRoomForPlayer`
  - `roomService.ts:1442` ใส่วงเล็บปีกกาให้ `onRoom(null); return;`

- [ ] **Step 6: รัน** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` คาดว่า PASS ทั้งสี่ (lint เดิม fail 2 จุด ตอนนี้ต้องเป็น 0)
- [ ] **Step 7: Commit** `test: add Vitest with an in-memory database that enforces the rules file`

---

### Task 2: กติกาของแมตช์

**Files:**
- Create: `src/shared/types/insider.ts`, `src/games/insider/match.ts`, `tests/insider/match.test.ts`
- Modify: `src/games/insider/data/config.ts`

**Interfaces:**
- Produces (`src/shared/types/insider.ts`):

```ts
export interface InsiderMatch {
  matchId: RoomId; masterOrder: PlayerId[]; loops: number; totalRounds: number;
  scores: Record<PlayerId, number>; // มีครบทุกคนรวมคนที่ได้ 0 และเป็นรายชื่อผู้เล่นในแมตช์สำหรับ rules
}
interface RoundBase { match: InsiderMatch; roundId: RoomId; roundNumber: number; masterUid: PlayerId }
export interface InsiderLobbyState { status: 'lobby'; roundNumber: number }
export interface InsiderQuestioningState extends RoundBase { status: 'questioning'; startedAt: Timestamp; endsAt: Timestamp }
export interface InsiderRevealState extends RoundBase { status: 'reveal'; secretWord: string; revealedAt: Timestamp }
export interface InsiderVotingState extends RoundBase { status: 'voting'; secretWord: string; voteId: RoomId; startedAt: Timestamp; endsAt: Timestamp }
export type InsiderOutcome = 'word-not-found' | 'round-skipped' | 'insider-identified' | 'insider-escaped' | 'vote-tied';
export interface InsiderRoundResultState extends RoundBase {
  status: 'roundResult'; secretWord: string; insiderUid: PlayerId; outcome: InsiderOutcome;
  votes: Record<PlayerId, PlayerId>; gained: Record<PlayerId, number>; endedAt: Timestamp; // match.scores รวมแต้มรอบนี้แล้ว
}
export interface InsiderResultState { status: 'result'; match: InsiderMatch; roundNumber: number; endedAt: Timestamp }
export type InsiderState = InsiderLobbyState | InsiderQuestioningState | InsiderRevealState | InsiderVotingState | InsiderRoundResultState | InsiderResultState;
export type InsiderPrivateState = { roundId: RoomId; roundNumber: number } & ({ role: 'MASTER' | 'INSIDER'; secretWord: string } | { role: 'CITIZEN' });
export interface InsiderHostSecret { words: string[]; roundId: RoomId; insiderUid: PlayerId } // คำของรอบ n คือ words[n - 1]
export interface InsiderRoom { code: RoomCode; gameType: 'insider'; hostUid: PlayerId; createdAt: Timestamp; players: Record<PlayerId, Player>; state: InsiderState; private: Record<PlayerId, InsiderPrivateState>; insiderSignals?: Record<RoomId, boolean>; insiderVoteReceipts?: VoteReceipts }
```

- Produces (`src/games/insider/match.ts`):

```ts
export interface InsiderEvidence { secretWord: string; insiderUid: PlayerId; signal?: boolean; votes: Record<PlayerId, PlayerId> }
export interface InsiderStanding { playerId: PlayerId; score: number; rank: number; isLoser: boolean }
export function normalizeInsiderWords(source: string): string[]           // ย้ายจาก logic.ts พฤติกรรมเดิม
export function createInsiderMatch(playerIds: readonly PlayerId[], loops: number, words: readonly string[], now: number, random: RandomSource): { match: InsiderMatch; words: string[] }
export function createInsiderRound(match: InsiderMatch, roundNumber: number, secretWord: string, now: number, random: RandomSource): { state: InsiderQuestioningState; privateState: Record<PlayerId, InsiderPrivateState>; insiderUid: PlayerId }
export function masterForRound(match: InsiderMatch, roundNumber: number): PlayerId
export function eligibleVoterIds(match: InsiderMatch, masterUid: PlayerId): PlayerId[]
export function scoreInsiderRound(round: { match: InsiderMatch; masterUid: PlayerId; insiderUid: PlayerId; votes: Record<PlayerId, PlayerId> }): { outcome: InsiderOutcome; gained: Record<PlayerId, number>; votes: Record<PlayerId, PlayerId> }
export function needsSettling(room: Pick<InsiderRoom, 'state' | 'insiderSignals' | 'insiderVoteReceipts'>, now: number): boolean
export function judgeInsider(state: InsiderState, evidence: InsiderEvidence, now: number): InsiderState | null
export function skipInsiderRound(state: InsiderQuestioningState, evidence: InsiderEvidence, now: number): InsiderRoundResultState
export function beginInsiderVoting(state: InsiderRevealState, voteId: RoomId, now: number): InsiderVotingState
export function finishInsiderMatch(state: InsiderRoundResultState, now: number): InsiderResultState
export function rankInsiderPlayers(match: InsiderMatch): InsiderStanding[]
```

- Produces (config): `INSIDER_MINIMUM_PLAYERS = 4` อยู่ใน `match.ts` จนถึง Task 6 (ค่าเดิม 3 ยังมีโค้ดเก่าใช้), `INSIDER_LOOP_LIMITS = { min: 1, max: 5, initial: 1 }`, `INSIDER_SETTLE_GRACE_MS = 1_000`

กรรมการรอ 1 วินาทีหลังหมดเวลา เพื่อให้โหวตที่ server รับไว้ก่อนเส้นตายมาถึงครบ แม้นาฬิกาเครื่อง Host จะเร็วไปเล็กน้อย

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน** ค่าที่คาดมาจากตารางในข้อ 5.5 ของ spec

```ts
const match: InsiderMatch = { matchId: 'm', masterOrder: ['A','B','C','D'], loops: 1, totalRounds: 4, scores: { A: 0, B: 0, C: 0, D: 0 } };
it.each([
  ['จับได้',    'A', 'B', { C: 'B', D: 'B', B: 'C' }, 'insider-identified', { A: 0, B: 0, C: 1, D: 1 }],
  ['จับผิดคน',  'C', 'A', { B: 'A', D: 'B', A: 'B' }, 'insider-escaped',    { A: 1, B: 0, C: 0, D: 0 }],
  ['เสมอ',      'D', 'A', { B: 'A', A: 'B' },         'vote-tied',          { A: 1, B: 0, C: 0, D: 0 }],
  ['ไม่มีใครโหวต', 'D', 'A', {},                      'vote-tied',          { A: 1, B: 0, C: 0, D: 0 }],
  // โหวตที่ผิดกติกาถูกตัดทิ้ง: Master โหวต, โหวตตัวเอง, โหวต Master, คนนอก
  ['โหวตขยะ',   'A', 'B', { A: 'B', B: 'B', C: 'A', D: 'B', Z: 'C' }, 'insider-identified', { A: 0, B: 0, C: 0, D: 1 }],
])('scores: %s', (_n, masterUid, insiderUid, votes, outcome, gained) => {
  expect(scoreInsiderRound({ match, masterUid, insiderUid, votes })).toMatchObject({ outcome, gained });
});
it('adds up the worked example to A2 B0 C1 D1 and B loses', () => { /* 4 รอบผ่าน judgeInsider ต่อกัน แล้ว rankInsiderPlayers */ });
```

  และเทสเหล่านี้ โดยแต่ละข้อยืนยันค่าที่ระบุ:
  - `createInsiderMatch`: 3 คน throw `ต้องมีผู้เล่นอย่างน้อย 4 คน`; วน 0, 6, 1.5 throw; 5 คน 2 วนได้ `totalRounds === 10`, `masterForRound` ให้ทุกคนคนละ 2 ครั้ง และรอบ 6–10 เรียงเหมือนรอบ 1–5; `words.length === 10` ไม่ซ้ำ; 4 คน 2 วนกับคำไม่ซ้ำ 5 คำ (ป้อนซ้ำและเว้นว่างปน) throw `คลังคำลับขาดอีก 3 คำ`
  - `createInsiderRound`: Master ตรงกับ `masterForRound`, Insider ไม่ใช่ Master, `random` = 0 และ 0.999 เลือกคนแรกและคนสุดท้าย, คนถามไม่มี key `secretWord`, `endsAt - startedAt === 300_000`
  - `judgeInsider` ตอนถาม: `signal: true` → `reveal`; `signal: false` → `roundResult` / `word-not-found` ทุกคน 0; ไม่มีสัญญาณที่ `endsAt + 999` → `null`; ที่ `endsAt + 1000` → `word-not-found`
  - `judgeInsider` ตอนโหวต: ครบ 3 คน → `roundResult` ทันที; ขาด 1 คนก่อนเวลา → `null`; ขาด 1 คนที่ `endsAt + 1000` → `roundResult`; แต้มใหม่ = แต้มเดิม + `gained`
  - `judgeInsider` ใน `lobby`, `reveal`, `roundResult`, `result` → `null`
  - `skipInsiderRound`: `round-skipped`, `gained` 0 ทุกคน, แต้มรวมไม่เปลี่ยน
  - `rankInsiderPlayers`: `{A:2,B:0,C:1,D:1}` → rank `A1 C2 D2 B4` แพ้เฉพาะ B; `{A:3,B:1,C:2,D:1}` → B และ D แพ้ rank 3 ทั้งคู่; เท่ากันหมด → ทุกคน rank 1 และแพ้
  - `needsSettling`: `true` เมื่อมีสัญญาณของ `roundId` นี้ (แม้ค่า `false`), เมื่อใบรับโหวตครบ, หรือเมื่อเลย `endsAt + 1000`; สัญญาณของรอบอื่น → `false`

- [ ] **Step 2: รัน** `npm test -- tests/insider` คาดว่า FAIL เพราะยังไม่มี `match.ts`
- [ ] **Step 3: เขียน type และฟังก์ชันตาม Interfaces** ใช้ `shuffle` จาก `shared/utils/shuffle` กับลำดับ Master และการหยิบคำ `votes` ที่คืนจาก `scoreInsiderRound` คือโหวตที่ผ่านการกรองแล้ว
- [ ] **Step 4: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 5: Commit** `feat: add Insider match rules and scoring`

---

### Task 3: Firebase rules ของ Insider

**Files:**
- Create: `tests/rules/harness.ts`, `tests/rules/insider.rules.test.ts`
- Modify: `firebase.rules.json:30-31`

**Interfaces:**
- Produces: `createRulesHarness(): Promise<RulesHarness>` โดย `RulesHarness = { reset(seed: unknown): Promise<void>; as(uid: string | null): { get(path: string): Promise<unknown>; set(path: string, value: unknown): Promise<void>; update(path: string, values: Record<string, unknown>): Promise<void> }; close(): Promise<void> }` ตอนนี้มีตัวเดียวที่ใช้ `fakeDb`; Task 7 เพิ่มตัวที่ใช้ emulator โดยเทสไม่เปลี่ยน

- [ ] **Step 1: ตั้งฐาน** ถ้าผู้ใช้ส่ง rules ฉบับที่ใช้จริงมาแล้ว ให้ `diff` กับ `firebase.rules.json` ถ้าต่าง ให้ commit ฉบับจริงเป็นฐานก่อน (`chore: sync rules with the deployed version`) แล้วรันเทสของ Task 1 ใหม่ ถ้ายังไม่ได้ ให้ทำต่อบนไฟล์ใน repo และบันทึกไว้ว่า **ห้าม deploy จนกว่าจะเทียบแล้ว**
- [ ] **Step 2: เขียนเทสที่ยังไม่ผ่าน** ห้องตัวอย่าง: Host `host`, แมตช์ `host,a,b,c`, Master `a`, `endsAt` = ตอนนี้ + 60 วินาที

| ผู้เขียน | การกระทำ | คาด |
|---|---|---|
| Master `a` | `insiderSignals/r1 = true` และ `= false` ช่วง `questioning` | ผ่าน |
| Master `a` | ส่งซ้ำ; ส่งเข้า `r0`; ส่งช่วง `voting`; ส่งหลัง `endsAt`; ส่งข้อความแทน boolean | ปฏิเสธ |
| คนถาม `b`, คนนอก `z` | ส่งสัญญาณ | ปฏิเสธ |
| `b` | โหวต `c` พร้อมใบรับใน `update` เดียว ช่วง `voting` | ผ่าน |
| `b` | โหวตซ้ำ; โหวตตัวเอง; โหวต Master; โหวต `z`; โหวตแทน `c`; โหวตหลัง `endsAt`; โหวตใต้ `voteId` อื่น; โหวตช่วง `reveal` | ปฏิเสธ |
| Master `a`, คนนอก `z` (แม้มีชื่อใน `players`) | โหวต | ปฏิเสธ |
| Insider `b`, คนถาม `c` | อ่าน `insiderVotes`, `hostSecret`, `private/a` | ปฏิเสธ |
| `host` | อ่าน `insiderVotes` และ `hostSecret` | ผ่าน |
| `b` | เขียน `state/match/scores/b` | ปฏิเสธ |

- [ ] **Step 3: รัน** `npm test -- tests/rules` คาดว่า FAIL ที่แถวสัญญาณ, โหวตผิดกติกา และ Insider อ่านโหวต
- [ ] **Step 4: แก้ rules** แทนสองบรรทัด `insiderVotes` และ `insiderVoteReceipts` ด้วย (คลี่ `R` เป็น `root.child('rooms').child($roomCode)` ทุกที่)

```text
"insiderSignals": { ".read": "auth != null", "$roundId": { ".write":
  auth != null && !data.exists() && newData.isBoolean()
  && R.child('state/status').val() == 'questioning' && R.child('state/roundId').val() == $roundId
  && R.child('state/masterUid').val() == auth.uid && now < R.child('state/endsAt').val() } }

"insiderVotes": { "$voteId": { "$uid": { ".write":
  auth != null && auth.uid == $uid && !data.exists() && newData.isString() && newData.val() != auth.uid
  && R.child('state/status').val() == 'voting' && R.child('state/voteId').val() == $voteId && now < R.child('state/endsAt').val()
  && R.child('state/masterUid').val() != auth.uid && R.child('state/masterUid').val() != newData.val()
  && R.child('state/match/scores').child(auth.uid).isNumber() && R.child('state/match/scores').child(newData.val()).isNumber() } } }

"insiderVoteReceipts": { ".read": "auth != null", "$voteId": { "$uid": { ".write":
  auth != null && auth.uid == $uid && !data.exists() && newData.val() == true
  && R.child('state/status').val() == 'voting' && R.child('state/voteId').val() == $voteId
  && R.child('state/masterUid').val() != auth.uid && R.child('state/match/scores').child(auth.uid).isNumber() } } }
```

- [ ] **Step 5: รัน** `npm test` คาดว่า PASS และ `git diff firebase.rules.json` ต้องเปลี่ยนเฉพาะบรรทัดที่ขึ้นต้น `insider`
- [ ] **Step 6: Commit** `feat: add rules for Insider signals and votes`

---

### Task 4: Service ของ Insider

**Files:**
- Create: `src/shared/services/roomCore.ts`, `src/shared/services/insiderService.ts`, `tests/insider/service.test.ts`
- Modify: `src/shared/services/roomService.ts` (ย้าย helper ออกแล้ว import กลับ; เพิ่ม `removePlayer`)

**Interfaces:**
- Consumes: `match.ts`, `secureRandom`, `getServerNow`, `fakeDb`, `asUser`
- Produces (`roomCore.ts`): `roomPath`, `normalizeAndValidateRoomCode`, `normalizeName`, `isRecord`, `ensureAnonymousUser` ย้ายจาก `roomService.ts` โดยพฤติกรรมไม่เปลี่ยน และ `namedPlayers(value: unknown): Record<PlayerId, Player>` ที่ตัดรายการที่ไม่มี `name` เป็น string
- Produces (`insiderService.ts`):

```ts
export function parseInsiderRoom(code: RoomCode, raw: Record<string, unknown>): InsiderRoom
export function readInsiderRoomForPlayer(code: RoomCode, playerId: PlayerId): Promise<InsiderRoom | null>
export function subscribeInsiderRoom(code: RoomCode, playerId: PlayerId, onRoom: (room: InsiderRoom | null) => void, onError?: (error: Error) => void): Unsubscribe
export function startInsiderMatch(code: RoomCode, loops: number, words: readonly string[]): Promise<void>   // lobby → questioning รอบ 1
export function startNextInsiderRound(code: RoomCode): Promise<void>                                       // roundResult → questioning
export function submitInsiderSignal(code: RoomCode, roundId: RoomId, found: boolean): Promise<void>
export function openInsiderVoting(code: RoomCode, roundId: RoomId): Promise<void>                           // reveal → voting
export function submitInsiderVote(code: RoomCode, voteId: RoomId, suspectUid: PlayerId): Promise<void>
export function settleInsiderRound(code: RoomCode): Promise<boolean>                                       // true เมื่อ state เปลี่ยน
export function skipInsiderRoundNow(code: RoomCode, roundId: RoomId): Promise<void>                         // questioning → roundResult
export function finishInsiderMatchNow(code: RoomCode): Promise<void>                                       // roundResult → result
export function resetInsiderRoom(code: RoomCode): Promise<void>                                            // result → lobby
```

- Produces (`roomService.ts`): `removePlayer(roomCode: RoomCode, playerId: PlayerId): Promise<void>` ใช้ได้ทุกเกม เฉพาะ Host เฉพาะสถานะ `lobby` หรือ `result` และห้ามนำ Host ออก

**ข้อมูลที่เขียน**
- เริ่มแมตช์และเริ่มรอบ: `update` เดียวที่มี `state`, `private`, `hostSecret` และล้าง `insiderSignals`, `insiderVotes`, `insiderVoteReceipts` เป็น `null` คำทั้งแมตช์เก็บใน `hostSecret.words` จึงทำต่อได้หลังรีเฟรช
- การเปลี่ยนสถานะอื่นทั้งหมดใช้ helper เดียว เพราะผลรอบกับแต้มอยู่ใน `state` ก้อนเดียวกัน:

```ts
// Null means "not cached yet": returning null makes the server retry with the real value.
async function transition(code: RoomCode, roundId: RoomId, advance: (state: InsiderState) => InsiderState | null): Promise<boolean> {
  const result = await runTransaction(ref(firebaseDatabase, roomPath(code, 'state')), (current: unknown) => {
    if (current === null) return null;
    const state = parseInsiderState(current);
    if (state.status === 'lobby' || state.status === 'result' || state.roundId !== roundId) return undefined;
    return advance(state) ?? undefined;
  }, { applyLocally: false });
  return result.committed;
}
```

- `settleInsiderRound` อ่านห้องทั้งก้อนก่อน (สัญญาณ, โหวต, `hostSecret`) แล้วเรียก `judgeInsider` ภายใน transaction

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน** ใช้ `vi.useFakeTimers({ toFake: ['Date'] })` คุมเวลา และ helper `seedRound({ master, insider })` ที่สร้างห้อง 4 คน (`host`,`a`,`b`,`c`) จาก `createInsiderRound` ด้วย `masterOrder` ที่กำหนดเอง

```ts
it.each([['host', 'a'], ['a', 'host'], ['a', 'b']])('finishes a round when Master=%s and Insider=%s', async (master, insider) => {
  const { code, roundId, askers } = await seedRound({ master, insider });
  await asUser(master, () => submitInsiderSignal(code, roundId, true));
  await expect(asUser('host', () => settleInsiderRound(code))).resolves.toBe(true);
  await asUser('host', () => openInsiderVoting(code, roundId));
  const { voteId } = state(code) as InsiderVotingState;
  for (const uid of askers) await asUser(uid, () => submitInsiderVote(code, voteId, insider));
  await asUser(insider, () => submitInsiderVote(code, voteId, askers[0]));
  await asUser('host', () => settleInsiderRound(code));
  expect(state(code)).toMatchObject({ status: 'roundResult', outcome: 'insider-identified', match: { scores: { [askers[0]]: 1, [askers[1]]: 1, [insider]: 0, [master]: 0 } } });
});
it('scores once when two Host tabs settle together', async () => {
  // โหวตครบแล้วเรียก settle สองครั้งด้วย Promise.all: ผลเป็น [true, false] ในลำดับใดก็ได้ และแต้มเท่ากับ settle ครั้งเดียว
});
it('settles after the Host comes back late, counting only votes sent in time', async () => {
  // a โหวตทัน; เลื่อนเวลาไป endsAt + 10 นาที; b โหวต → ปฏิเสธ; settle → roundResult มีแต่โหวตของ a
});
it('ignores a player record without a name', async () => {
  // fakeDb.write players/ghost = { connected: false } แล้วเริ่มแมตช์: masterOrder ไม่มี 'ghost' และ joinRoom/subscribe ไม่คืน 'ghost'
});
```

  และ:
  - แมตช์เต็ม 1 วนผ่าน service ให้แต้มรวม `2,0,1,1` ตามตัวอย่างใน spec แล้ว `finishInsiderMatchNow` → `result` → `resetInsiderRoom` → `lobby` โดย `private`, `hostSecret` หายไป
  - ห้องที่ Host เห็นผ่าน `subscribeInsiderRoom` ไม่มี key `hostSecret` และ `insiderVotes` และ `private` มีเฉพาะของ Host
  - รอบที่ไม่มีใครโหวต อ่านกลับมาแล้ว `state.votes` เป็น `{}`
  - `submitInsiderSignal` ซ้ำ และ `submitInsiderVote` ซ้ำ โยน `ส่งไปแล้ว หรือหมดเวลาแล้ว` ทั้งเมื่อผู้ส่งเป็น Host และไม่ใช่ Host
  - ไม่ใช่ Host เรียก `startInsiderMatch`, `settleInsiderRound`, `skipInsiderRoundNow`, `removePlayer` → โยน `เฉพาะ Host เท่านั้นที่ทำได้`
  - `startNextInsiderRound` หลังรอบสุดท้าย → โยน `เล่นครบทุกรอบแล้ว`
  - `skipInsiderRoundNow` ช่วง `reveal` → โยน `ข้ามได้เฉพาะช่วงถาม`
  - `removePlayer`: ใน `lobby` คนนั้นหายจาก `players`; ระหว่างแมตช์โยน `นำผู้เล่นออกได้เฉพาะก่อนเริ่มเกม`; นำ Host ออกโยน `นำ Host ออกจากห้องไม่ได้`
  - ห้องเก่าที่ `state` ไม่ใช่ `lobby` และไม่มี `match` → `parseInsiderRoom` โยน `ห้องนี้สร้างจากเวอร์ชันเก่า กรุณาสร้างห้องใหม่`

- [ ] **Step 2: รัน** `npm test -- tests/insider/service.test.ts` คาดว่า FAIL
- [ ] **Step 3: ย้าย helper ไป `roomCore.ts`** แล้วรัน `npm test` และ typecheck ให้ผ่านก่อนเขียนของใหม่
- [ ] **Step 4: เขียน `insiderService.ts` และ `removePlayer`** service ตรวจเงื่อนไขเดียวกับ rules ก่อนเขียน เพราะ rules ไม่จำกัด Host และแปลง `PERMISSION_DENIED` เป็นข้อความไทยข้างบน
- [ ] **Step 5: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 6: Commit** `feat: run Insider matches through the Host device`

---

### Task 5: หน้าจอ

**Files:**
- Create: `src/games/insider/SetupPanel.tsx`, `RoundPanels.tsx`, `ResultPanels.tsx`, `tests/insider/panels.test.tsx`
- Modify: `src/games/insider/styles.css`, `src/shared/components/PlayerList.tsx`

**Interfaces:**
- Consumes: type จาก Task 2, `rankInsiderPlayers`, `eligibleVoterIds`
- Produces: component ที่รับ props อย่างเดียว ไม่เรียก service

```ts
SetupPanel({ players, hostUid, isHost, loops, wordText, busy, onLoopsChange(loops), onWordTextChange(text), onRemove(playerId), onStart() })
MatchBar({ state, players })                              // state: ทุกสถานะที่มี RoundBase
QuestionPanel({ state, isMaster, isHost, awaitingHost, busy, onSignal(found: boolean), onSkip() })
RevealPanel({ state, isHost, busy, onOpenVoting() })
VotingPanel({ state, players, currentPlayerId, receiptIds, awaitingHost, busy, onVote(suspectUid) })
RoundResultPanel({ state, players, isHost, busy, onNextRound(), onFinish() })
MatchResultPanel({ state, players, isHost, busy, onReset() })
RoleCard({ secret })                                      // InsiderPrivateState
PlayerList({ …เดิม, onRemove?(playerId) })                 // ปุ่ม "นำออก" ทุกคนยกเว้น isHost
```

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน** ใช้ `renderToStaticMarkup` และยืนยันข้อความกับสถานะ `disabled`:
  - `SetupPanel` 4 คน 1 วน: มี `4 คน × 1 วน = 4 รอบ · ถามและโหวตไม่เกิน 24 นาที` และปุ่ม `นำออก` 3 ปุ่ม; 3 คน: ปุ่มเริ่ม disabled และมี `ต้องมีอย่างน้อย 4 คน (ตอนนี้ 3 คน)`; 2 วนกับข้อความ `ช้าง\nช้าง\n\nแมว`: disabled และมี `คลังคำลับขาดอีก 6 คำ`; ไม่ใช่ Host: มี `รอ Host ตั้งค่าแมตช์` และไม่มีปุ่มกับคลังคำ
  - `MatchBar` รอบ 1: `รอบ 1/4 · Master: เอ · ต่อไป: บี`; รอบสุดท้ายไม่มี `ต่อไป`
  - `QuestionPanel`: Master เห็น `เจอคำแล้ว` และ `หาไม่เจอ`; คนอื่นไม่เห็น; Host เห็น `ข้ามรอบนี้`; `awaitingHost` แสดง `รอเครื่อง Host สรุปผล`
  - `VotingPanel`: Master เห็น `รอบนี้คุณเป็น Master จึงไม่ได้โหวต` และไม่มีปุ่มรายชื่อ; คนอื่นไม่เห็นชื่อตัวเองและชื่อ Master ในตัวเลือก; ส่งแล้วเห็น `ล็อกคะแนนแล้ว ✓`; ทุกคนเห็น `ส่งแล้ว 1/3 คน`
  - `RoundResultPanel` จากรอบ 1 ของ spec: ลำดับแถว ซี ดี บี เอ, `+1` สองแถว, `Insider คือ บี`, `คำลับ: ช้าง`; Host เห็น `เริ่มรอบ 2 · Master: บี` และ `จบแมตช์ตอนนี้`; รอบสุดท้าย Host เห็น `ดูอันดับ` แทนทั้งสองปุ่ม
  - `MatchResultPanel` แต้ม 2,0,1,1: อันดับ `1 2 2 4` และ `แพ้` ปรากฏครั้งเดียว; เท่ากันหมด: `แพ้` ปรากฏ 4 ครั้ง
  - ผู้เล่นสองคนชื่อ `พลอย` เหมือนกัน แต้ม 0 และ 1: มีสองแถว และ `แพ้` อยู่ในแถวแต้ม 0 เท่านั้น
  - `RoleCard` ของ CITIZEN: มี `คุณไม่ได้รับคำลับ` และไม่มี `SECRET WORD`
- [ ] **Step 2: รัน** `npm test -- tests/insider/panels.test.tsx` คาดว่า FAIL
- [ ] **Step 3: เขียน component** ใช้ class `insider-game__*` เดิม แถวผลรอบเรียงตามแต้มที่ได้รอบนี้มากไปน้อย แล้วตาม `masterOrder` โดย Master อยู่ท้าย ปุ่มเจอ/ไม่เจอเปิด `Modal` ยืนยันก่อนส่ง ปุ่มกดสูงอย่างน้อย 44px ข้อความผลตาม `outcome`: `จับ Insider ได้!`, `จับผิดคน Insider รอด`, `คะแนนเสมอ Insider รอด` (ไม่มีโหวตเลยใช้ `ไม่มีใครโหวต Insider รอด`), `หาคำไม่เจอ ไม่มีใครได้แต้ม`, `ข้ามรอบนี้ ไม่มีใครได้แต้ม`
- [ ] **Step 4: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 5: Commit** `feat: add Insider match screens`

---

### Task 6: ต่อทุกอย่างเข้าด้วยกันและลบของเดิม

**Files:**
- Create: `src/games/insider/useInsiderJudge.ts`, `src/shared/hooks/useServerClock.ts`, `src/shared/hooks/useWakeLock.ts`, `tests/insider/game.test.tsx`, `tests/pages/room.test.tsx`
- Modify: `src/games/insider/index.tsx` (เขียนใหม่), `src/pages/Room.tsx`, `src/pages/Home.tsx:31`, `src/pages/Lobby.tsx:13`, `src/shared/services/roomService.ts`, `src/shared/types/room.ts`, `docs/SCHEMA.md:108-132`
- Delete: `src/games/insider/logic.ts`, `src/games/insider/types.ts`

**Interfaces:**
- Produces: `useServerClock(tickMs?: number): number | null` (null จนกว่าจะรู้ offset), `useWakeLock(active: boolean): { supported: boolean }` (ขอใหม่เมื่อหน้ากลับมา visible), `useInsiderJudge(room: InsiderRoom, enabled: boolean, onError: (error: Error) => void): void`
- Produces: `RoomNotice({ kind: 'removed'; onRejoin(): void })` export จาก `Room.tsx`

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน** ด้วย `renderToStaticMarkup`:
  - `InsiderGame` เรนเดอร์ได้ครบทุกสถานะ (`lobby, questioning, reveal, voting, roundResult, result`) สำหรับ Host, Master, Insider และคนถาม โดยไม่ throw
  - Host ที่เป็น CITIZEN ช่วง `questioning`: HTML ไม่มีคำลับ และไม่มีชื่อ Insider ติดกับคำว่า Insider
  - `RoomNotice`: `Host นำคุณออกจากห้องแล้ว` และปุ่ม `เข้าห้องอีกครั้ง`
  - `joinRoom` ของคนใหม่ช่วง `roundResult` โยน `เกมเริ่มไปแล้ว ถ้าคุณเล่นอยู่ในเกมนี้ ให้เปิดด้วยเบราว์เซอร์เดิมที่ใช้เข้าห้อง ถ้ายังไม่ได้เล่น รอเกมหน้า`; คนเดิมเข้าได้; คนใหม่ช่วง `result` เข้าได้
- [ ] **Step 2: รัน** `npm test` คาดว่า FAIL
- [ ] **Step 3: สลับมาใช้ของใหม่**
  - `types/room.ts`: ลบ type Insider เดิม, `export * from './insider'`, เพิ่ม `'roundResult'` ใน `RoomStatus`
  - `roomService.ts`: ลบฟังก์ชัน Insider เดิม (`revealInsiderWord` ถึง `finishInsiderRound`, `readInsiderRoomForPlayer`, `subscribeInsiderRoom`), สาขา Insider ใน `startGame`, และ `endGame` ที่ไม่มีใครใช้; `parseRoom` และ `subscribeRoom` เรียก `insiderService`; ทุกเกมใช้ `namedPlayers`; เปลี่ยนข้อความ error ของ `joinRoom` ตามข้างบน
  - ย้าย `INSIDER_MINIMUM_PLAYERS = 4` ไป `data/config.ts` แทนค่า 3 และย้าย `InsiderRoleMeta` กับ `InsiderGameProps` ออกจาก `types.ts` ก่อนลบไฟล์
- [ ] **Step 4: เขียน `index.tsx` และ hook**
  - Judge ตรวจ `needsSettling` ทุก 1 วินาทีและเรียก `settleInsiderRound` ทีละครั้ง ถ้าพลาดเพราะเน็ต ให้ลองใหม่รอบถัดไป จึงทำงานต่อเองหลังรีเฟรช
  - เครื่องอื่นใช้ `needsSettling` ตัวเดียวกันเป็น `awaitingHost`
  - Wake lock เปิดบนเครื่อง Host ตั้งแต่ `questioning` ถึง `roundResult` ถ้าไม่รองรับ แสดง `เปิดหน้าจอนี้ค้างไว้ระหว่างแมตช์ ถ้าจอดับ เกมจะรอจนกว่าจะเปิดกลับมา`
  - ข้อความคลังคำของ Host เก็บใน `sessionStorage` ต่อห้อง เพื่อไม่ให้หายเมื่อรีเฟรช
- [ ] **Step 5: `Room.tsx`** เมื่อโหลดห้องแล้วไม่มีตัวเองใน `players`: ยกเลิก `onDisconnect` ของตัวเอง, ลบ session key ของห้อง และแสดง `RoomNotice`
- [ ] **Step 6: ข้อความและเอกสาร** `Home.tsx` เป็น `4+ คน · เลือกจำนวนรอบได้`, `Lobby.tsx` เป็น `ต้องมี 4 คนขึ้นไป แล้ว Host เลือกจำนวนวนและเริ่มแมตช์`, เขียนหัวข้อ Insider ใน `SCHEMA.md` ใหม่ตาม type และ path ใน Task 2–4
- [ ] **Step 7: รัน** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` คาดว่า PASS และ `grep -rn "getInsiderVotesForResolution\|createInsiderReveal\|endGame" src` ต้องไม่เจออะไร
- [ ] **Step 8: Commit** `feat: switch Insider to scored matches`

---

### Task 7: ทดสอบกับ Firebase emulator และเบราว์เซอร์จริง

**ต้องได้รับอนุญาตจากผู้ใช้ก่อนเริ่ม:** ติดตั้ง JDK 25 แบบพกพา, รัน `firebase-tools@16.0.1` ผ่าน `npx` (บนเครื่องนี้คือ `npm exec` ตามวิธีใน Global Constraints), และเปิด emulator เป็น background process ในเครื่อง ถ้าไม่ได้รับอนุญาต ให้ข้าม task นี้และรายงานว่า rules กับการเล่นจริงยังไม่ได้ทดสอบ

**Files:**
- Create: `.env.emulator` (ค่าปลอมทั้ง 7 ตัว, `VITE_FIREBASE_PROJECT_ID=demo-party-board-games`), `tests/rules/emulatorHarness.ts`, `tests/e2e/insider-match.mjs`, `docs/DEPLOY_RULES.md`
- Modify: `.gitignore` (`!.env.emulator`), `firebase.json`, `src/lib/firebase.ts`, `tests/rules/harness.ts`, `package.json`

**Interfaces:**
- Produces: script `dev:emulator` (`vite --mode emulator`), `test:rules` (`npx --yes firebase-tools@16.0.1 emulators:exec --project demo-party-board-games --only database "vitest run --mode emulator tests/rules"` โดย `harness.ts` เลือกตัว emulator เมื่อ `import.meta.env.MODE === 'emulator'`), `test:e2e`
- `src/lib/firebase.ts` ต่อ emulator เฉพาะเมื่อ `import.meta.env.DEV && import.meta.env.MODE === 'emulator'`

- [ ] **Step 1: ตั้งค่า emulator** Auth 9099, Database 9000, ปิด UI โปรเจกต์ขึ้นต้น `demo-` ทำให้แตะ Firebase จริงไม่ได้ ติดตั้ง `@firebase/rules-unit-testing@5.0.2` (รุ่นที่รองรับ firebase 12) และ `playwright-core@1.66.1` เป็น devDependencies แบบล็อกรุ่น
- [ ] **Step 2: รันเทส rules ชุดเดิมกับ emulator** `npm run test:rules` คาดว่า PASS เท่ากับที่ผ่านในตัวจำลอง ถ้าข้อใดต่าง ให้เชื่อ emulator แล้วแก้ทั้ง rules และ `fakeFirebase.ts`
- [ ] **Step 3: เขียนและรัน e2e** เปิด Edge (`channel: 'msedge'`) 4 context แยกตัวตน เล่น 1 วนครบ 4 รอบ: รอบหนึ่งหาไม่เจอ, รอบหนึ่งมีคนไม่โหวตจนหมด 60 วินาที, รอบหนึ่ง Host รีเฟรชกลางโหวต ทุกจอต้องแสดงแต้มรวมตรงกับที่สคริปต์นับเอง และ console ไม่มี error จากนั้นตรวจที่จอกว้าง 390px และ 1280px กำหนดลำดับสุ่มของ Host ผ่าน `addInitScript` เพื่อให้ Host ได้เป็นทั้ง Master, Insider และคนถาม
- [ ] **Step 4: ยืนยันว่า production ไม่ต่อ emulator** `npm run build` แล้ว `grep -rn "9099\|127.0.0.1:9000" dist` ต้องไม่เจอ
- [ ] **Step 5: เขียน `docs/DEPLOY_RULES.md`** ภาษาไทย: สำรอง rules เดิมจาก Firebase console, วางไฟล์ใหม่, กด Publish, วิธีย้อนกลับ, แล้วลองเล่นบนมือถือจริงจาก `npm run dev -- --host` ก่อน merge พร้อมรายการตรวจ 4 ข้อ: เริ่มรอบได้, เวลาถอยหลังตรงกันทุกเครื่อง, โหวตได้, แต้มขึ้นตรงกัน
- [ ] **Step 6: Commit** `test: verify Insider rules and a full match against the emulator`
