"use client";

import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarDays,
  Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Code2,
  Flame, Github, Grid2X2, Layers3, LayoutDashboard, ListFilter, LoaderCircle, LogIn, LogOut, Menu,
  MoreHorizontal, Mountain, PieChart, Play, Plus, Search, Settings2, ShieldCheck, Sparkles, Target,
  Trophy, UserRound, Users, X, Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { demoLeaderboard, demoProfile, demoQuestions, todayKey, type Difficulty, type Platform, type Question, type UserProfile } from "@/lib/data";
import {
  DEFAULT_THEME_ID,
  getThemePreset,
  isThemeId,
  THEME_STORAGE_KEY,
  type ThemeId,
} from "@/lib/themes";
import Aurora from "@/components/react-bits/Aurora";
import ThemeControl from "@/components/ui/ThemeControl";
import AnimatedMetric from "@/components/ui/AnimatedMetric";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import TiltedCard from "@/components/react-bits/TiltedCard";
import BlurText from "@/components/react-bits/BlurText";
import MovableLeaderboard from "@/components/react-bits/MovableLeaderboard";
import { computeAllTimeScore, computeWeeklyScore } from "@/lib/scoring";

type View = "overview" | "questions" | "topics" | "leaderboard" | "profile";
type ProfileScrollTarget = "solving-history" | "github";
type TopicGroup = { topic: string; questions: Question[]; solved: number; easy: number; medium: number; hard: number };
type Leader = {
  id?: string;
  display_name: string;
  leetcode_username?: string;
  solved_count: number;
  solved_this_week?: number;
  easy_count?: number;
  medium_count?: number;
  hard_count?: number;
  weekly_easy?: number;
  weekly_medium?: number;
  weekly_hard?: number;
  streak?: number;
  score?: number;
  weekly_score?: number;
  initials?: string;
  accent?: string;
};
type AppSession = { id: string; email: string; profile_complete: boolean };
type Modal = "signin" | "profile" | null;

const questionKey = "track-dsa:questions";
const profileKey = "track-dsa:profile";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "DS";
}

function formatShortDate(date?: string | null) {
  if (!date) return "—";
  const value = new Date(date);
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(value);
}

function friendlyDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" }).format(date);
}

function dateKey(value: string | Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(value));
}

function activityStreak(activity: Record<string, number>) {
  const cursor = new Date(`${todayKey()}T12:00:00Z`);
  let key = cursor.toISOString().slice(0, 10);
  if (!activity[key]) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    key = cursor.toISOString().slice(0, 10);
    if (!activity[key]) return 0;
  }
  let count = 0;
  while (activity[key]) {
    count += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    key = cursor.toISOString().slice(0, 10);
  }
  return count;
}

function getDemoActivity() {
  const map: Record<string, number> = {};
  const today = new Date(`${todayKey()}T12:00:00Z`);
  for (let i = 0; i < 140; i += 1) {
    const day = new Date(today);
    day.setUTCDate(today.getUTCDate() - i);
    const seed = (i * 17 + 13) % 19;
    if (seed > 8 || (i < 14 && seed > 3)) map[day.toISOString().slice(0, 10)] = seed > 15 ? 4 : seed > 12 ? 3 : seed > 9 ? 2 : 1;
  }
  return map;
}

type ActivityGridVariant = "theme" | "github";

function ActivityGrid({
  activity,
  days = 140,
  unit = "solved",
  variant = "theme",
}: {
  activity: Record<string, number>;
  days?: number;
  unit?: string;
  variant?: ActivityGridVariant;
}) {
  const cells = useMemo(() => {
    const result: { date: string; count: number }[] = [];
    const today = new Date(`${todayKey()}T12:00:00Z`);
    for (let i = days - 1; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setUTCDate(today.getUTCDate() - i);
      result.push({ date: date.toISOString().slice(0, 10), count: activity[date.toISOString().slice(0, 10)] ?? 0 });
    }
    return result;
  }, [activity, days]);
  const pad = new Date(`${cells[0]?.date}T12:00:00`).getDay();
  const all = [...Array.from({ length: pad }, () => null), ...cells];
  const columns = Math.ceil(all.length / 7);
  const months: { label: string; column: number }[] = [];
  let lastMonth = "";
  for (let i = 0; i < cells.length; i += 1) {
    const month = new Date(`${cells[i].date}T12:00:00`).toLocaleString("en-US", { month: "short" });
    const column = Math.floor((i + pad) / 7);
    if (month !== lastMonth) { months.push({ label: month, column }); lastMonth = month; }
  }
  return (
    <div className={`heatmap-scroll heatmap-scroll-${variant}`}>
      <div className={`heatmap-wrap heatmap-${variant}`} data-variant={variant}>
        <div
          className="heatmap-months"
          style={{ gridTemplateColumns: `repeat(${columns}, var(--heatmap-cell-size))` }}
        >
          {months.map((item, i) => <span key={`${item.label}-${i}`} style={{ gridColumn: item.column + 1 }}>{item.label}</span>)}
        </div>
        <div
          className="heatmap-grid"
          style={{ gridTemplateColumns: `repeat(${columns}, var(--heatmap-cell-size))` }}
        >
          {all.map((cell, i) => (
            <span
              key={cell?.date ?? `pad-${i}`}
              className={`heatmap-cell level-${cell ? Math.min(cell.count, 4) : 0}`}
              style={cell ? ({ "--cell-index": i } as CSSProperties) : undefined}
              title={cell ? `${cell.count} ${unit} · ${cell.date}` : undefined}
            />
          ))}
        </div>
        <div className="heatmap-footer">
          <span>Less</span>
          <i className="level-0" />
          <i className="level-1" />
          <i className="level-2" />
          <i className="level-3" />
          <i className="level-4" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
}

function DifficultyPie({ questions }: { questions: Question[] }) {
  const solved = questions.filter((q) => q.solved);
  const counts = { Easy: 0, Medium: 0, Hard: 0 };
  solved.forEach((q) => { counts[q.difficulty] += 1; });
  const total = solved.length || 1;
  const easy = (counts.Easy / total) * 100;
  const medium = easy + (counts.Medium / total) * 100;
  const breakdown: { key: Difficulty; color: string; value: number }[] = [
    { key: "Easy", color: "#10a36f", value: counts.Easy },
    { key: "Medium", color: "#368ce3", value: counts.Medium },
    { key: "Hard", color: "#e25563", value: counts.Hard },
  ];
  const chartBackground = solved.length
    ? `conic-gradient(${breakdown[0].color} 0% ${easy}%, ${breakdown[1].color} ${easy}% ${medium}%, ${breakdown[2].color} ${medium}% 100%)`
    : "conic-gradient(var(--surface-muted) 0% 100%)";

  return (
    <div className="difficulty-content">
      <div className="donut-chart" style={{ background: chartBackground }}>
        <div className="donut-hole">
          <strong>{solved.length}</strong>
          <span>solved</span>
        </div>
      </div>
      <div className="difficulty-legend">
        {breakdown.map((item) => (
          <div className="legend-row" key={item.key}>
            <span className="legend-label">
              <i style={{ background: item.color }} />
              {item.key}
            </span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlatformBadge({ platform }: { platform: Platform }) {
  return (
    <span className={`platform-badge ${platform === "LeetCode" ? "leetcode" : "gfg"}`}>
      <i>{platform === "LeetCode" ? "L" : "G"}</i>
      {platform === "LeetCode" ? "LeetCode" : "GFG"}
    </span>
  );
}

function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return <span className={`difficulty-badge ${difficulty.toLowerCase()}`}><i />{difficulty}</span>;
}

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [modal, setModal] = useState<Modal>(null);
  const [questions, setQuestions] = useState<Question[]>(demoQuestions);
  const [profile, setProfile] = useState<UserProfile>(demoProfile);
  const [session, setSession] = useState<AppSession | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [topicSearch, setTopicSearch] = useState("");
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [questionFilter, setQuestionFilter] = useState("All");
  const [platformFilter, setPlatformFilter] = useState("All platforms");
  const [syncing, setSyncing] = useState(false);
  const [githubActivity, setGithubActivity] = useState<Record<string, number>>({});
  const [githubMessage, setGithubMessage] = useState("");
  const [publicProfile, setPublicProfile] = useState<UserProfile | null>(null);
  const [publicSolvedKeys, setPublicSolvedKeys] = useState<string[]>([]);
  const [publicSolvedDates, setPublicSolvedDates] = useState<Record<string, string | null>>({});
  const [publicActivity, setPublicActivity] = useState<Record<string, number>>({});
  const [publicSolvedCount, setPublicSolvedCount] = useState<number | null>(null);
  const autoSyncKey = useRef("");
  const syncProfileRef = useRef<(platform: Platform) => Promise<void>>(async () => undefined);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const solvingHistoryRef = useRef<HTMLElement>(null);
  const githubActivityRef = useRef<HTMLElement>(null);
  const scrollNonceRef = useRef(0);
  const highlightTimerRef = useRef<number | null>(null);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<{
    target: ProfileScrollTarget;
    nonce: number;
  } | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<ProfileScrollTarget | null>(null);
  const [leaderboard, setLeaderboard] = useState<Leader[]>(
    demoLeaderboard.map((entry) => {
      const base: Leader = {
        display_name: entry.name,
        leetcode_username: entry.handle,
        solved_count: entry.solved,
        solved_this_week: entry.weekly,
        easy_count: entry.easy,
        medium_count: entry.medium,
        hard_count: entry.hard,
        weekly_easy: entry.weeklyEasy,
        weekly_medium: entry.weeklyMedium,
        weekly_hard: entry.weeklyHard,
        streak: entry.streak,
        initials: entry.initials,
        accent: entry.accent,
      };
      return {
        ...base,
        score: computeAllTimeScore(base),
        weekly_score: computeWeeklyScore(base),
      };
    }),
  );
  const [today, setToday] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  // Theme State (4 Contrast Systems + Special GTA VI)
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const activeTheme = useMemo(() => getThemePreset(themeId), [themeId]);
  const surfaceTheme = activeTheme.spotlightSurface;

  const handleThemeChange = useCallback((nextId: ThemeId) => {
    setThemeId(nextId);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextId);
    } catch { /* ignore storage errors */ }
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  }, []);

  const refreshDashboard = useCallback(async (): Promise<UserProfile | null> => {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    if (response.status === 401) { setSession(null); return null; }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load your dashboard.");
    const nextProfile = data.profile as UserProfile;
    setSession({ id: nextProfile.id!, email: nextProfile.email ?? "", profile_complete: Boolean(nextProfile.profile_complete) });
    setProfile({ ...demoProfile, ...nextProfile });
    setQuestions((data.questions ?? []).map((item: Question) => ({ ...item, platform: item.platform as Platform, difficulty: item.difficulty as Difficulty })));
    setLeaderboard((data.leaderboard ?? []).map((person: Leader) => ({ ...person, initials: initials(person.display_name), accent: "mint" })));
    return nextProfile;
  }, []);

  useEffect(() => {
    setToday(friendlyDate(new Date(`${todayKey()}T12:00:00Z`)));
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (isThemeId(savedTheme)) setThemeId(savedTheme);
      const savedQuestions = localStorage.getItem(questionKey);
      const savedProfile = localStorage.getItem(profileKey);
      if (savedQuestions) setQuestions(JSON.parse(savedQuestions) as Question[]);
      if (savedProfile) setProfile({ ...demoProfile, ...JSON.parse(savedProfile) as UserProfile });
    } catch { /* ignore a stale local cache */ }
    void refreshDashboard().then((activeProfile) => {
      if (activeProfile && !activeProfile.profile_complete) { setView("profile"); setModal("profile"); }
    }).catch((error: Error) => notify(error.message));
  }, [refreshDashboard, notify]);

  // Wire Cmd+K / Ctrl+K shortcut to focus quick search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    try {
      if (!session) localStorage.setItem(questionKey, JSON.stringify(questions));
      if (!session) localStorage.setItem(profileKey, JSON.stringify(profile));
    } catch { /* local storage may be unavailable */ }
  }, [questions, profile, session]);

  useEffect(() => {
    const target = publicProfile ?? profile;
    if (view !== "profile" || !target.github_username) return;
    let alive = true;
    setGithubActivity({});
    setGithubMessage("Loading GitHub contribution history…");
    void fetch(`/api/github?username=${encodeURIComponent(target.github_username)}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "GitHub history is unavailable.");
        if (alive) {
          setGithubActivity(payload.activity ?? {});
          setGithubMessage(payload.source === "contribution-calendar"
            ? `${Number(payload.totalContributions ?? 0).toLocaleString()} contributions · past year`
            : "Recent public events · past 30 days");
        }
      })
      .catch((error: Error) => { if (alive) { setGithubActivity({}); setGithubMessage(error.message); } });
    return () => { alive = false; };
  }, [view, profile, publicProfile]);

  const solved = questions.filter((q) => q.solved);
  const displayedProfile = publicProfile ?? profile;
  const displayedQuestions = publicProfile
    ? questions.map((question) => ({
        ...question,
        solved: publicSolvedKeys.includes(question.problem_key),
        solved_at: publicSolvedDates[question.problem_key] ?? null,
      }))
    : questions;
  const displayedSolved = publicSolvedCount ?? displayedQuestions.filter((question) => question.solved).length;
  const displayedActiveDays = new Set(
    displayedQuestions.filter((question) => question.solved && question.solved_at).map((question) => dateKey(question.solved_at!)),
  ).size;
  const solvedToday = solved.filter((q) => q.solved_at && dateKey(q.solved_at) === todayKey()).length;
  const progress = Math.min(100, Math.round((solvedToday / Math.max(1, profile.daily_goal)) * 100));
  const activity = useMemo(() => {
    const map: Record<string, number> = {};
    if (!session) Object.assign(map, getDemoActivity());
    for (const q of solved) {
      if (q.solved_at) {
        const key = dateKey(q.solved_at);
        map[key] = (map[key] ?? 0) + 1;
      }
    }
    return map;
  }, [solved, session]);
  const displayedActivity = useMemo(() => {
    if (!publicProfile) return activity;
    return publicActivity;
  }, [publicProfile, publicActivity, activity]);
  const streak = activityStreak(activity);
  const displayedStreak = activityStreak(displayedActivity);
  const recent = [...solved].sort((a, b) => (b.solved_at ?? "").localeCompare(a.solved_at ?? "")).slice(0, 5);
  const filteredQuestions = questions.filter((q) => {
    const matchesSearch = `${q.title} ${q.topic} ${q.platform}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = questionFilter === "All" || (questionFilter === "Solved" ? q.solved : !q.solved);
    const matchesPlatform = platformFilter === "All platforms" || q.platform === platformFilter;
    return matchesSearch && matchesStatus && matchesPlatform;
  });
  const topicGroups = useMemo<TopicGroup[]>(() => {
    const groups = new Map<string, Question[]>();
    for (const question of questions) {
      const topic = question.topic?.trim() || "Uncategorized";
      const items = groups.get(topic);
      if (items) items.push(question);
      else groups.set(topic, [question]);
    }
    return [...groups.entries()]
      .map(([topic, items]) => ({
        topic,
        questions: items,
        solved: items.filter((question) => question.solved).length,
        easy: items.filter((question) => question.difficulty === "Easy").length,
        medium: items.filter((question) => question.difficulty === "Medium").length,
        hard: items.filter((question) => question.difficulty === "Hard").length,
      }))
      .sort((a, b) => b.questions.length - a.questions.length || a.topic.localeCompare(b.topic));
  }, [questions]);
  const visibleTopicGroups = topicGroups.filter((group) => group.topic.toLowerCase().includes(topicSearch.trim().toLowerCase()));
  const activeTopic = selectedTopic ? topicGroups.find((group) => group.topic === selectedTopic) ?? null : null;
  const topicQuestionList = (activeTopic?.questions ?? []).filter((question) =>
    `${question.title} ${question.platform} ${question.difficulty}`.toLowerCase().includes(topicSearch.trim().toLowerCase()),
  );

  const openLeaderboardProfile = async (person: Leader) => {
    setGithubActivity({});
    setPublicProfile({
      display_name: person.display_name,
      leetcode_username: person.leetcode_username ?? "",
      gfg_username: "",
      github_username: "",
      daily_goal: 5,
      bio: "Showing up every day, one problem at a time.",
    });
    setPublicSolvedCount(person.solved_count);
    setPublicSolvedKeys([]);
    setPublicSolvedDates({});
    setPublicActivity({});
    if (person.id && session) {
      const response = await fetch(`/api/profiles/${encodeURIComponent(person.id)}`);
      const result = await response.json();
      if (response.ok) {
        setPublicProfile(result.profile as UserProfile);
        const statuses = result.solved as { problem_key: string; solved_at: string | null }[];
        setPublicSolvedKeys(statuses.map((row) => row.problem_key));
        setPublicSolvedCount(statuses.length);
        setPublicSolvedDates(Object.fromEntries(statuses.map((row) => [row.problem_key, row.solved_at])));
        const daily: Record<string, number> = {};
        for (const row of statuses) {
          if (row.solved_at) {
            const day = dateKey(row.solved_at);
            daily[day] = (daily[day] ?? 0) + 1;
          }
        }
        setPublicActivity(daily);
      } else {
        notify(result.error ?? "Could not load this profile.");
      }
    } else {
      setPublicActivity(getDemoActivity());
    }
    setView("profile");
  };

  const saveProfile = async (next: UserProfile) => {
    if (session) {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
      });
      const result = await response.json();
      if (!response.ok) { notify(result.error ?? "Could not save your profile."); return; }
      setProfile({ ...demoProfile, ...result.profile });
      setSession((current) => current ? { ...current, profile_complete: true } : current);
      setModal(null);
      notify("Profile updated");
      void refreshDashboard();
    } else {
      setProfile(next);
      setModal(null);
      notify("Profile updated on this device");
    }
  };

  const syncProfile = useCallback(async (platform: Platform) => {
    const username = platform === "LeetCode" ? profile.leetcode_username : profile.gfg_username;
    if (!username) { setModal("profile"); notify(`Add your ${platform} username first.`); return; }
    if (!questions.length) { notify("Sync the question sheet before syncing a profile."); return; }
    setSyncing(true);
    try {
      const response = await fetch("/api/profile-sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ platform }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? `${platform} sync failed.`);
      await refreshDashboard();
      if (platform === "GeeksforGeeks") {
        const untracked = Number(result.untracked ?? 0);
        notify(`${result.matched} tracked questions matched from ${result.scanned} GFG solves${untracked ? ` · ${untracked} aren’t in your sheet` : ""}`);
      } else {
        const suffix = result.coverage === "recent-20" ? " (LeetCode exposes up to the 20 most recent accepted solves)" : "";
        notify(`${result.matched} tracked ${platform} questions matched${suffix}`);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : `${platform} sync failed.`);
    } finally {
      setSyncing(false);
    }
  }, [profile.leetcode_username, profile.gfg_username, questions.length, notify, refreshDashboard]);

  useEffect(() => { syncProfileRef.current = syncProfile; }, [syncProfile]);

  useEffect(() => {
    if (!session || !questions.length || (!profile.leetcode_username && !profile.gfg_username)) return;
    const key = `${session.id}:${profile.leetcode_username}:${profile.gfg_username}:${questions.length}`;
    if (autoSyncKey.current === key) return;
    autoSyncKey.current = key;
    const timer = window.setTimeout(() => {
      if (profile.leetcode_username) void syncProfileRef.current("LeetCode");
      if (profile.gfg_username) void syncProfileRef.current("GeeksforGeeks");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [session, profile.leetcode_username, profile.gfg_username, questions.length]);

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    setProfile(demoProfile);
    setQuestions(demoQuestions);
    setView("overview");
    notify("Signed out");
  };

  const navigateTo = (id: View) => {
    setPendingScrollTarget(null);
    if (id === "profile") {
      setPublicProfile(null);
      setPublicSolvedCount(null);
      setPublicSolvedKeys([]);
      setPublicSolvedDates({});
      setPublicActivity({});
    }
    if (id === "topics") {
      setSelectedTopic(null);
      setTopicSearch("");
    }
    setView(id);
    setMobileNav(false);
  };

  const navigateToProfileSection = (target: ProfileScrollTarget) => {
    navigateTo("profile");
    scrollNonceRef.current += 1;
    setPendingScrollTarget({ target, nonce: scrollNonceRef.current });
  };

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (view !== "profile" || !pendingScrollTarget) return;

    let raf1 = 0;
    let raf2 = 0;
    let cancelled = false;
    const target = pendingScrollTarget.target;

    const attemptScroll = (retriesLeft: number) => {
      if (cancelled) return;
      const element =
        target === "solving-history" ? solvingHistoryRef.current : githubActivityRef.current;

      if (!element) {
        if (retriesLeft > 0) {
          raf1 = window.requestAnimationFrame(() => attemptScroll(retriesLeft - 1));
        }
        return;
      }

      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const topbarHeight = topbarRef.current?.getBoundingClientRect().height ?? 68;
        const targetTop = element.getBoundingClientRect().top + window.scrollY - topbarHeight - 16;

        window.scrollTo({
          top: Math.max(0, targetTop),
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });

        setHighlightedSection(target);
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightedSection((current) => (current === target ? null : current));
          highlightTimerRef.current = null;
        }, 1800);

        setPendingScrollTarget(null);
      });
    };

    raf1 = window.requestAnimationFrame(() => attemptScroll(6));

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [view, pendingScrollTarget]);

  const nav = [
    { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
    { id: "questions" as const, label: "Questions", icon: BookOpen, count: questions.length },
    { id: "topics" as const, label: "Topics", icon: Grid2X2, count: topicGroups.length },
    { id: "leaderboard" as const, label: "Leaderboard", icon: Trophy },
    { id: "profile" as const, label: "My profile", icon: UserRound },
  ];

  const weeklyLeaderboard = useMemo(
    () =>
      [...leaderboard]
        .sort(
          (a, b) =>
            (b.weekly_score ?? computeWeeklyScore(b)) - (a.weekly_score ?? computeWeeklyScore(a)) ||
            (b.solved_this_week ?? 0) - (a.solved_this_week ?? 0),
        )
        .slice(0, 5),
    [leaderboard],
  );

  const remainingToday = Math.max(0, profile.daily_goal - solvedToday);
  const firstName = profile.display_name.split(" ")[0] || "Coder";
  const heroGradient = activeTheme.heroGradient;
  const spotlightTone = activeTheme.accentColor;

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
      {/* Full-Screen Animated Backdrop */}
      <div className="realworld-backdrop" aria-hidden="true">
        <Aurora theme={activeTheme} />
      </div>

      <main className="spatial-stage">
        <div className="template-frame">
          {/* Left Navigation Sidebar */}
          <aside className={`left-sidebar ${mobileNav ? "mobile-open" : ""}`} aria-label="Workspace navigation">
            <div className="sidebar-head">
              <button type="button" className="brand" onClick={() => navigateTo("overview")}>
                <span className="brand-mark">
                  <Mountain size={17} strokeWidth={2.4} />
                </span>
                <span>
                  track<span className="brand-accent">dsa</span>
                </span>
              </button>
              <button
                type="button"
                className="icon-button sidebar-close"
                aria-label="Close navigation"
                onClick={() => setMobileNav(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="sidebar-label">WORKSPACE</div>
            <nav className="sidebar-nav">
              {nav.map(({ id, label, icon: Icon, count }) => (
                <button
                  key={id}
                  type="button"
                  className={`sidebar-nav-item ${view === id ? "active" : ""}`}
                  onClick={() => navigateTo(id)}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                  {typeof count === "number" && <span className="nav-count">{count}</span>}
                </button>
              ))}
            </nav>

            <div className="sidebar-divider" />
            <div className="sidebar-label">YOUR PLATFORMS</div>
            <button type="button" className="platform-nav" onClick={() => navigateToProfileSection("solving-history")}>
              <span className="platform-logo lc-logo">L</span>
              <span>LeetCode</span>
              <span className={`connection-dot ${profile.leetcode_username ? "connected" : ""}`} />
            </button>
            <button type="button" className="platform-nav" onClick={() => navigateToProfileSection("solving-history")}>
              <span className="platform-logo gfg-logo">G</span>
              <span>GeeksforGeeks</span>
              <span className={`connection-dot ${profile.gfg_username ? "connected" : ""}`} />
            </button>
            <button type="button" className="platform-nav" onClick={() => navigateToProfileSection("github")}>
              <span className="platform-logo gh-logo"><Github size={14} /></span>
              <span>GitHub</span>
              <span className={`connection-dot ${profile.github_username ? "connected" : ""}`} />
            </button>

            <div className="sidebar-spacer" />

            <div className="sidebar-tip">
              <div className="sidebar-tip-head">
                <Sparkles size={14} />
                <span>Daily goal</span>
              </div>
              <p>Five focused problems a day builds lasting instincts.</p>
              <div className="tip-progress"><span style={{ width: `${progress}%` }} /></div>
              <small>{`${solvedToday} of ${profile.daily_goal} solved today`}</small>
            </div>

            <button
              type="button"
              className="sidebar-user-btn"
              onClick={() => (session ? navigateTo("profile") : setModal("signin"))}
            >
              <span className="avatar avatar-mint">{initials(profile.display_name)}</span>
              <span className="user-text">
                <strong>{profile.display_name}</strong>
                <small>{session ? session.email : "Demo workspace · Sign in"}</small>
              </span>
              <MoreHorizontal size={16} style={{ color: "var(--ink-muted)" }} />
            </button>
          </aside>

          {/* Right Main Workspace Column */}
          <div className="template-main">
            <header ref={topbarRef} className="template-topbar">
              <div className="topbar-left">
                <button
                  type="button"
                  className="mobile-menu icon-button"
                  aria-label="Open navigation"
                  onClick={() => setMobileNav(true)}
                >
                  <Menu size={17} />
                </button>
                <div className="breadcrumb">
                  <span>Workspace</span>
                  <ChevronRight size={13} />
                  <strong>{nav.find((item) => item.id === view)?.label}</strong>
                </div>
              </div>

              <div className="top-actions">
                <label className="search-box top-search">
                  <Search size={14} />
                  <input
                    ref={searchInputRef}
                    aria-label="Search questions"
                    placeholder="Search problems..."
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      if (event.target.value) setView("questions");
                    }}
                  />
                  <kbd>⌘K</kbd>
                </label>

                <ThemeControl themeId={themeId} onThemeChange={handleThemeChange} />

                {session ? (
                  <button
                    type="button"
                    className="profile-pill"
                    onClick={() => navigateTo("profile")}
                    aria-label="Open profile"
                  >
                    <span className="avatar avatar-mint">{initials(profile.display_name)}</span>
                    <span>{firstName}</span>
                  </button>
                ) : (
                  <button type="button" className="signin-pill" onClick={() => setModal("signin")}>
                    <LogIn size={13} />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            </header>

            {/* HERO BENTO STAGE (Overview) — Full-Screen Weekly Leaderboard & Quick Filter Dock */}
            {view === "overview" && (
              <section className="hero-bento-shell">
                <div className="hero-bento-grid">
                  <div className="hero-portal-col">
                    <div className="weekly-hero-board">
                      <div className="weekly-board-head">
                        <div>
                          <div className="weekly-board-kicker">
                            <Trophy size={12} />
                            <span>WEEKLY LEADERBOARD · THIS WEEK</span>
                          </div>
                          <h2>This Week&apos;s Top Solvers</h2>
                        </div>
                        <button
                          type="button"
                          className="select-button"
                          onClick={() => navigateTo("leaderboard")}
                        >
                          <span>Full leaderboard</span>
                          <ArrowRight size={12} />
                        </button>
                      </div>

                        <div className="weekly-board-list">
                          {weeklyLeaderboard.map((person, index) => {
                            const isYou =
                              Boolean(profile.leetcode_username) &&
                              person.leetcode_username === profile.leetcode_username;
                            return (
                              <button
                                key={person.id ?? person.display_name}
                                type="button"
                                className={`weekly-board-row ${isYou ? "is-you" : ""}`}
                                onClick={() => void openLeaderboardProfile(person)}
                              >
                                <span className={`weekly-rank-pill ${index < 3 ? `rank-${index + 1}` : ""}`}>
                                  {String(index + 1).padStart(2, "0")}
                                </span>
                                <span className="weekly-user">
                                  <span className={`avatar avatar-${person.accent ?? "mint"}`}>
                                    {person.initials ?? initials(person.display_name)}
                                  </span>
                                  <span>
                                    <strong>
                                      {person.display_name}
                                      {isYou && <i className="you-tag">YOU</i>}
                                    </strong>
                                    <small>@{person.leetcode_username || "member"}</small>
                                  </span>
                                </span>
                                <span className="weekly-solve-pill">
                                  <ArrowUpRight size={12} />
                                  {`${person.solved_this_week ?? 0} this week`}
                                </span>
                                <span className="weekly-total">{`${person.solved_count} total`}</span>
                              </button>
                            );
                          })}
                        </div>

                      <div className="weekly-board-foot">
                        <span>{today || "Today"} · Click any member to inspect solving activity</span>
                        <span>{`${leaderboard.length} active members`}</span>
                      </div>
                    </div>

                    {/* Quick Action Dock */}
                    <div className="hero-floating-dock">
                      <div className="dock-field">
                        <label htmlFor="dock-platform">Platform</label>
                        <select
                          id="dock-platform"
                          value={platformFilter}
                          onChange={(e) => setPlatformFilter(e.target.value)}
                        >
                          <option>All platforms</option>
                          <option>LeetCode</option>
                          <option>GeeksforGeeks</option>
                        </select>
                      </div>
                      <span className="dock-divider" />
                      <div className="dock-field">
                        <label htmlFor="dock-status">Status</label>
                        <select
                          id="dock-status"
                          value={questionFilter}
                          onChange={(e) => setQuestionFilter(e.target.value)}
                        >
                          <option>All</option>
                          <option>To do</option>
                          <option>Solved</option>
                        </select>
                      </div>
                      <span className="dock-divider" />
                      <div className="dock-field">
                        <label htmlFor="dock-search">Quick find</label>
                        <input
                          id="dock-search"
                          placeholder="Arrays, DP, Two Sum..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                      <div className="dock-actions">
                        <button type="button" className="button button-secondary" onClick={() => setView("questions")}>
                          <span>Explore</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Stacked Bento Column */}
                  <div className="hero-right-col">
                    <div className="bento-focus-card" style={{ background: heroGradient }}>
                      <div className="bento-focus-copy">
                        <span className="bento-focus-kicker">TODAY&apos;S FOCUS</span>
                        <h3>{solvedToday >= profile.daily_goal ? "Goal Complete" : `${remainingToday} To Go`}</h3>
                        <p>{`${solvedToday} of ${profile.daily_goal} solved today`}</p>
                      </div>
                      <div className="bento-focus-right">
                        <div className="progress-ring" style={{ "--progress": `${progress}%` } as CSSProperties}>
                          <div>
                            <strong>
                              <AnimatedMetric value={solvedToday} />
                              <span className="ring-denom">/{profile.daily_goal}</span>
                            </strong>
                            <small>done</small>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bento-play-btn"
                          aria-label="Start practicing questions"
                          onClick={() => setView("questions")}
                        >
                          <Play size={14} fill="currentColor" />
                        </button>
                      </div>
                    </div>

                    <div className="bento-obsidian-card">
                      <div className="bento-obsidian-top">
                        <span className="bento-obsidian-icon">
                          <Flame size={16} />
                        </span>
                        <span className="bento-streak-chip">{streak} day streak</span>
                      </div>
                      <p>
                        Good to see you, {firstName}. Consistent daily sessions keep you climbing the weekly rankings one pattern at a time.
                      </p>
                      <div className="bento-obsidian-foot">
                        <span>{solved.length} solved total</span>
                        <button type="button" className="link-button" style={{ color: "var(--obsidian-link)" }} onClick={() => setView("topics")}>
                          Explore topics <ArrowRight size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="bento-horizon-strip">
                      <div className="horizon-strip-info">
                        <strong>{activeTheme.name}</strong>
                        <span>{`${activeTheme.contrastLabel} · ${activeTheme.description}`}</span>
                      </div>
                      <button
                        type="button"
                        className="bento-play-btn"
                        style={{ width: "auto", padding: "0 12px", borderRadius: "999px", fontSize: "10px", fontWeight: 700, gap: "4px", display: "inline-flex" }}
                        onClick={() => navigateTo("leaderboard")}
                      >
                        <span>Rankings</span>
                        <ArrowUpRight size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

        <div key={view} className={`template-body view-frame ${view !== "overview" ? "is-subview" : ""}`}>
          {view === "overview" && (
            <>
              <div className="stats-grid">
                <SpotlightCard className="stat-card" theme={surfaceTheme} spotlightColor={spotlightTone} intensity={0.18} spotlightSize={220} borderGlow={0.2}>
                  <div className="stat-card-top">
                    <span className="stat-icon green"><CheckCircle2 size={18} /></span>
                    <span className="stat-chip">Tracked list</span>
                  </div>
                  <div className="stat-value">
                    <AnimatedMetric value={solved.length} />
                    <span className="stat-unit"> / <AnimatedMetric value={questions.length} /></span>
                  </div>
                  <div className="stat-label">Questions solved</div>
                  <div className="stat-foot">Across both platforms</div>
                </SpotlightCard>

                <SpotlightCard className="stat-card" theme={surfaceTheme} spotlightColor={spotlightTone} intensity={0.18} spotlightSize={220} borderGlow={0.2}>
                  <div className="stat-card-top">
                    <span className="stat-icon orange"><Flame size={18} /></span>
                    <span className="stat-chip">Current</span>
                  </div>
                  <div className="stat-value">
                    <AnimatedMetric value={streak} />
                    <span className="stat-unit"> days</span>
                  </div>
                  <div className="stat-label">Current streak</div>
                  <div className="stat-foot">You’re building a habit</div>
                </SpotlightCard>

                <SpotlightCard className="stat-card" theme={surfaceTheme} spotlightColor={spotlightTone} intensity={0.18} spotlightSize={220} borderGlow={0.2}>
                  <div className="stat-card-top">
                    <span className="stat-icon purple"><CalendarDays size={18} /></span>
                    <span className="stat-trend positive">This month</span>
                  </div>
                  <div className="stat-value">
                    <AnimatedMetric value={solved.filter((q) => q.solved_at?.slice(0, 7) === todayKey().slice(0, 7)).length} />
                  </div>
                  <div className="stat-label">Solved this month</div>
                  <div className="stat-foot">Keep up the great pace</div>
                </SpotlightCard>

                <SpotlightCard className="stat-card" theme={surfaceTheme} spotlightColor={spotlightTone} intensity={0.18} spotlightSize={220} borderGlow={0.2}>
                  <div className="stat-card-top">
                    <span className="stat-icon blue"><Zap size={18} /></span>
                    <span className="stat-chip">Daily goal</span>
                  </div>
                  <div className="stat-value">
                    <AnimatedMetric value={profile.daily_goal} />
                    <span className="stat-unit"> / day</span>
                  </div>
                  <div className="stat-label">Your target</div>
                  <div className="stat-foot">
                    <button type="button" className="text-action" onClick={() => setModal("profile")}>
                      Adjust goal <ArrowRight size={12} />
                    </button>
                  </div>
                </SpotlightCard>
              </div>

              <div className="dashboard-grid main-grid">
                <section className="panel activity-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Your solving activity</h3>
                      <p>Keep showing up. It’s working.</p>
                    </div>
                    <button type="button" className="select-button" onClick={() => notify("Showing activity from the last 20 weeks")}>
                      Last 20 weeks <ChevronDown size={13} />
                    </button>
                  </div>
                  <ActivityGrid activity={activity} variant="theme" />
                </section>

                <section className="panel difficulty-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Solved by difficulty</h3>
                      <p>A balanced practice mix</p>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Difficulty chart information"
                      onClick={() => notify("Difficulty is based on questions in your tracker.")}
                    >
                      ?
                    </button>
                  </div>
                  <DifficultyPie questions={questions} />
                  <div className="chart-caption">
                    <span className="caption-dot" />
                    Based on your tracked questions
                  </div>
                </section>
              </div>

              <div className="dashboard-grid secondary-grid">
                <section className="panel recent-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Recently solved</h3>
                      <p>Your latest wins, all in one place.</p>
                    </div>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => { setView("questions"); setQuestionFilter("Solved"); }}
                    >
                      View all <ArrowRight size={13} />
                    </button>
                  </div>
                  <div className="recent-list">
                    {recent.length ? (
                      recent.map((q) => (
                        <div className="recent-row" key={q.problem_key}>
                          <span className={`recent-check ${q.difficulty.toLowerCase()}`}>
                            <Check size={14} />
                          </span>
                          <div className="recent-question">
                            <strong>{q.title}</strong>
                            <span>{q.topic} <i /> {q.platform}</span>
                          </div>
                          <DifficultyBadge difficulty={q.difficulty} />
                          <time>{formatShortDate(q.solved_at)}</time>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state">Solve a tracked question on LeetCode or GeeksforGeeks, then sync your profile to see it here.</div>
                    )}
                  </div>
                </section>

                <section className="panel platform-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Your platforms</h3>
                      <p>Profiles connected to your tracker</p>
                    </div>
                    <button type="button" className="icon-button" onClick={() => setModal("profile")} aria-label="Edit linked platforms">
                      <Settings2 size={15} />
                    </button>
                  </div>
                  <div className="connected-list">
                    <div className="connected-row">
                      <span className="platform-logo lc-logo">L</span>
                      <div className="connected-copy">
                        <strong>LeetCode</strong>
                        <small>{profile.leetcode_username ? `@${profile.leetcode_username}` : "Add your username"}</small>
                      </div>
                      {profile.leetcode_username ? (
                        <button type="button" className="sync-mini" onClick={() => syncProfile("LeetCode")} disabled={syncing}>
                          Sync <ArrowUpRight size={12} />
                        </button>
                      ) : (
                        <button type="button" className="connect-button" onClick={() => setModal("profile")}>Connect</button>
                      )}
                    </div>
                    <div className="connected-row">
                      <span className="platform-logo gfg-logo">G</span>
                      <div className="connected-copy">
                        <strong>GeeksforGeeks</strong>
                        <small>{profile.gfg_username ? `@${profile.gfg_username}` : "Add your username"}</small>
                      </div>
                      {profile.gfg_username ? (
                        <button type="button" className="sync-mini" onClick={() => syncProfile("GeeksforGeeks")} disabled={syncing}>
                          Sync <ArrowUpRight size={12} />
                        </button>
                      ) : (
                        <button type="button" className="connect-button" onClick={() => setModal("profile")}>Connect</button>
                      )}
                    </div>
                    <div className="connected-row">
                      <span className="platform-logo gh-logo"><Github size={15} /></span>
                      <div className="connected-copy">
                        <strong>GitHub</strong>
                        <small>{profile.github_username ? `@${profile.github_username}` : "Add your username"}</small>
                      </div>
                      {profile.github_username ? (
                        <button type="button" className="sync-mini" onClick={() => navigateToProfileSection("github")}>
                          History <ArrowUpRight size={12} />
                        </button>
                      ) : (
                        <button type="button" className="connect-button" onClick={() => setModal("profile")}>Connect</button>
                      )}
                    </div>
                  </div>
                  <button type="button" className="platform-add" onClick={() => setModal("profile")}>
                    <Plus size={14} /> Manage profiles
                  </button>
                </section>
              </div>

              <div className="dashboard-bottom">
                <span><ShieldCheck size={14} />Your profile is visible to signed-in members</span>
                <button
                  type="button"
                  onClick={() => notify("We match the public GFG solved-problem list and LeetCode’s latest 20 accepted submissions against questions in your shared sheet.")}
                >
                  How does solve syncing work?
                </button>
              </div>
            </>
          )}

          {view === "questions" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow"><span className="live-dot" />YOUR QUESTION BANK</div>
                  <h1>
                    <BlurText text="Questions" animateBy="words" />
                    <span className="count-chip">{questions.length}</span>
                  </h1>
                  <p className="heading-subtitle">Solve status is synced from your linked LeetCode and GeeksforGeeks profiles.</p>
                </div>
              </div>

              <section className="panel questions-panel">
                <div className="question-toolbar">
                  <div className="question-tabs">
                    {["All", "To do", "Solved"].map((filter) => (
                      <button
                        type="button"
                        key={filter}
                        onClick={() => setQuestionFilter(filter)}
                        className={questionFilter === filter ? "selected" : ""}
                      >
                        {filter}
                        {filter === "All" ? (
                          <span>{questions.length}</span>
                        ) : filter === "Solved" ? (
                          <span>{solved.length}</span>
                        ) : (
                          <span>{questions.length - solved.length}</span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="question-tools">
                    <label className="search-box question-search">
                      <Search size={14} />
                      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a question..." />
                    </label>
                    <label className="filter-select">
                      <ListFilter size={14} />
                      <select aria-label="Filter by platform" value={platformFilter} onChange={(event) => setPlatformFilter(event.target.value)}>
                        <option>All platforms</option>
                        <option>LeetCode</option>
                        <option>GeeksforGeeks</option>
                      </select>
                      <ChevronDown size={13} />
                    </label>
                  </div>
                </div>

                <div className="table-scroll">
                  <table className="questions-table">
                    <thead>
                      <tr>
                        <th>QUESTION</th>
                        <th>PLATFORM</th>
                        <th>DIFFICULTY</th>
                        <th>TOPIC</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredQuestions.map((q) => (
                        <tr key={q.problem_key}>
                          <td>
                            <a className="question-title" href={q.url} target="_blank" rel="noreferrer">
                              {q.title}
                              <ArrowUpRight size={13} />
                            </a>
                          </td>
                          <td><PlatformBadge platform={q.platform} /></td>
                          <td><DifficultyBadge difficulty={q.difficulty} /></td>
                          <td><span className="topic-tag">{q.topic}</span></td>
                          <td>
                            {q.solved ? (
                              <span className="status-solved"><CheckCircle2 size={14} />Solved</span>
                            ) : (
                              <span className="status-todo"><span />To do</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!filteredQuestions.length && <div className="empty-state">No questions match those filters.</div>}
                </div>

                <div className="table-footer">
                  <span>Showing <strong>{filteredQuestions.length}</strong> of {questions.length} questions</span>
                </div>
              </section>

              <div className="inline-note">
                <Sparkles size={15} />
                <span><strong>New questions appear here automatically.</strong> The shared sheet refreshes each morning and evening.</span>
                <button type="button" onClick={() => notify("The sheet importer supports question/title, platform/site, difficulty, topic/tag and url/link columns.")}>
                  Sheet format <ArrowRight size={13} />
                </button>
              </div>
            </>
          )}

          {view === "topics" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow"><span className="live-dot" />PRACTICE WITH A PLAN</div>
                  <h1>
                    <BlurText text={activeTopic ? activeTopic.topic : "Explore Topics"} animateBy="words" />
                    {activeTopic && <span className="count-chip">{activeTopic.questions.length}</span>}
                  </h1>
                  <p className="heading-subtitle">
                    {activeTopic ? "Build confidence one pattern at a time." : "Choose a topic to find the right problem for your next session."}
                  </p>
                </div>
                {activeTopic && <div className="heading-actions">
                    <button type="button" className="button button-secondary" onClick={() => { setSelectedTopic(null); setTopicSearch(""); }}>
                      <ChevronLeft size={15} />All topics
                    </button>
                </div>}
              </div>

              {!activeTopic ? (
                <>
                  <section className="topics-overview-banner" style={{ background: heroGradient }}>
                    <div className="topics-banner-icon"><Layers3 size={22} /></div>
                    <div className="topics-banner-copy">
                      <span>YOUR PRACTICE MAP</span>
                      <h2><AnimatedMetric value={topicGroups.length} /> topics, one clear next step.</h2>
                      <p>Find a pattern, work through its questions, and watch your progress grow.</p>
                    </div>
                    <div className="topics-banner-stats">
                      <div><strong><AnimatedMetric value={questions.length} /></strong><span>questions</span></div>
                      <div><strong><AnimatedMetric value={solved.length} /></strong><span>solved</span></div>
                      <div><strong><AnimatedMetric value={Math.max(0, questions.length - solved.length)} /></strong><span>to explore</span></div>
                    </div>
                  </section>

                  <div className="topics-toolbar">
                    <div>
                      <h2>All topics <span>{visibleTopicGroups.length}</span></h2>
                      <p>Sorted by number of questions</p>
                    </div>
                    <label className="search-box topic-search">
                      <Search size={14} />
                      <input
                        value={topicSearch}
                        onChange={(event) => setTopicSearch(event.target.value)}
                        placeholder="Find a topic..."
                        aria-label="Find a topic"
                      />
                    </label>
                  </div>

                  {visibleTopicGroups.length ? (
                    <div className="topics-grid">
                      {visibleTopicGroups.map((group, index) => {
                        const ratio = Math.round((group.solved / Math.max(1, group.questions.length)) * 100);
                        return (
                          <TiltedCard
                            key={group.topic}
                            className="topic-tilted-card"
                            containerWidth="100%"
                            containerHeight={208}
                            imageWidth="100%"
                            imageHeight="100%"
                            radius={20}
                            perspective={900}
                            rotateAmplitude={7}
                            scaleOnHover={1.025}
                            smoothness={0.72}
                            glare={0.35}
                            glareColor={activeTheme.accentColor}
                            shadow={0.28}
                            parallax={0.35}
                            gyroscope={false}
                            showTooltip={false}
                            intro
                            introDelay={Math.min(index * 0.045, 0.28)}
                            captionText={`${group.topic}: ${group.solved} of ${group.questions.length} solved`}
                            onClick={() => { setSelectedTopic(group.topic); setTopicSearch(""); }}
                          >
                            <SpotlightCard
                              className="topic-card"
                              theme={surfaceTheme}
                              spotlightColor={spotlightTone}
                              intensity={0.22}
                              spotlightSize={215}
                              softness={0.9}
                              borderGlow={0.22}
                              proximity={105}
                              flare={false}
                            >
                              <div className="topic-card-top">
                                <span className="topic-card-icon"><Layers3 size={17} /></span>
                                <span className="topic-card-arrow"><ArrowUpRight size={15} /></span>
                              </div>
                              <h3>{group.topic}</h3>
                              <p className="topic-card-count">
                                {group.questions.length} {group.questions.length === 1 ? "question" : "questions"} in your bank
                              </p>
                              <div className="topic-difficulty-counts">
                                <span className="easy-text">{group.easy} easy</span>
                                <span className="medium-text">{group.medium} medium</span>
                                <span className="hard-text">{group.hard} hard</span>
                              </div>
                              <div className="topic-progress-track">
                                <span style={{ width: `${ratio}%` }} />
                              </div>
                              <div className="topic-card-footer">
                                <span><CheckCircle2 size={14} />{group.solved} solved</span>
                                <strong>View questions <ArrowRight size={13} /></strong>
                              </div>
                            </SpotlightCard>
                          </TiltedCard>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="panel empty-state">
                      <strong>{topicGroups.length ? "No topics match that search" : "Your topic map is ready to fill"}</strong>
                      <p>{topicGroups.length ? "Try another topic name." : "Sync the shared question sheet to organize questions by topic."}</p>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="topic-detail-summary">
                    <div className="topic-detail-intro">
                      <span className="topic-card-icon"><Layers3 size={18} /></span>
                      <div>
                        <strong>{activeTopic.solved} of {activeTopic.questions.length} solved</strong>
                        <span>Make steady progress through {activeTopic.topic}.</span>
                      </div>
                      <div className="topic-detail-progress">
                        <i style={{ width: `${Math.round((activeTopic.solved / Math.max(1, activeTopic.questions.length)) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="topic-detail-difficulty">
                      <span><i className="easy-dot" />{activeTopic.easy} Easy</span>
                      <span><i className="medium-dot" />{activeTopic.medium} Medium</span>
                      <span><i className="hard-dot" />{activeTopic.hard} Hard</span>
                    </div>
                  </div>

                  <section className="panel questions-panel">
                    <div className="question-toolbar">
                      <div className="question-tabs">
                        <button type="button" className="selected">
                          <BookOpen size={14} />All questions<span>{activeTopic.questions.length}</span>
                        </button>
                      </div>
                      <div className="question-tools">
                        <label className="search-box question-search">
                          <Search size={14} />
                          <input value={topicSearch} onChange={(event) => setTopicSearch(event.target.value)} placeholder="Find in this topic..." />
                        </label>
                      </div>
                    </div>
                    <div className="table-scroll">
                      <table className="questions-table">
                        <thead>
                          <tr>
                            <th>QUESTION</th>
                            <th>PLATFORM</th>
                            <th>DIFFICULTY</th>
                            <th>STATUS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topicQuestionList.map((question) => (
                            <tr key={question.problem_key}>
                              <td>
                                <a className="question-title" href={question.url} target="_blank" rel="noreferrer">
                                  {question.title}
                                  <ArrowUpRight size={13} />
                                </a>
                              </td>
                              <td><PlatformBadge platform={question.platform} /></td>
                              <td><DifficultyBadge difficulty={question.difficulty} /></td>
                              <td>
                                {question.solved ? (
                                  <span className="status-solved"><CheckCircle2 size={14} />Solved</span>
                                ) : (
                                  <span className="status-todo"><span />To do</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!topicQuestionList.length && <div className="empty-state">No questions match that search.</div>}
                    </div>
                    <div className="table-footer">
                      <span>Showing <strong>{topicQuestionList.length}</strong> of {activeTopic.questions.length} questions</span>
                      <button type="button" onClick={() => { setSelectedTopic(null); setTopicSearch(""); }}>
                        <ChevronLeft size={14} /> Back to all topics
                      </button>
                    </div>
                  </section>
                </>
              )}
            </>
          )}

          {view === "leaderboard" && (
            <MovableLeaderboard
              members={leaderboard}
              currentUsername={profile.leetcode_username}
              onInspectMember={(member) => void openLeaderboardProfile(member)}
            />
          )}

          {view === "profile" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow"><span className="live-dot" />YOUR PUBLIC PROFILE</div>
                  <h1><BlurText text={publicProfile ? "Member Profile" : "Profile"} animateBy="words" /></h1>
                  <p className="heading-subtitle">Your progress, your story. Share it with the community.</p>
                </div>
                <div className="heading-actions">
                  {publicProfile ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => {
                        setPublicProfile(null);
                        setPublicSolvedCount(null);
                        setPublicSolvedKeys([]);
                        setPublicSolvedDates({});
                        setPublicActivity({});
                      }}
                    >
                      <ChevronLeft size={15} />My profile
                    </button>
                  ) : (
                    <>
                      <button type="button" className="button button-secondary" onClick={() => setModal("profile")}>
                        <Settings2 size={15} />Edit profile
                      </button>
                      {session ? (
                        <button type="button" className="button button-secondary" onClick={() => void signOut()}>
                          <LogOut size={15} />Sign out
                        </button>
                      ) : (
                        <button type="button" className="button button-primary" onClick={() => setModal("signin")}>
                          <LogIn size={15} />Create account
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <section className="profile-hero panel">
                <div className="profile-avatar">
                  {initials(displayedProfile.display_name)}
                  <span className="profile-online" />
                </div>
                <div className="profile-main">
                  <div className="profile-name-line">
                    <h2>{displayedProfile.display_name}</h2>
                    <span className="member-badge"><Sparkles size={12} />DSA Explorer</span>
                  </div>
                  <p>{displayedProfile.bio || "Learning something new every day."}</p>
                  <div className="profile-meta">
                    <span><CalendarDays size={14} />Member since {displayedProfile.id ? "today" : "Oct 2025"}</span>
                    <span><Target size={14} />Daily target: {displayedProfile.daily_goal} questions</span>
                  </div>
                </div>
                <div className="profile-stats">
                  <div><strong><AnimatedMetric value={displayedSolved} /></strong><span>Solved</span></div>
                  <div><strong><AnimatedMetric value={displayedActiveDays} /></strong><span>Active days</span></div>
                  <div><strong><AnimatedMetric value={displayedStreak} /></strong><span>Day streak</span></div>
                </div>
              </section>

              <div className="dashboard-grid profile-grid">
                <section className="panel profile-platforms">
                  <div className="panel-header">
                    <div>
                      <h3>Linked profiles</h3>
                      <p>Keep your coding accounts connected</p>
                    </div>
                    {!publicProfile && (
                      <button type="button" className="link-button" onClick={() => setModal("profile")}>
                        Manage <ArrowRight size={13} />
                      </button>
                    )}
                  </div>

                  <div className="profile-platform-row">
                    <span className="platform-logo lc-logo">L</span>
                    <div>
                      <strong>LeetCode</strong>
                      <small>{displayedProfile.leetcode_username ? `leetcode.com/u/${displayedProfile.leetcode_username}` : "No profile connected"}</small>
                    </div>
                    {displayedProfile.leetcode_username && (
                      <a href={`https://leetcode.com/u/${displayedProfile.leetcode_username}`} target="_blank" rel="noreferrer" aria-label="Open LeetCode profile">
                        <ArrowUpRight size={16} />
                      </a>
                    )}
                  </div>

                  <div className="profile-platform-row">
                    <span className="platform-logo gfg-logo">G</span>
                    <div>
                      <strong>GeeksforGeeks</strong>
                      <small>{displayedProfile.gfg_username ? `geeksforgeeks.org/user/${displayedProfile.gfg_username}` : "No profile connected"}</small>
                    </div>
                    {displayedProfile.gfg_username && (
                      <a href={`https://www.geeksforgeeks.org/user/${displayedProfile.gfg_username}`} target="_blank" rel="noreferrer" aria-label="Open GeeksforGeeks profile">
                        <ArrowUpRight size={16} />
                      </a>
                    )}
                  </div>

                  <div className="profile-platform-row">
                    <span className="platform-logo gh-logo"><Github size={15} /></span>
                    <div>
                      <strong>GitHub</strong>
                      <small>{displayedProfile.github_username ? `github.com/${displayedProfile.github_username}` : "No profile connected"}</small>
                    </div>
                    {displayedProfile.github_username && (
                      <a href={`https://github.com/${displayedProfile.github_username}`} target="_blank" rel="noreferrer" aria-label="Open GitHub profile">
                        <ArrowUpRight size={16} />
                      </a>
                    )}
                  </div>
                </section>

                <section className="panel profile-pie">
                  <div className="panel-header">
                    <div>
                      <h3>Difficulty breakdown</h3>
                      <p>Questions you’ve completed</p>
                    </div>
                    <PieChart size={16} />
                  </div>
                  <DifficultyPie questions={displayedQuestions} />
                </section>
              </div>

              <section
                ref={solvingHistoryRef}
                id="problem-solving-history"
                className={`panel solving-history-panel ${highlightedSection === "solving-history" ? "is-scroll-highlighted" : ""}`}
              >
                <div className="panel-header">
                  <div>
                    <h3>Problem solving history</h3>
                    <p>Daily practice across your tracked questions</p>
                  </div>
                  <span className="history-total"><CheckCircle2 size={13} />{displayedSolved} solved</span>
                </div>
                <ActivityGrid activity={displayedActivity} variant="theme" />
                <div className="history-recent">
                  <div className="history-subhead">RECENT SOLVES</div>
                  {displayedQuestions
                    .filter((question) => question.solved)
                    .sort((a, b) => (b.solved_at ?? "").localeCompare(a.solved_at ?? ""))
                    .slice(0, 4)
                    .map((question) => (
                      <a className="history-row" href={question.url} key={question.problem_key} target="_blank" rel="noreferrer">
                        <span className={`recent-check ${question.difficulty.toLowerCase()}`}><Check size={14} /></span>
                        <span className="history-question">
                          <strong>{question.title}</strong>
                          <small>{question.platform} <i /> {question.topic}</small>
                        </span>
                        <DifficultyBadge difficulty={question.difficulty} />
                        <time>{formatShortDate(question.solved_at)}</time>
                      </a>
                    ))}
                  {!displayedQuestions.some((question) => question.solved) && (
                    <div className="empty-state">Solved questions from the shared tracker will appear here.</div>
                  )}
                </div>
              </section>

              <section
                ref={githubActivityRef}
                id="github-activity"
                className={`panel github-panel ${highlightedSection === "github" ? "is-scroll-highlighted" : ""}`}
              >
                <div className="panel-header">
                  <div className="github-title">
                    <span className="github-panel-icon"><Github size={18} /></span>
                    <div>
                      <h3>GitHub activity</h3>
                      <p>{githubMessage || "Recent public activity from this profile"}</p>
                    </div>
                  </div>
                  {displayedProfile.github_username && (
                    <a className="link-button" href={`https://github.com/${displayedProfile.github_username}`} target="_blank" rel="noreferrer">
                      Open GitHub <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
                {displayedProfile.github_username ? (
                  <ActivityGrid activity={githubActivity} days={367} unit="contributions" variant="github" />
                ) : (
                  <div className="github-empty">
                    <Github size={20} />
                    <span>
                      {publicProfile
                        ? "This member has not linked a GitHub profile."
                        : "Connect your GitHub username to see recent contribution activity."}
                    </span>
                    {!publicProfile && (
                      <button type="button" onClick={() => setModal("profile")}>
                        Connect GitHub <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                )}
                <div className="github-disclaimer">Daily totals from GitHub’s contribution calendar; fallback history may cover only 30 days</div>
              </section>
            </>
          )}
          </div>
        </div>
      </div>

      {toast && (
        <div className="toast">
          <span className="toast-mark"><Check size={14} /></span>
          {toast}
          <button type="button" onClick={() => setToast("")} aria-label="Dismiss notification"><X size={14} /></button>
        </div>
      )}

      {modal === "signin" && (
        <SignInModal
          close={() => setModal(null)}
          onSignedIn={async () => {
            setModal(null);
            const activeProfile = await refreshDashboard();
            if (activeProfile && !activeProfile.profile_complete) { setView("profile"); setModal("profile"); }
            notify("You’re signed in");
          }}
        />
      )}

      {modal === "profile" && (
        <ProfileModal
          profile={profile}
          close={() => setModal(null)}
          save={saveProfile}
          signedIn={Boolean(session)}
          signIn={() => setModal("signin")}
        />
      )}
      </main>
    </div>
  );
}

function SignInModal({ close, onSignedIn }: { close: () => void; onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState<"email" | "password" | "setup">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lookup = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not find your account.");
      setStep(result.mode === "setup" ? "setup" : "password");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not check this account.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true); setError("");
    try {
      if (step === "setup" && password !== confirm) throw new Error("The passwords do not match.");
      const endpoint = step === "setup" ? "/api/auth/first-password" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not sign in.");
      await onSignedIn();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="modal-card signin-card">
        <button type="button" className="modal-close icon-button" onClick={close} aria-label="Close"><X size={16} /></button>
        <span className="modal-icon"><Code2 size={20} /></span>
        <div className="modal-kicker">YOUR JOURNEY, SAVED</div>
        <h2>{step === "setup" ? "Set your password" : step === "password" ? "Welcome back" : "Welcome to trackdsa"}</h2>
        <p>
          {step === "email"
            ? "Enter the email address the admin added for you."
            : step === "setup"
              ? "Choose a password for your invited account, then finish setting up your profile."
              : "Enter your password to continue to your DSA tracker."}
        </p>
        <label className="form-label">
          Email address
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            readOnly={step !== "email"}
          />
        </label>
        {step !== "email" && (
          <label className="form-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={step === "setup" ? "At least 10 characters" : "Your password"}
              autoComplete={step === "setup" ? "new-password" : "current-password"}
            />
          </label>
        )}
        {step === "setup" && (
          <label className="form-label">
            Confirm password
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Type it again"
              autoComplete="new-password"
            />
          </label>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="button" className="button button-primary modal-submit" disabled={busy} onClick={() => void (step === "email" ? lookup() : submit())}>
          {busy ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <>
              {step === "email" ? <ArrowRight size={16} /> : <ShieldCheck size={16} />}
              {step === "email" ? "Continue with email" : step === "setup" ? "Set password" : "Sign in"}
            </>
          )}
        </button>
        {step !== "email" && (
          <button type="button" className="link-button auth-back" onClick={() => { setStep("email"); setPassword(""); setConfirm(""); }}>
            Use a different email
          </button>
        )}
        <div className="modal-privacy"><ShieldCheck size={13} />Accounts are created by your trackdsa admin.</div>
      </div>
    </div>
  );
}

function ProfileModal({ profile, close, save, signedIn, signIn }: { profile: UserProfile; close: () => void; save: (profile: UserProfile) => void; signedIn: boolean; signIn: () => void }) {
  const [draft, setDraft] = useState(profile);
  const update = (key: keyof UserProfile, value: string | number) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="modal-card profile-modal">
        <button type="button" className="modal-close icon-button" onClick={close} aria-label="Close"><X size={16} /></button>
        <span className="modal-icon"><UserRound size={19} /></span>
        <div className="modal-kicker">MAKE IT YOURS</div>
        <h2>{profile.profile_complete === false ? "Complete your profile" : "Edit your profile"}</h2>
        <p>Your linked usernames help us find your public solving history.</p>
        <label className="form-label">
          Display name
          <input value={draft.display_name} onChange={(event) => update("display_name", event.target.value)} placeholder="Your name" />
        </label>
        <div className="form-two">
          <label className="form-label">
            <span><b className="label-logo lc-logo">L</b>LeetCode username</span>
            <input value={draft.leetcode_username} onChange={(event) => update("leetcode_username", event.target.value)} placeholder="username" />
          </label>
          <label className="form-label">
            <span><b className="label-logo gfg-logo">G</b>GeeksforGeeks username</span>
            <input value={draft.gfg_username} onChange={(event) => update("gfg_username", event.target.value)} placeholder="username" />
          </label>
        </div>
        <label className="form-label">
          <span><Github size={14} />GitHub username</span>
          <input value={draft.github_username} onChange={(event) => update("github_username", event.target.value)} placeholder="username" />
        </label>
        <label className="form-label">
          Daily target
          <div className="target-input">
            <input
              type="number"
              min={1}
              max={50}
              value={draft.daily_goal}
              onChange={(event) => update("daily_goal", Math.max(1, Math.min(50, Number(event.target.value))))}
            />
            <span>questions per day</span>
          </div>
        </label>
        <label className="form-label">
          About you
          <textarea value={draft.bio ?? ""} onChange={(event) => update("bio", event.target.value)} placeholder="A short line about your journey" rows={2} />
        </label>
        {!signedIn && (
          <div className="modal-callout">
            <ShieldCheck size={15} />
            <span>Demo changes stay on this device. <button type="button" onClick={signIn}>Create an account</button> to save and share your profile.</span>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={close}>Cancel</button>
          <button type="button" className="button button-primary" onClick={() => save({ ...draft, display_name: draft.display_name.trim() || "New member" })}>
            <Check size={15} />Save profile
          </button>
        </div>
      </div>
    </div>
  );
}
