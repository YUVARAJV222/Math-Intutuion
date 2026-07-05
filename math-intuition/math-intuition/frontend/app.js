/* =========================================================
   HERO DEMO: draggable unit circle, live sin/cos trace.
   This is hand-built (not from Gemini) — it's the fixed
   thesis example the whole app opens with.
   ========================================================= */
(function heroDemo() {
  const svg = document.getElementById('unit-circle-svg');
  const slider = document.getElementById('angle-slider');
  const readout = document.getElementById('angle-readout');

  const cx = 140, cy = 220, r = 100;      // circle center/radius
  const graphX0 = 300, graphW = 120;       // sine trace box
  const graphY0 = 60, graphH = 320;

  const NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  // static scaffolding, built once
  svg.appendChild(el('circle', { cx, cy, r, fill: 'none', stroke: '#2A3F5C', 'stroke-width': 1.5 }));
  svg.appendChild(el('line', { x1: cx - r - 10, y1: cy, x2: cx + r + 10, y2: cy, stroke: '#2A3F5C', 'stroke-width': 1 }));
  svg.appendChild(el('line', { x1: cx, y1: cy - r - 10, x2: cx, y2: cy + r + 10, stroke: '#2A3F5C', 'stroke-width': 1 }));
  svg.appendChild(el('rect', { x: graphX0 - 10, y: graphY0 - 20, width: graphW + 40, height: graphH + 20, fill: 'none', stroke: '#2A3F5C', 'stroke-dasharray': '3,3' }));
  const graphLabel = el('text', { x: graphX0 - 5, y: graphY0 - 26, fill: '#A9B6C9', 'font-size': 11, 'font-family': 'JetBrains Mono, monospace' });
  graphLabel.textContent = 'sin(θ) traced live →';
  svg.appendChild(graphLabel);

  const radiusLine = el('line', { stroke: '#EDEAE0', 'stroke-width': 2 });
  const dot = el('circle', { r: 6, fill: '#4FD1C5' });
  const heightLine = el('line', { stroke: '#4FD1C5', 'stroke-width': 2, 'stroke-dasharray': '4,3' });
  const speedArrow = el('line', { stroke: '#E8B44A', 'stroke-width': 3, 'marker-end': 'url(#arrowhead)' });

  // arrowhead marker def
  const defs = el('defs', {});
  const marker = el('marker', { id: 'arrowhead', markerWidth: 8, markerHeight: 8, refX: 4, refY: 4, orient: 'auto' });
  const arrowPath = el('path', { d: 'M0,0 L8,4 L0,8 Z', fill: '#E8B44A' });
  marker.appendChild(arrowPath);
  defs.appendChild(marker);
  svg.insertBefore(defs, svg.firstChild);

  const trace = el('polyline', { fill: 'none', stroke: '#4FD1C5', 'stroke-width': 2 });

  svg.appendChild(radiusLine);
  svg.appendChild(heightLine);
  svg.appendChild(speedArrow);
  svg.appendChild(dot);
  svg.appendChild(trace);

  const tracePoints = [];

  function render(angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    const px = cx + r * Math.cos(rad);
    const py = cy - r * Math.sin(rad);

    radiusLine.setAttribute('x1', cx); radiusLine.setAttribute('y1', cy);
    radiusLine.setAttribute('x2', px); radiusLine.setAttribute('y2', py);

    dot.setAttribute('cx', px); dot.setAttribute('cy', py);

    // height line: from dot straight to the vertical axis, at same y
    heightLine.setAttribute('x1', cx); heightLine.setAttribute('y1', py);
    heightLine.setAttribute('x2', px); heightLine.setAttribute('y2', py);

    // speed arrow: derivative of sin is cos -> horizontal speed proportional to cos(angle)
    // draw it as a vertical-tangent arrow whose length is cos(theta), scaled
    const cosVal = Math.cos(rad);
    const arrowLen = cosVal * r;
    speedArrow.setAttribute('x1', px); speedArrow.setAttribute('y1', py);
    speedArrow.setAttribute('x2', px); speedArrow.setAttribute('y2', py - arrowLen);

    // sine trace graph: x-axis is angle (0-360 mapped across graphW), y is sin value
    const gx = graphX0 + (angleDeg / 360) * graphW;
    const gy = graphY0 + graphH / 2 - Math.sin(rad) * (graphH / 2 - 10);
    tracePoints.push(`${gx},${gy}`);
    if (tracePoints.length > 200) tracePoints.shift();
    trace.setAttribute('points', tracePoints.join(' '));

    readout.textContent = `${angleDeg}°`;
  }

  slider.addEventListener('input', (e) => {
    tracePoints.length = 0; // reset trace so it always shows one clean pass
    render(Number(e.target.value));
  });

  render(Number(slider.value));

  // gentle auto-play once on load to draw the eye, then stop (respects reduced motion)
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced) {
    let t = 0;
    const id = setInterval(() => {
      t += 3;
      if (t > 360) { clearInterval(id); return; }
      slider.value = t;
      render(t);
    }, 25);
  }
})();

/* =========================================================
   ASK FLOW: talk to the backend, render "old way vs why"
   ========================================================= */
const resultArea = document.getElementById('result-area');
const askForm = document.getElementById('ask-form');
const askInput = document.getElementById('ask-input');
const askSubmit = document.getElementById('ask-submit');

async function askBackend(query) {
  resultArea.innerHTML = `<div class="loading-card">Thinking about why "${escapeHtml(query)}" is true…</div>`;
  askSubmit.disabled = true;
  try {
    const res = await fetch(`${window.API_BASE}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Server responded with ${res.status}`);
    }
    const data = await res.json();
    renderResult(data);
    loadHistory();
  } catch (err) {
    renderError(err.message);
  } finally {
    askSubmit.disabled = false;
  }
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function renderError(message) {
  resultArea.innerHTML = `
    <div class="error-card">
      <strong>Couldn't fetch that explanation.</strong><br>
      ${escapeHtml(message)}<br><br>
      Make sure the backend is running and <code>GEMINI_API_KEY</code> is set in
      <code>backend/.env</code>.
    </div>`;
}

function renderResult(data) {
  const stepsHtml = data.step_by_step.map(s => `<li>${escapeHtml(s)}</li>`).join('');
  resultArea.innerHTML = `
    <div class="result-card">
      <p class="result-headline">${escapeHtml(data.headline)}</p>
      <div class="result-grid">
        <div class="result-block">
          <div class="result-label rote">What you're told to memorize</div>
          <div class="result-text rote">${escapeHtml(data.rote_version)}</div>
        </div>
        <div class="result-block">
          <div class="result-label why">Why it's actually true</div>
          <div class="result-text">${escapeHtml(data.intuition)}</div>
        </div>
      </div>
      <ol class="steps">${stepsHtml}</ol>
      <div class="visual-panel" id="visual-panel"></div>
    </div>`;
  renderVisual(data.visual);
}

askForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = askInput.value.trim();
  if (q) askBackend(q);
});

document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const q = chip.dataset.q;
    askInput.value = q;
    askBackend(q);
  });
});

/* =========================================================
   GENERIC VISUAL RENDERER
   Renders whatever `visual.type` Gemini decided fit best.
   Falls back gracefully to a labeled description if a type
   isn't recognized.
   ========================================================= */
function renderVisual(visual) {
  const panel = document.getElementById('visual-panel');
  if (!panel) return;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 400 220');

  switch (visual.type) {
    case 'unit_circle':
      drawUnitCircleMini(svg);
      break;
    case 'graph_trace':
      drawGraphTrace(svg, visual.params || {});
      break;
    case 'vector_diagram':
      drawVectorDiagram(svg, visual.params || {});
      break;
    case 'area_shape':
      drawAreaShape(svg, visual.params || {});
      break;
    case 'matrix_transform':
      drawMatrixTransform(svg, visual.params || {});
      break;
    case 'probability_dist':
      drawProbabilityDist(svg, visual.params || {});
      break;
    default:
      drawGenericDiagram(svg);
  }

  panel.innerHTML = '';
  panel.appendChild(svg);
  const caption = document.createElement('p');
  caption.className = 'visual-caption';
  caption.textContent = visual.description || '';
  panel.appendChild(caption);
}

function line(svg, x1, y1, x2, y2, opts = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const e = document.createElementNS(NS, 'line');
  e.setAttribute('x1', x1); e.setAttribute('y1', y1);
  e.setAttribute('x2', x2); e.setAttribute('y2', y2);
  e.setAttribute('stroke', opts.stroke || '#EDEAE0');
  e.setAttribute('stroke-width', opts.width || 2);
  if (opts.dash) e.setAttribute('stroke-dasharray', opts.dash);
  svg.appendChild(e);
  return e;
}
function circle(svg, cx, cy, r, opts = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const e = document.createElementNS(NS, 'circle');
  e.setAttribute('cx', cx); e.setAttribute('cy', cy); e.setAttribute('r', r);
  e.setAttribute('fill', opts.fill || 'none');
  e.setAttribute('stroke', opts.stroke || '#EDEAE0');
  e.setAttribute('stroke-width', opts.width || 1.5);
  svg.appendChild(e);
  return e;
}
function text(svg, x, y, str, opts = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const e = document.createElementNS(NS, 'text');
  e.setAttribute('x', x); e.setAttribute('y', y);
  e.setAttribute('fill', opts.fill || '#A9B6C9');
  e.setAttribute('font-size', opts.size || 12);
  e.setAttribute('font-family', 'JetBrains Mono, monospace');
  e.textContent = str;
  svg.appendChild(e);
  return e;
}

function drawUnitCircleMini(svg) {
  circle(svg, 100, 110, 70, { stroke: '#2A3F5C' });
  line(svg, 20, 110, 190, 110, { stroke: '#2A3F5C' });
  line(svg, 100, 30, 100, 190, { stroke: '#2A3F5C' });
  const angle = Math.PI / 4;
  const px = 100 + 70 * Math.cos(angle), py = 110 - 70 * Math.sin(angle);
  line(svg, 100, 110, px, py, { stroke: '#4FD1C5' });
  circle(svg, px, py, 5, { fill: '#4FD1C5', stroke: 'none' });
  text(svg, 220, 60, 'Angle sweeps around →', {});
  text(svg, 220, 80, 'position on the rim = the value', {});
  text(svg, 220, 100, 'you were told to memorize.', {});
}

function drawGraphTrace(svg, params) {
  line(svg, 30, 190, 380, 190, { stroke: '#2A3F5C' });
  line(svg, 30, 20, 30, 190, { stroke: '#2A3F5C' });
  const pts = [];
  for (let x = 0; x <= 350; x += 5) {
    const t = x / 350;
    const y = 105 - 80 * Math.sin(t * Math.PI * 1.6);
    pts.push(`${30 + x},${y}`);
  }
  const NS = 'http://www.w3.org/2000/svg';
  const poly = document.createElementNS(NS, 'polyline');
  poly.setAttribute('points', pts.join(' '));
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', '#4FD1C5');
  poly.setAttribute('stroke-width', 2);
  svg.appendChild(poly);
  text(svg, 40, 30, params.function || 'f(x)', { fill: '#E8B44A' });
  text(svg, 250, 205, 'the slope at each point = the derivative', {});
}

function drawVectorDiagram(svg, params) {
  circle(svg, 60, 190, 6, { fill: '#EDEAE0', stroke: 'none' });
  const NS = 'http://www.w3.org/2000/svg';
  function arrow(x2, y2, color, label) {
    const l = line(svg, 60, 190, x2, y2, { stroke: color, width: 3 });
    l.setAttribute('marker-end', 'url(#arrowhead)');
    text(svg, x2 + 5, y2, label, { fill: color });
  }
  // reuse arrowhead marker if present on hero svg; define locally to be safe
  const defs = document.createElementNS(NS, 'defs');
  const marker = document.createElementNS(NS, 'marker');
  marker.setAttribute('id', 'arrowhead'); marker.setAttribute('markerWidth', 8);
  marker.setAttribute('markerHeight', 8); marker.setAttribute('refX', 4);
  marker.setAttribute('refY', 4); marker.setAttribute('orient', 'auto');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M0,0 L8,4 L0,8 Z'); path.setAttribute('fill', '#E8B44A');
  marker.appendChild(path); defs.appendChild(marker); svg.appendChild(defs);

  arrow(200, 100, '#E8B44A', params.force_label || 'F');
  arrow(240, 190, '#4FD1C5', params.result_label || 'a');
  text(svg, 30, 30, 'forces / vectors compose like arrows tip-to-tail', {});
}

function drawAreaShape(svg, params) {
  line(svg, 30, 190, 380, 190, { stroke: '#2A3F5C' });
  line(svg, 30, 20, 30, 190, { stroke: '#2A3F5C' });
  const pts = ['30,190'];
  for (let x = 0; x <= 340; x += 5) {
    const t = x / 340;
    const y = 190 - 150 * Math.sin(t * Math.PI);
    pts.push(`${30 + x},${y}`);
  }
  pts.push('370,190');
  const NS = 'http://www.w3.org/2000/svg';
  const poly = document.createElementNS(NS, 'polygon');
  poly.setAttribute('points', pts.join(' '));
  poly.setAttribute('fill', 'rgba(232,180,74,0.25)');
  poly.setAttribute('stroke', '#E8B44A');
  poly.setAttribute('stroke-width', 2);
  svg.appendChild(poly);
  text(svg, 150, 210, params.caption || 'the shaded region is the total being summed', {});
}

function arrowSimple(svg, x1, y1, x2, y2, color) {
  line(svg, x1, y1, x2, y2, { stroke: color, width: 2.5 });
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = 6;
  const p2 = [x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6)];
  const p3 = [x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6)];
  const NS = 'http://www.w3.org/2000/svg';
  const tri = document.createElementNS(NS, 'polygon');
  tri.setAttribute('points', `${x2},${y2} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`);
  tri.setAttribute('fill', color);
  svg.appendChild(tri);
}

function polylineFromPoints(svg, pts, color, opts = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const poly = document.createElementNS(NS, 'polyline');
  poly.setAttribute('points', pts.map(p => p.join(',')).join(' '));
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', color);
  poly.setAttribute('stroke-width', opts.width || 2);
  svg.appendChild(poly);
}

function drawMatrixTransform(svg, params) {
  // params.matrix = [[a,b],[c,d]] acting on column vectors; defaults to a shear
  const m = (params.matrix && params.matrix.length === 2) ? params.matrix : [[1, 0.5], [0, 1]];
  const a = m[0][0], b = m[0][1], c = m[1][0], d = m[1][1];
  const originL = { x: 80, y: 110 }, originR = { x: 300, y: 110 };
  const scale = 32;

  // BEFORE panel: axes + unit square + basis vectors
  line(svg, originL.x - 55, originL.y, originL.x + 55, originL.y, { stroke: '#2A3F5C' });
  line(svg, originL.x, originL.y - 55, originL.x, originL.y + 55, { stroke: '#2A3F5C' });
  const unitSquare = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
  polylineFromPoints(svg, unitSquare.map(p => [originL.x + p[0] * scale, originL.y - p[1] * scale]), '#4FD1C5');
  arrowSimple(svg, originL.x, originL.y, originL.x + scale, originL.y, '#E8B44A');   // i-hat
  arrowSimple(svg, originL.x, originL.y, originL.x, originL.y - scale, '#4FD1C5');   // j-hat

  // AFTER panel: axes + transformed square + transformed basis vectors
  line(svg, originR.x - 55, originR.y, originR.x + 55, originR.y, { stroke: '#2A3F5C' });
  line(svg, originR.x, originR.y - 55, originR.x, originR.y + 55, { stroke: '#2A3F5C' });
  const transformed = unitSquare.map(([x, y]) => [a * x + b * y, c * x + d * y]);
  polylineFromPoints(svg, transformed.map(p => [originR.x + p[0] * scale, originR.y - p[1] * scale]), '#E8B44A');
  const iHat = [a, c], jHat = [b, d];
  arrowSimple(svg, originR.x, originR.y, originR.x + iHat[0] * scale, originR.y - iHat[1] * scale, '#E8B44A');
  arrowSimple(svg, originR.x, originR.y, originR.x + jHat[0] * scale, originR.y - jHat[1] * scale, '#4FD1C5');

  text(svg, originL.x - 45, 25, 'before', {});
  text(svg, originR.x - 55, 25, 'after: matrix applied', {});
  text(svg, 90, 205, 'where î and ĵ land after the multiply IS the matrix', {});
}

function drawProbabilityDist(svg, params) {
  const shape = params.shape || 'normal';
  line(svg, 30, 190, 380, 190, { stroke: '#2A3F5C' });
  line(svg, 30, 20, 30, 190, { stroke: '#2A3F5C' });

  const pts = [];
  const leftHalf = [];
  for (let x = 0; x <= 340; x += 4) {
    const t = x / 340;
    let y;
    if (shape === 'uniform') {
      y = 120;
    } else if (shape === 'binomial' || shape === 'discrete_outcomes') {
      y = 190 - 150 * Math.exp(-Math.pow((t - 0.5) * 4, 2));
    } else {
      y = 190 - 150 * Math.exp(-Math.pow((t - 0.5) * 3.2, 2)); // normal/bell default
    }
    pts.push([30 + x, y]);
    if (t <= 0.5) leftHalf.push([30 + x, y]);
  }
  polylineFromPoints(svg, pts, '#4FD1C5');

  if (params.highlight_region && leftHalf.length) {
    const shadePts = [[30, 190], ...leftHalf, [leftHalf[leftHalf.length - 1][0], 190]];
    const NS = 'http://www.w3.org/2000/svg';
    const shade = document.createElementNS(NS, 'polygon');
    shade.setAttribute('points', shadePts.map(p => p.join(',')).join(' '));
    shade.setAttribute('fill', 'rgba(232,180,74,0.25)');
    shade.setAttribute('stroke', '#E8B44A');
    shade.setAttribute('stroke-width', 1.5);
    svg.appendChild(shade);
  }

  text(svg, 40, 208, params.highlight_region || 'the shaded region is the probability being computed', {});
}

function drawGenericDiagram(svg) {
  text(svg, 40, 100, '(visual description shown below)', { size: 14 });
}

/* =========================================================
   HISTORY
   ========================================================= */
async function loadHistory() {
  const list = document.getElementById('history-list');
  try {
    const res = await fetch(`${window.API_BASE}/api/history`);
    if (!res.ok) return;
    const items = await res.json();
    if (!items.length) return;
    list.innerHTML = items.map(item => `
      <div class="history-item" data-q="${escapeHtml(item.query_raw)}">
        <span class="history-query">${escapeHtml(item.query_raw)}</span>
        <span class="history-headline">${escapeHtml(item.headline || '')}</span>
      </div>`).join('');
    list.querySelectorAll('.history-item').forEach(node => {
      node.addEventListener('click', () => {
        askInput.value = node.dataset.q;
        askBackend(node.dataset.q);
        window.scrollTo({ top: document.getElementById('ask-section').offsetTop - 20, behavior: 'smooth' });
      });
    });
  } catch (_) {
    /* silent — history is a nice-to-have, not critical path */
  }
}

loadHistory();
