import React, { useId, useMemo, useState } from 'react';
import { applyGradient, DIRECTIONS } from './lib/gradient.js';

const LAB_SIZES = [24, 32, 48, 64];
const GROUPS = [
  ['hero', 'Hero — official'],
  ['monochrome', 'Monochrome — derived'],
  ['duotone', 'Duotone — derived (anchor + one analogous family)'],
  ['tritone', 'Tritone — derived (anchor + two analogous families)'],
];
const shortName = (g) => g.name.replace(/^Hero \d — /, '');
const cssGradient = (g) =>
  `linear-gradient(to top right, ${g.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`;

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
  const SPEEDS = [['Slow', 6], ['Normal', 3], ['Fast', 1.5]];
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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal lab" role="dialog" aria-label="Gradient lab" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close gradient lab">✕</button>
        <h2>Gradient lab</h2>
        <div className="meta">
          Category product icons in the Jacobs brand gradients. Click a gradient to apply it to the grid, detail panel and exports; tick “compare” to line it up below. Derived ramps follow the guidelines' “Creating new gradients” formula but aren't published swatches.
        </div>

        {GROUPS.map(([type, title]) => {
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
                      title={g.stops.map((st) => `${st.label} ${st.color.toUpperCase()}`).join('  ·  ')}
                    >
                      <span className="lab-swatch" style={{ background: cssGradient(g) }} />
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
        })}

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
              <div className="seg" role="group" aria-label="Animation speed">
                {SPEEDS.map(([label, d]) => (
                  <button key={label} aria-pressed={duration === d} title={`${d}s per loop`} onClick={() => onDuration(d)}>{label}</button>
                ))}
              </div>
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
          <div className="lab-matrix" style={{ '--lab-cols': shown.length }}>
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
      </div>
    </div>
  );
}
