// 本地样片。所有坐标使用 800 × 500 的画幅，缩略图和详情共用矢量原稿。
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const scene = (sky, layers) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <linearGradient id="sky" x2="0" y2="1">
      ${sky.map((color, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${color}"/>`).join('')}
    </linearGradient>
    <path id="bird" d="M0 0Q13-3 22 5Q29-6 46-8Q30-2 22 10Q13 2 0 0Z"/>
  </defs>
  <rect width="800" height="500" fill="url(#sky)"/>
  ${layers}
</svg>`);

const gulls = (x, y, color) => `<g transform="translate(${x} ${y})" fill="${color}">
  <use href="#bird" transform="rotate(13)"/><use href="#bird" transform="translate(49 -24) scale(.64)"/>
  <use href="#bird" transform="translate(-31 21) scale(.49) rotate(-8)"/>
</g>`;
const ripples = (top, tint) => `<g fill="${tint}">${repeat(56, i =>
  `<rect x="${(i * 337) % 811 - 30}" y="${top + (i * 53) % (500 - top)}" width="${10 + i * 11 % 85}" height="${i % 3 + 1}" opacity=".${1 + i % 5}"/>`)}</g>`;

export const fuji = scene(['#ad5368', '#fe9976', '#ffcf91', '#ffae91'], `
  <circle cx="571" cy="165" r="102" fill="#ffe4a5"/>
  <path fill="#fff0c3" opacity=".65" d="M0 123Q142 109 258 121L92 126H0M370 164L430 160L650 161L720 168L400 166M605 123H800V116L690 117Z"/>
  <path fill="#9e5470" d="M0 245L99 233L203 260L301 262L560 252L638 222L714 214L800 182V320H0Z"/>
  <path fill="#554264" d="M49 307L193 258L269 223L339 177L394 117L416 117L426 120L444 117L457 119L520 183L576 218L657 258L765 293V325H49Z"/>
  <path fill="#fff2ce" d="M301 202L339 177L394 117L416 117L426 120L444 117L457 119L520 183L576 218L491 179L508 202L461 162L478 201L441 150L422 182L424 162L403 195L407 168L351 221L376 178L330 209L353 174Z"/>
  <path fill="#e69898" d="M301 202L339 177L394 117H415L400 143L404 135L397 161L344 226L370 185L277 249L333 203L354 176Z"/>
  <path fill="#393352" d="M424 162L416 196L427 181L403 264L404 223L371 261L402 196ZM452 170L528 254L493 234L513 262L474 224Z"/>
  <path fill="#2d304c" d="M0 251L184 238L264 283L391 278L483 299L643 263L680 275L800 235V325H0Z"/>
  <path fill="#ef8e75" d="M0 318H800V500H0Z"/>
  <path fill="#a35970" d="M141 325L661 326L530 366H483L499 372L391 406L343 377H371L229 344L308 346Z"/>
  <path fill="#ffdd90" d="M522 328H639L548 336L613 341L555 349L594 352L551 362L605 371L535 379L582 371L521 363L570 354L524 348L566 342Z"/>
  ${ripples(325, '#ffe8b6')}
  <path fill="#24273e" d="M0 312L127 302L210 353L318 412L432 443L481 500H0ZM800 374L713 401L682 437L589 466L536 500H800Z"/>
  <g fill="#201f38" transform="translate(160 75)">
    <path d="M-4 69L-1 0H2L5 69M-17 44H18L10 48H-10M-9 24H10L4 28H-4M-35 203H35V282H-35Z"/>
    ${repeat(4, i => `<g transform="translate(0 ${i * 47}) scale(${1 + i * .13} 1)">
      <path d="M-23 77H23V117H-23Z"/><path fill="#ee745c" d="M4 81H22V103H4Z"/>
      <path d="M-75 73Q-50 79 -8 53H8Q51 81 75 73L61 83H-61Z"/><path fill="#f5af6d" d="M4 85H12V98H4Z"/>
    </g>`)}
  </g>
  <path fill="#151c32" d="M0 0L26 0L70 69L157 46L201 19L180 43L251 32L312 0H335L256 41L148 62L66 92L0 75ZM0 306L77 351L187 375L267 438L440 470L484 500H0Z"/>
  ${repeat(40, i => `<circle cx="${i * 43 % 360}" cy="${(i * 37 % 115) - (i * 43 % 360) / 5 - 24}" r="${i % 17 + 8}" fill="${['#592440', '#ae3d55', '#f16773', '#fa9691'][i % 4]}"/>`)}
  ${gulls(681, 99, '#593350')}
`);

export const coast = scene(['#1986b0', '#74cbd4', '#fff4c2'], `
  <path fill="#fffbdf" d="M0 26Q44 8 95 93Q126 80 149 122Q242 82 264 145Q291 128 311 159H0ZM399 119Q441 91 465 106Q503 61 526 68Q568 0 637 33Q721 1 746 61Q777 50 800 66V128H386Z"/>
  <path fill="#d5e7cf" d="M0 86Q40 78 82 131Q143 108 210 150L308 159H0ZM435 129Q470 111 522 113Q589 51 658 104Q696 71 800 78V130Z"/>
  <path fill="#468c95" d="M0 208L98 189L183 197L221 207L316 200L387 229L609 222L688 199L733 212L800 201V258H0Z"/>
  <path fill="#157d91" d="M0 231H800V500H0Z"/>
  <path fill="#41beb9" d="M0 267L370 254L291 276L800 249V500H0Z"/>
  <path fill="#92e1c5" d="M0 422Q200 281 503 296L431 314L800 295V500H0Z"/>
  ${ripples(244, '#fffee0')}
  <path fill="#fffbdb" d="M478 226L500 276H478ZM473 246V275H452ZM451 280H508L499 287H463Z"/>
  <path fill="#185048" d="M800 150L720 212L628 237L565 266L774 259L670 283L733 323L800 340Z"/>
  <path fill="#203e3f" d="M0 315L800 367V500H0Z"/>
  <g transform="translate(-10 205) skewY(4)">
    ${repeat(3, i => `<g transform="translate(${i * 212} 0)">
      <rect y="98" width="215" height="10" fill="#121f2d"/>
      <rect y="6" width="206" height="95" rx="10" fill="#f9ba41"/>
      <path fill="#ffecbe" d="M0 14H206V66H0Z"/>
      <path fill="#ca572b" d="M0 75H206V84H0Z"/>
      ${repeat(6, j => `<rect x="${8 + j * 32}" y="22" width="26" height="36" rx="3" fill="#183449"/>
        <path fill="#468d92" d="M${8 + j * 32} 22h26v7l-26 19Z"/>`)}
      <path fill="#405053" d="M6 9Q6 0 21 0H182Q206 0 206 10ZM24 96H68V104H24ZM138 96H182V104H138Z"/>
    </g>`)}
    <path fill="#ec8733" d="M608 12H631L645 98H605Z"/>
    <path fill="#172938" d="M615 19H632L639 58H614Z"/>
    <circle cx="627" cy="78" r="8" fill="#fff8bb"/>
    <path stroke="#cb8b56" stroke-width="5" d="M0 111H800M0 123H800"/>
  </g>
  <path stroke="#17353a" stroke-width="3" fill="none" d="M0 47Q108 102 226 98Q493 184 800 113M0 88Q98 132 226 125Q435 204 800 151"/>
  <path fill="#17353a" d="M195 48H206L215 441H191ZM157 93H246V101H157ZM163 121H236V129H163Z"/>
  <path fill="#568941" d="M0 319Q90 388 144 368Q278 420 335 396Q433 372 473 398Q598 465 800 328V500H0Z"/>
  <path fill="#0c493c" d="M0 370Q102 398 180 458Q375 391 464 452Q702 432 800 371V500H0Z"/>
  ${repeat(58, i => `<circle cx="${i * 89 % 804}" cy="${413 + i * 19 % 90}" r="${i % 5 + 1}" fill="${i % 2 ? '#fed561' : '#ffe6ad'}"/>`)}
  ${gulls(349, 74, '#194b58')}
`);

export const beacon = scene(['#334d75', '#ef8e6e', '#ffdb8f', '#496888'], `
  <circle fill="#ffe7a9" cx="227" cy="226" r="90"/>
  <path fill="#ffbf83" d="M0 164L153 173L262 178H0ZM198 221L439 212L503 221ZM682 126L800 99V126Z"/>
  <path fill="#725771" d="M0 177L105 246L152 255L193 292L263 304L395 295L503 239L589 247V323H0Z"/>
  <path fill="#263c57" d="M0 211L49 251L54 287L147 302V325H0Z"/>
  <path fill="#286277" d="M0 312H800V500H0Z"/>
  <path fill="#ffcd85" d="M144 312H291L231 320L299 326L189 333L257 341L227 349L238 356L198 366L260 372L111 390L202 372L171 367L210 351L152 340L181 336L223 326L159 325L208 318Z"/>
  ${ripples(312, '#ffd796')}
  <path fill="#142c43" d="M800 198L669 257L557 251L483 281L425 288L404 354L336 380L314 413L260 425L75 500H800Z"/>
  <path fill="#945163" d="M424 291L514 269L447 322L414 351ZM332 382L421 349L359 409L304 422ZM494 394L606 322L529 400L435 449ZM667 264L800 215L716 263L652 305Z"/>
  <path fill="#cc814f" d="M389 296L491 261L583 244L666 251L763 209L801 205L693 260L592 267L517 266Z"/>
  <g transform="translate(567 61)">
    <path fill="#fff1ce" d="M-17 75H17L33 193H-37Z"/>
    <path fill="#d84836" d="M-21 104H21L26 139H-27Z"/>
    <path fill="#0e2948" opacity=".45" d="M1 75H17L33 193H5Z"/>
    <path fill="#1e3045" d="M-31 65H31L23 80H-24ZM-28 39L-5 23H3L29 39ZM-2 2H2V29H-2ZM-21 38H21V66H-21ZM-10 88H-5V99H-10ZM-12 151H-5V162H-12Z"/>
    <path fill="#ffdd85" d="M-17 43H-5V60H-17ZM0 43H11V60H0Z"/>
    <path fill="#fff7cf" opacity=".32" d="M-13 47L-486 5L-473 90L-13 57Z"/>
  </g>
  <path fill="#fae0bb" d="M591 212H676V256H591Z"/>
  <path fill="#af3d33" d="M583 219L603 195H664L685 219Z"/>
  <path fill="#333452" d="M602 229H616V255H602ZM646 230H664V242H646Z"/>
  <path fill="#0d2139" d="M0 426L67 409L115 445L196 476L270 438L421 472L708 363L800 361V500H0Z"/>
  ${gulls(318, 77, '#342d41')}
`);

const skyline = (x, y, width, wall, neon) => `<g transform="translate(${x} ${y})">
  <path fill="${wall}" d="M0 340V0H${width}V340Z"/><path stroke="${neon}" stroke-width="4" d="M5 5V130M11 5V120"/>
  ${repeat(9, i => `<rect fill="${neon}" opacity=".${i % 3 + 3}" x="21" y="${8 + i * 14}" width="${width - 28}" height="5"/>`)}
</g>`;
export const night = scene(['#152153', '#945fac', '#ff81a5', '#153755'], `
  <circle cx="417" cy="173" r="89" fill="#fb96ac"/>
  <path fill="#ffa5b4" d="M110 159H410L260 167ZM350 188H633L429 192Z"/>
  ${repeat(10, i => skyline(155 + i * 53, 133 + i * 19 % 86, 58, '#654079', '#fe8daf'))}
  ${skyline(252, 89, 81, '#2e2963', '#65d3e1')}
  ${skyline(331, 205, 58, '#302358', '#fe566c')}
  ${skyline(461, 169, 81, '#2f2f65', '#61d7dc')}
  ${skyline(507, 65, 114, '#282556', '#fa4b85')}
  <path fill="#131a40" d="M0 0H146L260 91L264 156L344 198V362H0ZM800 0H679L593 38V133L526 169V222L479 249V362H800Z"/>
  <path stroke="#ff427d" stroke-width="10" d="M0 136L212 208V334M0 182L181 231V330M277 223V317M735 0V197L800 165M581 158V259"/>
  <path stroke="#68f3ec" stroke-width="7" d="M115 13V159M147 28V168M303 192V235M800 220L579 280V335M675 80V203M636 77V218M611 99V224"/>
  <path fill="#241b41" d="M0 351H800V500H0Z"/>
  <path fill="#ce375d" d="M287 352H434L375 388L347 391L402 393L312 414L353 420L193 451L310 455L211 500H40ZM660 358H698L784 490L704 469L660 375Z"/>
  <path fill="#3ab6ba" d="M468 352H579L549 370L618 385L555 396L629 407L555 418L771 453L659 447L711 500H616Z"/>
  ${ripples(354, '#d2699f')}
  <path fill="#121631" d="M406 305A17 17 0 1 1 426 305L445 379H434L442 426H429L412 374L405 426H391L394 371L381 367L391 315Z"/>
  <path fill="#fb315b" d="M328 299Q343 254 416 249Q480 252 500 299Q412 287 328 299Z"/>
  <path fill="#ff8f83" d="M328 299Q348 256 416 249Q373 265 369 294Z"/>
  ${repeat(90, i => `<path d="M${i * 183 % 800} ${i * 23 % 480}l-6 19" stroke="#eae8f9" opacity=".29"/>`)}
`);

export const dunes = scene(['#173f55', '#5eb4b1', '#ffdea0', '#fa9b4f'], `
  <circle cx="537" cy="237" r="129" fill="#ffe39a"/>
  <path fill="#d16947" d="M0 202Q139 256 238 222Q383 199 800 322V500H0Z"/>
  <path fill="#f8a351" d="M0 338Q287 403 509 294Q670 247 800 197V500H0Z"/>
  <path fill="#a64435" d="M395 339Q607 295 800 197V500H754Q725 339 395 339Z"/>
  <path fill="#562735" d="M0 500V272Q107 264 340 372Q500 458 800 426V500Z"/>
  <path fill="#e8763e" d="M0 325Q162 295 342 378Q212 342 0 420Z"/>
  ${[[278, 43, 1], [402, 120, 0.43], [152, 160, 0.28]].map(([x, y, scale]) => `<g transform="translate(${x} ${y}) scale(${scale})">
    <path fill="#fdd180" d="M0 0C96 0 96 83 13 146H-13C-96 83-96 0 0 0Z"/>
    <path fill="#dc4433" d="M0 0C-32 0-23 95-4 146H4C23 95 32 0 0 0ZM0 0C96 0 96 83 13 146Q80 19 0 0ZM0 0C-96 0-96 83-13 146Q-80 19 0 0Z"/>
    <path fill="#562735" d="M-12 151H12V165H-12Z"/>
  </g>`).join('')}
`);

export const orbit = scene(['#090f38', '#765590', '#f89888'], `
  ${repeat(92, i => `<circle fill="#fff6cd" cx="${i * 179 % 800}" cy="${i * i * 17 % 342}" r="${i % 2 + 1}"/>`)}
  <circle cx="460" cy="204" r="141" fill="#fcbaa0"/>
  <path fill="#e88278" d="M430 66A141 141 0 0 0 496 340Q312 220 430 66Z"/>
  <ellipse cx="460" cy="204" rx="326" ry="49" fill="none" stroke="#f3ba93" stroke-width="13" transform="rotate(-18 460 204)"/>
  <path fill="#fcbaa0" d="M360 188L410 102H546L590 154L426 212Z"/>
  <path fill="#54365e" d="M0 193L153 282L184 272L357 364L503 341L597 281L643 312L800 233V500H0Z"/>
  <path fill="#191530" d="M0 258L140 307L187 355L285 364L345 428L509 405L690 340L800 319V500H0Z"/>
  <path fill="#ffb391" d="M344 428L590 370L502 402L592 401L454 447L529 461L480 500H298L444 457L408 442L534 410Z"/>
`);
