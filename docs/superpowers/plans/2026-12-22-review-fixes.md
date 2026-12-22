# Review Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แก้บั๊กที่เจอในรีวิวทั้ง repo วันที่ 2026-12-22 ให้ Werewolf และ Spyfall เล่นจบได้ ปิดช่องโหว่ของ rules และให้ CI จับบั๊กแบบนี้ก่อน deploy

**Architecture:** แก้ที่ต้นเหตุทีละเรื่อง ไม่เปลี่ยนโครงสร้างเกม ข้อมูลว่างที่ RTDB ตัดทิ้งถูกเติมกลับที่จุดอ่านจุดเดียว ส่วน rules ตรวจเงื่อนไขเดียวกับที่ service ตรวจอยู่แล้ว

**Tech Stack:** เหมือนแผน Insider ใช้ `fakeDb`, `asUser` และ `createRulesHarness` จากแผนนั้น

**Spec:** ไม่มีเอกสารแบบแยก ขอบเขตคือรายการในตารางข้างล่าง ซึ่งผู้ใช้สั่งให้แก้เมื่อ 2026-12-22 **ทำหลังแผน `2026-12-22-insider-match-scoring.md` Task 1–6**

| ข้อในรีวิว | Task |
|---|---|
| Werewolf เริ่มคืนแรกไม่ได้ และหน้าจอพังเมื่อค่าว่างหาย | 1 |
| หมาป่าเสมอหรือหมดเวลาแล้วไปต่อไม่ได้ · หมาป่า 2 ตัวลบเหยื่อ · Seer ไม่เห็นผล · คู่รักไม่รู้คู่ | 2 |
| Spy ที่ไม่ใช่ Host ทายไม่ได้ · นาฬิกาเครื่อง Host · เริ่มคนเดียวได้ · ไม่มีที่เลือกเวลา | 3 |
| คนออกแล้วค้างในห้อง · กลับมาแล้วยัง offline · คนนอกเพิ่มตัวเอง · คนตายตั้งตัวเองให้มีชีวิต | 4 |
| ชาวบ้านส่งข้อความเข้าแชตหมาป่า และการโหวต/ใช้พลังนอกเวลา | 5 |
| ไม่มีช่องกรอกรหัสห้อง · ไม่มี Error Boundary · ลิงก์ผิดรูปแบบทำจอขาว | 6 |
| CI ไม่รัน lint/typecheck/เทส · lockfile ชี้ไป mirror | 7 |
| Insider จบรอบไม่ได้, Insider ค้าง, ข้อความ 3–6 คน, lint 2 จุด | อยู่ในแผน Insider แล้ว |

## Global Constraints

- ใช้ Global Constraints ทั้งหมดของแผน Insider รวมถึงวิธีเรียก npm บนเครื่องนี้
- ไม่เปลี่ยนกติกา Werewolf และ Spyfall นอกจากข้อในตาราง
- ทุกบั๊กต้องมีเทสที่ fail ก่อนแก้ และ commit แยกตาม task เพื่อย้อนกลับได้ทีละเรื่อง
- `firebase.rules.json` ต้องอิงฉบับที่ใช้จริง ตามแผน Insider Task 3 Step 1

## Review Focus

1. ผู้เล่นกดข้ามพลัง: `selected: []` ถูก RTDB ตัดทิ้ง คืนนั้นต้องไปต่อได้ → Task 1
2. หมาป่าสองบทบาทต่างกันในคืนเดียว (เช่น Werewolf กับ Wolf Cub) และบทบาทหลังไม่เลือกใคร: เหยื่อเดิมต้องยังอยู่ → Task 2
3. เวลา Spyfall หมดระหว่างกำลังโหวตข้อกล่าวหา แล้วโหวตไม่ผ่าน: กลับมา `playing` แล้วต้องจบรอบทันที → Task 3
4. มือถือล็อกจอระหว่างเกมแล้วกลับมา: ขึ้น online อีกครั้งโดยไม่รีเฟรช และสถานะตายไม่เปลี่ยน → Task 4
5. ผู้ใช้พิมพ์รหัสห้องเป็นตัวเล็กมีเว้นวรรค หรือใช้ `0`/`O`/`1`/`I`: ตัวเล็กเข้าได้ รหัสผิดบอกเหตุผลก่อนเปลี่ยนหน้า → Task 6

---

### Task 1: Werewolf ทนต่อค่าว่างที่ RTDB ตัดทิ้ง

**Files:**
- Create: `src/shared/services/normalizeWerewolf.ts`, `tests/werewolf/flow.test.tsx`
- Modify: `src/shared/services/roomService.ts` (`parseRoom` สาขา `werewolf`)

**Interfaces:**
- Produces: `fillWerewolfDefaults(raw: Record<string, unknown>): Record<string, unknown>` ไม่แก้ค่าที่มีอยู่ เติมเฉพาะที่หาย:

| Path | ค่าเติม |
|---|---|
| `private/*/resources` · `private/*/teammates` | `{}` · `[]` |
| `private/*/turn` เมื่อ `active`: `context`, `resources` · `excludedTargets` | `{}` · `[]` |
| `state` เมื่อ `dayDiscussion`: `morningDeathIds` | `[]` |
| `state` เมื่อ `voting` ช่วง defense/confirmation: `firstBallots` | `{}` |
| `state` เมื่อ `execution`: `firstBallots`, `confirmBallots` · `eliminatedPlayerIds` | `{}` · `[]` |
| `engine.nightResolution`: `protectedPlayerIds`, `witchKillIds`, `extraKillIds` · `engine.actionSequence/*/actorIds` | `[]` |
| `actions/*/*/*/selected` | `[]` |

- Produces (เทส): `playWerewolf(roleKeys, uids)` คืน `{ code, who(roleName), act(uid, targets, options?), advance(), renderAll() }` โดย `renderAll()` เรนเดอร์ `WerewolfGame` ของผู้เล่นทุกคนด้วยข้อมูลจาก `joinRoom` ของคนนั้น เกมเริ่มที่คืนที่ 1 โดยปิด "คืนแรกปลอดภัย" เพื่อให้หมาป่าเลือกเหยื่อได้

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน**

```tsx
it('plays night 1 to the morning with preset 4 and renders for everyone', async () => {
  const game = await playWerewolf(WEREWOLF_ROLE_PRESETS[0].roleKeys, ['host', 'a', 'b', 'c']);
  await game.renderAll();
  await game.act(game.who('Werewolf'), [game.who('Villager')]); await game.advance(); await game.renderAll();
  await game.act(game.who('Seer'), [game.who('Werewolf')]);     await game.advance(); await game.renderAll();
  await game.act(game.who('Bodyguard'), [game.who('Villager')]); await game.advance(); await game.renderAll();
  expect(state(game.code)).toMatchObject({ phase: 'dayDiscussion' });
  expect(await morningDeaths(game.code)).toEqual([]);   // ยามกันเหยื่อไว้
});
it('keeps going when a player skips', async () => { /* roleKeys กำหนดเองให้มี Witch แล้ว Witch กดข้าม: เก็บเป็น { skipped: true } ไม่มี selected แล้ว advance ผ่าน */ });
it('closes a vote with no ballots and renders the result', async () => { /* execution, eliminated === false, renderAll ไม่ throw */ });
```

- [ ] **Step 2: รัน** `npm test -- tests/werewolf` คาดว่า FAIL ด้วย `Cannot read properties of undefined (reading 'lastProtected')`
- [ ] **Step 3: เขียน `fillWerewolfDefaults` และเรียกใน `parseRoom`**
- [ ] **Step 4: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 5: Commit** `fix: start Werewolf nights when Firebase drops empty values`

---

### Task 2: ผลของคืนใน Werewolf

**Files:**
- Modify: `src/games/werewolf/logic.ts:201-374,597-610`, `src/games/werewolf/index.tsx:358` และการ์ดลับ, `src/shared/services/roomService.ts` (`advanceWerewolfNight`), `src/shared/types/room.ts:338-348,407-415`
- Create: `tests/werewolf/night.test.ts`

**Interfaces:**
- Produces: `processWerewolfNightStep(step, actions, resolution, privateState, players)` เพิ่ม `players: Record<PlayerId, WerewolfPlayer>` เป็นตัวสุดท้าย
- Produces: `WerewolfPrivateBase.lastResult?: { night: number; text: string }` แทน `WerewolfActiveTurn.result`; ลบ `loverName` และ `WerewolfPublicNightActionStep.duplicate`

**สิ่งที่ตัดสินใจ**
- บทบาทซ้ำเรียกตื่นครั้งเดียว ทุกคนที่ถือบทนั้นตื่นพร้อมกัน ตรงกับของเดิมที่ข้ามรอบซ้ำ
- หมาป่าไม่มีเสียงข้างมากถือว่าไม่ฆ่าใคร และไม่ล้างเหยื่อที่หมาป่าบทอื่นเลือกไว้แล้วในคืนเดียวกัน
- ผลของ Seer, Aura Seer, Mystic Seer, Sorcerer, Mentalist เก็บใน `lastResult` และเปิดดูได้จากการ์ดลับหลังลำดับนั้นจบ ไม่โชว์บนหน้าจอหลัก เพื่อไม่ให้คนข้างๆ เห็น ปุ่มขึ้น `🔒 ดู Role ของฉัน · มีผลใหม่` เมื่อเป็นผลของคืนล่าสุด

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน**

```ts
it.each([['เสมอ', { w1: ['v1'], w2: ['v2'] }], ['ไม่มีใครส่ง', {}]])('advances with no kill: %s', async (_n, picks) => { /* preset 7; advance ผ่าน และ engine.nightResolution ไม่มี key wolfTarget */ });
it('wakes two Werewolves once and keeps their victim', async () => {
  // preset 7: actionSequence มี Werewolf ตัวเดียว, actorIds 2 คน; ทั้งคู่เลือก v1; เช้ามา morningDeathIds === [v1]
});
it('does not clear a victim when a later wolf role picks nobody', () => { /* processWerewolfNightStep สองครั้ง: Werewolf เลือก v1, Wolf Cub ไม่ส่ง → wolfTarget === 'v1' */ });
it('lets the Seer read the result after the step ends', async () => {
  // Seer ส่องหมาป่าชื่อ "บี": private/<seer>/lastResult = { night: 1, text: 'บี เป็นมนุษย์หมาป่า' } ยังอยู่ตอนเช้า
  // การ์ดของคนอื่นไม่มี lastResult
});
it('tells both lovers who their partner is', async () => { /* การ์ดของทั้งคู่มี "คู่รักของคุณ: <ชื่ออีกฝ่าย>" ของคนที่สามไม่มี */ });
```

- [ ] **Step 2: รัน** `npm test -- tests/werewolf` คาดว่า FAIL ทั้งห้ากลุ่ม
- [ ] **Step 3: แก้ `logic.ts`** ข้าม key ที่เคยเห็นใน `buildWerewolfNightSequence`; เขียน `wolfTarget` เฉพาะเมื่อ `uniqueMajority` คืนค่า; ข้อความผลขึ้นต้นด้วยชื่อเป้าหมาย: `… เป็นมนุษย์หมาป่า` / `… ไม่ใช่มนุษย์หมาป่า`, `… เป็น Role พิเศษ` / `… ไม่ใช่ Role พิเศษ`, `… คือ <Role ไทย>`, `… คือ Seer` / `… ไม่ใช่ Seer`, `<ก> และ <ข> อยู่ฝ่ายเดียวกัน` / `อยู่คนละฝ่าย`
- [ ] **Step 4: แก้หน้าจอ** ลบบรรทัด `activeTurn.result` และเพิ่มผลกับชื่อคู่รักในการ์ดลับ ชื่อคู่รักอ่านจาก `room.players[loverUid]`
- [ ] **Step 5: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 6: Commit** `fix: resolve Werewolf nights with ties, duplicate roles and info results`

---

### Task 3: Spyfall

**Files:**
- Modify: `firebase.rules.json:24`, `src/games/spyfall/index.tsx`, `src/games/spyfall/logic.ts` (`createSpyfallRound`), `src/games/spyfall/data/config.ts`
- Create: `tests/spyfall/round.test.tsx`, `tests/rules/spyfall.rules.test.ts`

**Interfaces:**
- Produces: `createSpyfallRound(room, locations, now, random, durationSeconds = room.state.durationSeconds)`, `SPYFALL_MINIMUM_PLAYERS = 3`

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน**
  - Rules: Spy ที่ไม่ใช่ Host เขียน `spyGuess` ของตัวเองช่วง `playing` ผ่าน; ผู้เล่นอื่น, Spy ส่งซ้ำ, ส่งด้วย `uid` คนอื่น, ส่งหลัง `endsAt`, ส่งช่วง `accusation` ถูกปฏิเสธ
  - Service: รอบที่ Spy คือ `a` ส่ง `submitSpyfallGuess` แล้ว `spyGuess` ถูกบันทึก
  - `createSpyfallRound` กับ 2 คน throw `ต้องมีผู้เล่นอย่างน้อย 3 คน`; ส่ง 360 ได้ `endsAt - startedAt === 360_000`
  - หน้าจอ `lobby`: Host เห็นตัวเลือก 6, 8, 10, 12 นาที; 2 คนปุ่มเริ่ม disabled พร้อม `ต้องมีอย่างน้อย 3 คน (ตอนนี้ 2 คน)`; คนอื่นไม่เห็นตัวเลือก
  - เวลาหมดระหว่าง `accusation`: หลัง `resumeSpyfallRound` แล้ว `checkSpyfallEndCondition(room, { kind: 'timer', now })` คืน `{ winner: 'spy', reason: 'timeout' }`
  - `grep`: ไม่มี `Date.now()` ใน `src/games/spyfall/`
- [ ] **Step 2: รัน** `npm test -- spyfall` คาดว่า FAIL
- [ ] **Step 3: แก้ rules** (`R` = `root.child('rooms').child($roomCode)`)

```text
"spyGuess": { ".read": "auth != null", ".write":
  auth != null && !data.exists() && newData.child('uid').val() == auth.uid && newData.child('location').isString()
  && R.child('state/status').val() == 'playing' && now < R.child('state/endsAt').val()
  && newData.child('roundId').val() == R.child('state/roundId').val()
  && R.child('private').child(auth.uid).child('isSpy').val() == true
  && R.child('private').child(auth.uid).child('roundId').val() == R.child('state/roundId').val() }
```

- [ ] **Step 4: แก้หน้าจอและ logic** แทน `Date.now()` ทุกจุดด้วย `await getServerNow()` (ใน effect ที่ตัดสินคำทาย ให้ขอเวลาก่อนสร้างผล), ใช้ `secureRandom` จาก `shared/utils/random`, ให้ Host เลือกเวลาจาก `SPYFALL_DURATION_OPTIONS` ทั้งใน `lobby` และ `result`
- [ ] **Step 5: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 6: Commit** `fix: let any Spy guess and run Spyfall on server time`

---

### Task 4: การเข้า ออก และกลับเข้าห้อง

**Files:**
- Modify: `firebase.rules.json:15`, `src/shared/services/roomService.ts` (`createRoom`, `joinRoom`, `leaveRoom`), `src/pages/Room.tsx`, `src/pages/Lobby.tsx`, `tests/support/fakeFirebase.ts`
- Create: `tests/shared/presence.test.ts`, `tests/rules/players.rules.test.ts`

**Interfaces:**
- Produces: `trackPresence(roomCode: RoomCode): () => void` ฟัง `.info/connected`; ทุกครั้งที่ต่อได้ ตั้ง `onDisconnect(connected = false)` ก่อน แล้วเขียน `connected = true`; ฟังก์ชันที่คืนมาหยุดฟังและยกเลิก `onDisconnect`
- Produces: `leaveRoom(roomCode: RoomCode): Promise<void>` ช่วง `lobby`/`result` ลบตัวเองออกจาก `players`; ระหว่างเกม หรือเมื่อเป็น Host เขียน `connected = false`
- Produces (`fakeDb`): `setConnected(value: boolean): void` และ `dropConnection(uid: string): void` ที่รันคำสั่ง `onDisconnect` ของคนนั้นผ่าน rules

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน**
  - หลุดแล้วต่อใหม่: `connected` เป็น `false` แล้วกลับเป็น `true` โดยไม่เรียก `joinRoom` และ `alive: false` ไม่เปลี่ยน
  - คนที่ถูก Host นำออกแล้ว `dropConnection`: ไม่มีข้อมูลของคนนั้นกลับมาใน `players`
  - `leaveRoom` ใน `lobby` แล้วเริ่ม Werewolf: คนนั้นไม่ได้บทบาท; ระหว่างเกม: ยังอยู่ใน `players` และ `connected === false`
  - `joinRoom` ของคนเดิมเขียนเฉพาะ `name` และ `connected`
  - Rules ของ `players/{uid}`:

| ผู้เขียน | การกระทำ | คาด |
|---|---|---|
| คนใหม่ | เข้าช่วง `lobby` และ `result` ด้วยชื่อ 1–40 ตัว `isHost: false` | ผ่าน |
| คนใหม่ | เข้าช่วงกำลังเล่น; `isHost: true`; ชื่อว่าง; ชื่อ 41 ตัว; `alive: false` | ปฏิเสธ |
| คนตาย | ตั้ง `alive: true` หรือ `life: 'alive'` | ปฏิเสธ |
| ผู้เล่นเดิม | เปลี่ยนชื่อ, เปลี่ยน `connected` ระหว่างเกม | ผ่าน |
| ผู้เล่นเดิม | ลบตัวเองช่วง `lobby` / ระหว่างเกม | ผ่าน / ปฏิเสธ |

- [ ] **Step 2: รัน** `npm test` คาดว่า FAIL
- [ ] **Step 3: แก้ rules ของ `players/$uid`** (`OPEN` = `(R.child('state/status').val() == 'lobby' || R.child('state/status').val() == 'result')`)

```text
auth != null && auth.uid == $uid && R.child('hostUid').exists() && (
  (!newData.exists() && OPEN)
  || (newData.child('name').isString() && newData.child('name').val().length > 0 && newData.child('name').val().length <= 40
      && newData.child('isHost').val() == (R.child('hostUid').val() == auth.uid)
      && ((data.exists() && newData.child('alive').val() == data.child('alive').val() && newData.child('life').val() == data.child('life').val())
          || (!data.exists() && OPEN && newData.child('alive').val() != false))))
```

- [ ] **Step 4: แก้ service และหน้าจอ** เอา `onDisconnect` ออกจาก `createRoom`/`joinRoom`; `Room.tsx` เรียก `trackPresence` ใน effect เมื่อ `ready`; ปุ่มออกใน `Lobby` เรียก `leaveRoom` ลบ session key แล้วค่อยไปหน้าแรก; `Lobby` ส่ง `onRemove={removePlayer}` ให้ `PlayerList` เมื่อเป็น Host ทุกเกม
- [ ] **Step 5: รัน** `npm test`, `npm run typecheck`, `npm run lint` คาดว่า PASS
- [ ] **Step 6: Commit** `fix: keep room membership and presence accurate`

---

### Task 5: Rules ของ Werewolf และการโหวต Spyfall

**Files:**
- Modify: `firebase.rules.json:25-29,32-35,37`
- Create: `tests/rules/werewolf.rules.test.ts`
- Modify: `tests/rules/spyfall.rules.test.ts`

เงื่อนไขที่เพิ่มต่อท้าย `.write` เดิมของแต่ละ path (เงื่อนไขเดิมคงไว้ครบ) ใบรับโหวต `voteReceipts` และ `confirmReceipts` ไม่เปลี่ยน เพราะส่งแยกหลังโหวตและ Host อาจปิดรอบระหว่างนั้น

| Path | เงื่อนไขเพิ่ม |
|---|---|
| `teamChat`, `teamSignals` | `$channel == 'werewolves'`, `private/{uid}/turn/active == true`, `…/turn/phaseId == $phaseId`, `…/turn/behavior/kind == 'werewolf'`; แชต: `text` เป็น string ยาวไม่เกิน 180 |
| `actions` | `state/phase == 'night'`, `private/{uid}/turn/active == true`, `…/turn/phaseId == $phaseId` |
| `votes` | `state/stage == 'nomination'`, `state/voteId == $voteId`, `players/{uid}/alive == true` |
| `confirmVotes` | `state/stage == 'confirmation'`, `state/confirmId == $confirmId`, `players/{uid}/alive == true` |
| `spyVotes` | `state/status == 'accusation'`, `state/accusationId == $accusationId`, `state/suspectUid != auth.uid`, `players/{uid}` มีอยู่, `choice` เป็น `yes` หรือ `no` |

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน** แต่ละ path มีกรณีผ่าน 1 กรณี และกรณีปฏิเสธครบทุกเงื่อนไขในตาราง รวมถึงชาวบ้านส่งข้อความเข้า `teamChat`, คนตายโหวต, และคนนอกโหวต
- [ ] **Step 2: รัน** `npm test -- tests/rules` คาดว่า FAIL เฉพาะกรณีปฏิเสธ
- [ ] **Step 3: แก้ rules ตามตาราง**
- [ ] **Step 4: รัน** `npm test` คาดว่า PASS รวมถึงเทสเล่นจริงของ Task 1–3 ซึ่งพิสูจน์ว่า rules ใหม่ไม่ขวางการเล่นปกติ
- [ ] **Step 5: Commit** `fix: limit Werewolf and Spyfall writes to the active players`

---

### Task 6: หน้าแรก ลิงก์ และหน้าจอเมื่อเกิดข้อผิดพลาด

**Files:**
- Create: `src/shared/utils/routes.ts`, `src/shared/components/ErrorBoundary.tsx`, `tests/pages/home.test.tsx`, `tests/shared/routes.test.ts`
- Modify: `src/App.tsx:70-73`, `src/main.tsx`, `src/pages/Home.tsx`, `src/styles/app.css`

**Interfaces:**
- Produces: `parseRoomPath(pathname: string): string | null` คืน `null` เมื่อไม่ใช่ path ห้องหรือถอดรหัสไม่ได้
- Produces: `readRoomCodeInput(value: string): { code: string } | { error: string }` ใน `routes.ts`
- Produces: `ErrorBoundary` (class component) แสดง `เกิดข้อผิดพลาด`, ปุ่ม `ลองใหม่` (โหลดหน้าใหม่) และ `กลับหน้าแรก`

- [ ] **Step 1: เขียนเทสที่ยังไม่ผ่าน**

```ts
expect(parseRoomPath('/room/AB2C')).toBe('AB2C');
expect(parseRoomPath('/room/%E0%A4%A')).toBeNull();
expect(parseRoomPath('/create')).toBeNull();
expect(readRoomCodeInput(' ab2c ')).toEqual({ code: 'AB2C' });
expect(readRoomCodeInput('AB')).toEqual({ error: 'รหัสห้องมี 4 ตัว' });
expect(readRoomCodeInput('AB0C')).toEqual({ error: 'รหัสห้องไม่มีเลข 0, 1 และตัว I, O' });
```

  `Home` มี `<input` ที่มี label `รหัสห้อง` และปุ่ม `เข้าห้อง`; `ErrorBoundary.getDerivedStateFromError` ทำให้เรนเดอร์ข้อความข้างบนแทนลูก

- [ ] **Step 2: รัน** `npm test` คาดว่า FAIL
- [ ] **Step 3: เขียนตาม Interfaces** ช่องรหัสอยู่เหนือการ์ดเกมในหน้าแรก กด Enter ได้ ลิงก์ผิดรูปแบบไปหน้า 404 เดิม `main.tsx` ครอบ `App` ด้วย `ErrorBoundary`
- [ ] **Step 4: รัน** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` คาดว่า PASS
- [ ] **Step 5: Commit** `feat: join by room code and recover from render errors`

---

### Task 7: CI และ dependency

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `.github/workflows/deploy-pages.yml`, `package-lock.json`, `src/index.ts`, `README.md`
- Delete: `src/shared/hooks/usePlayers.ts`

- [ ] **Step 1: lockfile** เปลี่ยน `https://registry.npmmirror.com/` เป็น `https://registry.npmjs.org/` ทุกรายการ ค่า `integrity` ต้องไม่เปลี่ยนแม้แต่รายการเดียว (`git diff` มีเฉพาะบรรทัด `resolved`) แล้วรัน `npm ci --registry=https://registry.npmmirror.com` ให้ผ่าน npm จะสลับ host ให้เองในเครือข่ายนี้
- [ ] **Step 2: `ci.yml`** รันเมื่อ push branch ที่ไม่ใช่ `main` และ pull request: Node 22, `npm ci`, แล้ว lint, typecheck, test, build เป็นขั้นแยก ถ้าแผน Insider Task 7 ทำแล้ว เพิ่ม job ที่ติดตั้ง Temurin 25 และรัน `npm run test:rules`
- [ ] **Step 3: `deploy-pages.yml`** เพิ่ม lint, typecheck, test ก่อน `Build site` เพื่อให้ push ที่พังไม่ถูก deploy
- [ ] **Step 4: เก็บกวาดและเอกสาร** ลบ `usePlayers` ที่ไม่มีใครใช้ เพิ่มหัวข้อ "ทดสอบ" ใน README ที่มีคำสั่งเทสทั้งหมดและลิงก์ไป `docs/DEPLOY_RULES.md`
- [ ] **Step 5: รัน** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` คาดว่า PASS
- [ ] **Step 6: Commit** `ci: run lint, types and tests before deploying`

ไฟล์ CI จะพิสูจน์ได้จริงเมื่อ push branch ขึ้น GitHub ซึ่งต้องรอผู้ใช้สั่ง

---

### Task 8: เล่นจริงบน emulator

**ใช้คำอนุญาตเดียวกับแผน Insider Task 7** ถ้าไม่ได้รับอนุญาต ให้ข้ามและรายงานว่ายังไม่ได้ทดสอบ

**Files:**
- Create: `tests/e2e/werewolf-and-spyfall.mjs`

- [ ] **Step 1: รัน** `npm run test:rules` คาดว่า PASS ครบทุกไฟล์ใน `tests/rules`
- [ ] **Step 2: Werewolf 7 คน** คืนที่ 1 ถึงคืนที่ 2: หมาป่า 2 ตัวเลือกเหยื่อเดียวกัน, Seer เปิดการ์ดเห็นผล, โหวตกำจัด 1 คน, เริ่มคืนที่ 2 ได้ ทุกจอไม่มี error ใน console
- [ ] **Step 3: Spyfall 3 คน** Spy ที่ไม่ใช่ Host ทายสถานที่แล้วทุกจอเห็นผล และผู้เล่นหนึ่งคนตัดเน็ตแล้วต่อใหม่ กลับขึ้น online
- [ ] **Step 4: Commit** `test: play Werewolf and Spyfall against the emulator`
