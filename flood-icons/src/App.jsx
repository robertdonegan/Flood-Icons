import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { searchIcons } from './lib/search.js';
import { exportIcons, copySvg, resolveSvg, downloadAnimatedSvg } from './lib/exportIcons.js';
import { svgToJsx, svgToComponent } from './lib/jsx.js';
import { applyGradient, DIRECTIONS } from './lib/gradient.js';
import GradientLab from './GradientLab.jsx';

const SIZES = [12, 16, 20, 24, 32];
const NEW_WINDOW_DAYS = 3;
const isNew = (icon) =>
  (Date.now() - new Date(icon.added).getTime()) / 86400000 <= NEW_WINDOW_DAYS;
// Icon ids are only unique per-style (mono + colour can share the same
// basename, e.g. "map-view"), so selection/active state must key on the
// style+id pair to avoid two different icons being treated as the same one.
const uid = (icon) => `${icon.style}:${icon.id}`;

/* Inline an icon's SVG with live overrides (theme vars resolve via CSS). */
function Glyph({ icon, size, gradient, direction }) {
  const uid = useId().replace(/[^\w-]/g, '');
  const html = useMemo(() => {
    const svg = icon.style === 'product' && gradient
      ? applyGradient(icon.source ?? icon.svg, gradient, { id: `${icon.id}-${uid}`, direction })
      : icon.svg;
    return svg.replace(/<svg /, `<svg width="${size}" height="${size}" `);
  }, [icon, size, gradient, direction, uid]);
  return <span className="glyph" dangerouslySetInnerHTML={{ __html: html }} />;
}

/* Fixed-theme glyph for the light/dark comparison cells. */
function ThemedGlyph({ icon, tokens, mode, size, gradient, direction }) {
  const html = useMemo(
    () => resolveSvg(icon, { theme: mode, tokens, size, gradient, direction }),
    [icon, tokens, mode, size, gradient, direction]
  );
  return <span className="glyph" dangerouslySetInnerHTML={{ __html: html }} />;
}

const BrandMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect width="24" height="24" rx="4" fill="var(--surface-brand)" />
    <g transform="translate(4,4)">
      <path fillRule="evenodd" clipRule="evenodd" d="M7.25001 2C7.25001 1.58579 7.5858 1.25 8.00001 1.25H12C12.4142 1.25 12.75 1.58579 12.75 2V5C12.75 5.41421 12.4142 5.75 12 5.75H8.75001V7.93491C9.53495 8.09394 10.2782 8.5054 10.8472 9.1693L14.5695 13.5119C14.839 13.8264 14.8026 14.2999 14.4881 14.5694C14.1736 14.839 13.7001 14.8026 13.4306 14.4881L11.08 11.7458C11.0537 11.7486 11.027 11.75 11 11.75C10.6571 11.75 10.3363 11.919 10.1424 12.2018L10.1215 12.2323C9.09674 13.7268 6.89825 13.7479 5.845 12.2733L5.74506 12.1334C5.57319 11.8928 5.2957 11.75 5.00001 11.75C4.97299 11.75 4.9463 11.7486 4.92001 11.7458L2.56946 14.4881C2.29989 14.8026 1.82641 14.839 1.51192 14.5694C1.19743 14.2999 1.161 13.8264 1.43057 13.5119L5.1528 9.1693C5.72186 8.5054 6.46508 8.09394 7.25001 7.93491V5V2ZM6.01175 10.4721C6.38773 10.6455 6.71819 10.9151 6.96566 11.2616L7.0656 11.4015C7.51355 12.0286 8.44857 12.0196 8.8844 11.384L8.90532 11.3535C9.17759 10.9564 9.55234 10.6512 9.98087 10.4634L9.70834 10.1455C8.81038 9.09787 7.18965 9.09787 6.29169 10.1455L6.01175 10.4721ZM8.75001 4.25H11.25V2.75H8.75001V4.25Z" fill="#fff" />
    </g>
  </svg>
);

export default function App() {
  const [data, setData] = useState(null);
  const [tokens, setTokens] = useState(null);
  const [changelog, setChangelog] = useState(null);
  const [gradientData, setGradientData] = useState(null);
  const [gradientId, setGradientId] = useState(null);
  const [direction, setDirection] = useState('path');
  const [duration, setDuration] = useState(3);
  const [showLab, setShowLab] = useState(false);
  const gradient = gradientData?.gradients.find((g) => g.id === gradientId) ?? null;
  const [showChangelog, setShowChangelog] = useState(false);
  const [theme, setTheme] = useState('light');
  const [query, setQuery] = useState('');
  const [styleFilter, setStyleFilter] = useState('all'); // all | mono | colour | product
  const [category, setCategory] = useState('All');
  const [previewSize, setPreviewSize] = useState(24);
  const [sortBy, setSortBy] = useState('newest'); // newest | name | category
  const [selected, setSelected] = useState(() => new Set());
  const [activeId, setActiveId] = useState(null);
  const [toast, setToast] = useState('');
  const [exportOpts, setExportOpts] = useState({ svg: true, png: false, sizes: { 12: false, 16: true, 20: false, 32: false }, themes: { light: true, dark: false }, scale: 1 });
  const [busy, setBusy] = useState(false);
  const [showNewOnly, setShowNewOnly] = useState(false);
  const hoveredRef = useRef(null);
  const searchRef = useRef(null);
  // Capture the URL's ?icon=/&style= once, before anything (incl. our own sync
  // effect below) has a chance to mutate the address bar.
  const initialLinkRef = useRef(new URLSearchParams(window.location.search));
  const appliedInitialLinkRef = useRef(false);

  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    fetch(`${base}api/icons.json`).then((r) => r.json()).then(setData);
    fetch(`${base}api/tokens.json`).then((r) => r.json()).then(setTokens);
    fetch(`${base}api/gradients.json`).then((r) => r.json()).then((g) => {
      setGradientData(g);
      setGradientId(g.default);
    }).catch(() => {});
    fetch(`${base}api/changelog.json`).then((r) => r.json()).then(setChangelog).catch(() => {});
  }, []);

  // Deep-link: once icons load, open the icon named in ?style=&icon= (if any)
  useEffect(() => {
    if (!data || appliedInitialLinkRef.current) return;
    appliedInitialLinkRef.current = true;
    const wantId = initialLinkRef.current.get('icon');
    if (!wantId) return;
    const wantStyle = initialLinkRef.current.get('style');
    const match = data.icons.find(
      (i) => i.id === wantId && (!wantStyle || i.style === wantStyle)
    );
    if (match) setActiveId(uid(match));
  }, [data]);

  // Keep the URL in sync with the open detail panel so it can be shared/bookmarked
  useEffect(() => {
    // Don't touch the address bar until the initial deep-link (if any) has
    // been read, otherwise we'd wipe ?icon=/&style= before it's consumed.
    if (!appliedInitialLinkRef.current) return;
    const activeIcon = data?.icons.find((i) => uid(i) === activeId) ?? null;
    const url = new URL(window.location.href);
    if (activeIcon) {
      url.searchParams.set('style', activeIcon.style);
      url.searchParams.set('icon', activeIcon.id);
    } else {
      url.searchParams.delete('style');
      url.searchParams.delete('icon');
    }
    window.history.replaceState(null, '', url);
  }, [activeId, data]);

  // Theme: flip data attribute + push icon token values into CSS custom properties
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (!tokens) return;
    for (const [name, val] of Object.entries(tokens)) {
      document.documentElement.style.setProperty(name, val[theme]);
    }
  }, [theme, tokens]);

  // "/" focuses search, Escape clears panel/selection
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setActiveId(null);
        setSelected(new Set());
        setShowChangelog(false);
        setShowLab(false);
      }
      // Hover an icon + press C to copy its themed SVG instantly
      if ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey
          && document.activeElement?.tagName !== 'INPUT' && hoveredRef.current && tokens) {
        const icon = hoveredRef.current;
        copySvg(icon, { theme, tokens, gradient, direction })
          .then(() => flash(`${icon.name} SVG copied`));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tokens, theme, gradient, direction]);

  const icons = data?.icons ?? [];

  const categories = useMemo(() => {
    const counts = new Map();
    for (const i of icons) {
      counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
    }
    return [
      ['All', icons.length],
      ...[...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    ];
  }, [icons]);

  const visible = useMemo(() => {
    let list = icons;
    if (showNewOnly) list = list.filter(isNew);
    if (styleFilter !== 'all') list = list.filter((i) => i.style === styleFilter);
    if (category !== 'All') list = list.filter((i) => i.category === category);
    list = searchIcons(list, query);
    if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'category') {
      list = [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) =>
        (new Date(b.added) - new Date(a.added)) ||
        a.category.localeCompare(b.category) ||
        a.name.localeCompare(b.name)
      );
    }
    return list;
  }, [icons, styleFilter, category, query, showNewOnly, sortBy]);

  const productIcons = useMemo(() => icons.filter((i) => i.style === 'product'), [icons]);

  const newCount = useMemo(() => icons.filter(isNew).length, [icons]);
  const active = icons.find((i) => uid(i) === activeId) ?? null;
  const selectedIcons = icons.filter((i) => selected.has(uid(i)));

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  };

  const allVisibleSelected = visible.length > 0 && visible.every((i) => selected.has(uid(i)));
  const toggleSelectVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of visible) allVisibleSelected ? next.delete(uid(i)) : next.add(uid(i));
      return next;
    });
  };

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const buildOpts = () => ({
    formats: [exportOpts.svg && 'svg', exportOpts.png && 'png'].filter(Boolean),
    sizes: Object.entries(exportOpts.sizes).filter(([, v]) => v).map(([k]) => +k),
    themes: Object.entries(exportOpts.themes).filter(([, v]) => v).map(([k]) => k),
    tokens,
    scale: exportOpts.scale,
  });

  const runExport = async (iconsToExport, opts) => {
    if (!opts.formats.length || !opts.themes.length || (opts.formats.includes('png') && !opts.sizes.length)) {
      flash('Pick at least one format, theme — and a size for PNG');
      return;
    }
    setBusy(true);
    try {
      await exportIcons(iconsToExport, { gradient, direction, ...opts });
      flash(`Exported ${iconsToExport.length} icon${iconsToExport.length > 1 ? 's' : ''}`);
    } catch (e) {
      flash('Export failed — check the console');
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  if (!data || !tokens) {
    return <div className="empty">Loading icon set…</div>;
  }

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <span className="top-crumb"><span>Flood Intelligence</span><span aria-hidden="true">›</span><strong>Flood Icons</strong></span>
        </div>
        <div className="searchbox">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, tag or type — try “gate”, “rainfall”, “crossing”…"
            aria-label="Search icons"
          />
          <kbd>/</kbd>
        </div>
        <div className="topbar-actions">
          {gradientData && (
            <button
              className="icon-btn"
              onClick={() => setShowLab(true)}
              title="Gradient lab — preview product icons in the Jacobs brand gradients"
              aria-label="Open gradient lab"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path fillRule="evenodd" clipRule="evenodd" d="M10.7998 1.25C11.3475 1.25 11.8037 1.24898 12.1748 1.2793C12.5545 1.31033 12.9109 1.3781 13.2481 1.54981C13.7655 1.81346 14.1865 2.23451 14.4502 2.75196C14.6219 3.0891 14.6897 3.44547 14.7207 3.8252C14.751 4.19633 14.75 4.65252 14.75 5.2002V11C14.75 11.4557 14.7507 11.8351 14.7295 12.1455C14.7079 12.4626 14.6613 12.7624 14.541 13.0527C14.2619 13.7264 13.7264 14.2619 13.0527 14.541C12.7624 14.6613 12.4626 14.7079 12.1455 14.7295C11.8351 14.7507 11.4557 14.75 11 14.75H5.2002C4.65252 14.75 4.19633 14.751 3.8252 14.7207C3.44547 14.6897 3.0891 14.6219 2.75196 14.4502C2.23451 14.1865 1.81346 13.7655 1.54981 13.2481C1.3781 12.9109 1.31033 12.5545 1.2793 12.1748C1.24898 11.8037 1.25 11.3475 1.25 10.7998V5C1.25 4.54433 1.24934 4.16486 1.27051 3.8545C1.29215 3.53744 1.33872 3.23762 1.45899 2.94727C1.73809 2.27359 2.27359 1.73809 2.94727 1.45899C3.23762 1.33872 3.53744 1.29215 3.8545 1.27051C4.16486 1.24934 4.54433 1.25 5 1.25H10.7998ZM2.75 8.68946L7.31055 13.25H9.18946L2.75 6.81055V8.68946ZM2.75 10.8106C2.75001 11.3772 2.75039 11.7587 2.77442 12.0527C2.79788 12.3397 2.84059 12.4768 2.88672 12.5674C3.00655 12.8025 3.19751 12.9935 3.43262 13.1133C3.52316 13.1594 3.66027 13.2021 3.94727 13.2256C4.24116 13.2496 4.62241 13.249 5.18848 13.249L2.75 10.8106ZM5 2.75C4.52398 2.75 4.20446 2.75072 3.95704 2.76758C3.71632 2.78401 3.59864 2.81278 3.52149 2.84473C3.21521 2.9716 2.9716 3.21521 2.84473 3.52149C2.81278 3.59864 2.78401 3.71632 2.76758 3.95704C2.75466 4.14656 2.7518 4.37837 2.75098 4.69043L11.3086 13.2481C11.6212 13.2472 11.8533 13.2454 12.043 13.2324C12.2837 13.216 12.4014 13.1872 12.4785 13.1553C12.7848 13.0284 13.0284 12.7848 13.1553 12.4785C13.1872 12.4014 13.216 12.2837 13.2324 12.043C13.2493 11.7955 13.25 11.476 13.25 11V5.2002C13.25 4.62777 13.2498 4.24315 13.2256 3.94727C13.2021 3.66027 13.1594 3.52316 13.1133 3.43262C12.9935 3.19751 12.8025 3.00655 12.5674 2.88672C12.4768 2.84059 12.3397 2.79788 12.0527 2.77442C11.7569 2.75024 11.3722 2.75 10.7998 2.75H5Z" fill="currentColor" />
              </svg>
            </button>
          )}
          <button
            className="icon-btn"
            onClick={() => setShowChangelog(true)}
            title="View icon changelog"
            aria-label="View icon changelog"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>
          </button>
          <button
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            aria-label="Toggle colour theme"
          >
            {theme === 'light' ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 13A8.5 8.5 0 1 1 11 3a7 7 0 0 0 10 10z" /></svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8" /></svg>
            )}
          </button>
          <a className="icon-btn" href="https://github.com/robertdonegan/Flood-Icons" title="View on GitHub" aria-label="GitHub repository">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.8a10.2 10.2 0 0 0-3.2 19.9c.5.1.7-.2.7-.5v-1.9c-2.8.6-3.4-1.2-3.4-1.2-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.6 1 1.6 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.3-.3-4.7-1.1-4.7-5a4 4 0 0 1 1-2.8 3.7 3.7 0 0 1 .1-2.7s.9-.3 2.8 1a9.7 9.7 0 0 1 5.2 0c2-1.3 2.8-1 2.8-1 .6 1.4.2 2.4.1 2.7a4 4 0 0 1 1 2.8c0 3.9-2.4 4.8-4.7 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.2 10.2 0 0 0 12 1.8z" /></svg>
          </a>
        </div>
      </header>

      <div className="spec-strip">
        <span className="spec"><b>16 × 16</b> native grid</span>
        <span className="spec"><b>3</b> styles · mono-line, full colour + gradient product</span>
        <span className="spec"><b>{icons.length}</b> icons + counting</span>
        <span className="spec">light / dark from <b>design tokens</b></span>
        <a className="spec request-link" href="https://github.com/robertdonegan/Flood-Icons/issues/new?labels=icon-request&template=icon-request.md&title=Icon+request%3A+" title="Open an icon request on GitHub" target="_blank" rel="noreferrer">request an icon →</a>
      </div>

      <div className="controls">
        <div className="control-group">
          <span className="control-label">Style</span>
          <div className="seg" role="group" aria-label="Icon style">
            {['all', 'mono', 'colour', 'product'].map((s) => (
              <button key={s} aria-pressed={styleFilter === s} onClick={() => setStyleFilter(s)}>
                {s === 'all' ? 'All' : s === 'mono' ? 'Mono-line' : s === 'colour' ? 'Colour' : 'Product'}
              </button>
            ))}
          </div>
        </div>
        <div className="control-group">
          <span className="control-label">Preview</span>
          <div className="seg" role="group" aria-label="Preview size">
            {SIZES.map((s) => (
              <button key={s} aria-pressed={previewSize === s} onClick={() => setPreviewSize(s)}>{s}px</button>
            ))}
          </div>
        </div>
        <div className="control-group">
          <span className="control-label">Sort</span>
          <div className="seg" role="group" aria-label="Sort order">
            {[['newest', 'New'], ['category', 'Category'], ['name', 'Name']].map(([v, label]) => (
              <button key={v} aria-pressed={sortBy === v} onClick={() => setSortBy(v)}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="workspace">
        <nav className="cats" aria-label="Categories">
          <div className="cats__title">Categories</div>
          {newCount > 0 && (
            <button className="cats__row" aria-pressed={showNewOnly} onClick={() => setShowNewOnly((v) => !v)}>
              New<span className="count">{newCount}</span>
            </button>
          )}
          {categories.map(([name, count]) => (
            <button key={name} className="cats__row" aria-pressed={category === name} onClick={() => setCategory(name)}>
              {name}<span className="count">{count}</span>
            </button>
          ))}
        </nav>
        <main className="grid-wrap">
        {visible.length > 0 && (
          <div className="chips">
            <button className="chip" aria-pressed={allVisibleSelected} onClick={toggleSelectVisible}>
              {allVisibleSelected ? 'Deselect' : 'Select all'} shown<span className="count">{visible.length}</span>
            </button>
          </div>
        )}
          {visible.length === 0 ? (
            <div className="empty">
              <b>No icons match “{query}”.</b>
              <br />Try a broader term — tags and similar names are searched too.
            </div>
          ) : (
            <div className="grid">
              {visible.map((icon, i) => {
                const prev = visible[i - 1];
                const showDivider = sortBy === 'category' && (!prev || prev.category !== icon.category);
                return (
                  <React.Fragment key={icon.style + icon.id}>
                    {showDivider && (
                      <div className="category-divider" role="separator">
                        <span>{icon.category}</span>
                      </div>
                    )}
                    <div
                      className="tile"
                      data-active={activeId === uid(icon)}
                      data-selected={selected.has(uid(icon))}
                      onClick={(e) => (e.metaKey || e.ctrlKey ? toggleSelect(uid(icon)) : setActiveId(uid(icon)))}
                      onMouseEnter={() => (hoveredRef.current = icon)}
                      onMouseLeave={() => { if (hoveredRef.current && uid(hoveredRef.current) === uid(icon)) hoveredRef.current = null; }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setActiveId(uid(icon))}
                      title={`${icon.name} — click for detail, ⌘/Ctrl-click to select, C to copy SVG`}
                    >
                      <button
                        className="select-box"
                        onClick={(e) => { e.stopPropagation(); toggleSelect(uid(icon)); }}
                        aria-label={`Select ${icon.name}`}
                      >
                        {selected.has(uid(icon)) && (
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4"><path d="m4.5 12.5 5 5 10-11" /></svg>
                        )}
                      </button>
                      {isNew(icon) && <span className="new-badge">new</span>}
                      <Glyph icon={icon} size={previewSize} gradient={gradient} direction={direction} />
                      <span className="label">{icon.name}</span>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </main>

        {active && (
          <aside className="detail" aria-label={`${active.name} detail`}>
            <button className="close" onClick={() => setActiveId(null)} aria-label="Close panel">✕</button>
            <button
              className="icon-btn link-btn"
              title="Copy a shareable link to this icon"
              aria-label="Copy link to this icon"
              onClick={async () => {
                const url = new URL(window.location.href);
                url.searchParams.set('style', active.style);
                url.searchParams.set('icon', active.id);
                await navigator.clipboard.writeText(url.toString());
                flash('Link copied to clipboard');
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.5 1.5" /><path d="M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1.5-1.5" /></svg>
            </button>
            <h2>{active.name}</h2>
            <div className="meta">{active.style} · {active.category} · {active.id}.svg · Added {new Date(active.added).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</div>

            <div className="preview-pair">
              <div className="preview-cell" data-mode="light">
                <ThemedGlyph icon={active} tokens={tokens} mode="light" size={56} gradient={gradient} direction={direction} />
                <span className="tag">light</span>
              </div>
              <div className="preview-cell" data-mode="dark">
                <ThemedGlyph icon={active} tokens={tokens} mode="dark" size={56} gradient={gradient} direction={direction} />
                <span className="tag">dark</span>
              </div>
            </div>

            <div className="section-label">At size</div>
            <div className="preview-cell" data-checker="true" style={{ height: 'auto', padding: '12px 0 8px' }}>
              <div className="size-row">
                {SIZES.map((s) => (
                  <div className="size-cell" key={s}>
                    <Glyph icon={active} size={s} gradient={gradient} direction={direction} />
                    <span className="px">{s}</span>
                  </div>
                ))}
              </div>
            </div>

            {active.style === 'product' && gradient && (
              <p className="note">
                Gradient: <b>{gradient.name}</b> ({DIRECTIONS[direction]?.label.toLowerCase()}).{' '}
                <button className="changelog-link" onClick={() => setShowLab(true)}>Compare in Gradient lab</button>
              </p>
            )}
            {active.note && <p className="note">{active.note}</p>}
            {(active.tags.length > 0 || active.synonyms.length > 0) && (
              <>
                <div className="section-label">Tags</div>
                <div className="tags">
                  {[...active.tags, ...active.synonyms].map((t) => <span key={t}>{t}</span>)}
                </div>
              </>
            )}

            <div className="section-label">Export · {theme} theme</div>
            <div className="btn-row">
              <button className="btn primary" onClick={() => runExport([active], { formats: ['svg'], sizes: [], themes: [theme], tokens, scale: 1 })}>SVG</button>
              {[12, 16, 20, 32].map((s) => (
                <button key={`svg-${s}`} className="btn" onClick={() => runExport([active], { formats: ['svg'], sizes: [s], themes: [theme], tokens, scale: 1 })}>SVG {s}px</button>
              ))}
              <button className="btn" onClick={() => runExport([active], { formats: ['svg'], sizes: [12, 16, 20, 32], themes: [theme], tokens, scale: 1 })}>SVG all sizes</button>
              {active.style === 'product' && gradient && ['draw', 'flow'].map((anim) => (
                <button key={anim} className="btn" title="Animated along the stroke (SMIL)" onClick={() => downloadAnimatedSvg(active, { animation: anim, gradient, direction, theme, tokens, duration })}>Animated SVG · {anim} ({duration}s)</button>
              ))}
              {[12, 16, 20, 32].map((s) => (
                <button key={s} className="btn" onClick={() => runExport([active], { formats: ['png'], sizes: [s], themes: [theme], tokens, scale: 1 })}>PNG {s}px</button>
              ))}
              <button className="btn" onClick={() => runExport([active], { formats: ['png'], sizes: [12, 16, 20, 32], themes: [theme], tokens, scale: 2 })}>PNG all @2x</button>
              <button
                className="btn"
                onClick={async () => {
                  await copySvg(active, { theme, tokens, gradient, direction });
                  flash('SVG copied to clipboard');
                }}
              >
                Copy SVG
              </button>
              <button
                className="btn"
                onClick={async () => {
                  await navigator.clipboard.writeText(svgToJsx(resolveSvg(active, { theme, tokens, gradient, direction })));
                  flash('JSX copied to clipboard');
                }}
              >
                Copy JSX
              </button>
              <button
                className="btn"
                onClick={async () => {
                  await navigator.clipboard.writeText(svgToComponent(active.style === 'product' && gradient ? { ...active, svg: resolveSvg(active, { theme, tokens, gradient, direction }) } : active));
                  flash('React component copied');
                }}
              >
                Copy component
              </button>
            </div>
          </aside>
        )}
      </div>

      {selectedIcons.length > 0 && (
        <div className="export-bar" role="region" aria-label="Export selection">
          <span className="count-label"><b>{selectedIcons.length}</b> selected</span>
          <div className="opt-group">
            <label><input type="checkbox" checked={exportOpts.svg} onChange={(e) => setExportOpts((o) => ({ ...o, svg: e.target.checked }))} />SVG</label>
            <label><input type="checkbox" checked={exportOpts.png} onChange={(e) => setExportOpts((o) => ({ ...o, png: e.target.checked }))} />PNG</label>
          </div>
          {(exportOpts.svg || exportOpts.png) && (
            <>
              <div className="opt-group">
                {[12, 16, 20, 32].map((s) => (
                  <label key={s}>
                    <input type="checkbox" checked={exportOpts.sizes[s]} onChange={(e) => setExportOpts((o) => ({ ...o, sizes: { ...o.sizes, [s]: e.target.checked } }))} />
                    {s}px
                  </label>
                ))}
              </div>
              {exportOpts.png && <div className="opt-group">
                <label>
                  <input type="checkbox" checked={exportOpts.scale === 2} onChange={(e) => setExportOpts((o) => ({ ...o, scale: e.target.checked ? 2 : 1 }))} />
                  @2x
                </label>
              </div>}
            </>
          )}
          <div className="opt-group">
            {['light', 'dark'].map((t) => (
              <label key={t}>
                <input type="checkbox" checked={exportOpts.themes[t]} onChange={(e) => setExportOpts((o) => ({ ...o, themes: { ...o.themes, [t]: e.target.checked } }))} />
                {t}
              </label>
            ))}
          </div>
          <button className="btn primary" disabled={busy} onClick={() => runExport(selectedIcons, buildOpts())}>
            {busy ? 'Exporting…' : 'Export zip'}
          </button>
          <button className="clear" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {showLab && gradientData && (
        <GradientLab
          icons={productIcons}
          gradients={gradientData.gradients}
          activeGradientId={gradientId}
          onPick={(id) => { setGradientId(id); flash('Gradient applied to product icons'); }}
          direction={direction}
          onDirection={setDirection}
          duration={duration}
          onDuration={setDuration}
          onClose={() => setShowLab(false)}
        />
      )}

      {showChangelog && (
        <div className="modal-overlay" onClick={() => setShowChangelog(false)}>
          <div className="modal changelog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Icon changelog">
            <button className="close" onClick={() => setShowChangelog(false)} aria-label="Close changelog">✕</button>
            <h2>Changelog</h2>
            <div className="meta">Auto-generated from git history — every commit that added, updated or removed an icon.</div>
            {!changelog ? (
              <div className="empty">Loading…</div>
            ) : changelog.entries.length === 0 ? (
              <div className="empty">No icon changes recorded yet.</div>
            ) : (
              <div className="changelog-list">
                {changelog.entries.map((entry) => (
                  <div className="changelog-entry" key={entry.commit}>
                    <div className="changelog-head">
                      <span className="changelog-date">
                        {new Date(entry.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                      <span className="changelog-msg">{entry.message}</span>
                    </div>
                    <ul className="changelog-changes">
                      {entry.changes.map((c, i) => (
                        <li key={i} data-type={c.type}>
                          <span className={`badge badge-${c.type}`}>{c.type}</span>
                          {c.type !== 'removed' ? (
                            <button
                              className="changelog-link"
                              title={`Open ${c.name} in the icon grid`}
                              onClick={() => {
                                const icon = icons.find((i) => i.style === c.style && i.id === c.id);
                                if (icon) setActiveId(uid(icon));
                                setShowChangelog(false);
                              }}
                            >
                              {c.name}
                            </button>
                          ) : (
                            <>{c.name}</>
                          )}
                          <span className="changelog-style">· {c.style}{c.category ? ` · ${c.category}` : ''}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
