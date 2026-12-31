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
import { useState, type CSSProperties } from "react";
import Aurora from "@/components/react-bits/Aurora";
import BlurText from "@/components/react-bits/BlurText";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import SignInModal from "@/components/ui/SignInModal";
import ThemeControl from "@/components/ui/ThemeControl";
import { useThemePreference } from "@/lib/use-theme";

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
  const { themeId, themeHydrated, activeTheme, handleThemeChange } = useThemePreference();
  const [signInOpen, setSignInOpen] = useState(false);

  return (
    <div
      className="app-viewport"
      data-theme={themeHydrated ? themeId : undefined}
      style={
        themeHydrated
          ? ({
              "--sky-zenith": activeTheme.zenithColor,
              "--sky-mid": activeTheme.midSkyColor,
              "--sky-horizon": activeTheme.horizonColor,
            } as CSSProperties)
          : undefined
      }
    >
      <div className="realworld-backdrop" aria-hidden="true">
        {themeHydrated && <Aurora theme={activeTheme} />}
      </div>

      <main className="spatial-stage home-layout">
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

                <div
                  className="home-hero-card"
                  style={themeHydrated ? { background: activeTheme.heroGradient } : undefined}
                >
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

        {signInOpen && (
          <SignInModal
            close={() => setSignInOpen(false)}
            onSignedIn={() => {
              setSignInOpen(false);
              router.replace("/");
            }}
          />
        )}
      </main>
    </div>
  );
}
