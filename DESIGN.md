---
name: Party Board Games
description: Three social deduction games printed as Thai one-baht comics, one ink per phase.
colors:
  ink: "#17120f"
  paper: "#fff"
  yellow: "#ffd400"
  red: "#d90f1b"
  blue: "#1296db"
  indigo: "#1c2a72"
  muted: "#5b5048"
  night: "#111a4a"
  wolf-purple: "#5a2d83"
  dawn-orange: "#ffab1f"
  monster-green: "#8dff62"
  cream: "#fff8d2"
  red-pressed: "#ab0711"
  ink-soft: "#4a3d35"
  alert-pink: "#ffb3a8"
  gain-green: "#b9f5c8"
  loser-blue: "#bfe9ff"
  burst-blue: "#5cc8ff"
  night-panel: "#26357f"
  night-well: "#0b1238"
  dawn-sky: "#ff8a3c"
  dawn-sun: "#fff3b0"
  online: "#3ddc6e"
  offline: "#b9b1a8"
  disabled-bg: "#ddd8d1"
  disabled-text: "#6b625b"
  disabled-border: "#8d857d"
  dead: "#c9c3bb"
  placeholder: "#6f6348"
  screen-yellow: "#ff9d00"
  screen-blue: "#0b6fb0"
  screen-red: "#9d0610"
  screen-indigo: "#3f54bd"
  screen-night: "#33459f"
  screen-purple: "#8a4fc0"
  screen-orange: "#e57a00"
  screen-mask: "#000"
typography:
  masthead:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(3.5rem, 17vw, 4rem)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "-.02em"
  lettering:
    fontFamily: "Kanit, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-.02em"
  masthead-wide:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(4rem, 7.4vw, 6rem)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "-.02em"
  game-title-wide:
    fontFamily: "Kanit, sans-serif"
    fontSize: "3.6rem"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-.02em"
  cover-title:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(2rem, 10.5vw, 2.9rem)"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-.02em"
  lead-cover-title-wide:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(3.6rem, 6vw, 5rem)"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-.02em"
  banner-title:
    fontFamily: "Kanit, sans-serif"
    fontSize: "3rem"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-.02em"
  splash-lettering:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(1.9rem, 8.4vw, 3.4rem)"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0"
  timer:
    fontFamily: "Kanit, sans-serif"
    fontSize: "clamp(5rem, 27vw, 11rem)"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  secret-role:
    fontFamily: "Kanit, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 900
    lineHeight: 1.1
  headline:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  modal-title:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  count:
    fontFamily: "Kanit, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.55
  label:
    fontFamily: "Kanit, sans-serif"
    fontSize: ".875rem"
    fontWeight: 700
  speech:
    fontFamily: "Mali, Kanit, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 600
    lineHeight: 1.4
  sleep:
    fontFamily: "Mali, Kanit, sans-serif"
    fontSize: "1.9rem"
    fontWeight: 600
    lineHeight: 1.45
rounded:
  panel: "4px"
  tile: "6px"
  control: "8px"
  balloon: "1.6rem"
  round: "50%"
spacing:
  inline: ".6rem"
  stack: ".9rem"
  gutter: "1rem"
  gutter-wide: "1.75rem"
  panel: "1.1rem"
  panel-wide: "1.6rem"
components:
  button-primary:
    backgroundColor: "{colors.red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: ".5rem 1.15rem"
    height: "3.1rem"
  button-primary-hover:
    backgroundColor: "{colors.red-pressed}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: ".5rem 1.15rem"
    height: "3.1rem"
  button-secondary-hover:
    backgroundColor: "{colors.yellow}"
  button-danger:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: ".5rem 1.15rem"
    height: "3.1rem"
  button-danger-hover:
    backgroundColor: "{colors.ink-soft}"
  button-disabled:
    backgroundColor: "{colors.disabled-bg}"
    textColor: "{colors.disabled-text}"
  input:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: ".5rem .8rem"
    height: "3.1rem"
  panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  caption-box:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: ".5rem .8rem"
  balloon:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.balloon}"
  portrait:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: ".6rem .3rem"
  portrait-selected:
    backgroundColor: "{colors.red}"
    textColor: "{colors.paper}"
  secret-card-back:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: "1rem 1rem 1.4rem"
  secret-card-face:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "1rem 1.2rem 7.5rem"
  timer-urgent:
    backgroundColor: "{colors.red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: ".06em 0"
    width: "100%"
  panel-night:
    backgroundColor: "{colors.night-panel}"
    textColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  splash:
    backgroundColor: "{colors.indigo}"
    textColor: "{colors.red}"
    typography: "{typography.splash-lettering}"
    padding: "2.6rem 1.6rem"
  splash-losers:
    backgroundColor: "{colors.yellow}"
  splash-dawn:
    backgroundColor: "{colors.dawn-sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
---

# Design System: Party Board Games

## Overview

**Creative North Star: "การ์ตูนเล่มละบาท (The One-Baht Comic)"**

The site is a rack of cheap Thai comics. Each game is one issue with its own cover, and the players are its cast. A page is one flat, saturated printed ink with dot screen fading from the top. White panels sit on it, held by thick black lines. Yellow boxes narrate, balloons speak, and slanted outlined lettering shouts.

The loudest devices are saved for the suspense. Ordinary phases are plain white panels with clear Thai text; reveals and results get a full-width splash with a jagged burst, big lettering and faces. The page ink changes with the game phase, so everyone can tell from the color alone that the story has moved on.

It is a phone first world that also fills a computer screen. It rejects the dark party-app look of blurred cards on a near-black page.

**Key Characteristics:**
- One flat ink fills the page and changes with the game phase.
- Every object is held by an ink line: 4px for panels, 3px for controls and boxes, 2px for small tags.
- Square-edged panels and caption boxes; balloons are fully round with a drawn, pointed tail.
- Slanted Kanit 900 lettering with an outline for covers and announcements only.
- Players are drawn faces that stay the same on every screen and change mood with the story. Characters speak the main instruction.
- All artwork is inline SVG drawn with the same ink. There are no raster images.

## Colors

Full-strength poster inks on white paper, bound together by one warm black.

### Primary
- **Cover Red** (`red`): the main action, a selected suspect or place, the urgent timer, splash lettering, and the main red in the artwork. It is also a page ink for accusation, voting and Insider. White text sits on it.
- **Caption Yellow** (`yellow`): the default page ink, every narrator box, modal headers, room code tiles, avatar backgrounds and the open face of the secret card. Ink text sits on it.

### Secondary
- **Newsprint Blue** (`blue`): Spyfall's page ink and Insider's round result. Ink text sits on it.
- **Midnight Indigo** (`indigo`): Werewolf's create and lobby pages, Insider's voting, and the ground of the default splash. White text sits on it.

### Tertiary
- **Night** (`night`), **Wolf Purple** (`wolf-purple`), **Dawn Orange** (`dawn-orange`): Werewolf's in-game page inks.
- **Night panel** (`night-panel`) and **Night well** (`night-well`): the Werewolf night panel and the darker boxes inside it. White text sits on both.
- **Dawn sky** (`dawn-sky`) and **Dawn sun** (`dawn-sun`): the morning splash only.
- **Monster Green** (`monster-green`): the Werewolf wordmark and the hidden Insider's face on the cover. Never interface text.
- **State tints:** `alert-pink` for errors and warnings, `gain-green` for a scored row or a valid setup, `loser-blue` for the loser's row, `burst-blue` for the loser's burst and tears.

### Neutral
- **Ink** (`ink`): all lines, all text on light grounds, the danger button, the secret card back and death notices.
- **Paper** (`paper`): panels, balloons, secondary buttons and text on dark grounds.
- **Cream** (`cream`): things a player fills or picks: inputs, portraits, location choices and cast frames.
- **Muted** (`muted`): hints on paper only.
- **Disabled set** (`disabled-bg`, `disabled-text`, `disabled-border`): disabled buttons. Portraits and locations use 50% opacity instead; stepper buttons use 35%.
- **Screen inks** (`screen-*`): the dots printed on each ground. `screen-mask` (`#000`) is only the opaque end of the fade mask in `app.css`. It is never printed, and visible black is always Ink.

### Phase inks

The page root sets three variables: `--ground` (page), `--screen` (dots) and `--on-ground` (text directly on the page). Games switch them by `data-phase`.

| Screen or game | Phase | Ground | Dots | Text on ground |
| --- | --- | --- | --- | --- |
| Home, join, notices, loading | all | `#ffd400` | `#ff9d00` | ink |
| Create and lobby | Spyfall | `#1296db` | `#0b6fb0` | ink |
| Create and lobby | Insider | `#d90f1b` | `#9d0610` | paper |
| Create and lobby | Werewolf | `#1c2a72` | `#3f54bd` | paper |
| Spyfall | `lobby`, `playing` | `#1296db` | `#0b6fb0` | ink |
| Spyfall | `accusation` | `#d90f1b` | `#9d0610` | paper |
| Spyfall | `result` | `#ffd400` | `#ff9d00` | ink |
| Insider | `lobby`, `questioning` | `#d90f1b` | `#9d0610` | paper |
| Insider | `reveal` | `#ffd400` | `#ff9d00` | ink |
| Insider | `voting` | `#1c2a72` | `#3f54bd` | paper |
| Insider | `roundResult` | `#1296db` | `#0b6fb0` | ink |
| Insider | `result` | `#ffd400` | `#ff9d00` | ink |
| Werewolf | `lobby`, `assigned` | `#5a2d83` | `#8a4fc0` | paper |
| Werewolf | `night` | `#111a4a` | `#33459f` | paper |
| Werewolf | `dayDiscussion` | `#ffab1f` | `#e57a00` | ink |
| Werewolf | `voting`, `execution` | `#d90f1b` | `#9d0610` | paper |
| Werewolf | `result` | `#ffd400` | `#ff9d00` | ink |

### Named Rules

**The One Ink Per Phase Rule.** A phase changes the whole page color, never just a badge. Every new phase sets ground, dots and text color together.

**The Yellow Ending Rule.** Every game's final `result` phase prints on Caption Yellow.

## Typography

**Display and Body Font:** Kanit (sans-serif fallback), in 500, 700 and 900 italic only.
**Speech Font:** Mali 600 (Kanit fallback), for hand-lettered voice.

Both are self-hosted, split into Thai and Latin files, with `font-display: swap`. `font-synthesis: none` is set, so an unlisted weight or slant will not be faked.

### Hierarchy
- **Masthead** (900 italic, clamp(3.5rem, 17vw, 4rem), 0.86): the site name on Home. From 48rem it is clamp(4rem, 7.4vw, 6rem).
- **Lettering** (900 italic, 2.5rem, 0.98, -.02em): the game title above a game. From 60rem it is 3.6rem.
- **Cover Title** (900 italic, clamp(2rem, 10.5vw, 2.9rem), 0.98): titles on Home covers, 3rem from 48rem. The lead Werewolf cover uses 3.4rem, then clamp(3.6rem, 6vw, 5rem).
- **Banner Title** (900 italic, 3rem, 0.98): titles on the create and lobby cover strips.
- **Splash Lettering** (900 italic, clamp(1.9rem, 8.4vw, 3.4rem), 1.2, no tracking): reveals and results in Thai, held to 68% of the panel width. A lead-in line is .55em.
- **Timer** (700, clamp(5rem, 27vw, 11rem), 1, tabular figures): fills the panel width and is centered.
- **Secret Role** (900 italic, 2.5rem, 1.1): the role or place on the open card, in red with no outline.
- **Headline** (700, 1.75rem, 1.25): page headings and Insider phase headings.
- **Title** (700, 1.5rem, 1.25): other headings in game panels.
- **Modal Title** (700, 1.25rem, 1.25): modal title bars. The morning news line uses the same size.
- **Count** (700, 2rem, 1.2): how many votes are in, in Insider voting.
- **Body** (500, 1rem, 1.55): instructions and descriptions. Button and caption text uses 700.
- **Label** (700, .875rem): player counts on covers and the Host and dead tags. This is the smallest size set in the stylesheets.
- **Speech** (Mali 600, 1.3rem, 1.4): a speaker's instruction. Smaller voices (waiting, loading, the cover line, facts and wolf chat) run from 1rem to 1.15rem.
- **Sleep** (Mali 600, 1.9rem, 1.45): the message to a sleeping Werewolf player.

### Lettering for Thai

| Use | Outline | Tracking | Line height | Tilt |
| --- | --- | --- | --- | --- |
| Latin titles (`.lettering`) | .18em ink | -.02em | .98 | -3deg |
| Thai announcements (`.splash .lettering`) | .13em paper | 0 | 1.2 | -3deg |

Both use `paint-order: stroke fill`, so the outline sits behind the letter and does not eat into it. The Thai setting is thinner and looser to leave room for vowels and tone marks above and below the line. Long announcements use `overflow-wrap: anywhere` and balanced wrapping. Phrases that must stay whole are wrapped in a `span` or `small`, which take their own line and do not break.

### Named Rules

**The Thai Breathing Rule.** Thai lettering never takes the tight Latin setting. Use a .13em outline, zero tracking and a line height of at least 1.2.

**The Shout Sparingly Rule.** Outlined lettering is for the site name, game titles and splash announcements. Instructions stay upright, in Kanit or in a speaker's Mali.

### Wordmarks

A game's title color comes from `wordmark--<game>`: Werewolf is Monster Green, Spyfall is Caption Yellow, and Insider keeps the default white. Use the class wherever the title appears.

## Layout

The page is a single column on phones and fits from 20rem wide. Gutters are 1rem, then 1.75rem from 48rem. Game and lobby content is centered at up to 70rem; forms and modals at up to 28rem.

- **Home:** masthead, code balloon, then covers. Werewolf spans the full row first; Spyfall and Insider share the next. From 48rem the masthead and balloon take a left column (19rem to 25rem) and the covers fill the full height at right, with Werewolf tall across both rows (columns 1.15fr and 1fr).
- **Lobby:** one column, then two from 48rem (1fr and 1.15fr). The cover strip grows from 9.5rem to 14rem.
- **Games:** one column, then a main panel with a 20rem player column from 60rem. A lone panel is centered at up to 46rem.
- **Portrait grids:** votes stretch to fill the row (auto-fit) from a 6.6rem minimum, or 10rem from 60rem. The cast in lobbies and setup screens uses auto-fill at 7rem. Locations use 8.5rem.
- **Below 22rem:** the room code and join form stack into one column.
- **Order in a game panel:** the moment comes first and the tools last. During play the round bar, instruction and timer lead, and the secret card button follows. In final and round results the splash is the first thing in the panel. Room code and links lead only in the lobby; Spyfall and Insider results move them to the bottom.

| Query | Purpose |
| --- | --- |
| `max-width: 22rem` | Stack code and join rows |
| `min-width: 48rem` | Two-column Home and lobby, wider gutters |
| `min-width: 60rem` | Two-column game, larger titles, vote portraits and splash |
| `hover: hover` | Hover styles only |
| `prefers-reduced-motion: reduce` | Remove motion |

Inside panels, items stack with .9rem gaps and rows use .6rem. Panel padding is 1.1rem, then 1.6rem from 60rem. Main buttons fill the panel width. Splashes cancel the panel padding with negative margins, so they run edge to edge. The game panel is a size container (`container-type: inline-size`) so splash lettering can follow its width.

## Elevation & Depth

There are no shadows. Depth is print layering: ink page, dot screen, white panel, then box or balloon, each separated by its line. A modal sits above a flat 82% ink cover (`rgb(23 18 15 / 82%)`) with no blur.

The page dot screen is a 1.7px dot on a 9px grid, masked at 165deg so it disappears by 24rem. The same dots, unmasked, cover the card back (in `ink-soft`), the default splash (`screen-indigo`) and the loser splash (`screen-yellow`). Inside the covers, shadow is a printed screentone: ink dots at 50% opacity, 1.9 units on an 8-unit grid turned 45deg.

### Shadow Vocabulary
- **Focus ring** (`box-shadow: 0 0 0 3px #fff`, with a 4px ink outline offset by 3px): keyboard focus only. The white and black pair stays visible on every page ink.

### Named Rules

**The Line Not Shadow Rule.** If something needs to stand out, give it an ink line, a flat fill or a tilt. Never a shadow, glow or blur.

## Shapes

- **Lines:** 4px solid ink for panels, balloons, covers, modals, the secret card and the urgent timer. 3px for controls, boxes, tiles and avatars. 2px for small tags, chat and table rows.
- **Corners:** panels and boxes are nearly square (4px), code tiles 6px, controls 8px.
- **Balloons:** four round corners (1.6rem), a 4px line and a drawn SVG tail that hangs outside the shape. The tail points down from the bottom left by default. It is mirrored at the bottom right on the cover line, and on the Home join form from 48rem. A speaker's tail turns to point left at the character.
- **Dashes:** a dashed line means empty or set apart: vacant lobby seats and the Host tools divider.
- **Tilt:** lettering -3deg, a selected portrait -2deg, the loser stamp -4deg. Panels at rest are straight.
- **Burst:** one jagged SVG star, stretched to its box .4rem inside the splash, with a 6px line that does not scale.

## Components

### Buttons
Flat, inked and easy to hit. The minimum height is 3.1rem, with 8px corners, a 3px line and bold text.
- **Primary:** red with white text. Hover `#ab0711`.
- **Secondary and ghost:** identical in the build: white with ink text. Hover yellow.
- **Danger:** ink with white text, for opening an accusation vote or voting against someone. Hover `#4a3d35`.
- **States:** press scales to .97; disabled turns grey; loading disables the button and shows "กำลังทำ…". Color and press ease over .15s.
- **Text link:** bold with a 2px underline that thickens to 4px on hover, 2.75rem tall.

### Inputs
Cream with a 3px ink line, 8px corners, 3.1rem tall and a red caret. The join field is uppercase 1.5rem Kanit 700, tracked at .18em, with a normally spaced placeholder. Errors are pink boxes with ink text, never red text alone.

### Panels
White, 4px line, 4px corners. A game screen is one main panel plus one player panel. During a Werewolf night the main panel is `#26357f` with white text for everyone, asleep or acting, so the glow of a phone does not give away whose turn it is. Sleepers see a `#0b1238` box at least 14rem tall that says to close your eyes. Players who act get `#33459f` target portraits with white names, and the wolf pack box is `#0b1238`. Host-only tools sit below a dashed line.

### Caption boxes and balloons
| | Caption box | Balloon |
| --- | --- | --- |
| Voice | Narrator: round, progress, status, notices | A character, or an invitation to answer |
| Shape | 4px corners, 3px line | Four 1.6rem corners, 4px line, drawn tail |
| Color | Yellow; pink for warnings, green for ready | White |
| Type | Kanit 700 | Mali 600; the join form keeps Kanit |
| Seen in | `.game__match-bar`, `.game__status`, `.game__progress`, `.lobby-hint` | `.balloon`: speaker, Home join form, Werewolf cover line |

The loading message uses the same round shape without a tail, because nobody is speaking.

### Speaker (signature)
A character beside a tailed balloon says what to do next. The portrait is 5.5rem in a circle, the gap is 1.5rem, and the instruction is the phase heading in Mali 1.3rem. Insider questions are spoken by the Master's own avatar; a Spyfall round is spoken by the spy portrait on a yellow circle, shown to everyone.

### Room code
Each character sits in its own yellow tile (3.7rem tall, up to 3.4rem wide, 2.2rem type), beside a copy button. The Werewolf header shows a smaller 2.4rem by 2.75rem version in the lobby only.

### Avatars and moods
A player's id picks skin, hair, hairstyle and shirt, so the face is the same everywhere. Art is a 64-unit SVG with 3-unit ink lines, in a yellow circle with a 3px line. The name always sits next to it, because the drawing is hidden from screen readers.

| Mood | Face | Used for |
| --- | --- | --- |
| `calm` | Dots and a small smile | Player lists, votes, tables |
| `smug` | Slanted brows, side glance, smirk | The accused as others see them; an Insider who was not caught |
| `sad` | Worried brows and blue tears | A caught Insider, match losers, your own accusation |
| `dead` | Crossed eyes, flat mouth, greyscale | Eliminated players |

Sizes: 2.2rem in tables, 2.5rem in lists, 5rem in votes (7.5rem from 60rem), 5rem in the cast grid, 6rem in a splash (4rem with four or more), 7rem for the accused.

### Cast grid
Players land in cream frames like a cast page, in the lobby and in each game's setup screen. In the lobby, empty seats up to the game's minimum show a dashed frame, a large "?" and "รอเพื่อน". A corner dot shows online or offline.

### Portrait votes
Suspects and night targets are portraits, not a list: cream by day, `#33459f` at night. From 60rem the names grow to 1.15rem. Hover is yellow. Selected is red with white text, tilted -2deg and scaled to 1.04 over .25s. In Insider, people who cannot vote see the same portraits as a still list. Location choices follow the same cream, yellow and red states without the tilt, and the selected state shows on touch screens too.

### Cover art
Three inline SVG covers with 5-unit ink lines, flat fills and screentone shadow. Backgrounds run far past the canvas so the art can fill any frame.
- **Cover framing** (Home): a 360 by 300 view, cropped from the bottom center.
- **Banner framing** (`banner`, for create and lobby strips): a wide view of the same art, held to the right so the face stays whole and the title has the left side. Insider drops to two faces.
- **Spyfall:** a spy looking over a newspaper on blue; yellow title.
- **Insider:** one grinning green face among blank ones on red; white title.
- **Werewolf:** a purple wolf in front of a yellow moon on indigo; green title. On Home it says "คืนนี้… มีคนไม่ตื่น" in a balloon.

Home covers stack art, a yellow caption and a red action bar in one button. On hover the art scales to 1.05 and turns -1deg over .35s, and the bar turns ink.

### Role portraits
`RoleArt` draws the face on a secret card: `master`, `insider`, `citizen`, `spy`, `wolf`, `village` or `other`. All share one size, one red shirt and the card's yellow ground, and every face, the wolf's included, shares one skin tone, so a glance from across the table says little. The difference is in small props: a magnifier, a hat, a mask, a grin. Werewolf shows the team, not the exact role. Sizes: 9rem on a card, 7.5rem in a splash, 5.5rem as a speaker.

### Secret card (signature)
The card is face down until its owner holds it. It is at least 29rem tall inside a modal.
- **Back:** ink with dots. A 3.4rem yellow lock and "กดค้างเพื่อดู" in slanted Kanit 900, with no outline, sit at the bottom where the thumb goes.
- **Hold:** pointer, Space or Enter opens the yellow face as a circle growing from the thumb (50% 88%) in .5s.
- **Thumb zone:** the face starts at the top and keeps its last 7.5rem empty, so the holding hand covers nothing.
- **Release:** letting go, losing focus or a cancelled touch closes it in .22s, faster than it opened.
- **Keep open:** a text link, "กดค้างไม่ถนัด เปิดค้างไว้", pins it for people who cannot hold. The card then shrinks to its content.
- **Secret controls:** anything only one role may do goes in `pinnedContent`, shown below the card and its close link only while it is pinned. The Spy's location guess lives here, because on the page it would give the Spy away.
- **Privacy:** while closed, the face is not visible and is hidden from assistive technology. A new round starts with the card closed.

### Timer
The biggest thing in the panel: full width, centered, plain ink digits (white on the night panel) until 10 seconds remain. Then it becomes a full-width red box with white digits and a 4px line, shaking every .5s, and is announced to screen readers. At zero the shake stops but the red box stays. Before the clock syncs it shows `--:--`.

### Splash
The full-volume moment. It has its own printed ground, separate from the panel, and is at least 17rem tall, or 21rem from 60rem.

| Splash | Ground | Contents | Used for |
| --- | --- | --- | --- |
| Default | Indigo with `#3f54bd` dots | Yellow burst, red lettering, often a face | Insider's word reveal, round results, game winners |
| `splash--losers` | Yellow with `#ff9d00` dots | Light blue burst, crying losers with name tags | Insider match losers |
| `splash--dawn` | `#ff8a3c` with a flat `#fff3b0` sun | Dead avatars and a white news box, no burst | Werewolf morning |

The dawn splash is a boxed picture under the morning heading, at least 15rem tall on phones, with a 3px line. In the final Insider table, losers also get a light blue row and a tilted red "แพ้" stamp.

### Death notice
An ink box with white text and `dead` avatars, for the last elimination on the Werewolf result. Morning deaths use the dawn splash.

### Modal
White panel with a yellow title bar and a close button, landing with the slam. It never grows taller than the screen less 2rem; the content scrolls while the title bar stays in place. Escape and a click outside close it.

### Motion

The signature entrance is the **slam**: from 40% opacity, scale 1.14 and -2.5deg to rest, with `cubic-bezier(.16, 1, .3, 1)`. It takes .4s for Insider phases, results, votes, guesses, modals and cast frames, and .55s for a splash.

Everything else is functional: the card opening, the urgent shake, the waiting dots (1.4s in steps), the loading dot hop (.7s), and short hover and press changes.

With reduced motion, every transition and animation drops to .01ms and runs once. All states stay readable without movement: the urgent timer is still red, and the card still opens on hold.

### Named Rules

**The One Slam Rule.** Something arriving on the page slams. Do not invent a second entrance.

**The Held Secret Rule.** Secret content, and any control that only one role has, appears only while its owner holds the card or has chosen to keep it open.

## Do's and Don'ts

### Do:
- **Do** set `--ground`, `--screen` and `--on-ground` together for every new phase.
- **Do** put reading text on a panel or in a caption box; only titles and short lines sit directly on the page ink.
- **Do** use a square yellow box for narration and a round balloon with a drawn tail for a voice.
- **Do** give Thai lettering a .13em outline, zero tracking and a line height of at least 1.2.
- **Do** show players as avatars with their name beside or below.
- **Do** keep buttons and controls at least 2.75rem (44px) tall.
- **Do** put hover styles inside `@media (hover: hover)`, and selected styles outside it so touch screens show them.
- **Do** keep night screens looking alike for sleeping and acting players.
- **Do** draw new art as flat inline SVG with `#17120f` lines, and shade it with screentone.
- **Do** give a new role portrait the shared size, red shirt and skin tone, and tell it apart with a small prop.
- **Do** put a reveal or result splash before the details it announces.

### Don't:
- **Don't** add shadows, glows, blur or gradient shading; gradients only draw dots, the dot fade and the hard-edged dawn sun.
- **Don't** use a burst for anything except a reveal or a result.
- **Don't** make the timer urgent before 10 seconds remain.
- **Don't** show a secret, or a control that gives a role away, outside the secret card.
- **Don't** use outlined lettering for instructions, button labels or form labels.
- **Don't** round panels or caption boxes like balloons, and don't fake a balloon tail with one square corner.
- **Don't** request Kanit or Mali weights that are not shipped (Kanit 500, 700, 900 italic; Mali 600).
