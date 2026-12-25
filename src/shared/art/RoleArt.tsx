import { Face } from './covers';

export type RolePortrait = 'master' | 'insider' | 'citizen' | 'spy' | 'wolf' | 'village' | 'other';

const INK = '#17120f';

function Extras({ role }: { role: RolePortrait }) {
  switch (role) {
    case 'master':
      return (
        <>
          <path d="M-14 62 0 70l14-8v20L0 74l-14 8z" fill="#fff" />
          <path d="M46 78V34" /><circle cx="46" cy="26" fill="#fff" r="11" />
        </>
      );
    case 'spy':
      return (
        <>
          <path d="M-58-14c38-14 78-14 116 0-6-9-14-13-24-14l-8-32c-18-9-34-9-52 0l-8 32c-10 1-18 5-24 14z" fill="#3b2a20" />
          <path d="M-32-30c20-6 44-6 64 0l-2-9c-20-5-40-5-60 0z" fill="#d90f1b" />
        </>
      );
    case 'village':
      return <path d="M-60-12 0-66l60 54c-38-11-82-11-120 0z" fill="#e0a84a" />;
    case 'other':
      return <path d="M-38-2h76v14c0 18-26 16-32 4h-12c-6 12-32 14-32-4z" fill="#fff" />;
    default:
      return null;
  }
}

function Wolf() {
  return (
    <>
      <path d="M-54 74c2-24 20-34 54-34s52 10 54 34z" fill="#d90f1b" />
      <path d="m-34 4-10-68 32 32h24l32-32-10 68 14 16-18 6-8 24L0 72l-22-22-8-24-18-6z" fill="#d98f55" />
      <path d="m-28 0 24 9-16 9zM28 0 4 9l16 9z" fill="#ffd400" />
      <path d="M-16 38c0-14 32-14 32 0l-6 18L0 64l-10-8z" fill="#ffd2a6" />
      <path d="M-6 27H6L0 34z" fill={INK} />
      <path d="m-12 42 4 8 4-6 4 7 4-7 4 6 4-8z" fill="#fff" strokeWidth="2.5" />
    </>
  );
}

/** Every portrait has the same size and ground, so only the owner can tell the cards apart. */
export function RoleArt({ role }: { role: RolePortrait }) {
  return (
    <svg aria-hidden="true" className="role-art" stroke={INK} strokeLinejoin="round" strokeWidth="5" viewBox="-72 -72 144 150">
      {role === 'wolf' ? <Wolf /> : <><Face shirt="#d90f1b" skin="#ffd2a6" watching={role === 'insider'} x={0} y={0} /><Extras role={role} /></>}
    </svg>
  );
}
