import React, { useId, useMemo, useState } from 'react';
import { applyGradient, freeformLayers, DIRECTIONS } from './lib/gradient.js';

const LAB_SIZES = [24, 32, 48, 64, 128];
// Seconds per loop at each slider position, very slow → normal. Steps shrink
// towards the normal end so each one is a similar visible change in speed.
const DURATIONS = [30, 25, 20, 16, 13, 10, 8, 6, 5, 4, 3];
const GROUPS = [
  ['hero', 'Hero'],
  ['monochrome', 'Monochrome'],
  ['monochrome-white', 'Monochrome + white'],
  ['duotone', 'Duotone'],
  ['duotone-white', 'Duotone + white'],
  ['three-colour', 'Three-colour examples'],
];
const DERIVED_GROUPS = [
  ['derived-monochrome', 'Monochrome — derived'],
  ['derived-duotone', 'Duotone — derived'],
  ['derived-tritone', 'Tritone — derived'],
];
const shortName = (g) => g.name.replace(/^Hero \d — /, '');
const CORNER_NAMES = [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']];
const cornerTitle = (g) =>
  CORNER_NAMES.map(([k, name]) => `${name}: ${g.corners[k].label} ${g.corners[k].color.toUpperCase()}`).join('\n') +
  (g.page ? `\nBrand guide PDF, page ${g.page}` : '\nNot drawn in the brand guide');

/** The gradient as the brand guide draws it: a four-corner freeform field. */
function Swatch({ gradient }) {
  const { base, top } = useMemo(() => freeformLayers(gradient.corners), [gradient]);
  return <span className="lab-swatch"><span style={base} /><span style={top} /></span>;
}

function LabGlyph({ icon, gradient, direction, size, animation, duration }) {
  const uid = useId().replace(/[^\w-]/g, '');
  const html = useMemo(() => {
    const svg = applyGradient(icon.source ?? icon.svg, gradient, { id: `${icon.id}-${uid}`, direction: animation !== 'none' && !direction.startsWith('path') ? 'path' : direction, animation, duration });
    return svg.replace(/<svg /, `<svg width="${size}" height="${size}" `);
  }, [icon, gradient, direction, size, uid, animation, duration]);
  return <span className="glyph" dangerouslySetInnerHTML={{ __html: html }} />;
}

/**
 * Gradient lab — previews Category Product Icons across every Jacobs hero
 * gradient on light and dark surfaces. Designers can also drop in raw Figma
 * exports to audition them before committing anything to the repo.
 */
export default function GradientLab({
  icons, gradients, activeGradientId, onPick, direction, onDirection, onClose, duration, onDuration,
}) {
  const [size, setSize] = useState(32);
  const [animation, setAnimation] = useState('none');
  const [uploads, setUploads] = useState([]);
  const [compare, setCompare] = useState(() => new Set(gradients.filter((g) => g.type === 'hero').map((g) => g.id)));
  const toggleCompare = (id) => setCompare((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const columns = gradients.filter((g) => compare.has(g.id));
  const shown = columns.length ? columns : gradients.filter((g) => g.id === activeGradientId);
  const rows = [...uploads, ...icons];

  const onFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    const next = await Promise.all(files.map(async (f) => ({
      id: f.name.replace(/\.svg$/i, '').replace(/[^\w-]+/g, '-'),
      name: f.name.replace(/\.svg$/i, ''),
      style: 'product',
      svg: (await f.text()).trim(),
      uploaded: true,
    })));
    setUploads((prev) => [...next.filter((n) => /<svg\b/.test(n.svg)), ...prev]);
  };

  const renderGroup = ([type, title]) => {
    const list = gradients.filter((g) => g.type === type);
    if (!list.length) return null;
    return (
      <section key={type} className="lab-group">
        <div className="lab-group-title">{title}</div>
        <div className="lab-gradients">
          {list.map((g) => (
            <div key={g.id} className="lab-gradient" data-active={g.id === activeGradientId}>
              <button
                className="lab-pick"
                aria-pressed={g.id === activeGradientId}
                onClick={() => onPick(g.id)}
                title={cornerTitle(g)}
              >
                <Swatch gradient={g} />
                <span className="lab-gradient-name">{shortName(g)}</span>
              </button>
              <label className="lab-compare">
                <input type="checkbox" checked={compare.has(g.id)} onChange={() => toggleCompare(g.id)} />
                compare
              </label>
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal lab" role="dialog" aria-label="Gradient lab" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close gradient lab">✕</button>
        <h2>Gradient lab</h2>
        <div className="meta">
          Category product icons in the Jacobs brand gradients. Click a gradient to apply it to the grid, detail panel and exports; tick “compare” to line it up in the preview. Swatches are the brand guide's four-corner freeform gradients; choose the Freeform direction to paint icons the same way. Other directions use the linear version.
        </div>

        <div className="lab-controls">
          <div className="control-group">
            <span className="control-label">Direction</span>
            <div className="seg" role="group" aria-label="Gradient direction">
              {Object.entries(DIRECTIONS).map(([k, d]) => (
                <button key={k} aria-pressed={direction === k} title={d.hint} onClick={() => onDirection(k)}>{d.label}</button>
              ))}
            </div>
          </div>
          <div className="control-group">
            <span className="control-label">Animation</span>
            <div className="seg" role="group" aria-label="Animation">
              {['none', 'draw', 'flow'].map((k) => (
                <button key={k} aria-pressed={animation === k} onClick={() => setAnimation(k)}>{k === 'none' ? 'Off' : k[0].toUpperCase() + k.slice(1)}</button>
              ))}
            </div>
          </div>
          {animation !== 'none' && (
            <div className="control-group">
              <span className="control-label">Speed</span>
              <span className="lab-speed">
                Very slow
                <input
                  type="range"
                  min="0"
                  max={DURATIONS.length - 1}
                  step="1"
                  value={DURATIONS.indexOf(duration)}
                  onChange={(e) => onDuration(DURATIONS[+e.target.value])}
                  aria-label="Animation speed"
                  aria-valuetext={`${duration} seconds per loop`}
                />
                Normal
                <output>{duration}s loop</output>
              </span>
            </div>
          )}
          <div className="control-group">
            <span className="control-label">Size</span>
            <div className="seg" role="group" aria-label="Preview size">
              {LAB_SIZES.map((s) => (
                <button key={s} aria-pressed={size === s} onClick={() => setSize(s)}>{s}px</button>
              ))}
            </div>
          </div>
          <label className="btn lab-upload">
            Preview Figma SVGs…
            <input type="file" accept=".svg,image/svg+xml" multiple hidden onChange={onFiles} />
          </label>
          {uploads.length > 0 && <button className="clear" onClick={() => setUploads([])}>Clear previews</button>}
        </div>

        {rows.length === 0 ? (
          <div className="empty">
            <b>No product icons yet.</b>
            <br />Add SVGs to <code>icons/product/</code>, or use “Preview Figma SVGs…” to try one now.
          </div>
        ) : (
          <div className="lab-matrix" style={{ '--lab-cols': shown.length, '--lab-size': `${size}px` }}>
            <div className="lab-head" />
            {shown.map((g) => (
              <div key={g.id} className="lab-head" data-active={g.id === activeGradientId}>{shortName(g)}</div>
            ))}
            {rows.map((icon) => (
              <React.Fragment key={(icon.uploaded ? 'up:' : '') + icon.id}>
                <div className="lab-name" title={icon.name}>
                  {icon.name}
                  {icon.uploaded && <span className="lab-tag">preview</span>}
                </div>
                {shown.map((g) => (
                  <div key={g.id} className="lab-pair" data-active={g.id === activeGradientId}>
                    <div className="lab-cell" data-mode="light"><LabGlyph icon={icon} gradient={g} direction={direction} size={size} animation={animation} duration={duration} /></div>
                    <div className="lab-cell" data-mode="dark"><LabGlyph icon={icon} gradient={g} direction={direction} size={size} animation={animation} duration={duration} /></div>
                  </div>
                ))}
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="lab-library">
          {GROUPS.map(renderGroup)}
          <details className="lab-derived" open={gradients.some((g) => g.derived && g.id === activeGradientId) || undefined}>
            <summary>Derived ramps — not in the brand guide PDF</summary>
            {DERIVED_GROUPS.map(renderGroup)}
          </details>
        </div>
      </div>
    </div>
  );
}
