# Unified room schema

เอกสารนี้อธิบายการแปลงข้อมูลห้องเดิมใน Spyfall, Insider และ Werewolf ไปเป็น type กลางที่ประกาศใน `src/shared/types/room.ts` โดยอ้างอิงโครงสร้างและ Firebase inventory จาก `docs/ANALYSIS.md`

## หลักการของ schema ใหม่

ข้อมูลทุกเกมยังอยู่ใต้ `rooms/{roomCode}` แต่ snapshot ที่ service layer ส่งให้แอปมีรูปแบบกลางดังนี้:

```text
Room
├─ code
├─ gameType
├─ hostUid
├─ createdAt
├─ players/{uid}
├─ state
├─ private/{uid}
└─ game-specific nodes
```

- `Room.gameType` เป็น discriminant หลัก: `spyfall`, `insider` หรือ `werewolf`
- `Room.state` เป็น `SpyfallState | InsiderState | WerewolfState`; แต่ละ type เป็น discriminated union ของ lifecycle state
- `public` เดิมไม่ถูกเก็บเป็น object ซ้อนใน model ใหม่: field lifecycle ถูกย้ายมาอยู่ใน `room.state`
- `private/{uid}` ยังคงแยกตามผู้เล่น แต่ payload ถูกจำกัดด้วย game-specific type
- map ทุกชนิดใช้ Firebase key เป็น key ของ `Record` จึงไม่เพิ่ม `uid` ซ้ำใน value
- timestamp ที่ legacy เขียนด้วย `Date.now()` ใช้ type `Timestamp` ซึ่งเป็น millisecond Unix timestamp (`number`)
- ค่า `null` ที่ RTDB ใช้เพื่อลบ node แปลงเป็น field ที่ไม่มี (`undefined`) ยกเว้น `SpyfallPrivateState.location` ซึ่ง `null` มีความหมายเชิงเกม

## Common room fields

| Field เดิม | Field ใหม่ | การแปลง |
|---|---|---|
| key `{roomCode}` ของ `rooms/{roomCode}` | `room.code` | service เติมจาก key ของ RTDB node; ไม่เขียนซ้ำเป็น child field |
| `rooms/{roomCode}/hostUid` | `room.hostUid` | คงค่า UID เดิม |
| `rooms/{roomCode}/public/gameType` | `room.gameType` | ย้ายขึ้นระดับ room และ normalize ค่าตามตาราง Game type |
| `rooms/{roomCode}/public/createdAt` | `room.createdAt` | ย้ายขึ้นระดับ room เพื่อไม่หายเมื่อเกม replace `public` ตอนเริ่มรอบ |
| `rooms/{roomCode}/players` | `room.players` | คง map ที่ key เป็น Firebase Auth UID และ normalize value เป็น `Player` |
| `rooms/{roomCode}/private` | `room.private` | คง map ที่ key เป็น UID; value ถูก narrow ตาม `gameType` |
| `rooms/{roomCode}/public` | `room.state` | แตก field ตาม state mapping ของแต่ละเกมด้านล่าง |

### Game type

| เกม | ค่าเดิม | ค่าใหม่ |
|---|---|---|
| Spyfall | `public.gameType = "spyfall"` | `room.gameType = "spyfall"` |
| Insider | `public.gameType = "insider-lite"` | `room.gameType = "insider"` |
| Werewolf | ไม่มี field ตอนสร้างห้อง | `room.gameType = "werewolf"` |

`insider-lite` เป็น persistence value ของ legacy เท่านั้น ไม่อยู่ใน `GameType` ใหม่ Adapter ที่อ่านห้องเดิมต้องแปลงค่านี้เป็น `insider` ก่อนคืน `InsiderRoom`

### Player

| Field เดิม | Field ใหม่ | หมายเหตุ/default ตอน normalize |
|---|---|---|
| key ของ `players/{uid}` | key ของ `room.players[uid]` | UID ไม่ซ้ำใน `Player` value |
| `name` | `name` | คงค่าเดิม |
| `isHost` | `isHost` | legacy non-host มักไม่มี field; ใช้ `false` |
| `connected` | `connected` | คงค่าเดิม; ถ้า snapshot เก่าขาดให้ใช้ `false` |
| `joinedAt` | `joinedAt` | คง timestamp แรก ห้าม overwrite ตอน rejoin |
| `assigned` | `assigned` | ถ้ายังไม่แจกบทบาทหรือ legacy ขาด field ให้ใช้ `false` |
| `alive` | `alive` | ใช้ใน `WerewolfPlayer`; ห้องใหม่เริ่ม `true`; Spyfall/Insider ไม่ต้องมี |
| `eliminatedBy` | `eliminatedBy` | `vote`, `night`, `werewolf` หรือ `lover`; `null` เดิมแปลว่าไม่มี field |
| `eliminatedAt` | `eliminatedAt` | timestamp; `null` เดิมแปลว่าไม่มี field |

## Spyfall mapping

### Public state

| Field เดิม | Field ใหม่ | State ที่ใช้ |
|---|---|---|
| `public.state` | `state.status` | `lobby`, `playing`, `accusation`, `result` |
| `public.roundId` | `state.roundId` | ทุก state หลังเริ่มรอบ |
| `public.roundNumber` | `state.roundNumber` | ทุก state |
| `public.duration` | `state.durationSeconds` | `lobby` และทุก state หลังเริ่มรอบ |
| `public.startedAt` | `state.startedAt` | `playing`, `accusation`, `result` |
| `public.endsAt` | `state.endsAt` | `playing`, `accusation`, `result` |
| `public.accusationId` | `state.accusationId` | required ใน `accusation`; optional ใน state ที่อาจ carry legacy field |
| `public.suspectUid` | `state.suspectUid` | required ใน `accusation`; optional เมื่อ legacy carry field |
| `public.accusedAt` | `state.accusedAt` | required ใน `accusation`; optional เมื่อ legacy carry field |
| `public.voteSummary.yes` | `state.lastVoteSummary.yes` | เก็บผล accusation ที่ไม่ผ่านแล้วกลับไป `playing` |
| `public.voteSummary.no` | `state.lastVoteSummary.no` | เช่นเดียวกัน |
| `public.winner` | `state.winner` | `spy` หรือ `citizens` ใน `result` |
| `public.resultText` | `state.resultText` | `result` |
| `public.endedAt` | `state.endedAt` | `result` |

### Private และ game-specific nodes

| Path/field เดิม | Field ใหม่ | Type |
|---|---|---|
| `private/{uid}/isSpy` | `private[uid].isSpy` | boolean discriminant |
| `private/{uid}/role` | `private[uid].role` | `SPY` เมื่อเป็น Spy; ชื่ออาชีพเมื่อไม่ใช่ Spy |
| `private/{uid}/location` | `private[uid].location` | `null` เมื่อเป็น Spy; ชื่อสถานที่เมื่อไม่ใช่ Spy |
| `private/{uid}/roundId` | `private[uid].roundId` | คงค่าเดิม |
| `private/{uid}/roundNumber` | `private[uid].roundNumber` | คงค่าเดิม |
| `private/{uid}/voteLocks/{accusationId}` | `private[uid].voteLocks[accusationId]` | ค่า `true` |
| `hostSecret.roundId` | `hostSecret.roundId` | คงค่าเดิม |
| `hostSecret.spyUid` | `hostSecret.spyUid` | คงค่าเดิม |
| `hostSecret.location` | `hostSecret.location` | คงค่าเดิม |
| `spyVotes/{accusationId}/{uid}/choice` | `spyVotes[accusationId][uid].choice` | `yes` หรือ `no` |
| `spyVotes/{accusationId}/{uid}/submittedAt` | `spyVotes[accusationId][uid].submittedAt` | คง timestamp |
| `spyGuess.uid` | `spyGuess.uid` | UID ของ Spy |
| `spyGuess.location` | `spyGuess.location` | location ที่ทาย |
| `spyGuess.roundId` | `spyGuess.roundId` | คงค่าเดิม |
| `spyGuess.submittedAt` | `spyGuess.submittedAt` | คง timestamp |

`spyVotes` และ `spyGuess` เป็น optional เพราะ legacy ลบ node ด้วย `null` ก่อนเริ่มรอบหรือ accusation ใหม่

## Insider

Insider เล่นเป็นแมตช์และไม่ได้ใช้โครงสร้างเดิมแล้ว type ทั้งหมดอยู่ใน `src/shared/types/insider.ts` กติกาอยู่ใน `src/games/insider/match.ts` และการอ่านเขียนอยู่ใน `src/shared/services/insiderService.ts`

### ลำดับของ `state.status`

`lobby` → `questioning` → `reveal` → `voting` → `roundResult` → รอบถัดไปหรือ `result` → `lobby`

ถ้าหาคำไม่เจอหรือ Host ข้ามรอบ จะไปจาก `questioning` ถึง `roundResult` เลย

### Path ในห้อง

| Path | ข้อมูล | อ่านได้ | เขียนได้ |
|---|---|---|---|
| `state` | สถานะรอบ, `match.masterOrder`, `match.scores` และผลของรอบ | ทุกคน | Host |
| `private/{uid}` | `role`, `roundId` และ `secretWord` เฉพาะ Master กับ Insider | เจ้าของ, Host | Host |
| `hostSecret` | คำลับทั้งแมตช์ และ Insider ของรอบ | Host | Host |
| `insiderSignals/{roundId}` | `true` เมื่อเจอคำ `false` เมื่อหาไม่เจอ | ทุกคน | Master ของรอบ ครั้งเดียวก่อนหมดเวลา |
| `insiderVotes/{voteId}/{uid}` | uid ของคนที่ถูกโหวต | Host | เจ้าของโหวต ครั้งเดียวก่อนหมดเวลา |
| `insiderVoteReceipts/{voteId}/{uid}` | `true` เมื่อโหวตแล้ว | ทุกคน | เจ้าของโหวต |

- เครื่อง Host ตัดสินรอบด้วย transaction ที่ `state` ก้อนเดียว ผลรอบกับแต้มรวมจึงเปลี่ยนพร้อมกันและนับซ้ำไม่ได้
- `match.scores` มีครบทุกคนรวมคนที่ได้ 0 และ rules ใช้เป็นรายชื่อผู้เล่นในแมตช์ ห้ามเก็บแต้มใต้ `players/{uid}` เพราะเจ้าของแก้เองได้
- Host มีสิทธิ์อ่านและเขียนทั้งห้อง โหมดนี้จึงต้องเชื่อใจ Host

## Werewolf mapping

### Public state envelope

Werewolf เดิมแยก lifecycle เป็น `public.status` และ `public.phase.state` ส่วน schema ใหม่เก็บทั้งคู่ใน `WerewolfState` เป็น `state.status` และ `state.phase` เพื่อรักษาความต่างระหว่าง coarse status กับ phase ย่อย

| Field เดิม | Field ใหม่ | หมายเหตุ |
|---|---|---|
| `public.status` | `state.status` | normalizeค่า v2/v3 ตามตาราง phase |
| `public.phase.state` | `state.phase` | discriminant หลักของ `WerewolfState` |
| `public.phase.night` | `state.night` | ทุก state ใหม่ต้องมีเลขคืน |
| `public.phase.phaseId` | `state.phaseId` | night/transition |
| `public.phase.step` | `state.step` | active night phase |
| `public.phase.total` | `state.total` | active night phase |
| `public.phase.duration` | `state.durationSeconds` | active night phase |
| `public.phase.morningDeaths` | `state.morningDeaths` | day; legacy เก็บเป็นชื่อผู้เล่น (`string[]`) |
| `public.phase.voteId` | `state.voteId` | vote, reveal, defense และ confirm |
| `public.phase.confirmId` | `state.confirmId` | confirm vote/reveal |
| `public.phase.startedAt` | `state.startedAt` | vote/defense/confirm |
| `public.phase.closedAt` | `state.closedAt` | vote reveal/result/confirm reveal/result |
| `public.phase.candidateUid` | `state.candidateUid` | defense และ confirm flow |
| `public.phase.score` | `state.score` | defense |
| `public.phase.defenseEndsAt` | `state.defenseEndsAt` | absolute deadline ของ defense |
| `public.phase.voteResult` | `state.voteResult` | `tie` หรือ normalized `eliminated` |
| `public.phase.firstBallots` | `state.firstBallots` | public ballot map `{ target }` |
| `public.phase.confirmBallots` | `state.confirmBallots` | public ballot map `{ choice }` |
| `public.phase.eliminated` | `state.eliminated` | confirm result |
| `public.phase.eliminatedName` | `state.eliminatedName` | v2 compatibility; flow ใหม่ควรใช้ `candidateUid` |
| `public.phase.eliminateCount` | `state.eliminateCount` | confirm result |
| `public.phase.pardonCount` | `state.pardonCount` | confirm result |
| `public.phase.roleRevealed` | `state.roleRevealed` | legacy variant นี้ใช้ `false` |
| `public.phase.gameOver` | `state.gameOver` | optional compatibility field |
| `public.phase.winner` | `state.winner` | game over หรือ special-win result |
| `public.phase.endedAt` | `state.endedAt` | automatic game over |
| `public.phase.reason` | `state.reason` | `no-wolf-side` หรือ `wolf-side-parity` |
| `public.phase.updatedAt` | `state.updatedAt` | day หลังจบ vote flow |

Legacy บาง transition replace `public.phase` โดยไม่ได้ใส่ `night` เช่น defense, confirm และ gameover ขณะที่ schema ใหม่กำหนด `state.night` ทุก variant Adapter ต้อง carry ค่า night จาก state ก่อนหน้า; สำหรับการ migrate snapshot เก่าที่ไม่มี history ต้องใช้ค่าคืนล่าสุดที่ Host เก็บไว้และไม่ควรเดาแบบเงียบ ๆ

### Phase value normalization

| `public.status` เดิม | `public.phase.state` เดิม | `state.status` ใหม่ | `state.phase` ใหม่ |
|---|---|---|---|
| `lobby` | `lobby` | `lobby` | `lobby` |
| `assigned` | `assigned` | `assigned` | `assigned` |
| `night` | `night-start` | `night` | `night_start` |
| `night` | `night` | `night` | `night` |
| `night` | `night-transition` | `night` | `night_transition` |
| `day` | `day` | `day` | `day` |
| `vote` | `vote` | `vote` | `vote` |
| `vote` | `vote_reveal` | `vote` | `vote_reveal` |
| `vote_result` | `vote_result` | `vote_result` | `vote_result` |
| `day` | `vote-result` (v2) | `vote_result` | `vote_result` |
| `defense` | `defense` | `defense` | `defense` |
| `confirm_vote` | `confirm_vote` | `confirm_vote` | `confirm_vote` |
| `confirm_vote` | `confirm_reveal` | `confirm_vote` | `confirm_reveal` |
| `confirm_result` | `confirm_result` | `confirm_result` | `confirm_result` |
| `gameover` | `gameover` | `gameover` | `gameover` |

### Private player state

| Path/field เดิม | Field ใหม่ | Type/หมายเหตุ |
|---|---|---|
| `private/{uid}/role/key` | `private[uid].role.key` | role key จาก category และ name คั่นด้วย vertical bar |
| `private/{uid}/role/name` | `private[uid].role.name` | ชื่ออังกฤษ |
| `private/{uid}/role/th` | `private[uid].role.th` | ชื่อไทย |
| `private/{uid}/role/cat` | `private[uid].role.cat` | category/faction |
| `private/{uid}/role/action` | `private[uid].role.action` | night action text |
| `private/{uid}/role/ability` | `private[uid].role.ability` | ability text |
| `private/{uid}/teammates[]` | `private[uid].teammates[]` | `{ uid, name }`; `null` จาก patch แปลว่าไม่มี field |
| `private/{uid}/resources/lastProtected` | `private[uid].resources.lastProtected` | UID เป้าหมายครั้งก่อน |
| `private/{uid}/resources/witchHealUsed` | `private[uid].resources.witchHealUsed` | boolean |
| `private/{uid}/resources/witchKillUsed` | `private[uid].resources.witchKillUsed` | boolean |
| `private/{uid}/resources/convertedToWerewolf` | `private[uid].resources.convertedToWerewolf` | field ที่ win/team/vote logic อ่าน |
| `private/{uid}/loverUid` | `private[uid].loverUid` | UID คู่รัก |
| `private/{uid}/loverName` | `private[uid].loverName` | ชื่อคู่รักสำหรับ UI |

### Turn state

| Field เดิม | Field ใหม่ | หมายเหตุ |
|---|---|---|
| `turn.active` | `turn.active` | boolean discriminant ร่วมกับ `turn.state` |
| `turn.state` | `turn.state` | `lobby`, `sleep`, `act`, `day`, `vote`, `eliminated` |
| `turn.night` | `turn.night` | เลขคืนเมื่อมี lifecycle แล้ว |
| `turn.phaseId` | `turn.phaseId` | night action phase |
| `turn.voteId` | `turn.voteId` | vote turn จาก v2 flow |
| `turn.role` | `turn.role` | safe role object ทุก fieldตามตาราง private role |
| `turn.action` | `turn.action` | action text ของรอบ |
| `turn.ability` | `turn.ability` | ability text |
| `turn.behavior.kind` | `turn.behavior.kind` | `werewolf`, `protect`, `seer`, `aura`, `role-reveal`, `find-seer`, `same-team`, `witch`, `cupid`, `generic` |
| `turn.behavior.targetCount` | `turn.behavior.targetCount` | จำนวน target |
| `turn.behavior.optional` | `turn.behavior.optional` | action ข้ามได้หรือไม่ |
| `turn.behavior.allowSelf` | `turn.behavior.allowSelf` | เลือกตัวเองได้หรือไม่ |
| `turn.behavior.prompt` | `turn.behavior.prompt` | prompt จาก `game-rules.js` |
| `turn.context.wolfTarget` | `turn.context.wolfTarget` | target UID สำหรับ Witch |
| `turn.context.wolfTargetName` | `turn.context.wolfTargetName` | target name สำหรับ UI |
| `turn.resources` | `turn.resources` | snapshot ของ `WerewolfResources` ตอนเริ่ม turn |
| `turn.excludedTargets` | `turn.excludedTargets` | UID ที่เลือกไม่ได้ |
| `turn.result` | `turn.result` | ข้อมูล Seer/Aura/Role reveal/Mentalist |
| `turn.ruleAudit` | `turn.ruleAudit` | marker `team-v3` จาก rule intel patch |

### Action, team communication และ vote nodes

| Path/field เดิม | Field ใหม่ | Type/หมายเหตุ |
|---|---|---|
| `actions/{night}/{phaseId}/{uid}/selected` | `actions[night][phaseId][uid].selected` | target UID array |
| `.../skipped` | `...skipped` | boolean |
| `.../saveWolfTarget` | `...saveWolfTarget` | optional v2 Witch field |
| `.../submittedAt` | `...submittedAt` | timestamp |
| `teamSignals/{night}/{phaseId}/{channel}/{uid}/target` | `teamSignals[night][phaseId][channel][uid].target` | target UID |
| `.../updatedAt` | `...updatedAt` | timestamp |
| `teamChat/{night}/{phaseId}/{channel}/{messageId}/senderUid` | `teamChat[night][phaseId][channel][messageId].senderUid` | sender UID |
| `.../text` | `...text` | ข้อความสูงสุด 80 ตัวตาม legacy UI |
| `.../createdAt` | `...createdAt` | timestamp |
| `votes/{voteId}/{uid}/target` | `votes[voteId][uid].target` | target UID |
| `votes/{voteId}/{uid}/submittedAt` | `votes[voteId][uid].submittedAt` | timestamp |
| `voteReceipts/{voteId}/{uid}` | `voteReceipts[voteId][uid]` | literal `true` |
| `confirmVotes/{confirmId}/{uid}/choice` | `confirmVotes[confirmId][uid].choice` | `eliminate` หรือ `pardon` |
| `confirmVotes/{confirmId}/{uid}/submittedAt` | `confirmVotes[confirmId][uid].submittedAt` | timestamp |
| `confirmReceipts/{confirmId}/{uid}` | `confirmReceipts[confirmId][uid]` | literal `true` |

`actions`, `teamSignals`, `teamChat`, `votes`, `voteReceipts`, `confirmVotes` และ `confirmReceipts` เป็น optional บน `WerewolfRoom` เพราะ node ยังไม่มีใน lobby และ RTDB อาจลบ node หลัง transition

## Type narrowing

Service และ component ที่รับ `Room` ใช้ type guards ตาม `gameType`:

```ts
if (isSpyfallRoom(room)) {
  room.state; // SpyfallState
  room.hostSecret; // SpyfallHostSecret | undefined
}

if (isInsiderRoom(room)) {
  room.state; // InsiderState
}

if (isWerewolfRoom(room)) {
  room.state; // WerewolfState
  room.actions; // WerewolfActions | undefined
}
```

เมื่อสร้างตัวแปรที่ทราบชนิดเกมอยู่แล้วให้ใช้ `GameRoom` ซึ่งเป็น union ของ `SpyfallRoom | InsiderRoom | WerewolfRoom`; TypeScript จะ narrow จาก `gameType` ได้โดยตรง ส่วน guards มีไว้สำหรับ boundary ที่ประกาศเป็น interface กลาง `Room`

## ขอบเขต migration

- Schema นี้ไม่เปลี่ยน Firebase Security Rules
- Firebase adapter ต้องอยู่ใน `src/shared/services/`; game logic รับ typed room/state และต้องไม่เรียก Firebase โดยตรง
- Loader ต้อง normalize legacy values ก่อน cast ห้ามใช้ `as Room` กับ raw RTDB snapshot โดยไม่ validate
- Type definitions ไม่มี `any`; unknown raw data ควรถูกตรวจใน adapter ด้วย runtime schema ก่อนแปลงเป็น type เหล่านี้
