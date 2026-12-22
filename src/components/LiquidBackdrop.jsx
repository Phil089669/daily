import desktopPainting from '../assets/liquid-painting-desktop.webp';
import phonePainting from '../assets/liquid-painting-phone.webp';
import { GLASS_DESIGN_IDS } from '../data/settings.js';

/**
 * Backdrops for the Liquid Glass designs.
 * - Legacy "liquid": oil painting toned violet-blue (bundled locally), drifting
 *   colour orbs and a scrim that keeps the glass panels readable.
 * - Light family (Silber, Perle, Graphit): a soft pearl/silver wash with gentle
 *   light spots (see glass.css); no painting as the main image.
 * - Midnight Glass hides both via CSS.
 * Also renders the hidden SVG registry that holds the refraction filters.
 */
export default function LiquidBackdrop({ design = 'silber' }) {
  const isGlass = GLASS_DESIGN_IDS.includes(design);

  return (
    <>
      <div className="liquid-bg" aria-hidden="true">
        {design === 'liquid' ? (
          <picture className="liquid-bg__scene">
            <source media="(max-width: 860px)" srcSet={phonePainting} />
            <img
              src={desktopPainting}
              alt=""
              draggable="false"
              decoding="async"
              fetchPriority="high"
            />
          </picture>
        ) : null}
        <span className="liquid-bg__tint" />
        <span className="orb orb--blue" />
        <span className="orb orb--violet" />
        <span className="orb orb--teal" />
        <span className="orb orb--amber" />
        <span className="orb orb--rose" />
        <span className="orb orb--sky" />
        <span className="liquid-bg__scrim" />
        <span className="liquid-bg__vignette" />
      </div>
      {isGlass ? (
        <div className="glass-bg" aria-hidden="true">
          <span className="glass-bg__wash glass-bg__wash--a" />
          <span className="glass-bg__wash glass-bg__wash--b" />
          <span className="glass-bg__wash glass-bg__wash--c" />
          <span className="glass-bg__light glass-bg__light--a" />
          <span className="glass-bg__light glass-bg__light--b" />
        </div>
      ) : null}
      {/* Kept mounted (never display:none) so Chromium can resolve url(#...) filters. */}
      <svg id="lg-defs" className="lg-defs" width="0" height="0" aria-hidden="true" focusable="false" />
    </>
  );
}
