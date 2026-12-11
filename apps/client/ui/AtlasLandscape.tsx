type Point = readonly [number, number];

/**
 * Place a bounded stand of spruce along a plate's ground profile. Positions are in plate units.
 * @param ridge - Left-to-right points on the forest floor.
 * @param spacing - Nominal horizontal distance between neighboring trunks.
 * @param height - Typical tree height, scaled with the depth of the illustrated ridge.
 * @returns Deterministic SVG transforms for repeated impressions of a single engraved tree.
 */
function stand(ridge: readonly Point[], spacing: number, height: number): string[] {
  const trees: string[] = [];
  let index = 0;
  for (const [segment, start] of ridge.entries()) {
    const end = ridge[segment + 1];
    if (!end) break;
    const count = Math.ceil((end[0] - start[0]) / spacing);
    for (let step = 0; step < count; step++, index++) {
      const position = (step + ((index * 13) % 7) / 11) / count;
      const x = start[0] + (end[0] - start[0]) * position;
      const y = start[1] + (end[1] - start[1]) * position;
      const scale = (height * (0.65 + ((index * 31) % 17) / 19)) / 60;
      const width = scale * (0.82 + ((index * 7) % 11) / 18) * (index % 2 ? 1 : -1);
      trees.push(
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${width.toFixed(3)} ${scale.toFixed(3)})`,
      );
    }
  }
  return trees;
}

const distantTrees = stand(
  [
    [202, 239],
    [300, 246],
    [349, 254],
    [427, 262],
    [476, 270],
    [520, 271],
  ],
  8,
  8,
);
const bankTrees = stand(
  [
    [597, 289],
    [650, 271],
    [722, 254],
    [789, 239],
    [849, 220],
    [900, 208],
  ],
  7,
  13,
);
const nearTrees = stand(
  [
    [572, 333],
    [600, 316],
    [648, 305],
    [700, 295],
    [739, 279],
    [783, 276],
    [816, 266],
    [866, 267],
    [900, 256],
  ],
  12,
  20,
);
const foregroundTrees: readonly (readonly [number, number, number])[] = [
  [587, 349, 23],
  [652, 328, 35],
  [672, 323, 24],
  [724, 312, 45],
  [752, 297, 30],
  [800, 297, 66],
  [822, 291, 44],
  [863, 295, 89],
  [883, 282, 46],
  [899, 277, 79],
];
const peak =
  "M60 282 118 241 141 236 166 212 182 209 203 186 219 177 231 186 251 171 263 174 280 187 302 165 321 157 335 140 350 138 370 111 383 105 392 104 414 80 424 81 440 61 456 57 467 44 478 52 493 72 506 77 515 91 537 105 557 130 573 132 588 148 604 146 632 168 647 165 674 191 698 198 733 236 776 275 842 289H60Z";
const peakShade =
  "M467 44 478 52 493 72 506 77 515 91 537 105 557 130 573 132 588 148 604 146 632 168 647 165 674 191 698 198 733 236 776 275 656 264 610 246 575 233 544 213 528 195 498 177 487 159 492 144 476 126 482 115 470 101 474 93 463 78Z";
const frontBank =
  "M316 430 351 402 373 393 394 377 423 367 447 349 476 346 510 332 540 327 568 311 596 303 623 288 662 283 690 269 714 269 739 257 768 256 795 246 819 243 846 247 863 238 886 239 900 231";
const contour =
  "M287 447C331 434 354 407 383 401S426 374 452 370 495 356 527 343 565 333 590 317 644 310 669 296 705 294 734 280 772 282 803 262 854 267 904 247";

/**
 * @returns A static relief plate for the menu. Trees, hatching and rock strata share
 * fixed vector geometry. Painting this illustration needs no canvas, simulation or network service.
 */
export function AtlasLandscape() {
  return (
    <div className="home-plate" aria-hidden="true">
      <svg viewBox="0 0 900 430" preserveAspectRatio="xMaxYMid slice" focusable="false">
        <defs>
          <linearGradient
            id="atlas-sky"
            x1="0"
            y1="0"
            x2="0.32"
            y2="1"
            gradientUnits="objectBoundingBox"
          >
            <stop stopColor="#193139" />
            <stop offset="0.52" stopColor="#526e6b" />
            <stop offset="1" stopColor="#9bada0" />
          </linearGradient>
          <radialGradient id="atlas-air" cx=".77" cy=".43" r=".52">
            <stop stopColor="#d6cba1" stopOpacity=".29" />
            <stop offset="1" stopColor="#d6cba1" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="atlas-face" x1="0" x2=".4" y2="1">
            <stop stopColor="#b3c1a4" />
            <stop offset=".56" stopColor="#82a28a" />
            <stop offset="1" stopColor="#577d72" />
          </linearGradient>
          <linearGradient id="atlas-light" x2="0.3" y2="1">
            <stop stopColor="#e1dfc7" />
            <stop offset="0.6" stopColor="#b1c4af" />
            <stop offset="1" stopColor="#628b7e" />
          </linearGradient>
          <linearGradient id="atlas-water" x2="0.55" y2="1">
            <stop stopColor="#c1cbb4" />
            <stop offset="0.5" stopColor="#84a99c" />
            <stop offset="1" stopColor="#4f7f76" />
          </linearGradient>
          <pattern id="atlas-grid" width="52" height="52" patternUnits="userSpaceOnUse">
            <path
              d="M52 0H0v52"
              fill="none"
              stroke="#b6cbb9"
              strokeOpacity=".11"
              strokeWidth=".65"
            />
            <path
              d="M24 26h4m-2-2v4"
              fill="none"
              stroke="#bccfc1"
              strokeOpacity=".18"
              strokeWidth=".7"
            />
          </pattern>
          <pattern
            id="atlas-hatch"
            width="5.5"
            height="5.5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-32)"
          >
            <path d="M0 0v5.5" fill="none" stroke="#abc8af" strokeOpacity=".22" strokeWidth="1.1" />
          </pattern>
          <pattern
            id="atlas-etch"
            width="4.5"
            height="4.5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-37)"
          >
            <path d="M0 0v4.5" fill="none" stroke="#294e4e" strokeOpacity=".35" strokeWidth=".8" />
          </pattern>
          <pattern id="atlas-sun-lines" width="8" height="5.5" patternUnits="userSpaceOnUse">
            <path d="M0 2h8" stroke="#577670" strokeOpacity=".65" strokeWidth="1.3" />
          </pattern>
          <clipPath id="atlas-sun">
            <circle cx="686" cy="99" r="49" />
          </clipPath>
          <clipPath id="atlas-rock">
            <path d={peak} />
          </clipPath>
          <clipPath id="atlas-bank">
            <path d={frontBank + "V430Z"} />
          </clipPath>
          <path
            id="atlas-spruce"
            d="M0-60 2-51 1-52 4-45 2-47 5-39 3-40 7-33 4-35 9-27 6-29 11-21 7-23 13-15 8-17 14-9 7-11 12-5 2-8 2 0h-4v-8l-10 4 4-6-7 2 7-8-6 2 7-9-4 2 6-8-4 2 6-9-3 2 4-8-2 1 3-8-2 2Z"
          />
          <g id="atlas-cabin">
            <path fill="#c7b996" d="M-7 0v-5l3-4 3 4v5Z" />
            <path fill="#698678" d="M-1 0v-5l9-1v5Z" />
            <path fill="#28483f" d="m-8-5 4-5 10-1 3 5-11 1-2-3-3 3Zm4 5v-3h1.5v3Z" />
          </g>
          <g id="atlas-near-spruce">
            <use href="#atlas-spruce" />
            <path
              d="m0-50-1 5m1 2-4 6m4-2-2 4m2 1-5 7m5-4-2 5m1 2-6 6m5-2-3 3m3 0-5 5m8-27 2 4m-2 6 4 5m-3 0 4 4m-4 4 6 4"
              fill="none"
              stroke="#5f8067"
              strokeWidth=".85"
              opacity=".75"
            />
          </g>
        </defs>
        <rect width="900" height="430" fill="url(#atlas-sky)" />
        <rect width="900" height="430" fill="url(#atlas-air)" />
        <rect width="900" height="430" fill="url(#atlas-grid)" />
        <g fill="none" stroke="#bbc7ae" strokeWidth=".85" opacity=".34">
          <path d="M371 112h51m10 0h24M481 81h46m11 0h42m-39-4h31M720 64h59m9 0h25M646 154h61m13 0h33m-38 4h17M761 116h81m12 0h26" />
          <path d="M362 57h7m-3.5-3.5v7M564 34h7m-3.5-3.5v7M763 38h7m-3.5-3.5v7M844 87h7m-3.5-3.5v7" />
          <circle cx="686" cy="99" r="58" strokeDasharray="2 4 13 4" />
          <path d="M622 99h11m106 0h11M686 35v10m0 109v9" />
        </g>
        <circle cx="686" cy="99" r="49" fill="#eed2a6" />
        <path d="M636 107h101v43H636z" clipPath="url(#atlas-sun)" fill="url(#atlas-sun-lines)" />
        <g fill="none" stroke="#e3cfa9" opacity=".45" strokeWidth=".75">
          <path d="M750 141q6-4 10 0 4-4 9-2m9-8q4-3 7 0 3-4 6-3" />
        </g>

        {/* The far cirques share a deliberately softer horizon than the main ridge. */}
        <path
          fill="#80978b"
          d="M0 216 38 204 71 207 103 193 136 196 162 182 189 185 217 164 234 171 262 153 284 158 299 149 329 167 355 160 394 186 431 182 469 197 513 187 547 197 585 179 611 186 646 159 664 164 681 154 698 158 723 139 738 137 756 119 768 122 786 106 796 107 817 92 826 99 838 99 862 115 884 111 900 119V297H0Z"
        />
        <path
          fill="#657f79"
          d="M608 199 656 171 701 161 732 143 756 119 745 142 730 150 723 165 691 173 676 183ZM769 185l24-43 14-10 9-20 1-20-19 18-15 21-4 16-24 27Zm55-84 29 26 18 1 29 21v27l-37-31-17-4Z"
        />
        <path
          fill="#78988b"
          d="M423 252 459 216 482 212 501 189 515 189 551 156 569 152 590 132 602 134 631 111 640 110 657 92 666 93 683 75 697 87 706 88 725 113 742 119 754 140 768 144 786 167 811 177 833 198 869 206 900 223v61H423Z"
        />
        <path
          fill="#acc1ac"
          d="m683 75-17 18-9-1-17 18-9 1-29 23-12-2-21 20-18 4-36 33 29-15 14 1 19-10 13-15 15 1 18-21-4 15 10-6 7-13 10-3 13-18 2 9 6-7 4 3 9-18Z"
        />
        <path
          fill="#557772"
          d="m683 75 14 12 9 1 19 25 17 6 12 21 14 4 18 23 25 10 22 21 36 8 31 17v26l-84-21-49-26-37-32-14-24-21-17-5-22-10-13Z"
        />
        <g fill="none" stroke="#adbeab" strokeWidth="1" opacity=".66">
          <path d="m699 100 9 17 14 8 20 27 14 7 16 17m-76-56 12 20 8 6 9 15 23 17m-61-44 10 21 25 27 14 9m59-10 26 20 25 9" />
          <path d="m642 121-12 15-10 3-14 19-13 5-12 10m38-22-13 19-12 7-11 14" />
        </g>

        <path fill="url(#atlas-face)" d={peak} />
        <g clipPath="url(#atlas-rock)">
          <path
            fill="#608474"
            d="m459 108-8 21-13 18-14 14-13 23-20 14-13 23-24 14-19 23-13 4 15-24 25-20 13-20 21-15 14-19 19-19 9-14Zm9 19 3 15-11 19-4 23-16 21-3 15-15 15-9 18-19 12 14-24 16-18 6-21 17-23 4-17 12-17Zm21 27 2 19-9 16-5 18-16 20-8 17-17 13 6-14 14-19 7-22 14-19Z"
          />
          <path
            fill="#91ad92"
            d="m451 124-8 19-16 18-14 25-21 15-11 20-20 12 19-19 10-19 20-16 10-19 13-12Zm26 33-7 16-1 16-13 16-5 16-15 16 10-18 5-18 11-16 1-12ZM500 167l7 20 11 12 1 18 11 23-14-11-7-23-12-18Z"
          />
          <g fill="none" stroke="#395f55" strokeWidth=".8" opacity=".63">
            <path d="m455 127-13 17-5 10-13 12-8 16-12 9-7 12m56-61-7 15-14 13-8 16-15 12-9 15m53-51-10 13-6 13-12 10-9 14-13 10m57-49-12 15-5 13-14 11-6 13-13 8m44-44-5 12-13 12-5 11-14 12m51-52-7 14-6 5-5 14-15 13m37-37-5 13-9 9-4 12-13 12" />
            <path d="m408 163-9 10-12 7-9 13-13 10m32-20-8 7-8 11-15 9-11 13m32-24-8 11-11 6-14 15m-6-34-10 7-9 11-12 7m29-16-9 11-13 7-8 11m167-74 4 15 8 9 2 16 9 13m-20-35 3 13 8 9 2 14m1-38 9 12 2 15 8 11" />
          </g>
        </g>
        <path
          fill="url(#atlas-light)"
          d="m467 44-11 13-16 4-16 20-10-1-22 24-9 1-13 6-20 27-15 2-14 17-19 8-22 22 13-4 21-15 10 1 18-15 17-4 17-20 9-1-15 20 13-6 14-15 6 2 17-21 7 1 10-8-5 13 12-11 3 2 11-11-5 16 9-5 4-9 6 3 6-10-5-11 5-9-7-16Z"
        />
        <path
          fill="url(#atlas-etch)"
          d="m410 111-23 31-12 8 11-14-17 12-9 15-13 10-16 17 16-8 26-18 16-12 20-24 12-6Zm21-9-11 17-7 22-16 16-8 15-14 8-16 17 24-12 18-14 16-22 11-16 4-20Z"
        />
        <path
          fill="#537771"
          d="m219 177 12 9 20-15 12 3 17 13 15-5-14 18-17 8-15 18-35 17-18 9-20 6 16-19 21-15 16-24-12-1Zm115 1 22-14 14-16 14-5-13 16-12 8-8 14-23 13-15 19-33 14 26-22 11-16Zm78-28 19-19 12-25 8-5-6 28-10 16-18 14-6 12-24 14 7-14Zm36-29 16-27-3 24-10 9-1 16-22 24-18 12 9-17 15-17Z"
        />
        <path fill="#395b5a" d={peakShade} />
        <path fill="url(#atlas-hatch)" d={peakShade} />
        <path
          fill="#92ab97"
          d="m467 44 11 8 15 20 13 5 9 14 22 14 20 25 16 2 15 16 16-2 28 22 15-3 25 26-25-18-14 2-23-14-18-1-14-11-13 1-16-13-12-17-9-4-13-5-13-16-8-3-7-18-8-1Z"
        />
        <path
          fill="#678a7e"
          d="m489 100 9 18 21 17 13 26 18 16 15 5 27 30-24-15-12-1-21-21-9-19-16-15-7-17Zm71 43 13 10 5-1 14 15 9 2 15 20 25 17-23-8-21-16-12-14-10-2Zm55 19 24 14 8-3 35 27 19 8-18-1-21-14-13-13-11 1Z"
        />
        <g fill="none" stroke="#244b4a" strokeWidth="1.2" opacity=".62" clipPath="url(#atlas-rock)">
          <path d="m460 71-10 15-5 13-14 12-7 11m18-42-13 19-11 7-15 19-6 4m20-22-19 27-12 11-13 20-18 13m58-34-6 12-14 10-13 17-19 8-8 9m46-28-17 17-19 14-15 6-22 15m-16-42-10 11-12 4-15 15-16 7-10 11m76-51-19 17-18 9-17 17-22 11m188-86-9 20-18 13-12 16-11 7m43-30-7 11-16 13-7 13-21 16" />
          <path d="m477 112 8 17-2 10 10 15 1 14 12 12m-30-54 2 19-8 13 2 12-9 14m39-33 13 18 1 12 17 20m-68-30-12 8-14 16-11 5-9 12" />
        </g>
        <g fill="none" stroke="#b6c8ac" strokeWidth=".9" opacity=".58">
          <path d="m478 61 12 19 8 4 8 13m4 1 10 16 13 7 11 16m-38-13 6 13 16 17 9 19m16-30 8 13 10 2 15 19m-51-19 13 14 15 8 10 13m-56-34 9 17 17 19m37-32 13 12 6 12 25 20m-37-21 9 14 18 12m-86-32 9 13 17 11 7 11m114-16 5 10 19 10" />
          <path d="m309 174-16 17-19 10-12 14m53-28-13 14-17 11-10 10m50-24-17 17-19 6-14 13m123-87-7 12-14 10-16 20m72-56-6 15-18 14-13 18-14 9m42-23-10 15-18 12-7 8m61-53-6 15-12 11-9 13m11-7-9 16-18 13" />
        </g>
        <g fill="none" stroke="#d7d9b9" strokeWidth=".8" opacity=".82">
          <path d="m459 59-7 7-4 1-7 10m10-5-8 10-6 2-6 7m10-15-9 6-10 13-6 3m44-27-4 7-3 3m-25 19-7 9-7 3-5 7m-10-13-6 5-4 7m92-42 8 12 6 2m10 14 8 10 5 2m186-20 5 7 5 2 4 5" />
        </g>
        {/* Cross-valley foothills overlap the crags before the river reaches the reader. */}
        <path
          fill="#55796f"
          d="M0 220c49-18 91-15 128-29l39-6 36-16 20-1 30 15 26 1 24 17 48 17 49 8 45 15 68 10 39 13 66 5 50 10H0Z"
        />
        <path
          fill="#68897b"
          d="m107 200 60-15 36-16 20-1 30 15 26 1 24 17 48 17 49 8 45 15-62-14-41-1-36-14-27-5-37-16-26-3-15-9-34 16Z"
        />
        <path
          fill="#456d64"
          d="M523 267c26-14 43-17 64-30l35-7 42-18 48-9 44-15 27-1 31-14 40-2 46-14v126H523Z"
        />
        <path
          fill="#809c87"
          d="m534 266 55-23 29-8 46-15 57-13 37-13 26-2 32-13 31-1 53-14v5l-53 13-31 2-37 14-25 1-33 12-57 13-47 17-29 7Z"
        />
        <path fill="#719082" d="M0 266q212-20 394-14l61 6 66 4q95-6 179 1l200-12v179H0Z" />
        <g fill="none" stroke="#b3c2a7" strokeWidth="1" opacity=".63">
          <path d="m320 255 78 1 52 6m-21 1 75 3m56-2 32-1 40 1m5 5 40-1 36 1m-298 1 67 1m22 0 35 1m-172 1 39 1 25 3m141-2 40-2m-82 6 34-1" />
        </g>
        <g fill="#345c55">
          {distantTrees.map((tree) => (
            <use key={tree} href="#atlas-spruce" transform={tree} />
          ))}
        </g>
        <path
          fill="#3e655b"
          d="M0 193c64 3 120 16 177 32l29 13 97 9 48 8 80 8 43 7 50 1 36 5-38 6-67-2-51 5-59-8-66 2-53-11-81 3L0 248Z"
        />
        <g fill="none" stroke="#81a08a" strokeWidth="1.1" opacity=".6">
          <path d="m157 236 76 10 69 4 38 9 48 3m-71-3 38 8 51 2 40 6m-270-30 78 13 43 1 39 7m143 7 33 2 37 2" />
        </g>
        <path fill="#5d7e6c" d="M0 282q148-25 267-4l90 8 90-5 86 3 51-6 115-5 201-16v173H0Z" />
        <path
          fill="url(#atlas-water)"
          d="M559 267c-8 3-28 4-24 6s29 1 40 4c16 5-31 7-66 9-57 4-93 7-75 12 21 6 113 6 126 16 18 13-89 24-136 32-42 7-87 14-72 22 18 10 99 10 111 29 7 11-12 23-34 33H249c29-20 125-29 135-38 9-10-87-13-100-25-18-18 70-32 134-43 43-7 80-11 62-16-28-8-103-6-105-16-3-11 88-15 128-18 53-4 36-5 25-7-16-3 19-6 31-7Z"
        />
        <g fill="none" stroke="#ced6b3" opacity=".63" strokeWidth=".95">
          <path d="m447 291 17-2 31-1m-48 12 44 4 32 1m-63 25 29-5 27-3m-192 33 32-7 23-3m-19 27 29 3 18 3m-45 23 19-4 14-5m-58 21 33-7 21-2" />
        </g>
        <path
          fill="#496d5c"
          d="M0 280c90-15 143 0 204-3l73 11 64 2 53 7-37 5-77 2-45-6-86 6-66-17L0 300Z"
        />
        <g fill="none" stroke="#c1c2a0" strokeWidth=".8" opacity=".68">
          <path d="M432 277c15-3 22-2 27-1s13 2 24 1m-63 4c7-2 22-2 27-3m35 3 16-1 12 1" />
        </g>
        <use href="#atlas-cabin" transform="translate(449 273) scale(.58)" />
        <use href="#atlas-cabin" transform="translate(462 273.5) scale(.4)" />
        <use href="#atlas-cabin" transform="translate(480 277.5) scale(.65)" />
        <g fill="#355a4f">
          {bankTrees.map((tree) => (
            <use key={tree} href="#atlas-spruce" transform={tree} />
          ))}
        </g>
        <path
          fill="#36594e"
          d="M546 304c35-9 53-17 70-24l44-12 56-15 73-16 59-19 52-14v109l-139 14-105-13-64 9-62-3-14-7Z"
        />
        <g opacity=".49" fill="none" stroke="#85a48a" strokeWidth="1">
          <path d="m583 300 45-12 33-13 38-6 31-12m-118 45 38-8 37-14 30-4 32-12 55-13m-59 21 32-9 23-3 43-14 33-6m-82 27 28-6 36-12 29-4" />
        </g>
        <path
          fill="#284a3e"
          d="M0 274c40 1 85 19 121 30l50 5 52 17 22 1 38 12 41 3-23 7-75 9-63-5-83 1L0 372Z"
        />
        <path
          fill="#213e36"
          d="M0 302c55 2 108 33 138 38l50 7 49 14 50 2 33 15 49 4-74 15-74 33H0Z"
        />
        <g fill="#203e35">
          {nearTrees.map((tree) => (
            <use key={tree} href="#atlas-spruce" transform={tree} />
          ))}
        </g>
        <path d={frontBank + "V430Z"} fill="#203e35" />
        <g clipPath="url(#atlas-bank)" fill="none" stroke="#8ba187" strokeWidth="1">
          {[0, 5, 11, 18, 25, 33, 42, 52, 64, 77, 92, 108, 125, 143].map((offset, index) => (
            <path
              key={offset}
              d={contour}
              transform={`translate(0 ${String(offset)})`}
              opacity={index % 4 === 0 ? ".42" : ".24"}
            />
          ))}
          <path
            d="m448 393 29-14 22-3m-73 29 34-12 15-8m160-63 37-7 20-9m-121 49 27-8 23-11m121-43 22-8 25-1m-3 32 25-4 26-9m-187 80 25-11 31-5m18 16 38-9 17-10m47 6 24-9 17-1"
            opacity=".4"
          />
        </g>
        <g fill="#19362e">
          {foregroundTrees.map(([x, y, height]) => (
            <use
              key={x}
              href="#atlas-near-spruce"
              transform={`translate(${String(x)} ${String(y)}) scale(${String(height / 60)})`}
            />
          ))}
        </g>
        <path
          fill="#19352d"
          d="m395 430 30-17 34-8 27-11 34-5 25-16 33-6 23-15 36-8 28-11 29-4 46-17 35-7 41-17 50-4 34-9v155Z"
          opacity=".82"
        />
        <g fill="none" stroke="#79937b" strokeWidth="1.05" opacity=".4">
          <path d="m600 374 22-10 29-5 27-13m-51 25 27-8 24-11 21-3m26-11 23-8 26-5m-91 65 25-10 26-6 35-13m21-20 24-8 33-4m-93 53 23-10 20-4m-239 38 29-6 17-9m69 22 32-9 24-15m67 6 27-12 15-2" />
        </g>
      </svg>
      <span className="home-plate-caption">
        <span aria-hidden="true" /> Alpine relief
      </span>
    </div>
  );
}
