export type ThemeId =
  | "arctic"
  | "ember"
  | "obsidian"
  | "noir"
  | "gta6"
  | "demon-slayer"
  | "your-name";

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
  zenithColor: "#0c051d",
  midSkyColor: "#260d3d",
  horizonColor: "#53194f",
  auroraStops: ["#ff2e93", "#ff8a3d", "#22d3ee"],
  auroraIntensity: 0.72,
  starMix: 0.72,
  emberMix: 0,
  gtaMix: 1.0,
  accentColor: "#ff479b",
  accentStrong: "#db2777",
  accentSoft: "rgba(255, 71, 155, 0.18)",
  heroGradient: "linear-gradient(135deg, #2b0b42 0%, #db2777 54%, #f97316 100%)",
  swatches: ["#140826", "#ff3b9a", "#22d3ee"],
};

export const DEMON_SLAYER_THEME: ThemePreset = {
  id: "demon-slayer",
  name: "Demon Slayer",
  contrastLabel: "Water & Crimson",
  description: "Charcoal slate, water-breathing teal & vermilion",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#06090b",
  midSkyColor: "#0b171b",
  horizonColor: "#1b1014",
  auroraStops: ["#14b8a6", "#0284c7", "#dc2626"],
  auroraIntensity: 0.52,
  starMix: 0.55,
  emberMix: 0,
  gtaMix: 0,
  accentColor: "#2dd4bf",
  accentStrong: "#0d9488",
  accentSoft: "rgba(45, 212, 191, 0.14)",
  heroGradient: "linear-gradient(135deg, #0b1316 0%, #0f5257 54%, #9f1239 100%)",
  swatches: ["#0c1012", "#2dd4bf", "#dc2626"],
};

export const YOUR_NAME_THEME: ThemePreset = {
  id: "your-name",
  name: "Your Name",
  contrastLabel: "Katawaredoki",
  description: "Midnight indigo, twilight violet & sunset rose",
  isSpecial: true,
  spotlightSurface: "dark",
  zenithColor: "#060919",
  midSkyColor: "#12173d",
  horizonColor: "#2c173d",
  auroraStops: ["#7c3aed", "#ec4899", "#fb923c"],
  auroraIntensity: 0.54,
  starMix: 0.92,
  emberMix: 0,
  gtaMix: 0,
  accentColor: "#c084fc",
  accentStrong: "#9333ea",
  accentSoft: "rgba(192, 132, 252, 0.16)",
  heroGradient: "linear-gradient(135deg, #0b102b 0%, #4c1d95 52%, #be185d 84%, #ea580c 100%)",
  swatches: ["#0b1029", "#a78bfa", "#f472b6"],
};

export const SPECIAL_THEMES: ThemePreset[] = [
  GTA6_THEME,
  DEMON_SLAYER_THEME,
  YOUR_NAME_THEME,
];

export const ALL_THEMES: ThemePreset[] = [...CONTRAST_THEMES, ...SPECIAL_THEMES];

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return ALL_THEMES.some((item) => item.id === value);
}

export function getThemePreset(id: ThemeId): ThemePreset {
  return ALL_THEMES.find((item) => item.id === id) ?? CONTRAST_THEMES[1];
}
