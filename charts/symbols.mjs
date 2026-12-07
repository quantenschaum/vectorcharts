// Procedural seamark symbols (INT 1 / IALA A inspired). Icons are drawn on demand from a key
// "kind|shape|colours|pattern|topmark|topmarkColour" so every tagged combination renders
// correctly without a sprite sheet, crisp at any devicePixelRatio.

const PAINT = {
  red: '#d7262f', green: '#109a4b', yellow: '#f6c500', black: '#1b1b1b', white: '#ffffff',
  blue: '#1f5fbf', orange: '#f28c1a', grey: '#8a8f96', brown: '#7b5a3a', amber: '#f2a900', violet: '#8a3fc7',
};
const W = 32, H = 44;      // css px canvas; position circle sits at (W/2, BASE)
const CX = W / 2, BASE = H - 4;
const TOP_PAD = 12;        // extra rows above buoys and beacons for their topmarks

function bandFill(ctx, colours, pattern, x0, y0, x1, y1) {
  const cs = colours.length ? colours : ['grey'];
  const n = cs.length;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = PAINT[cs[i]] || PAINT.grey;
    if (pattern === 'vertical' || pattern === 'stripes') {
      const w = (x1 - x0) / n; ctx.fillRect(x0 + i * w, y0, w + 0.5, y1 - y0);
    } else if (pattern === 'diagonal') {
      ctx.fillStyle = PAINT[cs[i % n]]; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    } else {
      const h = (y1 - y0) / n; ctx.fillRect(x0, y0 + i * h, x1 - x0, h + 0.5);
    }
  }
}

function bodyPath(ctx, shape, b) {
  // returns top y of body
  ctx.beginPath();
  switch (shape) {
    case 'conical': case 'cone':
      ctx.moveTo(CX - 7, b); ctx.lineTo(CX + 7, b); ctx.lineTo(CX, b - 17); ctx.closePath(); return b - 17;
    case 'can': case 'cylindrical':
      ctx.rect(CX - 6, b - 13, 12, 13); return b - 13;
    case 'spherical': case 'sphere':
      ctx.arc(CX, b - 7, 7, 0, Math.PI * 2); return b - 14;
    case 'barrel':
      ctx.ellipse(CX, b - 5, 9, 5, 0, 0, Math.PI * 2); return b - 10;
    case 'super-buoy':
      ctx.moveTo(CX - 10, b); ctx.lineTo(CX + 10, b); ctx.lineTo(CX + 7, b - 12); ctx.lineTo(CX - 7, b - 12); ctx.closePath(); return b - 12;
    case 'spar': case 'stake': case 'pole': case 'post': case 'perch': case 'withy':
      ctx.rect(CX - 2, b - 22, 4, 22); return b - 22;
    case 'tower': case 'pile':
      ctx.moveTo(CX - 6, b); ctx.lineTo(CX + 6, b); ctx.lineTo(CX + 3.5, b - 22); ctx.lineTo(CX - 3.5, b - 22); ctx.closePath(); return b - 22;
    case 'lattice':
      ctx.moveTo(CX - 7, b); ctx.lineTo(CX + 7, b); ctx.lineTo(CX + 3, b - 22); ctx.lineTo(CX - 3, b - 22); ctx.closePath(); return b - 22;
    case 'cairn':
      ctx.moveTo(CX - 8, b); ctx.quadraticCurveTo(CX, b - 22, CX + 8, b); ctx.closePath(); return b - 12;
    case 'lightvessel':
      ctx.moveTo(CX - 12, b - 6); ctx.lineTo(CX + 12, b - 6); ctx.lineTo(CX + 8, b); ctx.lineTo(CX - 8, b); ctx.closePath();
      ctx.rect(CX - 1.5, b - 20, 3, 14); return b - 20;
    case 'pillar': default:
      ctx.moveTo(CX - 6.5, b); ctx.lineTo(CX + 6.5, b); ctx.lineTo(CX + 3, b - 20); ctx.lineTo(CX - 3, b - 20); ctx.closePath(); return b - 20;
  }
}

function cone(ctx, y, up, s = 5) {
  ctx.beginPath();
  if (up) { ctx.moveTo(CX - s, y); ctx.lineTo(CX + s, y); ctx.lineTo(CX, y - s * 1.5); }
  else { ctx.moveTo(CX - s, y - s * 1.5); ctx.lineTo(CX + s, y - s * 1.5); ctx.lineTo(CX, y); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  return y - s * 1.5;
}

function topmark(ctx, shape, colour, y, line) {
  if (!shape) return;
  ctx.fillStyle = PAINT[(colour || 'black').split(';')[0]] || PAINT.black;
  ctx.strokeStyle = line; ctx.lineWidth = 0.9;
  // short staff
  ctx.beginPath(); ctx.moveTo(CX, y); ctx.lineTo(CX, y - 2.5); ctx.stroke(); y -= 3;
  switch (shape) {
    case 'cone, point up': cone(ctx, y, true); break;
    case 'cone, point down': cone(ctx, y, false); break;
    case '2 cones up': { const t = cone(ctx, y, true); cone(ctx, t - 1.5, true); break; }
    case '2 cones down': { const t = cone(ctx, y, false); cone(ctx, t - 1.5, false); break; }
    case '2 cones base together': { const t = cone(ctx, y, false); cone(ctx, t, true); break; }
    case '2 cones point together': { const t = cone(ctx, y, true); cone(ctx, t, false); break; }
    case 'sphere': ctx.beginPath(); ctx.arc(CX, y - 4, 4, 0, 7); ctx.fill(); ctx.stroke(); break;
    case '2 spheres': for (const k of [0, 1]) { ctx.beginPath(); ctx.arc(CX, y - 3.6 - k * 7.6, 3.4, 0, 7); ctx.fill(); ctx.stroke(); } break;
    case 'cylinder': case 'can': ctx.beginPath(); ctx.rect(CX - 4, y - 8, 8, 8); ctx.fill(); ctx.stroke(); break;
    case 'square': case 'board': ctx.beginPath(); ctx.rect(CX - 4.5, y - 9, 9, 9); ctx.fill(); ctx.stroke(); break;
    case 'x-shape': case 'cross': {
      ctx.save(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath();
      if (shape === 'x-shape') { ctx.moveTo(CX - 4, y - 8); ctx.lineTo(CX + 4, y); ctx.moveTo(CX + 4, y - 8); ctx.lineTo(CX - 4, y); }
      else { ctx.moveTo(CX, y - 9); ctx.lineTo(CX, y); ctx.moveTo(CX - 4.5, y - 5); ctx.lineTo(CX + 4.5, y - 5); }
      ctx.stroke(); ctx.restore(); break;
    }
    case 'besom, point up': case 'broom, point up': case 'besom, point down': case 'broom, point down': {
      const up = shape.endsWith('up');
      ctx.save(); ctx.strokeStyle = PAINT.brown; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
      for (const dx of [-5, -2.5, 0, 2.5, 5]) {
        // 'point up' (starboard perch): twigs bound together at the top, spread at the bottom, like ▲
        if (up) { ctx.moveTo(CX, y - 9); ctx.lineTo(CX + dx, y); } else { ctx.moveTo(CX, y); ctx.lineTo(CX + dx, y - 9); }
      }
      ctx.stroke(); ctx.restore(); break;
    }
    case 'triangle, point up': cone(ctx, y, true, 4.5); break;
    case 'triangle, point down': cone(ctx, y, false, 4.5); break;
    default: ctx.beginPath(); ctx.arc(CX, y - 3, 3, 0, 7); ctx.fill(); ctx.stroke();
  }
}

function positionMark(ctx, line, halo) {
  ctx.lineWidth = 1.2; ctx.strokeStyle = line; ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(CX, BASE, 2.2, 0, 7); ctx.fill(); ctx.stroke();
}

function drawBuoyLike(ctx, kind, shape, colours, pattern, topS, topC, th) {
  const cs = colours ? colours.split(';').map((s) => s.trim()) : [];
  let b = BASE - (kind === 'buoy' || kind === 'lightvessel' ? 1 : 0);
  // perch/withy: draw a thin brown stick if no colour given
  if ((shape === 'perch' || shape === 'withy') && !cs.length) cs.push('brown');
  ctx.save();
  const top = bodyPath(ctx, shape, b);
  ctx.save(); ctx.clip();
  bandFill(ctx, cs, pattern, 0, top - 1, W, b + 1);
  ctx.restore();
  bodyPath(ctx, shape, b);
  ctx.lineWidth = 1; ctx.strokeStyle = th.symbolLine; ctx.stroke();
  if (shape === 'lattice') {
    ctx.beginPath(); ctx.moveTo(CX - 6, b - 2); ctx.lineTo(CX + 3, b - 20); ctx.moveTo(CX + 6, b - 2); ctx.lineTo(CX - 3, b - 20);
    ctx.strokeStyle = th.symbolLine; ctx.lineWidth = 0.7; ctx.stroke();
  }
  ctx.restore();
  if (kind === 'buoy' || kind === 'lightvessel') { // waterline
    ctx.beginPath(); ctx.moveTo(CX - 10, BASE); ctx.lineTo(CX - 3, BASE); ctx.moveTo(CX + 3, BASE); ctx.lineTo(CX + 10, BASE);
    ctx.strokeStyle = th.symbolLine; ctx.lineWidth = 1; ctx.stroke();
  }
  topmark(ctx, topS, topC, top, th.symbolLine);
  positionMark(ctx, th.symbolLine, th.symbolHalo);
}

// landmarks in INT 1 style (E: church = cross, tower, chimney, mast, windmill, wind turbine ...),
// all standing on a small position circle
function drawLandmark(ctx, cat, th) {
  const L = th.symbolLine, F = th.symbolHalo, y = BASE - 2;
  ctx.strokeStyle = L; ctx.fillStyle = F; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (pts) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke(); };
  const shape = (draw) => { ctx.beginPath(); draw(); ctx.fill(); ctx.stroke(); };
  switch (cat) {
    case 'church': case 'chapel': { // cross on a circle
      const s = cat === 'church' ? 1 : 0.75;
      ctx.lineWidth = 1.6; line([[CX, y - 4], [CX, y - 4 - 16 * s]]); line([[CX - 5 * s, y - 4 - 11 * s], [CX + 5 * s, y - 4 - 11 * s]]); ctx.lineWidth = 1.2;
      break;
    }
    case 'water_tower':
      line([[CX - 3, y - 4], [CX - 2, y - 13]]); line([[CX + 3, y - 4], [CX + 2, y - 13]]);
      shape(() => ctx.ellipse(CX, y - 17, 6, 4.5, 0, 0, 7));
      break;
    case 'chimney':
      shape(() => { ctx.moveTo(CX - 3.5, y - 3); ctx.lineTo(CX - 2, y - 21); ctx.lineTo(CX + 2, y - 21); ctx.lineTo(CX + 3.5, y - 3); ctx.closePath(); });
      ctx.lineWidth = 0.9; line([[CX + 1, y - 23], [CX + 4, y - 26], [CX + 8, y - 26], [CX + 11, y - 29]]); // smoke
      break;
    case 'mast':
      line([[CX, y - 4], [CX, y - 24]]); line([[CX - 4, y - 4], [CX, y - 14], [CX + 4, y - 4]]);
      ctx.beginPath(); ctx.arc(CX, y - 24, 1.6, 0, 7); ctx.fillStyle = L; ctx.fill();
      break;
    case 'windmill':
      line([[CX - 6, y - 19], [CX + 6, y - 7]]); line([[CX + 6, y - 19], [CX - 6, y - 7]]);
      shape(() => ctx.arc(CX, y - 13, 1.8, 0, 7));
      break;
    case 'wind_turbine': case 'windmotor': {
      const hy = y - 18;
      line([[CX, y - 4], [CX, hy]]);
      for (const a of [-90, 30, 150]) { const r = (a * Math.PI) / 180; line([[CX, hy], [CX + Math.cos(r) * 9, hy + Math.sin(r) * 9]]); }
      shape(() => ctx.arc(CX, hy, 1.5, 0, 7));
      break;
    }
    case 'silo': shape(() => { ctx.roundRect(CX - 4.5, y - 20, 9, 15, [4.5, 4.5, 0, 0]); }); break;
    case 'gasometer': shape(() => ctx.ellipse(CX, y - 11, 7, 6, 0, 0, 7)); break;
    case 'flagstaff':
      line([[CX, y - 4], [CX, y - 22]]); shape(() => { ctx.moveTo(CX, y - 22); ctx.lineTo(CX + 8, y - 19); ctx.lineTo(CX, y - 16); ctx.closePath(); });
      break;
    default: // tower, lighthouse without light, OpenSeaMap landmark
      shape(() => { ctx.moveTo(CX - 4, y - 4); ctx.lineTo(CX - 2.2, y - 20); ctx.lineTo(CX + 2.2, y - 20); ctx.lineTo(CX + 4, y - 4); ctx.closePath(); });
  }
  ctx.fillStyle = F; ctx.strokeStyle = L; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(CX, y, 3.6, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, y, 1.1, 0, 7); ctx.fillStyle = L; ctx.fill();
}

// stones stand out: red dashed ring on a light disc, so it reads on every depth colour
function dangerRing(ctx, x, y, r, th) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  // at night (dangerFill) the disc itself takes the danger colour (owner 2.9.8)
  ctx.globalAlpha = th.dangerFill ? 0.9 : 0.8; ctx.fillStyle = th.dangerFill ? th.danger : th.symbolHalo; ctx.fill(); ctx.globalAlpha = 1;
  ctx.lineWidth = 1.8; ctx.strokeStyle = th.danger; dashed(ctx, x, y, r, r, 3.2, 2.4);
}
// dashed circle or ellipse, each dash its own arc: Safari draws setLineDash on these small icons as a solid line
function dashed(ctx, x, y, rx, ry, on, off) {
  const n = Math.max(6, Math.round((Math.PI * (rx + ry)) / (on + off))), step = (2 * Math.PI) / n, cap = ctx.lineCap;
  ctx.lineCap = 'butt'; ctx.beginPath();
  for (let i = 0; i < n; i++) { const a = i * step; ctx.moveTo(x + rx * Math.cos(a), y + ry * Math.sin(a)); ctx.ellipse(x, y, rx, ry, 0, a, a + step * (on / (on + off))); }
  ctx.stroke(); ctx.lineCap = cap;
}

function drawDanger(ctx, kind, cat, wl, th) {
  ctx.strokeStyle = th.symbolLine; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  const y = BASE - 6;
  if (kind === 'wreck') {
    const dangerous = cat !== 'non-dangerous_wreck' && cat !== 'hull_showing' ? true : false;
    ctx.beginPath(); ctx.moveTo(CX - 9, y); ctx.lineTo(CX + 9, y);
    for (const dx of [-4, 0, 4]) { ctx.moveTo(CX + dx, y - 4); ctx.lineTo(CX + dx, y + 4); }
    ctx.stroke();
    if (dangerous) { ctx.lineWidth = 1; dashed(ctx, CX, y, 12, 7, 1.5, 2); }
  } else if (kind === 'rock' && cat === 'ring') {
    // depth figure is drawn by the style inside this ring (centred icon, see 'rock-depth' layer). Same ring
    // as the deep stones below, only red on a light disc and a little bolder (1.1 was too faint, a bold ring
    // overloaded: owner 2026-11-12 and 2026-11-22)
    ctx.beginPath(); ctx.arc(CX, H / 2, 8.5, 0, 7);
    ctx.globalAlpha = th.dangerFill ? 0.9 : 0.8; ctx.fillStyle = th.dangerFill ? th.danger : th.symbolHalo; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = th.danger; ctx.lineWidth = 1.6; dashed(ctx, CX, H / 2, 8.5, 8.5, 1.8, 1.8);
  } else if (kind === 'rock' && cat === 'deep') {
    // a stone well below the safety depth: the plain thin ring, no red
    ctx.lineWidth = 1.1; dashed(ctx, CX, H / 2, 8.5, 8.5, 1.6, 1.8);
  } else if (kind === 'rock') {
    dangerRing(ctx, CX, y, 9.5, th);
    ctx.strokeStyle = th.dangerFill ? th.deep : th.danger; ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (wl === 'awash') {
      for (let a = 0; a < 4; a++) { const r = (a * Math.PI) / 4; ctx.moveTo(CX - 5 * Math.cos(r), y - 5 * Math.sin(r)); ctx.lineTo(CX + 5 * Math.cos(r), y + 5 * Math.sin(r)); }
    } else { ctx.moveTo(CX - 5, y); ctx.lineTo(CX + 5, y); ctx.moveTo(CX, y - 5); ctx.lineTo(CX, y + 5); }
    ctx.stroke();
  } else {
    ctx.lineWidth = 1.1; dashed(ctx, CX, y, 7, 7, 1.5, 2);
    ctx.font = '600 6px system-ui'; ctx.fillStyle = th.symbolLine; ctx.textAlign = 'center'; ctx.fillText('Obstn', CX, y + 2);
  }
}

function drawHarbour(ctx, cat, th) {
  const y = BASE - 8, m = th.magenta;
  ctx.fillStyle = th.symbolHalo; ctx.strokeStyle = m; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(CX, y, 9, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
  if (cat === 'marina' || cat === 'marina_no_facilities' || cat === 'yacht_club' || cat === 'boatyard') {
    ctx.fillStyle = m; ctx.beginPath(); ctx.moveTo(CX - 1, y - 6); ctx.lineTo(CX - 1, y + 2); ctx.lineTo(CX - 6, y + 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(CX + 0.5, y - 6); ctx.lineTo(CX + 0.5, y + 2); ctx.lineTo(CX + 5, y + 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(CX - 6, y + 4); ctx.quadraticCurveTo(CX, y + 7, CX + 6, y + 4); ctx.stroke();
  } else if (cat.startsWith('fac:')) {
    facility(ctx, cat.slice(4), y, m, th.symbolHalo);
  } else {
    anchor(ctx, y, m);
  }
}

// small craft facilities (owner 2026-11-30: not an anchor for every one): pictograms in the harbour circle
function facility(ctx, kind, y, m, halo) {
  ctx.strokeStyle = m; ctx.fillStyle = m; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const drop = (cx, cy, r) => { ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.6); ctx.quadraticCurveTo(cx + r * 1.1, cy - r * 0.2, cx + r, cy + r * 0.3);
    ctx.arc(cx, cy + r * 0.3, r, 0, Math.PI); ctx.quadraticCurveTo(cx - r * 1.1, cy - r * 0.2, cx, cy - r * 1.6); ctx.fill(); };
  if (kind === 'fuel') { // fuel pump with hose
    ctx.strokeRect(CX - 4.5, y - 5, 6, 10); ctx.fillRect(CX - 3.2, y - 3.6, 3.4, 2.6);
    ctx.beginPath(); ctx.moveTo(CX + 1.5, y - 3); ctx.lineTo(CX + 4, y - 1); ctx.lineTo(CX + 4, y + 3); ctx.lineTo(CX + 2.5, y + 4); ctx.stroke();
  } else if (kind === 'slipway') { // boat on a ramp running down into the water, as on the usual slipway signs (owner
    // 2026-12-01: the bare ramp was not understood; a lone slanted stroke before read as "prohibited")
    // the ramp is a short filled wedge of land: as a stroke right across the circle it read as "prohibited" again
    const a = Math.atan2(4, 9.5);
    ctx.beginPath(); ctx.moveTo(CX - 7.2, y - 0.6); ctx.lineTo(CX + 2.3, y + 3.4); ctx.lineTo(CX - 6.4, y + 3.4); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(CX - 2.8, y + 0.9); ctx.rotate(a); // hull with a small cabin resting on the ramp (owner: it looked as if
    // flying), a light outline keeps the two apart
    ctx.beginPath(); ctx.moveTo(-4.4, -2.4); ctx.lineTo(4.4, -2.4); ctx.lineTo(2.8, 0); ctx.lineTo(-3.2, 0); ctx.closePath(); ctx.rect(-2, -4.4, 3.4, 2.2);
    ctx.lineWidth = 1; ctx.strokeStyle = halo; ctx.stroke(); ctx.fill(); ctx.strokeStyle = m; ctx.restore();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(CX + 0.5, y + 2.4); // water at the foot of the ramp
    ctx.quadraticCurveTo(CX + 2.1, y + 1.1, CX + 3.7, y + 2.4); ctx.quadraticCurveTo(CX + 5.3, y + 3.7, CX + 6.9, y + 2.4); ctx.stroke();
  } else if (kind === 'crane') { // crane with hook
    ctx.beginPath(); ctx.moveTo(CX - 4, y + 6); ctx.lineTo(CX - 4, y - 5); ctx.lineTo(CX + 5, y - 5); ctx.moveTo(CX - 4, y - 2); ctx.lineTo(CX - 1, y - 5);
    ctx.moveTo(CX + 4, y - 5); ctx.lineTo(CX + 4, y + 1); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX + 3, y + 1.5, 1.4, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.moveTo(CX - 6, y + 6); ctx.lineTo(CX - 2, y + 6); ctx.stroke();
  } else if (kind === 'service') { // open-ended spanner, slanted (owner 2026-12-01: a ring on a stroke read as a key)
    // centred in the circle and short enough to keep clear of its ring (owner: it stuck to the upper right edge)
    ctx.save(); ctx.translate(CX, y); ctx.rotate(Math.PI / 4);
    ctx.beginPath(); ctx.roundRect(-1.3, -1.5, 2.6, 7, 1.3); ctx.fill(); // handle
    ctx.beginPath(); ctx.arc(0, -3, 3, 0, 7); ctx.fill(); // head
    ctx.fillStyle = halo; ctx.beginPath(); ctx.rect(-1.1, -6.6, 2.2, 3.7); ctx.fill(); // jaw
    ctx.restore(); ctx.fillStyle = m;
  } else if (kind === 'pumpout') { // drop with an arrow down into the tank
    drop(CX - 2, y - 1, 2.4);
    ctx.beginPath(); ctx.moveTo(CX + 3.5, y - 5); ctx.lineTo(CX + 3.5, y + 4); ctx.moveTo(CX + 1.5, y + 2); ctx.lineTo(CX + 3.5, y + 4.5); ctx.lineTo(CX + 5.5, y + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CX - 5, y + 5.5); ctx.lineTo(CX + 5, y + 5.5); ctx.stroke();
  } else if (kind === 'water') { // drinking water
    drop(CX, y, 3.2);
  } else if (kind === 'power') { // shore power
    ctx.beginPath(); ctx.moveTo(CX + 1.5, y - 6); ctx.lineTo(CX - 3, y + 1); ctx.lineTo(CX, y + 1); ctx.lineTo(CX - 1.5, y + 6); ctx.lineTo(CX + 3, y - 1); ctx.lineTo(CX, y - 1); ctx.closePath(); ctx.fill();
  } else anchor(ctx, y, m);
}

function anchor(ctx, y, c) {
  ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(CX, y - 5, 1.6, 0, 7); ctx.moveTo(CX, y - 3.4); ctx.lineTo(CX, y + 5);
  ctx.moveTo(CX - 3.5, y - 1.5); ctx.lineTo(CX + 3.5, y - 1.5);
  ctx.moveTo(CX - 5, y + 1.5); ctx.quadraticCurveTo(CX - 4, y + 5.5, CX, y + 5.5); ctx.quadraticCurveTo(CX + 4, y + 5.5, CX + 5, y + 1.5);
  ctx.stroke();
}

const FLARE = { red: '#e0262f', green: '#18a64a', yellow: '#f2c40c', blue: '#2f6fd6', violet: '#8e44ad', orange: '#f08a14' };
function drawFlare(ctx, colours, th) {
  // teardrop pointing SE (135°) from the light's position (canvas centre), as ECDIS draws it (S-52; owner 2026-11-30,
  // NE before); a light of several colours gets a fan of narrow flares side by side (red, white, green); white is drawn
  // yellow
  const cs = colours.split(';');
  const s = 44; ctx.translate(s / 2, s / 2); ctx.rotate(Math.PI / 4);
  const n = cs.length, step = 0.36; // rad between neighbouring flares
  cs.forEach((col, i) => {
    ctx.save(); ctx.rotate((i - (n - 1) / 2) * step);
    const w = n > 1 ? 3.6 : 6; // half width: narrower in a fan
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(4, -w / 3, 16, -w, 19, 0); ctx.bezierCurveTo(16, w, 4, w / 3, 0, 0);
    ctx.fillStyle = FLARE[col] || FLARE.yellow; // always the light's own colour, white (and unknown) as yellow
    ctx.globalAlpha = 0.95; ctx.fill();
    ctx.globalAlpha = 1; ctx.lineWidth = 0.6; ctx.strokeStyle = th.symbolHalo; ctx.stroke();
    ctx.restore();
  });
}

export function makeIcon(id, prefix, th) {
  if (!id.startsWith(prefix)) return null;
  const key = id.slice(prefix.length);
  const dpr = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1))); // whole number: with page zoom the ratio is fractional and the image size would not match its pixels
  const [kind, a = '', b = '', c = '', d = '', e = ''] = key.split('|');
  if (kind === 'pattern') return makePattern(a, th, dpr);
  if (kind === 'pylon') return makePylon(th, dpr);
  if (kind === 'windpark') return makeWindpark(th, dpr);
  const flare = kind === 'flare';
  // buoys and beacons get headroom: tall bodies with two-cone topmarks (cardinals, isolated danger)
  // reach above the 44 px box; the icon is anchored at its bottom, so the extra rows only add space on top
  const buoyLike = kind === 'buoy' || kind === 'beacon' || kind === 'lightvessel';
  const pad = buoyLike ? TOP_PAD : 0;
  const w = flare ? 44 : W, h = flare ? 44 : H + pad;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.translate(0, pad);
  if (flare) drawFlare(ctx, a, th);
  else if (kind === 'buoy' || kind === 'beacon' || kind === 'lightvessel') drawBuoyLike(ctx, kind, a, b, c, d, e, th);
  else if (kind === 'landmark') drawLandmark(ctx, a, th);
  else if (kind === 'wreck' || kind === 'rock' || kind === 'obstruction') drawDanger(ctx, kind, a, b, th);
  else if (kind === 'platform') { // INT 1 L10: square with centre dot, dashed outline when disused
    ctx.strokeStyle = th.symbolLine; ctx.fillStyle = th.symbolHalo; ctx.lineWidth = 1.6;
    if (a === 'disused') ctx.setLineDash([2.5, 2]);
    ctx.beginPath(); ctx.rect(CX - 6, BASE - 14, 12, 12); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(CX, BASE - 8, 1.8, 0, 7); ctx.fillStyle = th.symbolLine; ctx.fill();
  }
  else if (kind === 'harbour') drawHarbour(ctx, a, th);
  else if (kind === 'anchorage' || kind === 'anchor_berth') anchor(ctx, BASE - 8, th.magenta);
  else if (kind === 'mooring') {
    ctx.strokeStyle = th.symbolLine; ctx.fillStyle = th.symbolHalo; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(CX - 5, BASE); ctx.lineTo(CX + 5, BASE); ctx.lineTo(CX + 3, BASE - 6); ctx.lineTo(CX - 3, BASE - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else return null;
  return { width: w * dpr, height: h * dpr, data: ctx.getImageData(0, 0, w * dpr, h * dpr).data, pixelRatio: dpr };
}

// line patterns, repeated along a line by MapLibre (line-pattern): 'cable' is the submarine cable of
// INT 1 L30, a wavy line, here dotted so it stands apart from area outlines. One period per image.
function makePattern(name, th, dpr) {
  if (name !== 'cable') return null;
  const w = 22, h = 8, amp = 2.4, r = 0.85;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = th.cable;
  for (let x = 0; x < w; x += w / 9) { // 9 dots per wave, evenly spaced so the image tiles seamlessly
    ctx.beginPath(); ctx.arc(x + r, h / 2 + amp * Math.sin((2 * Math.PI * x) / w), r, 0, 7); ctx.fill();
  }
  return { width: w * dpr, height: h * dpr, data: ctx.getImageData(0, 0, w * dpr, h * dpr).data, pixelRatio: dpr };
}

// pylon of an overhead power line, set along the line in magenta (as the cables): a slim lattice mast with
// one cross arm, standing on the line. 14 x 18 px, anchored at its foot.
function makePylon(th, dpr) {
  const w = 14, h = 18;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const mast = () => {
    ctx.beginPath();
    ctx.moveTo(3.5, 17); ctx.lineTo(7, 2); ctx.lineTo(10.5, 17);   // legs
    ctx.moveTo(2, 5.5); ctx.lineTo(12, 5.5);                       // cross arm
    ctx.moveTo(4.6, 12.5); ctx.lineTo(9.4, 12.5);                  // brace
    ctx.moveTo(5.3, 9.5); ctx.lineTo(9.4, 12.5); ctx.moveTo(8.7, 9.5); ctx.lineTo(4.6, 12.5); // lattice
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  mast(); ctx.strokeStyle = th.symbolHalo; ctx.lineWidth = 3; ctx.stroke(); // halo, readable on every depth colour
  mast(); ctx.strokeStyle = th.cable; ctx.lineWidth = 1.3; ctx.stroke();
  return { width: w * dpr, height: h * dpr, data: ctx.getImageData(0, 0, w * dpr, h * dpr).data, pixelRatio: dpr };
}

// a wind farm in the overview (owner 2026-12-04: "eine Gruppe von 3 großen Windrädern als Symbol"): three turbines, the
// middle one tallest, on a short base line; drawn with a halo so it reads on every depth colour. 46 x 34 px, centred.
function makeWindpark(th, dpr) {
  const w = 46, h = 34;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const base = h - 3;
  const turbine = (x, hub, r, rot) => {
    ctx.moveTo(x, base); ctx.lineTo(x, hub);
    for (const a of [-90, 30, 150]) { const q = ((a + rot) * Math.PI) / 180; ctx.moveTo(x, hub); ctx.lineTo(x + Math.cos(q) * r, hub + Math.sin(q) * r); }
  };
  const all = () => { ctx.beginPath(); turbine(10, 15, 7.5, 20); turbine(36, 15, 7.5, -10); turbine(23, 11, 9.5, 0); ctx.moveTo(4, base); ctx.lineTo(42, base); };
  all(); ctx.strokeStyle = th.symbolHalo; ctx.lineWidth = 4; ctx.stroke();
  all(); ctx.strokeStyle = th.symbolLine; ctx.lineWidth = 1.5; ctx.stroke();
  for (const [x, y] of [[10, 15], [36, 15], [23, 11]]) { ctx.beginPath(); ctx.arc(x, y, 1.7, 0, 7); ctx.fillStyle = th.symbolLine; ctx.fill(); }
  return { width: w * dpr, height: h * dpr, data: ctx.getImageData(0, 0, w * dpr, h * dpr).data, pixelRatio: dpr };
}

// small standalone preview canvas for the info card
export function iconDataURL(key, th) {
  const img = makeIcon('x:' + key, 'x:', th);
  if (!img) return null;
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c.toDataURL();
}
import { THEMES } from "./seekarte.mjs";

export default function symbol(id) {
  return makeIcon(id, "day:", THEMES.day);
}
