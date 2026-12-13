const SVG_NS = 'http://www.w3.org/2000/svg';

function buildTicks(cx, cy, rInner, rOuterMajor, rOuterMinor, count) {
  const lines = [];
  for (let i = 0; i < count; i++) {
    const rad = (i * (360 / count) * Math.PI) / 180;
    const isMajor = i % (count / 12) === 0;
    const r2 = isMajor ? rOuterMajor : rOuterMinor;
    const x1 = (cx + Math.sin(rad) * rInner).toFixed(2);
    const y1 = (cy - Math.cos(rad) * rInner).toFixed(2);
    const x2 = (cx + Math.sin(rad) * r2).toFixed(2);
    const y2 = (cy - Math.cos(rad) * r2).toFixed(2);
    lines.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#6b4f1d" stroke-width="${isMajor ? 1.4 : 0.7}" opacity="${isMajor ? 0.9 : 0.55}"/>`
    );
  }
  return lines.join('');
}

function buildElementNode(cx, cy, glyphSvg, isCrimson = false) {
  const ringStroke = isCrimson ? '#91161e' : '#6b4f1d';
  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="22" fill="#ede5d0" fill-opacity="0.95" stroke="#6b4f1d" stroke-width="1.6"/>
      <circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${ringStroke}" stroke-width="0.9" stroke-dasharray="2.5 2"/>
      ${glyphSvg}
    </g>
  `;
}

function mountTransmutationCircle() {
  if (document.querySelector('.transmutation-bg')) return;

  const container = document.createElement('div');
  container.className = 'transmutation-bg no-print';
  container.setAttribute('aria-hidden', 'true');

  const cx = 250;
  const cy = 250;

  // Classical alchemical element & Tri-Prima vector glyphs
  const sulfurNode = buildElementNode(
    250,
    98,
    `<polygon points="250,86 258,99 242,99" fill="none" stroke="#91161e" stroke-width="1.6"/>
     <line x1="250" y1="99" x2="250" y2="111" stroke="#91161e" stroke-width="1.6"/>
     <line x1="244" y1="105" x2="256" y2="105" stroke="#91161e" stroke-width="1.6"/>`,
    true
  );

  const airNode = buildElementNode(
    381.6,
    174,
    `<polygon points="381.6,163 390.6,181 372.6,181" fill="none" stroke="#6b4f1d" stroke-width="1.6"/>
     <line x1="374.5" y1="172" x2="388.7" y2="172" stroke="#6b4f1d" stroke-width="1.4"/>`
  );

  const saltNode = buildElementNode(
    381.6,
    326,
    `<circle cx="381.6" cy="326" r="9.5" fill="none" stroke="#6b4f1d" stroke-width="1.6"/>
     <line x1="372.1" y1="326" x2="391.1" y2="326" stroke="#6b4f1d" stroke-width="1.6"/>`
  );

  const waterNode = buildElementNode(
    250,
    402,
    `<polygon points="250,413 241,395 259,395" fill="none" stroke="#182236" stroke-width="1.6"/>`
  );

  const earthNode = buildElementNode(
    118.4,
    326,
    `<polygon points="118.4,337 109.4,319 127.4,319" fill="none" stroke="#6b4f1d" stroke-width="1.6"/>
     <line x1="111.3" y1="328" x2="125.5" y2="328" stroke="#6b4f1d" stroke-width="1.4"/>`
  );

  const mercuryNode = buildElementNode(
    118.4,
    174,
    `<path d="M113,164 A6,6 0 0,0 123.8,164" fill="none" stroke="#182236" stroke-width="1.5"/>
     <circle cx="118.4" cy="172.5" r="5" fill="none" stroke="#182236" stroke-width="1.5"/>
     <line x1="118.4" y1="177.5" x2="118.4" y2="186" stroke="#182236" stroke-width="1.5"/>
     <line x1="114" y1="182" x2="122.8" y2="182" stroke="#182236" stroke-width="1.5"/>`
  );

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 500 500');
  svg.setAttribute('class', 'transmutation-svg');

  svg.innerHTML = `
    <defs>
      <path id="tc-ring-text-path" d="M 250,36 A 214,214 0 1,1 249.9,36 Z"/>
      <path id="tc-inner-text-path" d="M 250,152 A 98,98 0 1,1 249.9,152 Z"/>
    </defs>

    <!-- Outer Energy Circulation & Graduation Ring -->
    <circle cx="${cx}" cy="${cy}" r="240" fill="none" stroke="#6b4f1d" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="233" fill="none" stroke="#6b4f1d" stroke-width="1.1"/>
    <circle cx="${cx}" cy="${cy}" r="204" fill="none" stroke="#6b4f1d" stroke-width="1.4"/>
    <circle cx="${cx}" cy="${cy}" r="196" fill="none" stroke="#6b4f1d" stroke-width="0.9"/>

    ${buildTicks(cx, cy, 226, 233, 230, 72)}

    <!-- Curved Latin Alchemical Ring Inscription (V.I.T.R.I.O.L. & Classical Elements) -->
    <text font-family="Cinzel, Georgia, serif" font-size="10.2" font-weight="700" fill="#5e4317" letter-spacing="2.3">
      <textPath href="#tc-ring-text-path" startOffset="0%">
        VISITA INTERIORA TERRAE RECTIFICANDO INVENIES OCCULTUM LAPIDEM · SOLVE ET COAGULA · IGNIS · AQUA · AER · TERRA ·
      </textPath>
    </text>

    <!-- Compass Construction Arcs -->
    <g stroke="#6b4f1d" stroke-width="0.7" opacity="0.5" fill="none">
      <circle cx="${cx}" cy="${cy}" r="152" stroke-dasharray="4 4"/>
      <line x1="250" y1="54" x2="250" y2="446"/>
      <line x1="54" y1="250" x2="446" y2="250"/>
      <line x1="111.4" y1="111.4" x2="388.6" y2="388.6"/>
      <line x1="388.6" y1="111.4" x2="111.4" y2="388.6"/>
      <path d="M 118.4,174 A 152,152 0 0,1 381.6,174"/>
      <path d="M 118.4,326 A 152,152 0 0,0 381.6,326"/>
    </g>

    <!-- 8-Pointed Octagram (Two Rotated Containment Squares) -->
    <rect x="118.5" y="118.5" width="263" height="263" fill="none" stroke="#6b4f1d" stroke-width="1.35"/>
    <rect x="118.5" y="118.5" width="263" height="263" fill="none" stroke="#6b4f1d" stroke-width="1.2" transform="rotate(45 250 250)"/>

    <!-- Primary Hexagram (Upward Fire Triangle & Downward Water Triangle) -->
    <polygon points="250,64 411.1,343 88.9,343" fill="none" stroke="#6b4f1d" stroke-width="2.2"/>
    <polygon points="250,436 88.9,157 411.1,157" fill="none" stroke="#182236" stroke-width="1.9"/>

    <!-- Inner Ring & Subtle Alchemical Motto -->
    <circle cx="${cx}" cy="${cy}" r="108" fill="none" stroke="#6b4f1d" stroke-width="1.1"/>
    <circle cx="${cx}" cy="${cy}" r="88" fill="none" stroke="#6b4f1d" stroke-width="0.9"/>
    <text font-family="Cinzel, Georgia, serif" font-size="7.2" font-weight="700" fill="#6b4f1d" letter-spacing="2.8" opacity="0.85">
      <textPath href="#tc-inner-text-path" startOffset="2%">
        UNUS PRO OMNIBUS · OMNIS PRO UNO · EX NIHILO NIHIL FIT ·
      </textPath>
    </text>

    <!-- 6 Satellite Element Nodes -->
    ${sulfurNode}
    ${airNode}
    ${saltNode}
    ${waterNode}
    ${earthNode}
    ${mercuryNode}

    <!-- Central Philosopher's Stone Core & Flamel Emblem -->
    <circle cx="${cx}" cy="${cy}" r="58" fill="#ede5d0" fill-opacity="0.9" stroke="#91161e" stroke-width="2.1"/>
    <circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="#91161e" stroke-width="1" stroke-dasharray="3 2.5"/>

    <!-- Sol (Left) & Luna (Right) -->
    <circle cx="212" cy="250" r="6" fill="none" stroke="#a1792b" stroke-width="1.4"/>
    <circle cx="212" cy="250" r="1.6" fill="#a1792b"/>
    <path d="M291,244 A6.5,6.5 0 1,0 291,256 A4.8,4.8 0 1,1 291,244 Z" fill="none" stroke="#182236" stroke-width="1.3"/>

    <!-- Central Flamel Cross -->
    <g transform="translate(218, 217)">
      <path d="M25 12L27 6L32 9L37 6L39 12Z" fill="none" stroke="#a1792b" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M32 13V56M19 25H45" stroke="#91161e" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M20 22C13 16 7 18 5 24C10 23 15 24 20 26M44 22C51 16 57 18 59 24C54 23 49 24 44 26" fill="none" stroke="#a1792b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M27 54C22 49 24 43 32 41C40 39 41 34 32 32C25 30 26 26 32 24" fill="none" stroke="#182236" stroke-width="2.2" stroke-linecap="round"/>
    </g>
  `;

  container.appendChild(svg);
  document.body.appendChild(container);
}

mountTransmutationCircle();

