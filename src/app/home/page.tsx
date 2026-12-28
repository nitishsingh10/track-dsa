"use client";

import {
  ArrowRight,
  CalendarDays,
  Github,
  Layers3,
  LogIn,
  Mountain,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Aurora from "@/components/react-bits/Aurora";
import BlurText from "@/components/react-bits/BlurText";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import SignInModal from "@/components/ui/SignInModal";
import { HomeSkeleton } from "@/components/ui/SkeletonScreens";
import ThemeControl from "@/components/ui/ThemeControl";
import {
  DEFAULT_THEME_ID,
  getThemePreset,
  isThemeId,
  THEME_STORAGE_KEY,
  type ThemeId,
} from "@/lib/themes";

const FEATURES = [
  {
    icon: RefreshCw,
    title: "Direct solve sync",
    copy: "Matches accepted submissions directly from your linked LeetCode and GeeksforGeeks handles.",
    tone: "green",
  },
  {
    icon: Trophy,
    title: "Weekly accountability",
    copy: "Lock daily point targets and track Monday–Sunday IST consistency with your cohort.",
    tone: "orange",
  },
  {
    icon: Layers3,
    title: "Curated sheet & topics",
    copy: "Browse shared DSA sheet problems filtered by topic, difficulty, and platform.",
    tone: "blue",
  },
  {
    icon: Github,
    title: "Unified activity heatmaps",
    copy: "View your daily problem-solving streaks alongside year-by-year GitHub contributions.",
    tone: "purple",
  },
] as const;

export default function HomePage() {
  const router = useRouter();
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [checkingSession, setCheckingSession] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  const activeTheme = useMemo(() => getThemePreset(themeId), [themeId]);

  const handleThemeChange = useCallback((nextId: ThemeId) => {
    setThemeId(nextId);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextId);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (isThemeId(savedTheme)) setThemeId(savedTheme);
    } catch {
      /* ignore storage errors */
    }

    let active = true;
    void fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => {
        if (!active) return;
        if (response.ok) {
          setRedirecting(true);
          router.replace("/");
          return;
        }
        setCheckingSession(false);
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div
      className="app-viewport"
      data-theme={themeId}
      style={
        {
          "--sky-zenith": activeTheme.zenithColor,
          "--sky-mid": activeTheme.midSkyColor,
          "--sky-horizon": activeTheme.horizonColor,
        } as CSSProperties
      }
    >
      <div className="realworld-backdrop" aria-hidden="true">
        <Aurora theme={activeTheme} />
      </div>

      <main className="spatial-stage home-layout">
        {checkingSession || redirecting ? (
          <HomeSkeleton />
        ) : (
          <div className="home-frame">
            <header className="admin-topbar">
              <div className="brand">
                <span className="brand-mark">
                  <Mountain size={17} strokeWidth={2.4} />
                </span>
                <span>
                  track<span className="brand-accent">dsa</span>
                </span>
              </div>

              <div className="top-actions">
                <ThemeControl themeId={themeId} onThemeChange={handleThemeChange} />
                <button type="button" className="signin-pill" onClick={() => setSignInOpen(true)}>
                  <LogIn size={13} />
                  <span>Sign In</span>
                </button>
              </div>
            </header>

            <section className="home-hero-panel panel">
              <div className="home-hero-grid">
                <div className="home-hero-copy">
                  <div className="eyebrow">
                    <span className="live-dot" />
                    INVITE-ONLY DSA WORKSPACE
                  </div>
                  <h1>
                    <BlurText text="Build your daily solving streak, together." animateBy="words" />
                  </h1>
                  <p className="home-subtitle">
                    Sign in to sync your LeetCode and GeeksforGeeks solves, track shared sheet topics, and compete on live weekly consistency leaderboards.
                  </p>

                  <div className="home-cta-row">
                    <button
                      type="button"
                      className="button button-primary home-cta-primary"
                      onClick={() => setSignInOpen(true)}
                    >
                      <LogIn size={15} />
                      <span>Sign in to workspace</span>
                      <ArrowRight size={15} />
                    </button>
                    <span className="home-invite-pill">
                      <ShieldCheck size={14} />
                      <span>Accounts are provisioned by your admin</span>
                    </span>
                  </div>
                </div>

                <div className="home-hero-card" style={{ background: activeTheme.heroGradient }}>
                  <span className="bento-focus-kicker">
                    <Sparkles size={12} /> DAILY DISCIPLINE
                  </span>
                  <h2>No mock boards. Real cohort progress.</h2>
                  <p>
                    Connect your handles once to inspect live problem history, daily targets, and member leaderboards.
                  </p>
                  <div className="home-card-pills">
                    <span>
                      <CalendarDays size={13} /> Mon–Sun IST Weeks
                    </span>
                    <span>
                      <Trophy size={13} /> Live Rankings
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="home-feature-grid" aria-label="Workspace highlights">
              {FEATURES.map(({ icon: Icon, title, copy, tone }) => (
                <SpotlightCard
                  key={title}
                  className="stat-card home-feature-card"
                  theme={activeTheme.spotlightSurface}
                  spotlightColor={activeTheme.accentColor}
                  intensity={0.18}
                  spotlightSize={220}
                  borderGlow={0.2}
                >
                  <div className="stat-card-top">
                    <span className={`stat-icon ${tone}`}>
                      <Icon size={18} />
                    </span>
                  </div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </SpotlightCard>
              ))}
            </section>
          </div>
        )}

        {signInOpen && (
          <SignInModal
            close={() => setSignInOpen(false)}
            onSignedIn={() => {
              setSignInOpen(false);
              setRedirecting(true);
              router.replace("/");
            }}
          />
        )}
      </main>
    </div>
  );
}
