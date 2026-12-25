# Party Board Games

เว็บรวมเกม Social Deduction สำหรับเล่นร่วมกันบนมือถือ ประกอบด้วย **Spyfall**, **Insider** และ **Werewolf** ทุกเกมใช้ Firebase project และ namespace ห้องเดียวกันที่ `rooms/{roomCode}` โดยแยกชนิดเกมด้วย `gameType`

## Stack

- React 19 + TypeScript 6 (strict)
- Vite 8
- Firebase Web SDK 12
- Firebase Anonymous Authentication
- Firebase Realtime Database
- CSS แบบ mobile-first โดยไม่ใช้ UI framework

## Setup

ต้องใช้ Node.js 22.13 ขึ้นไป และ Firebase project ที่เปิด Anonymous Authentication กับ Realtime Database แล้ว

```bash
npm install
copy .env.example .env
```

บน macOS/Linux ใช้ `cp .env.example .env` แทน จากนั้นเติมค่าจาก Firebase Console ลงใน `.env` โดยไม่ commit ไฟล์นี้

## Environment variables

| Variable | Firebase config field |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_DATABASE_URL` | `databaseURL` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

Firebase ถูก initialize เพียงครั้งเดียวใน `src/lib/firebase.ts` ส่วนการอ่านและเขียนห้องทั้งหมดอยู่ใน `src/shared/services/roomService.ts`

## วิธีรัน

```bash
npm run dev
```

เปิด URL ที่ Vite แสดงใน terminal เส้นทางหลักคือ:

- `/` — เลือกเกม
- `/create?game=spyfall` — สร้างห้อง โดยเปลี่ยนค่าเป็น `insider` หรือ `werewolf` ได้
- `/room/:roomCode` — เข้าห้อง รอผู้เล่น และเปิดเกมตาม `room.gameType`

ตรวจคุณภาพและสร้าง production bundle:

```bash
npm run lint
npm run typecheck
npm run build
npm run preview
```

## ทดสอบ

| คำสั่ง | ทดสอบอะไร |
|---|---|
| `npm test` | กติกา, service, หน้าจอ และ rules กับฐานข้อมูลจำลองในหน่วยความจำ |
| `npm run test:e2e` | เล่นทั้งสามเกมใน Microsoft Edge หลายหน้าต่าง โดยไม่แตะ Firebase จริง |
| `npm run test:rules` | rules ชุดเดียวกันกับ Firebase emulator ต้องมี JDK 25 ขึ้นไป |

GitHub Actions รัน lint, typecheck, เทส และ emulator ทุกครั้งที่ push branch อื่นนอกจาก `main` และรัน lint, typecheck กับเทสอีกครั้งก่อน deploy

เมื่อแก้ `firebase.rules.json` ต้องนำไปใส่ใน Firebase เอง ดูขั้นตอนใน [docs/DEPLOY_RULES.md](docs/DEPLOY_RULES.md)

เมื่อ deploy ต้องตั้งค่า hosting ให้ fallback path ที่ไม่พบกลับมาที่ `index.html` เพื่อให้ `/room/:roomCode` เปิดตรงหรือ refresh ได้

## โครงสร้างโปรเจกต์

```text
src/
├─ games/
│  ├─ spyfall/             # UI, pure logic และข้อมูลสถานที่
│  ├─ insider/             # UI, pure logic และคลังคำ
│  └─ werewolf/            # UI, state machine, pure logic และบทบาท
├─ lib/
│  └─ firebase.ts          # Firebase singleton
├─ pages/
│  ├─ Home.tsx             # เลือกเกม
│  ├─ CreateRoomPage.tsx   # สร้างห้อง
│  ├─ Lobby.tsx            # ห้องรอร่วมทุกเกม
│  └─ Room.tsx             # subscribe ห้องและ dispatch เกม
├─ shared/
│  ├─ components/          # Button, Modal, PlayerList, RoomCodeDisplay, Timer
│  ├─ hooks/               # room/player/timer hooks
│  ├─ services/            # Firebase room operations
│  ├─ types/               # discriminated room schema
│  └─ utils/               # room code, shuffle และ role assignment
├─ App.tsx                 # History API routes
├─ main.tsx                # Browser entrypoint
└─ styles/app.css          # shell และ shared mobile-first styles
```

โฟลเดอร์ `spyfall/`, `insider/` และ `werewolf/` ที่ระดับรากเป็น legacy reference ห้ามแก้ไข ส่วน Firebase Security Rules ต้องจัดการแยกจาก source migration นี้
