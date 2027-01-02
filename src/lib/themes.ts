export type ThemeId =
  | "arctic"
  | "ember"
  | "obsidian"
  | "noir"
  | "gta6"
  | "demon-slayer"
  | "your-name"
  | "winter";

export interface ThemePreset {
  id: ThemeId;
  name: string;
  contrastLabel: string;
  description: string;
  isSpecial?: boolean;
  spotlightSurface: "light" | "dark";
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  auroraStops: [string, string, string];
  auroraIntensity: number;
  starMix: number;
  emberMix: number;
  gtaMix: number;
  snowMix?: number;
  accentColor: string;
  accentStrong: string;
  accentSoft: string;
  heroGradient: string;
  swatches: [string, string, string];
}

export const THEME_STORAGE_KEY = "track-dsa:theme";
export const DEFAULT_THEME_ID: ThemeId = "ember";

export const CONTRAST_THEMES: ThemePreset[] = [
  {
    id: "arctic",
    name: "Arctic",
    contrastLabel: "Light Contrast",
    description: "Crisp daylight white & cobalt",
    spotlightSurface: "light",
    zenithColor: "#d9eafd",
    midSkyColor: "#eaf3fe",
    horizonColor: "#f8fbff",
    auroraStops: ["#3b82f6", "#38bdf8", "#818cf8"],
    auroraIntensity: 0.48,
    starMix: 0,
    emberMix: 0,
    gtaMix: 0,
    accentColor: "#2563eb",
    accentStrong: "#1d4ed8",
    accentSoft: "rgba(37, 99, 235, 0.11)",
    heroGradient: "linear-gradient(135deg, #16254c 0%, #2563eb 62%, #0284c7 100%)",
    swatches: ["#f4f8ff", "#ffffff", "#2563eb"],
  },
  {
    id: "ember",
    name: "Ember",
    contrastLabel: "Warm Charcoal",
    description: "Matte charcoal & vermilion glow",
    spotlightSurface: "dark",
    zenithColor: "#0a090b",
    midSkyColor: "#19100c",
    horizonColor: "#36180d",
    auroraStops: ["#f04d1d", "#b54217", "#5e210e"],
    auroraIntensity: 0.54,
    starMix: 0.48,
    emberMix: 1.0,
    gtaMix: 0,
    accentColor: "#f04d1d",
    accentStrong: "#d4380d",
    accentSoft: "rgba(240, 77, 29, 0.14)",
    heroGradient: "linear-gradient(135deg, #171211 0%, #8f2d11 58%, #f04d1d 100%)",
    swatches: ["#0b0a0c", "#161414", "#f04d1d"],
  },
  {
    id: "obsidian",
    name: "Obsidian",
    contrastLabel: "Soft Dark",
    description: "Low-glare matte slate & sapphire",
    spotlightSurface: "dark",
    zenithColor: "#060913",
    midSkyColor: "#0c1528",
    horizonColor: "#13203b",
    auroraStops: ["#2563eb", "#1d9aa8", "#5c49b8"],
    auroraIntensity: 0.58,
    starMix: 0.85,
    emberMix: 0,
    gtaMix: 0,
    accentColor: "#60a5fa",
    accentStrong: "#2563eb",
    accentSoft: "rgba(96, 165, 250, 0.15)",
    heroGradient: "linear-gradient(135deg, #0d162c 0%, #2563eb 58%, #5c49b8 100%)",
    swatches: ["#0b1120", "#172036", "#60a5fa"],
  },
  {
    id: "noir",
    name: "Noir",
    contrastLabel: "High Contrast",
    description: "Pure OLED black & emerald razor edge",
    spotlightSurface: "dark",
    zenithColor: "#000000",
    midSkyColor: "#03070b",
    horizonColor: "#061015",
    auroraStops: ["#10b981", "#06b6d4", "#22c55e"],
    auroraIntensity: 0.44,
    starMix: 0.95,
    emberMix: 0,
    gtaMix: 0,
    accentColor: "#34d399",
    accentStrong: "#059669",
    accentSoft: "rgba(52, 211, 153, 0.16)",
    heroGradient: "linear-gradient(135deg, #020504 0%, #065f46 58%, #047857 100%)",
    swatches: ["#000000", "#111418", "#34d399"],
  },
];

export const GTA6_THEME: ThemePreset = {
  id: "gta6",
  name: "GTA VI · Vice",
  contrastLabel: "Vice Sunset",
  description: "Leonida neon magenta, amber & cyan",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#05020d",
  midSkyColor: "#140624",
  horizonColor: "#2d0d33",
  auroraStops: ["#db2777", "#c2410c", "#0891b2"],
  auroraIntensity: 0.44,
  starMix: 0.80,
  emberMix: 0,
  gtaMix: 1.0,
  accentColor: "#ff2e93",
  accentStrong: "#be185d",
  accentSoft: "rgba(255, 46, 147, 0.18)",
  heroGradient: "linear-gradient(135deg, #160526 0%, #9d174d 50%, #db2777 82%, #ea580c 100%)",
  swatches: ["#0a0316", "#ff2e93", "#22d3ee"],
};

export const DEMON_SLAYER_THEME: ThemePreset = {
  id: "demon-slayer",
  name: "Demon Slayer",
  contrastLabel: "Water & Hinokami",
  description: "Deep ocean water-blue with Hinokami crimson-orange",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#030914",
  midSkyColor: "#071c33",
  horizonColor: "#0c2b42",
  auroraStops: ["#0ea5e9", "#14b8a6", "#f97316"],
  auroraIntensity: 0.58,
  starMix: 0.42,
  emberMix: 0,
  gtaMix: 0,
  accentColor: "#38bdf8",
  accentStrong: "#0284c7",
  accentSoft: "rgba(56, 189, 248, 0.15)",
  heroGradient: "linear-gradient(135deg, #061529 0%, #0284c7 48%, #0d9488 74%, #dc2626 100%)",
  swatches: ["#07162b", "#38bdf8", "#f97316"],
};

export const YOUR_NAME_THEME: ThemePreset = {
  id: "your-name",
  name: "Your Name",
  contrastLabel: "Celestial Twilight",
  description: "Midnight sky blue, comet starlight & soft dusk rose",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#040817",
  midSkyColor: "#0d1c3d",
  horizonColor: "#362040",
  auroraStops: ["#60a5fa", "#a5b4fc", "#f0abcb"],
  auroraIntensity: 0.44,
  starMix: 1.0,
  emberMix: 0,
  gtaMix: 0,
  accentColor: "#93c5fd",
  accentStrong: "#4f46e5",
  accentSoft: "rgba(147, 197, 253, 0.15)",
  heroGradient: "linear-gradient(135deg, #08122b 0%, #2b3f7d 54%, #8b5a8e 84%, #d97757 100%)",
  swatches: ["#08122b", "#93c5fd", "#f4a6c8"],
};

export const WINTER_THEME: ThemePreset = {
  id: "winter",
  name: "Winter",
  contrastLabel: "Frost & Aurora",
  description: "Crisp glacial sky, icy cyan glow & drifting snowfall",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#020612",
  midSkyColor: "#061124",
  horizonColor: "#0d203f",
  auroraStops: ["#0284c7", "#2563eb", "#38bdf8"],
  auroraIntensity: 0.36,
  starMix: 0.82,
  emberMix: 0,
  gtaMix: 0,
  snowMix: 1.0,
  accentColor: "#38bdf8",
  accentStrong: "#0369a1",
  accentSoft: "rgba(56, 189, 248, 0.16)",
  heroGradient: "linear-gradient(135deg, #040d1d 0%, #06325b 48%, #0284c7 84%, #38bdf8 100%)",
  swatches: ["#040d1d", "#0284c7", "#38bdf8"],
};

export const SPECIAL_THEMES: ThemePreset[] = [
  GTA6_THEME,
  DEMON_SLAYER_THEME,
  YOUR_NAME_THEME,
  WINTER_THEME,
];

export const ALL_THEMES: ThemePreset[] = [...CONTRAST_THEMES, ...SPECIAL_THEMES];

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return ALL_THEMES.some((item) => item.id === value);
}

export function getThemePreset(id: ThemeId): ThemePreset {
  return ALL_THEMES.find((item) => item.id === id) ?? CONTRAST_THEMES[1];
}

export function applyThemeToDocument(id: ThemeId): void {
  if (typeof document === "undefined") return;
  const preset = getThemePreset(id);
  const root = document.documentElement;
  root.dataset.theme = preset.id;
  root.style.setProperty("--sky-zenith", preset.zenithColor);
  root.style.setProperty("--sky-mid", preset.midSkyColor);
  root.style.setProperty("--sky-horizon", preset.horizonColor);
  root.style.backgroundColor = preset.zenithColor;
}

const THEME_SKY_MAP = Object.fromEntries(
  ALL_THEMES.map((t) => [t.id, [t.zenithColor, t.midSkyColor, t.horizonColor]]),
);

/**
 * Synchronous inline <head> bootstrap script that applies the user's saved theme
 * before the first browser paint, preventing any flash of the default Ember theme.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var d=${JSON.stringify(DEFAULT_THEME_ID)};var m=${JSON.stringify(THEME_SKY_MAP)};var s=localStorage.getItem(k);var id=(s&&Object.prototype.hasOwnProperty.call(m,s))?s:d;var c=m[id];var r=document.documentElement;r.dataset.theme=id;if(c){r.style.setProperty("--sky-zenith",c[0]);r.style.setProperty("--sky-mid",c[1]);r.style.setProperty("--sky-horizon",c[2]);r.style.backgroundColor=c[0];}}catch(e){}})();`;
