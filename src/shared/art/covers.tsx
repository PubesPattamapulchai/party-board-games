import type { GameType } from '../types/room';

const INK = '#17120f';

function SpyfallArt() {
  return (
    <svg aria-hidden="true" className="cover-art" preserveAspectRatio="xMidYMax slice" viewBox="0 0 360 300">
      <path d="M-400 0h1200v304H-400z" fill="#1296db" />
      <g fill="#0b6fb0"><path d="M0 120h44v180H0zM54 84h50v216H54zM262 100h44v200h-44zM312 66h48v234h-48z" /></g>
      <g fill="#ffd400"><path d="M12 136h9v12h-9zM12 164h9v12h-9zM66 102h10v13H66zM82 102h10v13H82zM66 132h10v13H66zM276 118h9v12h-9zM326 84h10v13h-10zM342 84h10v13h-10zM326 114h10v13h-10z" /></g>
      <g stroke={INK} strokeLinejoin="round" strokeWidth="5">
        <path d="M66 304c2-66 38-104 114-104s112 38 114 104z" fill="#d79b3a" />
        <path d="m142 208 38 40 38-40 16 14-54 78-54-78z" fill="#b57a1f" />
        <path d="M132 126c0-46 96-46 96 0 0 48-18 80-48 80s-48-32-48-80z" fill="#ffc99b" />
        <path d="M80 118c60-20 140-20 200 0-10-14-22-20-40-22l-12-60c-34-16-62-16-96 0l-12 60c-18 2-30 8-40 22z" fill="#3b2a20" />
        <path d="M121 92c38-11 80-11 118 0l-4-20c-36-9-74-9-110 0z" fill="#e4141f" />
        <path d="M66 176h228v104H66z" fill="#fff" />
        <path d="M180 176v104" strokeWidth="3" />
      </g>
      <path d="M140 132h32v15h-32zM188 132h32v15h-32z" fill="#fff" stroke={INK} strokeWidth="4" />
      <circle cx="164" cy="140" fill={INK} r="5.5" /><circle cx="212" cy="140" fill={INK} r="5.5" />
      <path d="M136 124l36 4M224 124l-36 4" stroke={INK} strokeWidth="6" />
      <path d="M80 192h86v14H80z" fill={INK} />
      <path d="M80 218h86M80 232h86M80 246h86M80 260h62M194 238h86M194 252h86M194 266h60" stroke={INK} strokeWidth="4" />
      <path d="M194 192h86v32h-86z" fill="#ffd400" stroke={INK} strokeWidth="4" />
      <path d="M52 214c8-10 24-8 26 2v36c-14 8-28 0-28-14zM308 214c-8-10-24-8-26 2v36c14 8 28 0 28-14z" fill="#ffc99b" stroke={INK} strokeWidth="5" />
    </svg>
  );
}

function Face({ x, y, watching = false }: { x: number; y: number; watching?: boolean }) {
  return (
    <g transform={`translate(${String(x)} ${String(y)})`}>
      <path d="M-46 74c0-32 92-32 92 0z" fill={watching ? '#0d9a5f' : '#ffd400'} />
      <path d="M-36-6c0-50 72-50 72 0 0 34-14 54-36 54S-36 28-36-6z" fill={watching ? '#8dff62' : '#ffd2a6'} />
      <path d="M-38-8c-4-54 80-54 76 0-14-20-62-20-76 0z" fill={INK} />
      {watching ? (
        <><path d="M-26-8 -6 0M26-8 6 0M-18 24c16 14 30 6 36-10" fill="none" /><circle cx="-10" cy="8" fill={INK} r="4" stroke="none" /><circle cx="18" cy="8" fill={INK} r="4" stroke="none" /></>
      ) : (
        <path d="M-22 6h14M8 6h14M-10 28h20" fill="none" />
      )}
    </g>
  );
}

function InsiderArt() {
  return (
    <svg aria-hidden="true" className="cover-art" preserveAspectRatio="xMidYMax slice" viewBox="0 0 360 300">
      <path d="M-400 0h1200v304H-400z" fill="#e4141f" />
      <path d="M-400 176h1200v128H-400z" fill="#b80d17" />
      <g stroke={INK} strokeLinejoin="round" strokeWidth="5">
        <Face x={66} y={126} /><Face x={294} y={126} /><Face x={180} y={98} />
        <Face x={20} y={226} /><Face x={340} y={226} />
        <g transform="translate(180 208) scale(1.3)"><Face watching x={0} y={0} /></g>
      </g>
    </svg>
  );
}

function WerewolfArt() {
  return (
    <svg aria-hidden="true" className="cover-art" preserveAspectRatio="xMidYMax slice" viewBox="52 0 360 300">
      <path d="M-300 0h1100v304H-300z" fill="#16245e" />
      <circle cx="232" cy="120" fill="#ffd400" r="104" />
      <g fill="#eab400"><circle cx="176" cy="78" r="12" /><circle cx="300" cy="78" r="9" /><circle cx="312" cy="156" r="14" /><circle cx="150" cy="140" r="8" /></g>
      <g stroke={INK} strokeLinejoin="round" strokeWidth="5">
        <path d="M-6 304v-54l52-34 34 16 46-34 60 40 70-34 60 26 60-20 80 26 300-10v88z" fill="#0d7a54" />
        <path d="M24 222h56v36H24z" fill="#c96a1b" /><path d="M12 226 52 188l40 38z" fill="#e4141f" />
        <path d="M34 258v30M70 258v30M44 232h16v14H44z" fill="#ffd400" />
        <path d="M124 304l14-36-14-4 24-24-10-12 34-14h120l34 14-10 12 24 24-14 4 14 36z" fill="#5a2d83" />
        <path d="m176 180-16-104 50 50h44l50-50-16 104 22 24-28 8-10 38-40 48-40-48-10-38-28-8z" fill="#6f3aa3" />
        <path d="m182 148-7-38 23 25zM282 148l7-38-23 25z" fill="#e4141f" />
        <path d="m188 174 36 13-24 14zM276 174l-36 13 24 14z" fill="#ffd400" />
        <path d="M206 230c0-22 52-22 52 0l-8 30-18 15-18-15z" fill="#b98adf" />
        <path d="M222 212h20l-10 12z" fill={INK} />
        <path d="m212 238 5 13 5-9 5 11 5-11 5 11 5-11 5 9 5-13z" fill="#fff" strokeWidth="3" />
      </g>
      <path d="M208 140l8 16M232 132v20M256 140l-8 16M154 268l9 26M180 268l6 30M310 268l-9 26M284 268l-6 30" stroke={INK} strokeWidth="4" />
    </svg>
  );
}

const ART = { spyfall: SpyfallArt, insider: InsiderArt, werewolf: WerewolfArt } as const;

export function CoverArt({ gameType }: { gameType: GameType }) {
  const Art = ART[gameType];
  return <Art />;
}

/** The jagged shape behind a big announcement. */
export function Burst() {
  return (
    <svg aria-hidden="true" className="burst" preserveAspectRatio="none" viewBox="0 0 400 240">
      <path d="M200 14 228 44 268 6l10 40 58-24-10 42 66-4-44 36 50 24-54 14 38 46-64-14 6 46-52-34-18 48-32-42-38 44-14-46-54 30 8-42-68 12 38-44-60-14 52-22-44-40 66 6-12-46 56 26 14-40z" fill="#ffd400" stroke={INK} strokeLinejoin="miter" strokeWidth="6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
