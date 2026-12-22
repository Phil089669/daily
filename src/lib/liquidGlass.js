/**
 * Lightweight liquid-glass refraction for Chromium.
 *
 * For each glass surface we bake a small edge-displacement map on a canvas:
 * the centre is neutral, the rim bends the backdrop inwards like a thick lens.
 * The map feeds an SVG filter that is used from CSS via backdrop-filter:
 * url(#lg-refract-…). Blur and saturation stay in the same CSS declaration.
 *
 * - Maps are cached by bucketed size + corner radius, so equal surfaces share
 *   one filter and one image.
 * - Nothing runs per frame. ResizeObserver only updates when layout size
 *   crosses a 16 px bucket.
 * - Safari and Firefox do not run SVG filters in backdrop-filter; they keep
 *   the frosted blur + rim highlights from CSS. The script skips them.
 * - On phones, content cards use plain blur only (cheaper). Refraction stays
 *   on the floating bars, lenses, primary buttons and dialogs.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const ATTR = 'data-lg-refract';
const BUCKET = 16;
const MAX_MAP_SIDE = 220;

const SELECTOR = [
  '.glass',
  '.topbar',
  '.rail',
  '.bottom-nav',
  '.btn--primary',
  '.rail__item.is-active',
  '.bottom-nav__item.is-active',
  '.segmented__btn.is-active',
  '.quick-chip.is-active',
  '.day-tab.is-active',
].join(',');

const MOBILE_KEEP = [
  '.hero',
  '.week-summary',
  '.sources-hero',
  '.date-popover',
  '.modal__panel',
  '.install-card',
  '.btn--primary',
].join(',');

function isChromium() {
  if (typeof navigator === 'undefined') return false;
  const brands = navigator.userAgentData?.brands?.map((item) => item.brand).join(' ') || '';
  if (/Chromium|Google Chrome|Microsoft Edge|Opera/.test(brands)) return true;
  const ua = navigator.userAgent || '';
  return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox\//.test(ua) && !/CriOS\//.test(ua);
}

function supportsSvgBackdrop() {
  try {
    return isChromium() && CSS.supports('backdrop-filter', 'url(#lg-probe)');
  } catch {
    return false;
  }
}

/** Signed field for a rounded rectangle rim, encoded as red/green displacement. */
function bakeMap(width, height, radius, bezel) {
  const scale = Math.min(1, MAX_MAP_SIDE / Math.max(width, height));
  const cw = Math.max(8, Math.round(width * scale));
  const ch = Math.max(8, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(cw, ch);
  const data = image.data;

  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const cx = width / 2;
  const cy = height / 2;
  const bx = Math.max(0, cx - r);
  const by = Math.max(0, cy - r);

  for (let py = 0; py < ch; py += 1) {
    const y = (py + 0.5) / scale;
    const dy = y - cy;
    for (let px = 0; px < cw; px += 1) {
      const x = (px + 0.5) / scale;
      const dx = x - cx;
      const qx = Math.abs(dx) - bx;
      const qy = Math.abs(dy) - by;
      const outside =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      const inside = -outside;

      const i = (py * cw + px) * 4;
      data[i + 2] = 128;
      data[i + 3] = 255;

      if (inside >= bezel) {
        data[i] = 128;
        data[i + 1] = 128;
        continue;
      }

      // Unit vector pointing from the nearest edge towards the centre.
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const length = Math.hypot(qx, qy) || 1;
        nx = (-Math.sign(dx) * qx) / length;
        ny = (-Math.sign(dy) * qy) / length;
      } else if (qx > qy) {
        nx = -Math.sign(dx);
      } else {
        ny = -Math.sign(dy);
      }

      const t = Math.max(0, Math.min(1, 1 - Math.max(inside, 0) / bezel));
      const magnitude = 0.5 * Math.pow(t, 1.75);
      data[i] = Math.round(128 + nx * magnitude * 127);
      data[i + 1] = Math.round(128 + ny * magnitude * 127);
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function createEngine() {
  const defs = document.getElementById('lg-defs');
  if (!defs) return null;

  const filters = new Map(); // key -> filter id
  const observed = new WeakSet();
  const active = new Map(); // element -> filter key
  const mobileQuery = window.matchMedia('(max-width: 860px)');
  let resizeObserver = null;
  let mutationObserver = null;
  let frame = 0;

  function filterFor(bw, bh, br) {
    const short = Math.min(bw, bh);
    const bezel = Math.round(Math.min(30, Math.max(11, short * 0.17)));
    const dispScale = Math.round(Math.min(24, Math.max(10, bezel * 0.8)));
    const key = `${bw}x${bh}-${br}-${bezel}`;
    if (filters.has(key)) return { key, id: filters.get(key) };

    const id = `lg-refract-${key}`;
    const image = bakeMap(bw, bh, br, bezel);
    if (!image) return null;

    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    const feImage = document.createElementNS(SVG_NS, 'feImage');
    feImage.setAttribute('href', image);
    feImage.setAttribute('x', '0');
    feImage.setAttribute('y', '0');
    feImage.setAttribute('width', '100%');
    feImage.setAttribute('height', '100%');
    feImage.setAttribute('preserveAspectRatio', 'none');
    feImage.setAttribute('result', 'map');

    const displacement = document.createElementNS(SVG_NS, 'feDisplacementMap');
    displacement.setAttribute('in', 'SourceGraphic');
    displacement.setAttribute('in2', 'map');
    displacement.setAttribute('scale', String(dispScale));
    displacement.setAttribute('xChannelSelector', 'R');
    displacement.setAttribute('yChannelSelector', 'G');

    filter.append(feImage, displacement);
    defs.append(filter);
    filters.set(key, id);
    return { key, id };
  }

  function shouldUse(element) {
    // Surfaces can opt in on phones with the data-lg-mobile attribute.
    if (
      mobileQuery.matches &&
      element.matches('.glass') &&
      !element.matches(MOBILE_KEEP) &&
      !element.hasAttribute('data-lg-mobile')
    ) {
      return false;
    }
    return true;
  }

  function clearElement(element) {
    element.removeAttribute(ATTR);
    element.style.removeProperty('--lg-refract');
    active.delete(element);
  }

  function apply(element) {
    if (!element.isConnected || !shouldUse(element)) {
      if (active.has(element)) clearElement(element);
      return;
    }

    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (width < 8 || height < 8) {
      if (active.has(element)) clearElement(element);
      return;
    }

    const style = window.getComputedStyle(element);
    const rawRadius = parseFloat(style.borderTopLeftRadius) || 18;
    const bw = Math.ceil(width / BUCKET) * BUCKET;
    const bh = Math.ceil(height / BUCKET) * BUCKET;
    const maxRadius = Math.floor(Math.min(bw, bh) / 2);
    const br = Math.min(maxRadius, Math.max(0, Math.round(rawRadius / 4) * 4));

    const result = filterFor(bw, bh, br);
    if (!result) return;

    if (active.get(element) === result.key && element.hasAttribute(ATTR)) return;
    active.set(element, result.key);
    element.setAttribute(ATTR, '');
    element.style.setProperty('--lg-refract', `url(#${result.id})`);
  }

  function refresh() {
    frame = 0;
    const found = new Set(document.querySelectorAll(SELECTOR));

    for (const element of [...active.keys()]) {
      if (!found.has(element) || !element.isConnected) clearElement(element);
    }

    for (const element of found) {
      if (!observed.has(element)) {
        observed.add(element);
        resizeObserver?.observe(element);
      }
      apply(element);
    }

    if (filters.size === 0 && defs.childElementCount === 0) {
      // Nothing to do yet (for example while a dialog is closed).
    }
  }

  function schedule() {
    if (frame) return;
    frame = window.requestAnimationFrame(refresh);
  }

  resizeObserver = new ResizeObserver((entries) => {
    if (frame) return;
    for (const entry of entries) {
      if (active.has(entry.target) || found(entry.target)) apply(entry.target);
    }
  });

  function found(element) {
    return element.matches(SELECTOR);
  }

  mutationObserver = new MutationObserver((mutations) => {
    let relevant = false;
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        relevant = true;
        break;
      }
      if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
        relevant = true;
        break;
      }
    }
    if (relevant) schedule();
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });

  const handleMediaChange = () => schedule();
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', handleMediaChange);
  else mobileQuery.addListener?.(handleMediaChange);

  refresh();

  return () => {
    if (frame) window.cancelAnimationFrame(frame);
    mutationObserver?.disconnect();
    resizeObserver?.disconnect();
    if (mobileQuery.removeEventListener) mobileQuery.removeEventListener('change', handleMediaChange);
    else mobileQuery.removeListener?.(handleMediaChange);
    for (const element of [...active.keys()]) clearElement(element);
    defs.replaceChildren();
  };
}

/** Call for the Liquid Glass design. Returns a cleanup function. */
export function initLiquidGlass() {
  if (!supportsSvgBackdrop()) return undefined;
  const engine = createEngine();
  return engine || undefined;
}
