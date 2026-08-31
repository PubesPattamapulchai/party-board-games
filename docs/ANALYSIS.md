# Legacy analysis: Spyfall, Insider, Werewolf

เอกสารนี้สรุปจากการอ่านไฟล์ทั้งหมดใน `spyfall/`, `insider/` และ `werewolf/` ณ วันที่ 31 สิงหาคม 2026 โดยข้าม `node_modules/`, `dist/` และ `build/` ตามขอบเขตงาน รวมทั้งหมด 56 ไฟล์ ทั้ง source, HTML, CSS, config, rules, เอกสาร และ regression script ที่อยู่ในสามโฟลเดอร์

> คำสำคัญ: ทั้งสามเกมใช้ **Firebase Realtime Database (RTDB)** ไม่ใช่ Firestore ดังนั้นคำว่า “room document” ในเอกสารนี้หมายถึง room node ที่ `rooms/{roomCode}` และ path ในตารางใช้ `{uid}`, `{roundId}` ฯลฯ เป็นตัวแปรแทนค่าจริง

## 1. ตารางเปรียบเทียบ 3 เกม

| หัวข้อ | Spyfall | Insider | Werewolf |
|---|---|---|---|
| Framework + version | ไม่มี framework/build tool; Vanilla HTML, CSS และ JavaScript ES modules | ไม่มี framework; Vanilla HTML, CSS และ JavaScript ES modules มี `package.json` เพื่อรัน `node --check` เท่านั้น และไม่ระบุ version ของแอป | ไม่มี framework/build tool; Vanilla HTML, CSS และ JavaScript ES modules มีทั้ง online host/player, offline solo และ hub |
| Firebase service | Firebase Web modular SDK **12.16.0** ผ่าน gstatic CDN; Anonymous Authentication + Realtime Database | Firebase Web modular SDK **12.16.0** ผ่าน gstatic CDN; Anonymous Authentication + Realtime Database | Firebase Web modular SDK **12.16.0** ผ่าน gstatic CDN; Anonymous Authentication + Realtime Database หลาย module เรียก `getApps()/getApp()` เพื่อลดการ init ซ้ำ แต่ยังมี Firebase bootstrap กระจายหลายไฟล์ |
| `gameType` ที่บันทึกจริง | `public.gameType = "spyfall"` | `public.gameType = "insider-lite"` | **ไม่ได้เขียน `gameType`** ตอนสร้างห้อง แม้ rules รองรับค่า `"werewolf"` |
| โครงสร้าง room โดยย่อ | `hostUid`, `public`, `players`, `private`, `hostSecret`, `spyVotes`, `spyGuess` | `hostUid`, `public`, `players`, `private`; word deck อยู่ใน browser ของ Host ไม่ได้อยู่ RTDB | `hostUid`, `public`, `players`, `private`, `actions`, `teamSignals`, `teamChat`, `votes`, `voteReceipts`, `confirmVotes`, `confirmReceipts` |
| Flow สร้างห้อง | Host anonymous sign-in → สุ่ม code 6 ตัวขึ้นต้น `S` → เช็ก `hostUid` ว่ายังไม่มี สูงสุด 10 ครั้ง → เขียน `hostUid`, `public`, Host player → ตั้ง presence → subscribe | Host anonymous sign-in → freeze word deck ลง `sessionStorage` → สุ่ม code 6 ตัวขึ้นต้น `I` → เช็ก collision สูงสุด 10 ครั้ง → เขียน `hostUid`, `public`, Host player → ตั้ง presence → subscribe | Host anonymous sign-in → สุ่ม code 5 ตัวโดยไม่มี prefix → เช็ก collisionสูงสุด 8 ครั้ง → เขียน `hostUid`, `public`, Host player → ตั้ง presence → subscribe; `index.html` ส่ง event ให้ `host-player-v2.js` ควบคุม online flow |
| Flow เข้าห้อง | ตรวจ code รูปแบบ `Sxxxxx` และตรวจ `hostUid`; อ่าน player เดิมเพื่อคง `joinedAt`; **ไม่ตรวจ `gameType`**; update player/presence แล้ว subscribe `public`, `players`, private ของตน | ตรวจ code `Ixxxxx`, `hostUid`, `public/gameType`, จำนวนผู้เล่นไม่เกิน 6; คง `joinedAt` เมื่อ rejoin; update presence แล้ว subscribe | active `player-core-v3.js` ตรวจ code ยาว 5 และ `hostUid`; **ไม่ตรวจ `gameType`/จำนวนคน**; update player แล้ว subscribe โดยเขียน `joinedAt` ใหม่ทุกครั้งที่เข้า ส่วน `player-v2.js` เก่าคง `joinedAt` |
| วิธีสุ่มบทบาท | สุ่ม location 1 แห่งด้วย `Math.random()`; Fisher–Yates shuffle ผู้เล่น; คนแรกเป็น Spy; shuffle รายชื่ออาชีพของ location แล้วแจก non-spy แบบวนรอบ | สร้าง pool `Master ×1`, `Insider ×1`, `Citizen ×(n-2)`; shuffle role pool และ player entries แล้วจับคู่; สุ่ม secret word จาก frozen deck ด้วย `Math.random()` | Host เลือก role pool ให้จำนวนตรงกับผู้เล่น; shuffle role pool และ player entries แยกกันแล้วจับคู่; คำนวณ teammates, resources และ turn state เพิ่มภายหลัง; solo mode มี assignment/local game state ของตัวเอง |
| Timer | เลือก 6/8/10/12 นาที; เขียน `public.endsAt` แล้วทุก client คำนวณจาก `Date.now()` ทุก 250 ms; Host เป็นผู้ตัดสิน timeout และเขียนผล | ไม่มี timer ในแอปโดยตั้งใจ; ใช้เป็น role/word cards แล้วจับเวลา ถาม-ตอบ และโหวตนอกจอ | Night role timer เป็น local countdown ฝั่ง Host (ค่า 5–180 วินาที, default 30) และเขียนเพียง `phase.duration`; defense timer 60 วินาทีใช้ `phase.defenseEndsAt` และ sync แบบ deadline; solo timer เป็น local countdown |
| Styling approach | custom `theme.css` ไฟล์เดียว, CSS variables, dark-blue theme, responsive Grid; ไม่มี CSS framework | custom `theme.css` ไฟล์เดียว, CSS variables, black/gold cards, responsive/animations/reduced-motion; ไม่มี CSS framework | กระจายที่สุด: inline CSS ใน `index.html`, `player.html`, `solo.html`, `premium-theme.css`, CSS ที่ JS inject และ `premium-effects.js`; ใช้ CSS variables, responsive, animation, SVG sigils/particles/ripple/tilt และ reduced-motion |

### โครงสร้าง room ที่พบจริง

#### Spyfall

```text
rooms/{roomCode}/
├─ hostUid
├─ public/
│  ├─ gameType: "spyfall"
│  ├─ state: lobby | playing | accusation | result
│  ├─ roundId, roundNumber, duration, startedAt, endsAt
│  └─ accusationId, suspectUid, winner, resultText, endedAt, ...
├─ players/{uid}/
│  └─ name, isHost?, connected, joinedAt, assigned
├─ private/{uid}/
│  └─ isSpy, role, location, roundId, roundNumber, voteLocks?
├─ hostSecret/
│  └─ roundId, spyUid, location
├─ spyVotes/{accusationId}/{uid}/
│  └─ choice, submittedAt
└─ spyGuess/
   └─ uid, location, roundId, submittedAt
```

`hostSecret` ทำให้ Host ตรวจคำตอบ/สรุปผลได้โดยไม่ต้อง subscribe private ของผู้เล่นทุกคน ส่วน `private/{uid}` ของ Spy ไม่มี location ที่ถูกต้องและใช้ `isSpy` แยกจาก role

#### Insider

```text
rooms/{roomCode}/
├─ hostUid
├─ public/
│  └─ gameType: "insider-lite", status, roundId, roundNumber,
│     createdAt, assignedAt
├─ players/{uid}/
│  └─ name, isHost?, connected, joinedAt, assigned
└─ private/{uid}/
   └─ role, roleTh, secretWord | null, roundId, roundNumber
```

Master และ Insider ได้ `secretWord`; Citizen ได้ `null` ส่วน word deck ทั้งชุดไม่ถูกส่งเข้า Firebase: deck ที่แก้ไขอยู่ใน `localStorage` ชั่วคราว และเมื่อสร้างห้องจะถูก normalize/freeze ไว้ใน `sessionStorage` ของ Host

#### Werewolf

```text
rooms/{roomCode}/
├─ hostUid
├─ public/
│  ├─ status
│  └─ phase/
│     └─ state, night, phaseId, step, total, duration,
│        voteId, confirmId, candidateUid, defenseEndsAt,
│        ballots/result/winner fields, ...
├─ players/{uid}/
│  └─ name, isHost?, connected, joinedAt, assigned, alive,
│     eliminatedBy, eliminatedAt
├─ private/{uid}/
│  ├─ role/{key, name, th, cat, action, ability, ...}
│  ├─ teammates[]
│  ├─ resources/{lastProtected, witchHealUsed, witchKillUsed, ...}
│  ├─ turn/{active, state, night, phaseId, role, action,
│  │        behavior, context, resources, excludedTargets, result, ...}
│  └─ loverUid, loverName
├─ actions/{night}/{phaseId}/{uid}
├─ teamSignals/{night}/{phaseId}/{channel}/{uid}
├─ teamChat/{night}/{phaseId}/{channel}/{messageId}
├─ votes/{voteId}/{uid}
├─ voteReceipts/{voteId}/{uid}
├─ confirmVotes/{confirmId}/{uid}
└─ confirmReceipts/{confirmId}/{uid}
```

ห้อง Werewolf ที่ legacy สร้างจริงยังไม่มี `public.gameType`; `channel` ที่ใช้อยู่คือ `werewolves` และ public ballots จะถูกเผยแพร่หลัง Host ปิดรอบ ไม่ใช่ระหว่างลงคะแนน

## 2. Firebase read/write inventory

Operation ในส่วนนี้หมายถึง RTDB `get`, `onValue`, `set`, `update`, `push` และ `onDisconnect(...).set(false)` ทุก path ที่ source เรียกใช้ การ anonymous sign-in ไม่มี database path จึงระบุแยกเป็น service behavior ไม่ใช่แถว read/write

### Spyfall

| Path | Operation | ผู้เรียกและวัตถุประสงค์ |
|---|---|---|
| `rooms/{candidate}/hostUid` | `get` | Host ตรวจ collision ก่อนสร้าง; Host อ่าน code ที่เก็บไว้เพื่อ restore; Player ตรวจว่าห้องมีอยู่ |
| `rooms/{roomCode}/hostUid` | `set` | Host บันทึกเจ้าของห้องเมื่อสร้าง |
| `rooms/{roomCode}/public` | `set`, `onValue` | Host สร้าง lobby; Host/Player subscribe lifecycle, round, timer และ result |
| `rooms/{roomCode}/players` | `onValue` | Host/Player subscribe รายชื่อและ connection state |
| `rooms/{roomCode}/players/{uid}` | `get`, `update` | Player ตรวจว่าเป็น rejoin แล้ว update name/presence; Host สร้างตัวเองและ mark online ตอน restore |
| `rooms/{roomCode}/players/{uid}/connected` | `onDisconnect().set(false)` | Host/Player ตั้ง disconnect presence |
| `rooms/{roomCode}/private/{uid}` | `onValue`; เขียนผ่าน root `update` | แต่ละ client อ่านการ์ดตนเอง; Host แจก `isSpy`, role, location และ round metadata |
| `rooms/{roomCode}/private/{uid}/voteLocks` | `update` | Player ล็อก accusation ที่โหวตแล้วใน private state |
| `rooms/{roomCode}/hostSecret` | `get`, `onValue`; เขียนผ่าน root `update` | Host preflight rules, subscribe คำตอบจริง และเขียน `spyUid`/location ตอนเริ่มรอบ |
| `rooms/{roomCode}/spyVotes` | `onValue`; `null` ผ่าน root `update` | Host ดูคะแนนทุก accusation และล้างก่อนเริ่มรอบ/เริ่มกล่าวหา |
| `rooms/{roomCode}/spyVotes/{accusationId}/{uid}` | `set` | Host/Player ส่ง yes/no หนึ่งครั้ง |
| `rooms/{roomCode}/spyGuess` | `onValue`, `set`; `null` ผ่าน root `update` | Host ฟังคำตอบของ Spy; Spy (รวม Host ถ้าเป็น Spy) ส่ง location guess; ล้างตอนเริ่มรอบ |
| `rooms/{roomCode}` | multi-location `update` | แจก private cards, mark assigned, เขียน `hostSecret`, เริ่มรอบ, เปิด/ยกเลิก accusation และปิดรอบพร้อมผล |

ไม่มีการใช้ `push`, `remove` หรือ transaction ใน Spyfall

### Insider

| Path | Operation | ผู้เรียกและวัตถุประสงค์ |
|---|---|---|
| `rooms/{candidate}/hostUid` | `get` | Host ตรวจ collision และ restore ห้อง; Player ตรวจว่าห้องมีอยู่ |
| `rooms/{roomCode}/hostUid` | `set` | Host บันทึกเจ้าของห้อง |
| `rooms/{roomCode}/public/gameType` | `get` | Host ตรวจห้องตอน restore; Player ปฏิเสธห้องที่ไม่ใช่ `insider-lite` |
| `rooms/{roomCode}/public` | `set`, `onValue`; เขียนผ่าน root `update` | สร้าง lobby; Host/Player subscribe status/round; update เป็น `ready` ตอนแจกบทบาท |
| `rooms/{roomCode}/players` | `get`, `onValue` | Player ตรวจเพดาน 6 คน; Host/Player subscribe รายชื่อ |
| `rooms/{roomCode}/players/{uid}` | `get`, `update` | Host สร้างตัวเอง; Player อ่านของเดิมเพื่อคง `joinedAt` แล้ว update name/presence |
| `rooms/{roomCode}/players/{uid}/connected` | `onDisconnect().set(false)` | ตั้ง disconnect presence ตอนสร้าง/เข้าห้อง |
| `rooms/{roomCode}/private/{uid}` | `onValue`; เขียนผ่าน root `update` | แต่ละ client รวมถึง Host อ่านเฉพาะการ์ดตัวเอง; Host แจก role และ secret word ตามสิทธิ์ |
| `rooms/{roomCode}` | multi-location `update` | เขียน private cards ทุกคน, `players/{uid}/assigned` และ public round/status พร้อมกัน |

ไม่มี Firebase write สำหรับ word deck, timer, vote หรือ score และไม่มี `push`, `remove` หรือ transaction ใน Insider

### Werewolf

Werewolf มี active v3 ที่โหลดจาก `host-player-v2.js`/`player-core-v3.js` ร่วมกับ guard modules และยังเก็บ `player-v2.js` ซึ่งไม่ถูก `player.html` โหลดไว้ ตารางรวม path ของทั้งสองรุ่น; แถวที่ระบุ “v2 เก่า” ไม่มีผลใน runtime ปัจจุบัน

| Path | Operation | ผู้เรียกและวัตถุประสงค์ |
|---|---|---|
| `rooms/{candidate}/hostUid` | `get` | Host ตรวจ collision/restore; Player v3 และ v2 เก่าตรวจว่าห้องมีอยู่ |
| `rooms/{roomCode}/hostUid` | `set` | Host บันทึกเจ้าของห้อง |
| `rooms/{roomCode}/public` | `set`, `get`, `onValue`; เขียนผ่าน root `update` | สร้าง lobby, subscribe phase, refresh state, เริ่ม night/day/vote/defense/result/gameover; `night-guard-v3`, `rule-intel-v3`, `game-state-v3` อ่านร่วม |
| `rooms/{roomCode}/public/phase` | `update` | vote v3 เปลี่ยนเป็น `vote_reveal` และ `confirm_reveal` |
| `rooms/{roomCode}/public/phase/state` | `onValue` | `player-vote-guard-v3` บังคับ UI ตาม vote phase |
| `rooms/{roomCode}/players` | `get`, `onValue` | Host และ rule/win/vote modules อ่าน/subscribe roster; Player subscribe สถานะผู้เล่น |
| `rooms/{roomCode}/players/{uid}` | `update`; เขียนผ่าน root `update` | สร้าง/เข้าห้อง, ตั้ง assigned/alive, บันทึก elimination และ lover cascade; active v3 เขียน `joinedAt` ใหม่ทุก join |
| `rooms/{roomCode}/players/{uid}/connected` | `onDisconnect().set(false)` | Host/Player presence |
| `rooms/{roomCode}/private` | `get`, `onValue`; เขียนผ่าน root `update` | Host และ host-side rule/win modulesอ่าน private ของทุกคน; assignment สร้าง private envelope ทุกคน |
| `rooms/{roomCode}/private/{uid}` | `onValue`; เขียนผ่าน root `update` | Player อ่าน role/teammates/resources/turn ของตัวเอง; Host เขียน role และ Cupid lover fields |
| `rooms/{roomCode}/private/{uid}/role/name` | `onValue` | `player-vote-guard-v3` บังคับ Pacifist/Villager Idiot |
| `rooms/{roomCode}/private/{uid}/turn` | `onValue`, `update`; เขียนผ่าน root `update` | Player pack guard ฟัง active werewolf turn; Host publish sleep/act/day/vote/eliminated และเขียนผลข้อมูล role |
| `rooms/{roomCode}/private/{uid}/resources` | `update` | Host บันทึก last protected และการใช้ยาของ Witch |
| `rooms/{roomCode}/actions/{night}/{phaseId}` | `get`, `onValue` | Host อ่าน/subscribe night actions; night guard ตรวจ wolf tie; rule intel คำนวณ Mentalist |
| `rooms/{roomCode}/actions/{night}/{phaseId}/{uid}` | `set` | Player/Host ส่ง target, skipped และ metadata; v2 เก่าเพิ่ม `saveWolfTarget` |
| `rooms/{roomCode}/teamSignals/{night}/{phaseId}/{channel}` | `onValue` | Werewolf team subscribe consensus signal |
| `rooms/{roomCode}/teamSignals/{night}/{phaseId}/{channel}/{uid}` | `set` | ผู้เล่นส่ง/เปลี่ยน target signal ของตน |
| `rooms/{roomCode}/teamChat/{night}/{phaseId}/{channel}` | `onValue`, `push` | Werewolf team subscribe chat และสร้าง message id |
| `rooms/{roomCode}/teamChat/{night}/{phaseId}/{channel}/{messageId}` | `set` | เขียนข้อความ, sender และ timestamp |
| `rooms/{roomCode}/votes/{voteId}` | `get`; `onValue` ใน host v2 เก่า | Host v3 อ่าน ballot หลังปิดรอบ; host v2 เก่าเปิด realtime tally |
| `rooms/{roomCode}/votes/{voteId}/{uid}` | `get`; `set` ใน v2 เก่า; เขียนผ่าน root `update` ใน v3 | Player restore vote lock; Host/Player ส่ง first ballot |
| `rooms/{roomCode}/voteReceipts/{voteId}` | `get`, `onValue` | Host v3 แสดงจำนวนผู้ส่งและตรวจความครบก่อนเปิด ballot |
| `rooms/{roomCode}/voteReceipts/{voteId}/{uid}` | เขียนผ่าน root `update` | Host/Player v3 ส่ง receipt พร้อม ballot แบบ multi-location update |
| `rooms/{roomCode}/confirmVotes/{confirmId}` | `get` | Host อ่าน confirm ballots หลังปิดรอบ |
| `rooms/{roomCode}/confirmVotes/{confirmId}/{uid}` | `get`; เขียนผ่าน root `update` | Player restore confirm lock; Host/Player ส่ง eliminate/pardon |
| `rooms/{roomCode}/confirmReceipts/{confirmId}` | `get`, `onValue` | Host แสดงจำนวนผู้ส่งและตรวจความครบ |
| `rooms/{roomCode}/confirmReceipts/{confirmId}/{uid}` | เขียนผ่าน root `update` | ส่ง receipt พร้อม confirm ballot |
| `rooms/{roomCode}` | multi-location `update` | assignment, phase transition, night turn fan-out, team intel patch, vote state, result และ automatic win state |

ไม่มี `remove` หรือ transaction ใน Werewolf การสร้างห้องทุกเกมใช้รูปแบบ `get` เพื่อตรวจ collision แล้วจึง `set` ซึ่งไม่ใช่ atomic reservation

## 3. โค้ดซ้ำที่ควรยกไป `shared/`

| สิ่งที่ซ้ำ | พบใน | ควรยกไป | ขอบเขตที่เสนอ |
|---|---|---|---|
| Firebase config, `initializeApp`, Anonymous Auth, `getDatabase` | ทั้ง 3 เกม และซ้ำหลาย module ใน Werewolf | `src/lib/firebase.ts` | export singleton `app`, `auth`, `database` เพียงจุดเดียว; ทุก service import จากไฟล์นี้ |
| สร้าง `rooms/{roomCode}/...` ref/path | ทั้ง 3 เกม | `src/shared/services/roomService.ts` | typed `roomRef`, `roomChildRef`, create/restore/join และ game-type assertion; ห้ามให้ game logic เรียก Firebase ตรง |
| สุ่ม room code + loop ตรวจ collision | ทั้ง 3 เกม | `src/shared/utils/roomCode.ts` และ `roomService.ts` | pure generator ใช้ alphabet ที่ไม่สับสนและ `crypto.getRandomValues`; service รับผิดชอบตรวจ/จอง code |
| Anonymous sign-in และ retry/connection UI | ทั้ง 3 เกม | `src/shared/services/authService.ts`, `src/shared/hooks/useFirebaseConnection.ts` | คืน typed session state และ error state โดยไม่ผูกกับ DOM |
| Player join/rejoin, local room/name, Host restore | ทั้ง 3 เกม | `src/shared/services/roomService.ts`, `src/shared/utils/roomSession.ts` | validate `gameType`, รักษา `joinedAt`, แยก storage key ตามเกม, คืน typed result/error |
| Presence `connected: true` + `onDisconnect(false)` | ทั้ง 3 เกม | `src/shared/services/presenceService.ts` | ฟังก์ชัน `connectPlayerPresence()` และ disposer; ใช้ schema เดียว |
| Subscribe `public`, `players`, `private/{uid}` | ทั้ง 3 เกม | `src/shared/services/roomSubscriptionService.ts` และ `src/shared/hooks/useRoomSubscription.ts` | รวม unsubscribe ทุก listener และ expose typed snapshots |
| Fisher–Yates `shuffle` และ random pick | ทั้ง 3 เกม | `src/shared/utils/random.ts` | pure, injectable RNG เพื่อทดสอบซ้ำได้; game-specific assignment ยังอยู่ `src/games/*` |
| player list, online dot, room code/copy link, secret-card reveal/hide | ทั้ง 3 เกม | `src/shared/components/PlayerList`, `PresenceBadge`, `RoomCodePanel`, `SecretCard` | component กลางรับ theme/labels ผ่าน props; ไม่ย้าย role-specific content มารวม |
| countdown จาก deadline | Spyfall + Werewolf defense | `src/shared/hooks/useCountdown.ts` และ `src/shared/components/CountdownTimer` | รับ `endsAt` และ clock provider; ไม่เขียน Firebaseเอง |
| ส่ง ballot แบบ one-write-per-user | Spyfall + Werewolf | `src/shared/services/voteService.ts` | primitive สำหรับ write ballot/receipt/subscribe progress; tally/unanimity/role modifiers เป็น pure logic ของแต่ละเกม |
| HTML escaping helper `esc`/`escapeHtml` | ทั้ง 3 เกม | ไม่จำเป็นถ้า target renderer escape text อัตโนมัติ; มิฉะนั้น `src/shared/utils/escapeHtml.ts` | ห้ามใช้ helper นี้แทน sanitization เมื่อ render rich HTML |
| toast/status/clipboard share-link fallback | อย่างน้อย 2 เกม | `src/shared/components/Toast`, `ConnectionStatus`, `ShareRoomButton` | รวม Web Share/Clipboard/prompt fallback ใน component เดียว |
| local UI timer, speech, audio, Wake Lock | หลัก ๆ Werewolf แต่ timer patternซ้ำ Spyfall | `src/shared/hooks/useWakeLock.ts`, `useSpeechSynthesis.ts`, `useAudioCue.ts` | ยกเฉพาะ browser capability ที่ generic; night narration orchestrationคงไว้ใน Werewolf |
| Common room/player types | ทั้ง 3 เกม | `src/shared/types/room.ts` | discriminated union ด้วย `gameType`; base player และ public metadataร่วม แต่ private payload เป็น game-specific type |

สิ่งที่ **ไม่ควร** ยกเป็น shared คือ role assignment, เงื่อนไขชนะ, night-action resolution, Spyfall accusation unanimity และ Insider word visibility เพราะเป็น pure domain logic คนละกติกา ควรอยู่ใน `src/games/spyfall`, `src/games/insider` และ `src/games/werewolf` ตามลำดับ

## 4. จุดขัดแย้งที่ต้องตัดสินใจ

| ประเด็น | สิ่งที่ legacy ทำต่างกัน | ข้อเสนอ | เหตุผล/ผลกระทบ |
|---|---|---|---|
| Firebase product | โค้ดทั้งหมดเป็น RTDB แต่เอกสารโครงการยังเปิดไว้ว่า Firestore หรือ RTDB | เลือก **Realtime Database** | schema, realtime listeners และ rules ทั้งหมดสร้างมาบน RTDB อยู่แล้ว การย้าย Firestoreไม่ใช่ consolidation แต่เป็น data-layer rewrite |
| ตำแหน่ง/ค่าของ `gameType` | Spyfall=`public.gameType: "spyfall"`; Insider=`"insider-lite"`; Werewolf ไม่มี | ใช้ `rooms/{code}/public/gameType` ให้ครบทุกห้อง โดยค่าปลายทางเป็น `"spyfall"`, `"insider"` หรือ `"werewolf"` | path นี้เข้ากับ rules ปัจจุบันมากที่สุดและทำ discriminated union ได้ อย่างไรก็ดี rules เดิมของ Insiderตรวจ `insider-lite`; เนื่องจากห้ามแก้ rules ให้ persistence codec รองรับค่า legacy นี้ก่อน และค่อยเปลี่ยนเป็น `insider` ใน migration ที่แก้ rules ได้พร้อมกัน |
| รูปแบบ room code | `S`+5, `I`+5, Werewolf 5 ตัวไม่มี prefix | ระยะยาวใช้ code 6 ตัวรูปแบบเดียว ไม่ encode เกมใน prefix และ route ด้วย `public.gameType` | เว็บเดียวไม่ควรผูก routing กับรูป code; namespace และ validationเป็นชุดเดียว อ่านง่ายด้วย alphabet ตัด `0/O/1/I`; ต้องรองรับ code เดิมระหว่าง migration |
| การจอง room code | ทุกเกม `get` แล้ว `set` แยกคำสั่ง | ให้ `roomService.createRoom()` ทำ atomic create ด้วย transaction/conditional write ที่ policy รองรับ | ลด race ที่ Host สองคนได้ candidate เดียวกัน; ต้องตรวจว่า rules ปัจจุบันอนุญาต transaction โดย **ไม่แก้ rules ในงานนี้** |
| Player schema | `isHost` ไม่มีใน non-host, `alive` มีเฉพาะ Werewolf, Werewolf v3 เขียน `joinedAt` ซ้ำ | ใช้ base `{name, isHost, connected, joinedAt}` ทุกเกม; `assigned` และ Werewolf lifecycleเป็น typed optional/game-specific fields; ตั้ง `joinedAt` เฉพาะครั้งแรก | รายชื่อ/presence component ใช้ร่วมกันได้และลำดับเข้าห้องไม่เปลี่ยนเมื่อ reconnect |
| Host presence หลัง restore | Spyfall mark Host online และลงทะเบียน `onDisconnect` ใหม่; Insider/Werewolf restore listener อย่างเดียว | ให้ restore ทุกเกมเรียก `presenceService.connectPlayerPresence()` เสมอ | ป้องกัน Host ที่ reload แล้วแสดง offline ค้างทั้งที่กลับเข้าห้องสำเร็จ |
| Join validation | Insider ตรวจ `gameType` และ capacity; Spyfall/Werewolf ตรวจเพียง host/code | ทุก join ต้องอ่านและเทียบ `public.gameType`; min/max players เป็น pure config ต่อเกม | ป้องกันเข้าผิดเกมเมื่อ code format รวมกัน และให้ error สอดคล้องกัน |
| Lifecycle naming | Spyfall ใช้ `public.state`; Insiderใช้ `public.status`; Werewolfใช้ `status` + nested `phase.state` | ใช้ `public.status` เป็น coarse lifecycle ร่วม และ `public.phase` เป็น discriminated game-specific state | UI ส่วน Lobby/Room ใช้ status กลางได้ โดยไม่บังคับ phase รายละเอียดของทุกเกมให้เหมือนกัน |
| Private assignment shape | Spyfallใช้ scalar role/isSpy/location; Insiderใช้ role string/secretWord; Werewolfใช้ role object/resources/turn | สร้าง `PrivateGameState` เป็น discriminated union ไม่สร้าง “mega schema” | ได้ strict TypeScript โดยไม่ทำให้ทุกเกมมี field ว่างจำนวนมาก และลดโอกาสอ่าน secret ผิดชนิด |
| Host access to secrets | Insiderอ่าน private ตัวเองเท่านั้น; Spyfallอ่านตัวเอง+`hostSecret`; Werewolf Host subscribe `private` ทั้งก้อน | จำกัด subscription ให้แคบที่สุด; แยก resolver ที่ต้องใช้ข้อมูลทุกคนออกจาก UI และพิจารณา trusted backend ในระยะถัดไป | Host browser ของ Werewolfถือ secret ทุกคนใน memory จึงตรวจผ่าน DevTools ได้ แม้ UI ไม่แสดง; client-only architectureป้องกัน Hostโกงไม่ได้เต็มรูปแบบ |
| Timestamp/clock | ทุกเกมใช้ client `Date.now()`; Spyfall/defense sync ด้วย absolute deadline, Werewolf night timer decrement local | ใช้ server timestamp สำหรับ created/joined/submitted audit fields และ deadline model `{startedAt, endsAt, pausedAt?, remainingMs?}` สำหรับ timer ที่ต้อง sync | ลด clock skew; Werewolf pause/resume ต้องมี state ชัดเจน ส่วน Insiderคง `timer: none` ได้ |
| Randomness | ทุกเกมใช้ `Math.random()` | injectable RNG ใน pure functions และใช้ `crypto.getRandomValues()` ใน production | ทดสอบ assignment แบบ deterministic ได้และลด bias/การเดาง่าย ไม่ควรผูก RNG กับ Firebase service |
| Insider word deck persistence | deck ถูก freeze ใน `sessionStorage`; refresh tab/session loss อาจทำ Hostเริ่มรอบต่อไม่ได้ | ระยะสั้นคง local-only เพื่อไม่เปิดเผยคำและเพิ่ม recovery warning/export; ถ้าจะ persist ใน RTDB ต้องออกแบบ host-only path/rules ในงาน migrationแยก | การเขียน deck ลง public/private เดิมอาจรั่วคำหรือถูก rules ปฏิเสธ และข้อกำหนดห้ามแก้ rules ในงานนี้ |
| Werewolf module generations | `host-player-v2.js` ยังเป็นแกน online แต่ vote/night/rules v3 patch พฤติกรรม; `player-v2.js` ไม่ถูกโหลด | ย้าย behavior ที่ยืนยันแล้วเป็น TypeScript modules ชุดเดียวและมี explicit entrypoint; เก็บ legacy read-onlyจน parity tests ผ่าน | ลด duplicate listeners/initializers และความเสี่ยง v2/v3 ทำงานซ้อน; regression script ที่มีอยู่ควรถูกแปลงเป็น tests |
| จำนวนผู้เล่น | Spyfallขั้นต่ำ 3; Insider 3–6; Werewolf online guardยอม 2 แต่ข้อความ/hub บางส่วนสื่อ 3+ | เก็บ constraints เป็น config ต่อเกม และตัดสิน Werewolfขั้นต่ำให้ชัด (เสนอ 3 สำหรับ social play) | ไม่ควรบังคับเลขเดียวให้ทุกเกม; validation ต้องตรงกันทั้ง Host, Player และ UI copy |
| Styling | Spyfall/Insiderมี theme fileเดียว; Werewolfมี inline/dynamic CSS จำนวนมาก | สร้าง shared design tokens/layout primitives แล้วให้แต่ละเกม override CSS variables; เลือก styling stackเดียวหลัง stackหลักถูกกำหนด | รักษาเอกลักษณ์เกมโดยไม่ทำสำเนา layout/status/card styles และลด specificityจาก injected CSS |
| Firebase initialization | แต่ละเกมและหลาย Werewolf modules bootstrap เอง | บังคับ import จาก `src/lib/firebase.ts` เท่านั้น | ตรงกับ hard constraint, ลด config drift และทำ emulator/testingง่ายขึ้น |

### ความเสี่ยงเชิงกติกาที่ควรปิดก่อนย้าย Werewolf

- `vote-flow-v3.js` ยกเลิกการกำจัด Prince ทุกครั้งที่ถูกโหวต ไม่พบ flag ว่าใช้ความสามารถแล้ว จึงดูเหมือนป้องกันได้ไม่จำกัดรอบ
- night flow มี role จำนวนมาก แต่ automated behavior ครอบคลุมเพียงบางกลุ่ม; `rule-audit-v3.js` ถูกสร้างมาเพื่อรายงานช่องว่างนี้เอง จึงไม่ควรถือว่าทุก role resolve อัตโนมัติ
- `night-guard-v3.js` เปลี่ยน wolf vote tie ให้หยุดรอ Hostตัดสิน ขณะที่ v2 `majority()` เคยสุ่มผู้ชนะเมื่อเสมอ ต้องเลือกกติกาเดียว; เสนอคง v3 เพราะ deterministic และผู้เล่นอธิบายผลได้
- automatic win ใน `game-state-v3.js` งดตัดสินเมื่อมี special-win role เพื่อเลี่ยงผลผิด แต่ทำให้ Hostต้องจบเกมเอง ควรแยก win evaluators เป็น pure rules ที่มี test ต่อ role
- vote v3 เก็บ ballot สาธารณะไว้ใน `public.phase` หลัง reveal แม้ระหว่างลงคะแนนจะซ่อนอยู่ ต้องยืนยันว่า product ต้องการเปิดว่าใครโหวตใคร หรือเปิดเฉพาะ tally

## 5. ฟีเจอร์ที่มีเฉพาะบางเกม

| ฟีเจอร์ | Spyfall | Insider | Werewolf |
|---|:---:|:---:|:---:|
| Role/location card และ location guess ของ Spy | ✓ | — | — |
| กล่าวหา + ต้องโหวตเห็นชอบเป็นเอกฉันท์ (ไม่นับผู้ถูกกล่าวหา) | ✓ | — | — |
| synchronized round deadline และ Host timeout result | ✓ | — | เฉพาะ defense deadline |
| ปรับแต่ง word deck ขนาดใหญ่และ freeze deck ต่อห้อง | — | ✓ | — |
| Web Share API สำหรับแชร์ลิงก์ (พร้อม fallback) | — | ✓ | — |
| แอปตั้งใจให้ถาม-ตอบ/จับเวลา/โหวตแบบออฟไลน์ | — | ✓ | — |
| offline pass-and-play solo mode | — | — | ✓ |
| role library/configurator ขนาดใหญ่, presets และ balance indicator | — | — | ✓ |
| automated night sequence และ player night actions | — | — | ✓ |
| Werewolf pack target signals + private team chat | — | — | ✓ |
| hidden first ballot + receipt + defense + confirm ballot | — | — | ✓ |
| role-specific vote modifiers (Mayor, Pacifist, Villager Idiot, Prince, Tanner) | — | — | ✓ |
| elimination, lover cascade และ automatic faction win guard | — | — | ✓ |
| speech synthesis, audio cues, Fullscreen และ Wake Lock | — | — | ✓ |
| premium particles/ripple/tilt/SVG role sigils | — | — | ✓ |
| rule-coverage audit/regression script | — | — | ✓ |

รายละเอียดเด่นรายเกม:

- **Spyfall:** มี host-side rules preflight ผ่านการอ่าน `hostSecret`, ตัวเลือกเวลา 6/8/10/12 นาที, สถานะ accusation แยกจาก playing และเส้นทางชนะสองแบบของ Spy คือรอดจากการกล่าวหาหรือทาย location ถูก
- **Insider:** เน้น privacy/simple companion มากที่สุด—Hostเห็นเฉพาะ private card ของตน และไม่มี gameplay writes หลังแจกการ์ดนอกจากเริ่มรอบใหม่; มีคลังคำภาษาไทยขนาดใหญ่ที่แก้ไขได้
- **Werewolf:** เป็นเกมเดียวที่ทำหน้าที่ moderator เกือบเต็มวงจร มี night action resolution, team knowledge, two-stage voting, player elimination และ win detection; `hub.html` ยังเป็น prototype ของ shell รวมเกมและมี route ไป solo/online modes

## ข้อสรุปสำหรับการรวมเป็นเว็บเดียว

ฐานร่วมที่เหมาะที่สุดคือ **TypeScript strict + Firebase RTDB service layer กลาง** โดยคง room root เป็น `rooms/{roomCode}` และใช้ `public.gameType` เป็น discriminator ทุกห้อง งานย้ายควรเริ่มจาก Firebase singleton, typed room/player schema, join/presence/subscription service และ random/deadline utilities ก่อน จากนั้นจึงย้าย pure game logic แยกเกม วิธีนี้ใช้โค้ดร่วมได้มากโดยไม่ทำให้ secret model และกติกาของสามเกมปะปนกัน

การวิเคราะห์นี้ไม่ได้แก้ Firebase Security Rules และไม่ได้เสนอให้เขียน secret ใหม่ลง path ใดจนกว่าจะตรวจ compatibility กับ rules ที่ deploy อยู่จริง
