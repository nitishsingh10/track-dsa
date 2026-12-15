"use client";

import { ChevronDown, Palette, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CONTRAST_THEMES, SPECIAL_THEMES, type ThemeId, type ThemePreset } from "@/lib/themes";

interface ThemeControlProps {
  themeId: ThemeId;
  onThemeChange: (id: ThemeId) => void;
}

export default function ThemeControl({ themeId, onThemeChange }: ThemeControlProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectTheme = (preset: ThemePreset) => {
    onThemeChange(preset.id);
  };

  return (
    <div className="atmo-dropdown-wrap" ref={wrapRef}>
      <button
        type="button"
        className="theme-single-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Select theme"
      >
        <Palette size={14} />
        <span>Theme</span>
        <ChevronDown size={12} className={`atmo-chevron ${open ? "open" : ""}`} />
      </button>

      {open && (
        <div className="atmo-popover theme-popover" role="menu" aria-label="Theme selection">
          <div className="theme-popover-head">
            <span>Contrast Systems</span>
            <small>{`${CONTRAST_THEMES.length} presets + ${SPECIAL_THEMES.length} Special`}</small>
          </div>

          <div className="theme-preset-grid">
            {CONTRAST_THEMES.map((item) => {
              const active = themeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className={`theme-preset-card ${active ? "active" : ""}`}
                  onClick={() => selectTheme(item)}
                >
                  <span className="theme-swatches" aria-hidden="true">
                    {item.swatches.map((hex, i) => (
                      <i key={`${item.id}-${i}`} style={{ backgroundColor: hex }} />
                    ))}
                  </span>
                  <strong>{item.name}</strong>
                  <small>{item.contrastLabel}</small>
                </button>
              );
            })}
          </div>

          <div className="theme-special-divider" />

          <div className="theme-special-list">
            {SPECIAL_THEMES.map((item) => {
              const active = themeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  data-special-theme={item.id}
                  className={`theme-gta-card theme-special-card ${active ? "active" : ""}`}
                  onClick={() => selectTheme(item)}
                >
                  <span className="theme-gta-badge">
                    <Sparkles size={11} />
                    SPECIAL
                  </span>
                  <span className="theme-gta-copy">
                    <strong>{item.name}</strong>
                    <small>{item.description}</small>
                  </span>
                  <span className="theme-swatches" aria-hidden="true">
                    {item.swatches.map((hex, i) => (
                      <i key={`${item.id}-${i}`} style={{ backgroundColor: hex }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
