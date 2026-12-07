// Map style builder: one function, three looks (day / dusk / night), parameterised by the
// user's safety depth so depth shading and the safety contour follow the boat's draught.

export const THEMES = {
  day: {
    land: '#f1e6c6', landcover: '#e8dcb5', wood: '#dfd8b0', urban: '#e9dcc0', building: '#d8c9a3',
    road: '#ffffff', roadCase: '#d4c39b', rail: '#b8a98a', boundary: '#b58fb5',
    pier: '#d8c8a0', pontoon: '#efe6cf', mole: '#7d7262', coast: '#5b4b2e', nodata: '#c3d3df', drying: '#bdd5a4', dryingLine: '#7f9a62', lake: '#a9cdea',
    shallow0: '#6fa9dc', shallowSafe: '#a8cef0', deepSafe: '#d6e9f8', deep: '#ffffff', deepFar: '#ffffff',
    contour: '#7c9bb8', safety: '#173b63', sounding: '#5b6773', soundingShallow: '#0c1824',
    text: '#2b2a26', textHalo: 'rgba(255,255,255,0.85)', placeText: '#3a3326', waterText: '#2d5d8a',
    magenta: '#c0167a', restricted: '#c0167a', protect: '#2f8a3c', fairway: '#6b4fa3', cable: '#c0167a', track: '#202020',
    tss: '#a24bcf', symbolLine: '#151515', symbolHalo: '#ffffff', danger: '#d7262f',
  },
  dusk: {
    land: '#1d2024', landcover: '#22262a', wood: '#1f2a24', urban: '#24272c', building: '#2c3036',
    road: '#3a3f46', roadCase: '#2a2e33', rail: '#3a3f46', boundary: '#6c4e70',
    pier: '#4a4f57', pontoon: '#5d636c', mole: '#6f6b63', coast: '#8f8a7b', nodata: '#18293a', drying: '#2a3a2b', dryingLine: '#4c6a4d', lake: '#14304a',
    shallow0: '#2a6aa3', shallowSafe: '#1d4b76', deepSafe: '#122c45', deep: '#0b1a2a', deepFar: '#081320',
    contour: '#3e6a8f', safety: '#8fd0ff', sounding: '#7f93a6', soundingShallow: '#e8f2fb',
    text: '#d9dde3', textHalo: 'rgba(10,16,24,0.85)', placeText: '#c4c8ce', waterText: '#78a9d6',
    magenta: '#ff5fb7', restricted: '#e0559f', protect: '#5cc46a', fairway: '#a18be0', cable: '#d9559c', track: '#c9cfd6',
    tss: '#b77fe6', symbolLine: '#e7ecf1', symbolHalo: '#0b1a2a', danger: '#ff5a52',
  },
};
// night = dusk palette through the red filter (night.js); dangers (stones and wrecks at or above the safety depth, low
// bridges and power lines) take the safety contour's colour there: the red of the day turned into the red of everything
// else (owner 2.9.8: "rote Steine"), the light blue of the safety line comes out yellow
// (owner 2.9.8: stone rings filled in that colour, the figure dark in it: dangerFill)
THEMES.night = { ...THEMES.dusk, danger: THEMES.dusk.safety, dangerFill: true };

// all depth-band boundaries produced by build_depth_tiles.sh (positive metres)
export const DEPTH_STEPS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150];

const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

// colour of the band whose shallow edge is d metres
export function depthColour(d, safety, th) {
  if (d < 0) return th.drying;
  if (d < safety) return mix(th.shallow0, th.shallowSafe, Math.sqrt(d / safety));
  const deepLimit = Math.max(20, safety * 3);
  if (d < deepLimit) return mix(th.deepSafe, th.deep, Math.min(1, (d - safety) / (deepLimit - safety)) ** 0.7);
  return mix(th.deep, th.deepFar, Math.min(1, (d - deepLimit) / 80));
}

export function depthFillExpr(safety, th, prop = 'dmin') {
  const e = ['step', ['get', prop], th.drying];
  for (const d of DEPTH_STEPS) e.push(d, depthColour(d, safety, th));
  return e;
}

// snap a safety depth to the nearest contour level we actually have
export const snapSafety = (v) => DEPTH_STEPS.filter((d) => d > 0).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

const FONT = ['Noto Sans Regular'];
// protected zones among the restricted areas (OpenSeaMap restricted_area:category, tile key "cate", may be a list)
const PROTECTED_CATS = ['nature_reserve', 'ecological_reserve', 'bird_sanctuary', 'seal_sanctuary', 'fish_sanctuary', 'game_reserve'];
const PROTECTED = ['any', ...PROTECTED_CATS.map((c) => ['in', c, ['coalesce', ['get', 'cate'], '']])];
const FONT_B = ['Noto Sans Bold'];
const FONT_I = ['Noto Sans Italic'];

// Local dev reads the .pmtiles archives directly (needs HTTP Range). Static hosts like
// GitLab Pages ignore Range, so CI unpacks them into tiles/<name>/{z}/{x}/{y}.pbf.
function tileSource(base, name, minzoom, maxzoom, pmtiles) {
  return pmtiles
    ? { type: 'vector', url: `pmtiles://${base}/data/${name}.pmtiles` }
    : { type: 'vector', tiles: [`${base}/tiles/${name}/{z}/{x}/{y}.pbf`], minzoom, maxzoom };
}

// width of a bridge: roads wide, footbridges, tracks and railways narrow
const BRIDGE_W = (road, path) => ['match', ['get', 'class'], ['path', 'track', 'rail', 'transit', 'service'], path, road];

// Label of a seamark: name (or number) and light characteristic, as on paper charts, from zoom `from`.
// (zoom must stay the top-level step, so the landmark check sits inside it)
const markLabel = (on, from = 12) => (on ? ['step', ['zoom'], '', from, ['case', ['has', 'lm'], '', ['format',
  ['coalesce', ['get', 'name'], ['get', 'ref'], ''], { 'font-scale': 1.0 },
  ['case', ['all', ['has', 'light'], ['any', ['has', 'name'], ['has', 'ref']]], '\n', ''], {},
  ['coalesce', ['get', 'light'], ''], { 'font-scale': 0.9, 'text-font': ['literal', ['Noto Sans Italic']] }]]] : '');
const LABEL_ANCHORS = ['left', [1.0, -1.1], 'right', [-1.0, -1.1], 'top', [0, 0.5], 'bottom', [0, -3.2],
  'top-left', [0.9, 0.2], 'bottom-left', [0.9, -2.4]];

const MAJOR_WATER = ['all', ['in', ['get', 'kind'], ['literal', ['sea', 'bay', 'strait', 'lake']]], ['>=', ['coalesce', ['get', 'area_km2'], 0], 5]];

// smaller symbols on request (owner 2026-12-01: on a phone the chart soon looked crowded): every size of the symbol
// layers times k, stop by stop, so zoom stays the top-level input MapLibre requires
const SIZE_KEYS = { symbol: ['icon-size', 'text-size'], circle: ['circle-radius', 'circle-stroke-width'] };
function scaleExpr(e, k) {
  if (typeof e === 'number') return +(e * k).toFixed(3);
  if (!Array.isArray(e)) return e;
  const out = e.slice(), op = e[0];
  if (op === 'interpolate') { for (let i = 4; i < e.length; i += 2) out[i] = scaleExpr(e[i], k); return out; }
  if (op === 'step') { out[2] = scaleExpr(e[2], k); for (let i = 4; i < e.length; i += 2) out[i] = scaleExpr(e[i], k); return out; }
  if (op === 'case') { for (let i = 2; i < e.length; i += 2) out[i] = scaleExpr(e[i], k); out[e.length - 1] = scaleExpr(e[e.length - 1], k); return out; }
  if (op === 'match') { for (let i = 3; i < e.length; i += 2) out[i] = scaleExpr(e[i], k); out[e.length - 1] = scaleExpr(e[e.length - 1], k); return out; }
  return ['*', e, k];
}
export const SYMBOL_SCALE = { gross: 1, mittel: 0.85, klein: 0.72, minimal: 0.6 };
export function scaleSymbols(layers, k, sources) {
  if (!k || k === 1) return;
  for (const l of layers) {
    if (!sources.includes(l.source)) continue;
    for (const key of SIZE_KEYS[l.type] || []) {
      const box = key.startsWith('circle') ? l.paint : l.layout, f = key === 'text-size' ? 1 - (1 - k) / 2 : k; // text only half as much: it must stay legible
      if (box && box[key] != null) box[key] = scaleExpr(box[key], f);
      else if (key === 'text-size' && box?.['text-field'] != null) box['text-size'] = scaleExpr(16, f); // MapLibre's default
    }
  }
}

export default function buildStyle({ theme, safety, rockSafety = null, prefix, base, layers, pmtiles = true }) {
  const th = THEMES[theme];
  const safe = snapSafety(safety);
  const vis = (on) => ({ visibility: on ? 'visible' : 'none' });
  const iconExpr = ['concat', prefix, ['get', 'icon']];

  return {
    version: 8,
    name: 'Seekarte',
    glyphs: `${base}/glyphs/{fontstack}/{range}.pbf`, // self-hosted, see scripts/fetch_vendor.sh
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      depth: tileSource(base, 'depth', 4, 13, pmtiles),
      sounding: tileSource(base, 'soundings', 8, 14, pmtiles),
      seamark: tileSource(base, 'seamarks', 6, 14, pmtiles),
      // the same tiles read only to zoom 9, overzoomed above: the farm symbols on land (in the tiles to 9) last until
      // their turbines come at 11 (owner 2026-12-05: at zoom 10 the farms were gone)
      seamark9: pmtiles ? { type: 'vector', tiles: [`pmtiles://${base}/data/seamarks.pmtiles/{z}/{x}/{y}`], minzoom: 6, maxzoom: 9 } : tileSource(base, 'seamarks', 6, 9, false),
      // light sector arcs, filled by the app (sectors.js); not simplified, so they stay round however close one zooms
      'sector-arcs': { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, tolerance: 0, maxzoom: 22 },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': th.land } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water',
        paint: { 'fill-color': ['match', ['get', 'class'], ['lake', 'river', 'pond', 'dock', 'swimming_pool'], th.lake, th.nodata], 'fill-antialias': true } },

      // ----- depth (BSH) -----
      // official BSH chart depth areas (fetch_enc.py) below the grid: they only show where the 50 m grid has
      // no data, mostly harbour basins; elsewhere the grid has been fitted to them (scripts/enc.py)
      { id: 'enc-area', type: 'fill', source: 'depth', 'source-layer': 'enc_area', layout: { 'fill-sort-key': ['get', 'band'] },
        paint: { 'fill-color': depthFillExpr(safe, th), 'fill-antialias': false } },
      { id: 'depth-area', type: 'fill', source: 'depth', 'source-layer': 'depth_area',
        paint: { 'fill-color': depthFillExpr(safe, th), 'fill-antialias': false } },
      { id: 'depth-contour', type: 'line', source: 'depth', 'source-layer': 'depth_contour', minzoom: 8,
        filter: ['all', ['>=', ['get', 'd'], 0], ['!=', ['get', 'd'], safe]], layout: { ...vis(layers.contours), 'line-join': 'round' },
        paint: { 'line-color': th.contour,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.3, 12, 0.7, 15, 1.1],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'd'], [2, 5, 10, 20, 30, 50], 0.8, 0], 10, 0.9] } },
      { id: 'drying-line', type: 'line', source: 'depth', 'source-layer': 'depth_contour', minzoom: 9,
        filter: ['==', ['get', 'd'], 0], paint: { 'line-color': th.dryingLine, 'line-width': 0.8, 'line-dasharray': [3, 2] } },
      { id: 'safety-contour', type: 'line', source: 'depth', 'source-layer': 'depth_contour', minzoom: 6,
        filter: ['==', ['get', 'd'], safe], layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': th.safety, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.4, 14, 2.4] } },
      // (the official harbour/berthing areas are no longer drawn on top with faded rings: scripts/refine.py
      // pastes the 10 m harbour surface fitted to them into one seamless grid, so the shading already
      // shows the same shapes, and the fade rings had left light and dark streaks near the cell limits)
      // official dredged areas (Baggerflächen) with their maintained depth, like on paper charts
      { id: 'enc-dredged', type: 'fill', source: 'depth', 'source-layer': 'enc_dredged',
        paint: { 'fill-color': depthFillExpr(safe, th), 'fill-antialias': false } },
      { id: 'enc-dredged-edge', type: 'line', source: 'depth', 'source-layer': 'enc_dredged', minzoom: 10,
        paint: { 'line-color': th.contour, 'line-width': 0.9, 'line-dasharray': [4, 2.5] } },

      // buoyed channels (scripts/channels.py): least depth along the axis, like a dredged area on paper charts
      { id: 'channel-area', type: 'fill', source: 'depth', 'source-layer': 'channel', minzoom: 9, filter: ['has', 'd'],
        paint: { 'fill-color': depthFillExpr(safe, th, 'd'), 'fill-antialias': false } },
      { id: 'channel-edge', type: 'line', source: 'depth', 'source-layer': 'channel', minzoom: 11, filter: ['has', 'edge'],
        paint: { 'line-color': th.contour, 'line-width': 0.9, 'line-dasharray': [5, 3] } },

      // OSM land on top of the 50 m depth grid: crisp shoreline, no depth spill onto moles and quays
      { id: 'land-mask', type: 'fill', source: 'depth', 'source-layer': 'land', paint: { 'fill-color': th.land } },
      // built-up areas and wood over the land, under the inland water: the basemap's coarse polygons reach out
      // over lake shores, and the lakes drawn on top cut them back to the OSM water line
      { id: 'landcover-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'],
        paint: { 'fill-color': th.wood, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.3, 12, 0.7] } },
      { id: 'landuse-urban', type: 'fill', source: 'omt', 'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'industrial', 'commercial', 'retail']]],
        paint: { 'fill-color': th.urban, 'fill-opacity': 0.8 } },
      // lakes and rivers lie inside the OSM land polygons; water the BSH grid covers is left out (fetch_landmarks.py)
      // the OSM coastline, under the inland water: where a river meets the sea it runs straight across the mouth
      // (Wieck, between the moles), and the river's water drawn on top hides that piece
      { id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water',
        filter: ['==', ['get', 'class'], 'ocean'],
        paint: { 'line-color': th.coast, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 1.0, 16, 1.6] } },
      // ... and the pieces of it that cross a river mouth are painted over in the colour of the river's water
      { id: 'river-mouth', type: 'line', source: 'seamark', 'source-layer': 'inland_shore', minzoom: 8, filter: ['has', 'mouth'],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['case', ['has', 'dmin'], depthFillExpr(safe, th, 'dmin'), th.lake],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.4, 12, 2.4, 16, 3.4] } },
      // small waterways only: rivers and canals are water areas already, their centre line drew a pale stripe down them
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 9,
        filter: ['!', ['in', ['get', 'class'], ['literal', ['river', 'canal']]]],
        paint: { 'line-color': th.lake, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 15, 3] } },
      { id: 'inland-water', type: 'fill', source: 'seamark', 'source-layer': 'inland_water',
        paint: { 'fill-color': th.lake, 'fill-antialias': false } },
      // rivers and harbours inside the land mask (Trave, Warnow, Elbe ...): depth areas and lines of the
      // official chart, cut to the inland water (scripts/inland_depths.py)
      { id: 'inland-depth', type: 'fill', source: 'seamark', 'source-layer': 'inland_depth', filter: ['!', ['has', 'dredged']],
        paint: { 'fill-color': depthFillExpr(safe, th), 'fill-antialias': false } },
      { id: 'inland-dredged', type: 'fill', source: 'seamark', 'source-layer': 'inland_depth', filter: ['has', 'dredged'],
        paint: { 'fill-color': depthFillExpr(safe, th), 'fill-antialias': false } },
      { id: 'inland-dredged-edge', type: 'line', source: 'seamark', 'source-layer': 'inland_depth', minzoom: 10, filter: ['has', 'dredged'],
        paint: { 'line-color': th.contour, 'line-width': 0.9, 'line-dasharray': [4, 2.5] } },
      { id: 'inland-contour', type: 'line', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 10,
        filter: ['all', ['>', ['get', 'd'], 0], ['!=', ['get', 'd'], safe], ['!', ['has', 'est']]], layout: { ...vis(layers.contours), 'line-join': 'round' },
        paint: { 'line-color': th.contour, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 12, 0.7, 15, 1.1] } },
      // depth lines estimated from the soundings inside a wide official range (scripts/inland_estimate.py): dashed
      { id: 'inland-contour-est', type: 'line', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 11,
        filter: ['all', ['has', 'est'], ['>', ['get', 'd'], 0], ['!=', ['get', 'd'], safe]], layout: { ...vis(layers.contours), 'line-join': 'round' },
        paint: { 'line-color': th.contour, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 15, 1], 'line-dasharray': [3, 2.5] } },
      { id: 'inland-safety-est', type: 'line', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 11,
        filter: ['all', ['has', 'est'], ['==', ['get', 'd'], safe]], layout: { 'line-join': 'round' },
        paint: { 'line-color': th.safety, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 14, 1.8], 'line-dasharray': [3, 2] } },
      { id: 'inland-drying-line', type: 'line', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 10,
        filter: ['==', ['get', 'd'], 0], paint: { 'line-color': th.dryingLine, 'line-width': 0.8, 'line-dasharray': [3, 2] } },
      { id: 'inland-safety-contour', type: 'line', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 10,
        filter: ['all', ['==', ['get', 'd'], safe], ['!', ['has', 'est']]], layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': th.safety, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.4, 14, 2.4] } },
      // shore of lakes and rivers: outline of all inland water as one shape (scripts/inland_depths.py), so the
      // joints between the polygons a river is mapped in draw no lines across the water
      { id: 'inland-shore', type: 'line', source: 'seamark', 'source-layer': 'inland_shore', minzoom: 8, filter: ['!', ['has', 'mouth']],
        paint: { 'line-color': th.coast, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.4, 12, 1.0, 16, 1.6] } },


      // ----- harbour detail (OSM piers, pontoons, moles) -----
      { id: 'marina-area', type: 'line', source: 'seamark', 'source-layer': 'harbour', minzoom: 12,
        filter: ['all', ['==', ['get', 'kind'], 'marina'], ['!=', ['geometry-type'], 'Point']],
        paint: { 'line-color': th.magenta, 'line-width': 1, 'line-opacity': 0.35, 'line-dasharray': [2, 2] } },
      { id: 'harbour-fill', type: 'fill', source: 'seamark', 'source-layer': 'harbour',
        filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['in', ['get', 'kind'], ['literal', ['pier', 'pontoon', 'breakwater', 'groyne', 'quay']]]],
        paint: { 'fill-color': ['match', ['get', 'kind'], 'pontoon', th.pontoon, ['breakwater', 'groyne'], th.mole, th.pier],
          'fill-outline-color': th.coast } },
      { id: 'harbour-line-case', type: 'line', source: 'seamark', 'source-layer': 'harbour', minzoom: 13,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['in', ['get', 'kind'], ['literal', ['pier', 'pontoon']]]],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: { 'line-color': th.coast, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, 1.6, 16, 5.5, 18, 20] } },
      { id: 'harbour-line', type: 'line', source: 'seamark', 'source-layer': 'harbour',
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['in', ['get', 'kind'], ['literal', ['pier', 'pontoon', 'breakwater', 'groyne', 'quay', 'slipway']]]],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: { 'line-color': ['match', ['get', 'kind'], 'pontoon', th.pontoon, ['breakwater', 'groyne'], th.mole, 'quay', th.coast, 'slipway', th.mole, th.pier],
          'line-width': ['interpolate', ['exponential', 2], ['zoom'], 11, ['match', ['get', 'kind'], ['breakwater', 'groyne'], 1, 0.6],
            16, ['match', ['get', 'kind'], ['breakwater', 'groyne'], 4.5, 'quay', 1.5, 4], 18, ['match', ['get', 'kind'], ['breakwater', 'groyne'], 16, 'quay', 2.5, 18]] } },
      // official harbour-scale structures (fetch_enc.py), in the seamark tiles since 2026-11-14 without the doubles of OSM
      // piers and the shore (scripts/harbour_structures.py; the copy in the depth tiles is no longer read). ENC lines are
      // mostly outlines of the structure, so they are drawn thin, areas are filled like the OSM harbour detail
      { id: 'enc-structure-fill', type: 'fill', source: 'seamark', 'source-layer': 'enc_structure', minzoom: 13,
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': ['match', ['get', 'kind'], 'pontoon', th.pontoon, ['breakwater', 'groyne', 'mole'], th.mole, th.pier],
          'fill-outline-color': th.coast } },
      { id: 'enc-structure-line', type: 'line', source: 'seamark', 'source-layer': 'enc_structure', minzoom: 13,
        filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'kind'], ['breakwater', 'groyne', 'mole'], th.mole, th.coast],
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 16, 1.4, 18, 2.2] } },
      { id: 'dolphin', type: 'circle', source: 'seamark', 'source-layer': 'harbour', minzoom: 14,
        filter: ['==', ['get', 'kind'], 'dolphin'],
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 1.6, 18, 4], 'circle-color': th.mole, 'circle-stroke-color': th.symbolHalo, 'circle-stroke-width': 0.6 } },

      // ----- land detail -----
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 13, layout: vis(layers.land),
        paint: { 'fill-color': th.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 0.9] } },
      { id: 'road-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8, layout: { ...vis(layers.land), 'line-join': 'round', 'line-cap': 'round' },
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
        paint: { 'line-color': th.roadCase, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 1, 16, 9] } },
      { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8, layout: { ...vis(layers.land), 'line-join': 'round', 'line-cap': 'round' },
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
        paint: { 'line-color': th.road, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 0.4, 16, 7] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, layout: vis(layers.land), // from 12 (owner 2.9.4), bridges over water from 11
        filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': th.rail, 'line-width': 1, 'line-dasharray': [4, 3] } },
      // bridges of every kind (roads, railways, footbridges) stand out over the water: dark edges, light deck.
      // Always drawn, also without land details: a bridge limits the passage
      { id: 'bridge-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11,
        filter: ['all', ['==', ['get', 'brunnel'], 'bridge'], ['==', ['geometry-type'], 'LineString']], layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': th.coast, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, BRIDGE_W(1.6, 1.2), 16, BRIDGE_W(11, 6)] } },
      { id: 'bridge-deck', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11,
        filter: ['all', ['==', ['get', 'brunnel'], 'bridge'], ['==', ['geometry-type'], 'LineString']], layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'class'], ['rail', 'transit'], th.rail, th.road],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, BRIDGE_W(0.6, 0.4), 16, BRIDGE_W(7.5, 3.2)] } },
      { id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 2],
        paint: { 'line-color': th.boundary, 'line-width': 1.2, 'line-dasharray': [6, 3, 1, 3] } },

      // ----- nautical areas & lines (OpenSeaMap) -----
      { id: 'tss-zone', type: 'fill', source: 'seamark', 'source-layer': 'seamark_geo',
        filter: ['in', ['get', 'type'], ['literal', ['separation_zone', 'separation_roundabout']]],
        paint: { 'fill-color': th.tss, 'fill-opacity': 0.22 } },
      // area borders: zoomed out (below 11) thin and solid, dashes that close together only made a grey mesh (owner 2026-11-30)
      ...['restricted-far', 'restricted'].map((id, i) => ({ id, type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', ...(i ? { minzoom: 11 } : { minzoom: 7, maxzoom: 11 }),
        filter: ['all', ['in', ['get', 'type'], ['literal', ['restricted_area', 'military_area', 'production_area', 'dumping_ground', 'precautionary_area', 'marine_farm', 'cable_area', 'pipeline_area']]], ['!', PROTECTED]],
        paint: i ? { 'line-color': th.restricted, 'line-width': 1.1, 'line-dasharray': [5, 2.5], 'line-opacity': 0.75 }
          : { 'line-color': th.restricted, 'line-width': 0.8, 'line-opacity': 0.5 } })),
      // nature reserves and other protected zones in green (owner 2026-11-30): set apart from the violet firing ranges,
      // roadsteads and other restricted areas. A soft band inside the polygon edge, then the dashed line on it.
      // the band: one area per zoom (`bz`, protected_edges in process_seamarks.py), inside each zone along its drawn
      // border only, all zones joined (owner 2026-12-01: never band without line, no double green in narrow bays).
      // Its width is fixed in metres per zoom, so each one fades into the next instead of growing with the zoom.
      ...[10, 11, 12, 13, 14, 15, 16, 17].map(z => ({ id: `protected-band-${z}`, type: 'fill', source: 'seamark', 'source-layer': 'seamark_geo',
        // a short cross-fade only: two widths shown together half-and-half read as a dark core line (2026-12-01)
        minzoom: z === 10 ? 10 : z - 0.15, ...(z < 17 ? { maxzoom: z + 1.15 } : {}), layout: vis(layers.protected !== false),
        filter: ['all', ['==', ['get', 'type'], 'protected_band'], ['==', ['get', 'bz'], z]],
        paint: { 'fill-color': th.protect, 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'],
          ...(z === 10 ? [10, 0.13] : [z - 0.15, 0, z + 0.15, 0.13]), ...(z < 17 ? [z + 0.85, 0.13, z + 1.15, 0] : [])] } })),
      ...['protected-far', 'protected'].map((id, i) => ({ id, type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', ...(i ? { minzoom: 11 } : { minzoom: 8, maxzoom: 11 }),
        layout: vis(layers.protected !== false),  // settings switch "Schutzgebiete" (owner 2026-11-30)
        filter: ['==', ['get', 'type'], 'protected_edge'],  // shared borders joined, each drawn once (process_seamarks.py)
        paint: i ? { 'line-color': th.protect, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.4, 14, 2], 'line-dasharray': [4, 2.5], 'line-opacity': 0.9 }
          : { 'line-color': th.protect, 'line-width': 0.9, 'line-opacity': 0.6 } })),
      { id: 'anchorage-area', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['==', ['get', 'type'], 'anchorage'], paint: { 'line-color': th.magenta, 'line-width': 1, 'line-dasharray': [1, 2] } },
      { id: 'fairway', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 9,
        filter: ['in', ['get', 'type'], ['literal', ['fairway', 'dredged_area']]],
        paint: { 'line-color': th.fairway, 'line-width': 1, 'line-dasharray': [8, 3], 'line-opacity': 0.8 } },
      { id: 'tss-line', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo',
        filter: ['in', ['get', 'type'], ['literal', ['separation_line', 'separation_boundary']]],
        paint: { 'line-color': th.tss, 'line-width': ['match', ['get', 'type'], 'separation_line', 4, 1.2], 'line-opacity': 0.55 } },
      // submarine cables: dotted wavy line (INT 1 L30), pipelines dash-dot
      { id: 'cable', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 11,
        filter: ['==', ['get', 'type'], 'cable_submarine'],
        paint: { 'line-pattern': prefix + 'pattern|cable', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 8], 'line-opacity': 0.8 } },
      { id: 'pipeline', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 11,
        filter: ['==', ['get', 'type'], 'pipeline_submarine'],
        paint: { 'line-color': th.cable, 'line-width': 1, 'line-opacity': 0.55, 'line-dasharray': [6, 2, 1, 2] } },
      // overhead power lines (and the few overhead pipelines) over the water: solid magenta line like the
      // cables, with small pylons set along it so it reads as a line on masts, and the safe clearance
      { id: 'overhead', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['==', ['get', 'type'], 'cable_overhead'], layout: { 'line-cap': 'round' },
        paint: { 'line-color': th.cable, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 15, 1.6], 'line-opacity': 0.9 } },
      { id: 'overhead-pipe', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['==', ['get', 'type'], 'pipeline_overhead'],
        paint: { 'line-color': th.cable, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 15, 1.6], 'line-opacity': 0.9, 'line-dasharray': [6, 2, 1, 2] } },
      // pylons where the lines end on the shore, the clearance in the middle of the span (points from process_seamarks.py)
      { id: 'overhead-pylon', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 11,
        filter: ['==', ['get', 'type'], 'overhead_pylon'],
        layout: { 'icon-image': prefix + 'pylon', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.75, 14, 1] } },
      // recommended tracks (INT 1 M3 / M4): solid where based on fixed marks, dashed where not
      { id: 'track', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['all', ['==', ['get', 'type'], 'recommended_track'], ['!=', ['get', 'cate'], 'no_fixed_marks']],
        paint: { 'line-color': th.track, 'line-width': 1.1 } },
      { id: 'track-free', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['all', ['==', ['get', 'type'], 'recommended_track'], ['==', ['get', 'cate'], 'no_fixed_marks']],
        paint: { 'line-color': th.track, 'line-width': 1.1, 'line-dasharray': [8, 5] } },
      { id: 'nav-line', type: 'line', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['==', ['get', 'type'], 'navigation_line'],
        paint: { 'line-color': th.track, 'line-width': 0.8, 'line-dasharray': [6, 4] } },

      { id: 'area-hit', type: 'fill', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 9,
        filter: ['all', ['has', 'label'], ['!=', ['geometry-type'], 'LineString'], ['any', ['!', PROTECTED], layers.protected !== false]], paint: { 'fill-color': '#000', 'fill-opacity': 0 } },

      // ----- light sectors -----
      { id: 'sector-leg', type: 'line', source: 'seamark', 'source-layer': 'light_sector', layout: vis(layers.sectors),
        filter: ['==', ['get', 'part'], 'leg'],
        paint: { 'line-color': th.symbolLine, 'line-width': 0.6, 'line-dasharray': [6, 4], 'line-opacity': 0.5 } },
      { id: 'sector-dir', type: 'line', source: 'seamark', 'source-layer': 'light_sector', layout: vis(layers.sectors),
        filter: ['==', ['get', 'part'], 'dir'],
        paint: { 'line-color': th.symbolLine, 'line-width': 0.9, 'line-dasharray': [10, 3, 2, 3], 'line-opacity': 0.75 } },
      // arcs come from the app (sectors.js, source 'sector-arcs'): exactly round at every zoom, each knows its light
      { id: 'sector-arc', type: 'line', source: 'sector-arcs', filter: ['has', 'colour'], layout: { ...vis(layers.sectors), 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'colour'], 'red', '#e0262f', 'green', '#18a64a', 'yellow', '#f2c200', theme === 'day' ? '#f4b400' : '#ffe27a'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 14, 4] } },  // thinner than before (owner 2026-11-30)
      // the characteristic along each arc of lights covering more than 90 degrees (sectors.js `lbl`; Alte Liebe: F.W, F.R,
      // Fl(4)W.12s, Oc.W.6s ...), outside the circle, dropped where the arc is too short for it
      { id: 'sector-label', type: 'symbol', source: 'sector-arcs', filter: ['has', 'lbl'], layout: { ...vis(layers.sectors),
          'text-field': ['get', 'lbl'], 'text-font': FONT, 'text-size': 11, 'text-rotate': ['get', 'rot'], 'text-rotation-alignment': 'map',
          'text-anchor': ['get', 'anc'], 'text-offset': ['match', ['get', 'anc'], 'top', ['literal', [0, 0.35]], ['literal', [0, -0.35]]],
          'text-allow-overlap': true, 'text-ignore-placement': true },  // shown only once there is room (sectors.js lz)
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      { id: 'sector-label-ray', type: 'symbol', source: 'sector-arcs', filter: ['has', 'rlbl'], layout: { ...vis(layers.sectors),
          'text-field': ['get', 'rlbl'], 'text-font': FONT, 'text-size': 11, 'text-rotate': ['get', 'rot'], 'text-rotation-alignment': 'map',
          'text-anchor': ['get', 'anc'], 'text-allow-overlap': true, 'text-ignore-placement': true },  // side by side like rays
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },

      // ----- soundings -----
      // the surveyed lakes of Berlin / Brandenburg (scripts/inland_surveys.py): the same look as at sea
      { id: 'inland-sounding', type: 'symbol', source: 'seamark', 'source-layer': 'inland_sounding', filter: ['>=', ['get', 'd'], 0.2], layout: {
          ...vis(layers.soundings), 'text-field': ['get', 't'], 'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 9, 14, 12], 'text-padding': ['interpolate', ['linear'], ['zoom'], 8, 6, 13, 4], 'symbol-sort-key': ['get', 'd'] },
        paint: { 'text-color': ['case', ['<', ['get', 'd'], safe], th.soundingShallow, th.sounding], 'text-halo-color': th.textHalo, 'text-halo-width': 0.6 } },
      { id: 'sounding', type: 'symbol', source: 'sounding', 'source-layer': 'sounding', filter: ['>=', ['get', 'd'], 0.2], layout: {
          ...vis(layers.soundings), 'text-field': ['get', 't'], 'text-font': FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 9, 14, 12], 'text-padding': ['interpolate', ['linear'], ['zoom'], 8, 6, 13, 4], 'symbol-sort-key': ['get', 'd'] },
        paint: { 'text-color': ['case', ['<', ['get', 'd'], safe], th.soundingShallow, th.sounding], 'text-halo-color': th.textHalo, 'text-halo-width': 0.6 } },
      { id: 'enc-dredged-label', type: 'symbol', source: 'depth', 'source-layer': 'enc_dredged', minzoom: 12,
        layout: { 'text-field': ['number-format', ['get', 'dmin'], { locale: 'de-DE', 'max-fraction-digits': 1 }], 'text-font': FONT_I,
          'text-size': 11, 'symbol-placement': 'point', 'text-padding': 30 },
        paint: { 'text-color': th.sounding, 'text-halo-color': th.textHalo, 'text-halo-width': 1 } },
      { id: 'inland-dredged-label', type: 'symbol', source: 'seamark', 'source-layer': 'inland_depth', minzoom: 12, filter: ['has', 'dredged'],
        layout: { 'text-field': ['number-format', ['get', 'dmin'], { locale: 'de-DE', 'max-fraction-digits': 1 }], 'text-font': FONT_I,
          'text-size': 11, 'symbol-placement': 'point', 'text-padding': 30 },
        paint: { 'text-color': th.sounding, 'text-halo-color': th.textHalo, 'text-halo-width': 1 } },
      { id: 'inland-contour-label', type: 'symbol', source: 'seamark', 'source-layer': 'inland_contour', minzoom: 13,
        filter: ['>', ['get', 'd'], 0], layout: { ...vis(layers.contours), 'symbol-placement': 'line', 'symbol-spacing': 420,
          'text-field': ['number-format', ['get', 'd'], { locale: 'de-DE', 'max-fraction-digits': 1 }], 'text-font': FONT_I, 'text-size': 10, 'text-keep-upright': true },
        paint: { 'text-color': th.contour, 'text-halo-color': th.textHalo, 'text-halo-width': 1.2 } },
      { id: 'contour-label', type: 'symbol', source: 'depth', 'source-layer': 'depth_contour', minzoom: 11,
        filter: ['>', ['get', 'd'], 0], layout: { ...vis(layers.contours), 'symbol-placement': 'line', 'symbol-spacing': 420,
          'text-field': ['number-format', ['get', 'd'], { locale: 'de-DE', 'max-fraction-digits': 1 }], 'text-font': FONT_I, 'text-size': 10, 'text-keep-upright': true },
        paint: { 'text-color': th.contour, 'text-halo-color': th.textHalo, 'text-halo-width': 1.2 } },

      // ----- seamarks -----
      { id: 'seamark-flare', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', filter: ['has', 'flare'],
        layout: { 'icon-image': ['concat', prefix, 'flare|', ['get', 'flare']], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.45, 8, 0.6, 13, 1], 'symbol-sort-key': ['get', 'rank'] } },
      // lights without a carrier symbol (Lauterbach mole lights): a small dot with a dark ring on the exact position, like
      // the position circle of the other seamarks, for bearings (owner 2026-11-30)
      { id: 'light-dot', type: 'circle', source: 'seamark', 'source-layer': 'seamark',
        filter: ['all', ['has', 'flare'], ['!', ['has', 'icon']], ['==', ['geometry-type'], 'Point']],
        // exactly the position circle of the symbols (symbols.js positionMark: radius 2.2, line 1.2, scaled like
        // seamark-icon's icon-size 0.55 / 0.8 / 1 at zoom 8 / 12 / 15); a circle layer strokes outside its radius
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.6 * 0.55, 12, 1.6 * 0.8, 15, 1.6], 'circle-color': th.symbolHalo,
          'circle-stroke-color': th.symbolLine, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 8, 1.2 * 0.55, 12, 1.2 * 0.8, 15, 1.2] } },
      // stones: dashed ring with the depth inside, from zoom 11 without collision test (a stone must never
      // give way to a label; fields must read as fields from zoom 11, owner 2026-11-22: stones sitting almost on top of
      // each other are thinned in the data, thin_rocks). A red ring up to one metre below the safety depth,
      // plain grey below that: with every stone in red the ones that matter drown. A stone without any depth
      // ("+") counts as dangerous. At zoom 11 every ring holds a "+" (owner 2026-11-22). From 12 the figures, but where
      // one has no room at that zoom a "+" instead (tz from thin_rocks, owner 2026-11-23: no empty rings); all from 13.5.
      { id: 'rock-depth', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', minzoom: 11, filter: ['==', ['get', 'icon'], 'rock|ring||||'],
        // own safety depth for stones (rockSafety, settings): every stone down to it red ring and red figure, deeper grey
        layout: { 'icon-image': ['case', ['<=', ['coalesce', ['get', 'depth'], 0], rockSafety ?? safety + 1], iconExpr, ['concat', prefix, 'rock|deep||||']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.45, 12, 0.55, 13, 0.75, 14, 1],
          'text-field': ['step', ['zoom'], '+', 12, ['case', ['>', ['coalesce', ['get', 'tz'], 12], 12], '+', ['get', 't']],
            12.5, ['case', ['>', ['coalesce', ['get', 'tz'], 12], 12.5], '+', ['get', 't']],
            13, ['case', ['>', ['coalesce', ['get', 'tz'], 12], 13], '+', ['get', 't']], 13.5, ['get', 't']], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 7.5, 12, 7.5, 12.5, 8, 13, 8.5, 14, 10],
          'icon-allow-overlap': true, 'text-allow-overlap': true, 'text-ignore-placement': true,
          'icon-padding': 1, 'text-padding': 0, 'symbol-sort-key': ['coalesce', ['get', 'depth'], -1] },
        paint: { 'text-color': th.dangerFill ? ['case', ['<=', ['coalesce', ['get', 'depth'], 0], rockSafety ?? safety + 1], th.deep, th.sounding] : rockSafety != null ? ['case', ['<=', ['coalesce', ['get', 'depth'], 0], rockSafety], th.danger, th.sounding] : ['case', ['<', ['coalesce', ['get', 'depth'], 0], safe], th.danger, ['<=', ['get', 'depth'], safety + 1], th.soundingShallow, th.sounding], 'text-halo-color': th.symbolHalo,
          // in a filled ring (night) the figure stands without halo: a dark halo on the yellow disc smeared the digits
          'text-halo-width': th.dangerFill ? ['case', ['<=', ['coalesce', ['get', 'depth'], 0], rockSafety ?? safety + 1], 0, 1.2] : 1.2 } },
      // wind turbines on their own layer, always drawn (in a wind farm hundreds of them would otherwise
      // lose the collision test against light labels and soundings at low zoom), smaller when zoomed out
      { id: 'wind-turbine', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', filter: ['==', ['get', 'cat'], 'wind_turbine'],
        layout: { 'icon-image': iconExpr, 'icon-anchor': 'bottom', 'icon-offset': [0, 4],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.4, 11, 0.6, 13, 0.8, 15, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'text-field': markLabel(layers.labels, 13), 'text-font': FONT, 'text-size': 10.5,
          'text-variable-anchor-offset': LABEL_ANCHORS, 'text-justify': 'auto', 'text-optional': true, 'text-padding': 2 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      // landmarks (churches, towers, chimneys ... from fetch_landmarks.py) like the wind turbines: always drawn from the
      // zoom they come with (10 since 2.9.6), no collision test (owner 2.9.4: some churches showed only from 12 on)
      { id: 'landmark-icon', type: 'symbol', source: 'seamark', 'source-layer': 'seamark',
        filter: ['all', ['has', 'lm'], ['has', 'icon'], ['!=', ['get', 'cat'], 'wind_turbine']],
        layout: { 'icon-image': iconExpr, 'icon-anchor': 'bottom', 'icon-offset': [0, 4],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.55, 12, 0.8, 15, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true } },
      { id: 'landmark-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', minzoom: 14, filter: ['has', 'lm'],
        layout: { ...vis(layers.labels), 'text-field': ['coalesce', ['get', 'name'], ''], 'text-font': FONT_I, 'text-size': 10.5,
          'text-anchor': 'left', 'text-offset': [0.9, -0.4], 'text-optional': true, 'text-max-width': 12 },
        paint: { 'text-color': th.placeText, 'text-halo-color': th.textHalo, 'text-halo-width': 1.3 } },
      // lights without a carrier symbol (flare only); marks with a symbol carry their label in 'seamark-icon'
      { id: 'seamark-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', minzoom: 12,
        filter: ['all', ['!', ['has', 'icon']], ['!', ['has', 'lm']], ['!=', ['get', 'cat'], 'wind_turbine']], layout: {
          'text-field': markLabel(layers.labels), 'text-font': FONT, 'text-size': 11,
          'text-variable-anchor-offset': ['left', [1.0, -0.4], 'right', [-1.0, -0.4], 'top', [0, 0.6], 'bottom', [0, -0.8]],
          'text-justify': 'auto', 'symbol-sort-key': ['get', 'rank'], 'text-max-width': 14, 'text-padding': 2 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },

      // names of wind farms (fetch_wind_turbines.py, 2.9.3): in the middle of the turbines, offshore from zoom 9 in the
      // colour of the production areas, on land from 11 in the place colour
      { id: 'windfarm-label', type: 'symbol', source: 'seamark', 'source-layer': 'windfarm',
        // while the overview shows one farm symbol (to zoom 9) the name sits beside it, never on it (owner 2026-12-05: names lay
        // across the symbols or were missing): the symbol takes its room in the placement, the name tries below, above,
        // right and left of it
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_I, 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 9.5, 9, 10.5, 14, 12.5],
          'text-max-width': 9, 'text-padding': 2,
          'text-variable-anchor': ['top', 'bottom', 'right', 'left', 'center'], 'text-radial-offset': ['step', ['zoom'], 1.7, 9, 0],
          'symbol-sort-key': ['case', ['has', 'off'], 0, 1] },
        paint: { 'text-color': ['case', ['has', 'off'], th.restricted, th.placeText], 'text-halo-color': th.textHalo, 'text-halo-width': 1.6 } },
      // area names: inside polygons (like paper charts), along the line for open ways
      // wind farms in the overview (owner 2026-12-04: recognisable as such): one symbol of three turbines at the farm's
      // middle until its turbines come (at sea 7-8, on land 8-9, process_seamarks.wind_parks); at sea always, on land it
      // gives way to other symbols
      ...[['windpark-icon', true], ['windpark-icon-land', false]].map(([id, off]) => ({ id, type: 'symbol', source: off ? 'seamark' : 'seamark9', 'source-layer': 'windpark',
        ...(off ? {} : { maxzoom: 11 }),
        filter: off ? ['has', 'off'] : ['!', ['has', 'off']],
        layout: { 'icon-image': `${prefix}windpark`, 'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.55, 9, 0.75, 11, 0.85],
          'icon-allow-overlap': off, 'icon-ignore-placement': false, 'symbol-sort-key': ['-', 0, ['get', 'n']] } })),
      // wind farm names in the overview (owner 2026-12-04), only the name, the area label takes over from 10
      { id: 'windfarm-area-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 7, maxzoom: 10,
        filter: ['all', ['==', ['get', 'cate'], 'wind_farm'], ['has', 'name'], ['==', ['geometry-type'], 'Polygon']],
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_I, 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 9.5, 10, 10.5],
          'text-max-width': 8, 'text-padding': 4 },
        paint: { 'text-color': th.restricted, 'text-halo-color': th.textHalo, 'text-halo-width': 1.5 } },
      { id: 'area-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 10,
        filter: ['all', ['has', 'label'], ['==', ['geometry-type'], 'Polygon'], ['in', ['get', 'type'], ['literal', ['restricted_area', 'military_area', 'production_area', 'dumping_ground', 'precautionary_area', 'marine_farm', 'cable_area', 'pipeline_area', 'anchorage', 'fairway', 'dredged_area', 'inshore_traffic_zone']]], ['any', ['!', PROTECTED], layers.protected !== false]],
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT_I,
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 15, 12.5], 'text-max-width': 9, 'text-padding': 6, 'text-line-height': 1.15 },
        paint: { 'text-color': ['case', PROTECTED, th.protect, ['match', ['get', 'type'], ['fairway', 'dredged_area'], th.fairway, th.restricted]], 'text-halo-color': th.textHalo, 'text-halo-width': 1.6 } },
      { id: 'area-label-line', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 11,
        filter: ['all', ['has', 'label'], ['==', ['geometry-type'], 'LineString'], ['in', ['get', 'type'], ['literal', ['restricted_area', 'military_area', 'production_area', 'dumping_ground', 'precautionary_area', 'marine_farm', 'cable_area', 'pipeline_area', 'anchorage', 'fairway', 'dredged_area', 'inshore_traffic_zone']]], ['any', ['!', PROTECTED], layers.protected !== false]],
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 400,
          'text-field': ['get', 'label'], 'text-font': FONT_I, 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9.5, 15, 12],
          'text-max-angle': 35, 'text-offset': [0, -0.8], 'text-keep-upright': true },
        paint: { 'text-color': ['case', PROTECTED, th.protect, ['match', ['get', 'type'], ['fairway', 'dredged_area'], th.fairway, th.restricted]], 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },

      { id: 'bridge-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 12,
        filter: ['all', ['==', ['get', 'type'], 'bridge'], ['has', 'label']],
        layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': FONT_I, 'text-size': 11, 'text-offset': [0, -1], 'text-keep-upright': true, 'text-max-angle': 60 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.6 } },

      // ----- names -----
      // only seas from the base map: bays, straits and lakes come from our own 'geoname' layer (placed in open water)
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: ['in', ['get', 'class'], ['literal', ['ocean', 'sea']]], layout: {
          'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']], 'text-font': FONT_I, 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 11, 12, 15],
          'text-letter-spacing': 0.12, 'text-max-width': 8 },
        paint: { 'text-color': th.waterText, 'text-halo-color': th.textHalo, 'text-halo-width': 1 } },
      // bays, shoals, spits and capes one steers by (OSM, scripts/fetch_geonames.py): in the water blue like the
      // water names, on the shore like the place names, both italic; larger bays first. Waters of 5 km² and more
      // always show (owner 2026-11-23: Greifswalder Bodden was pushed off by the buoys at zoom 10): drawn under the
      // seamarks and ignored by the collision test, so they never push a buoy or another label away
      ...[['geoname-major', true], ['geoname', false]].map(([id, major]) => ({ id, type: 'symbol', source: 'seamark', 'source-layer': 'geoname', minzoom: major ? 6 : 9,
        filter: major ? MAJOR_WATER : ['!', MAJOR_WATER],
        layout: {
          'text-field': ['get', 'name'], 'text-font': FONT_I,
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, ['match', ['get', 'kind'], 'sea', 12, 10], 9, ['match', ['get', 'kind'], 'sea', 14, 10], 13, ['match', ['get', 'kind'], 'sea', 16, ['bay', 'strait', 'lake'], 13, 11.5]],
          'text-letter-spacing': ['match', ['get', 'kind'], 'sea', 0.2, ['bay', 'strait', 'lake'], 0.08, 0.02], 'text-max-width': 8,
          'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'area_km2'], 0]], 'text-padding': 4,
          ...(major ? { 'text-allow-overlap': true, 'text-ignore-placement': true } : {}) },
        paint: { 'text-color': ['case', ['==', ['get', 'water'], 1], th.waterText, th.placeText], 'text-halo-color': th.textHalo, 'text-halo-width': 1.3 } })),
      { id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'island', 'hamlet']]],
        layout: { 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']],
          'text-font': ['match', ['get', 'class'], ['city', 'town'], ['literal', FONT_B], ['literal', FONT]],
          'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 13, 'island', 12, 11], 'symbol-sort-key': ['get', 'rank'],
          'text-transform': ['match', ['get', 'class'], 'island', 'uppercase', 'none'], 'text-letter-spacing': ['match', ['get', 'class'], 'island', 0.15, 0] },
        minzoom: 6, paint: { 'text-color': th.placeText, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      // the cities also zoomed out all the way, so one knows where one is
      { id: 'place-city', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, maxzoom: 6,
        filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': ['coalesce', ['get', 'name:de'], ['get', 'name']], 'text-font': FONT_B, 'text-size': 13, 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'text-color': th.placeText, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      // seamark symbols on top of the stack: MapLibre places the topmost layers first, so between z10 and
      // z12 (no overlap allowed yet) light labels, area and place names no longer push buoys off the chart
      { id: 'seamark-icon', type: 'symbol', source: 'seamark', 'source-layer': 'seamark',
        filter: ['all', ['has', 'icon'], ['!=', ['get', 'icon'], 'rock|ring||||'], ['!=', ['get', 'cat'], 'wind_turbine'], ['!', ['has', 'lm']], ['!=', ['get', 'type'], 'platform']],
        layout: { 'icon-image': iconExpr, 'icon-anchor': 'bottom', 'icon-offset': [0, 4],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 8, 0.55, 12, 0.8, 15, 1],
          'icon-allow-overlap': ['step', ['zoom'], false, 12, true], 'icon-padding': 0, 'symbol-sort-key': ['get', 'rank'],
          // label in the same layer as the symbol, so it never collides with its own symbol; it tries the
          // other sides when the first is taken and is dropped (symbol stays) only when nothing fits
          'text-field': markLabel(layers.labels), 'text-font': FONT, 'text-size': 11,
          'text-variable-anchor-offset': LABEL_ANCHORS, 'text-justify': 'auto',
          'text-optional': true, 'text-padding': 2, 'text-max-width': 14 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      // platforms always (2.9.15, owner: the two old Koos platforms are the mark of that water, at zoom 9-11 one of them
      // gave way to the other): own layer above the seamarks, never hidden, the others make room; label as the seamarks
      { id: 'platform-icon', type: 'symbol', source: 'seamark', 'source-layer': 'seamark', filter: ['all', ['has', 'icon'], ['==', ['get', 'type'], 'platform']],
        layout: { 'icon-image': iconExpr, 'icon-anchor': 'bottom', 'icon-offset': [0, 4],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 8, 0.55, 12, 0.8, 15, 1],
          'icon-allow-overlap': true, 'icon-padding': 0,
          'text-field': markLabel(layers.labels), 'text-font': FONT, 'text-size': 11,
          'text-variable-anchor-offset': LABEL_ANCHORS, 'text-justify': 'auto',
          'text-optional': true, 'text-padding': 2, 'text-max-width': 14 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.4 } },
      // bridge clearances (points from process_seamarks.py), also on top: what decides whether a mast fits
      // from zoom 12, with the seamark labels
      { id: 'bridge-clearance', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 12,
        filter: ['==', ['get', 'type'], 'bridge_clearance'],
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT_B, 'text-size': 11, 'text-padding': 1, 'text-max-width': 12 },
        paint: { 'text-color': th.text, 'text-halo-color': th.textHalo, 'text-halo-width': 1.8 } },
      // clearance of overhead lines: on top of the stack, so it is placed first and no harbour or place name pushes it away
      { id: 'overhead-label', type: 'symbol', source: 'seamark', 'source-layer': 'seamark_geo', minzoom: 12,
        filter: ['==', ['get', 'type'], 'overhead_label'],
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT_B, 'text-size': 11, 'text-anchor': 'bottom', 'text-offset': [0, -0.3], 'text-padding': 1 },
        paint: { 'text-color': th.cable, 'text-halo-color': th.textHalo, 'text-halo-width': 1.6 } },
    ],
  };
}
buildStyle.params = [
  {
    name: "theme",
    type: "SELECT",
    default: "day",
    list: ["day", "night"],
    description: "colour theme",
  },
  {
    name: "safety",
    type: "FLOAT",
    default: 2,
    list: [0, 10, 0.5],
    displayName: "safety contour",
    description: "safety contour depth (m)",
  },
  {
    name: "rockSafety",
    type: "NUMBER",
    default: 5,
    list: [0, 10],
    displayName: "rock safety",
    description: "safety depth for rocks (m)",
  },
];
