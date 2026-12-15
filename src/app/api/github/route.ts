import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function currentCalendarYear() {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 4));
}

function parseContributionCalendar(html: string, year: number) {
  const activity: Record<string, number> = {};
  const tooltips = new Map<string, string>();
  const prefix = `${year}-`;
  for (const [, attributes, content] of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/gi)) {
    const id = attributes.match(/\bfor="([^"]+)"/)?.[1];
    if (id) tooltips.set(id, content);
  }
  const dayCells = html.matchAll(/<td\b[^>]*class="ContributionCalendar-day"[^>]*>/g);
  for (const [tag] of dayCells) {
    const date = tag.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    if (!date || !id || !date.startsWith(prefix)) continue;
    const label = (tooltips.get(id) ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " ")
      .trim();
    const count = label.match(/([\d,]+)\s+contributions?/i)?.[1];
    const level = tag.match(/\bdata-level="([0-4])"/)?.[1];
    activity[date] = count ? Number(count.replace(/,/g, "")) : Number(level ?? 0);
  }
  return activity;
}

function parseAvailableYears(html: string, currentYear: number, selectedYear: number) {
  const years = new Set<number>([currentYear, selectedYear]);
  for (const [, y] of html.matchAll(/\bid="year-link-(\d{4})"/gi)) {
    const parsed = Number(y);
    if (parsed >= 2008 && parsed <= currentYear) years.add(parsed);
  }
  for (const [, y] of html.matchAll(/[?&]from=(\d{4})-01-01\b/gi)) {
    const parsed = Number(y);
    if (parsed >= 2008 && parsed <= currentYear) years.add(parsed);
  }
  return [...years].sort((a, b) => b - a);
}

async function fetchAccountYears(username: string, currentYear: number, selectedYear: number) {
  const years = new Set<number>([currentYear, selectedYear]);
  try {
    const headers: HeadersInit = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      headers,
      next: { revalidate: 86400 },
    });
    if (response.ok) {
      const user = (await response.json()) as { created_at?: string };
      const createdYear = Number(user.created_at?.slice(0, 4));
      if (Number.isInteger(createdYear) && createdYear >= 2008 && createdYear <= currentYear) {
        for (let y = currentYear; y >= createdYear; y -= 1) years.add(y);
        return [...years].sort((a, b) => b - a);
      }
    }
  } catch { /* ignore metadata fetch failure */ }
  return [...years].sort((a, b) => b - a);
}

async function contributionCalendar(username: string, year: number, currentYear: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [response, accountYears] = await Promise.all([
    fetch(
      `https://github.com/users/${encodeURIComponent(username)}/contributions?from=${from}&to=${to}`,
      {
        headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; TrackDSA/1.0)" },
        next: { revalidate: 1800 },
      },
    ),
    fetchAccountYears(username, currentYear, year),
  ]);
  if (!response.ok) throw new Error(`GitHub profile returned ${response.status}.`);
  const html = await response.text();
  const activity = parseContributionCalendar(html, year);
  if (Object.keys(activity).length < 300) {
    throw new Error("GitHub did not return a readable contribution calendar.");
  }
  const htmlYears = parseAvailableYears(html, currentYear, year);
  const mergedYears = new Set<number>([...htmlYears, ...accountYears]);
  const availableYears =
    mergedYears.size > 1
      ? [...mergedYears].sort((a, b) => b - a)
      : [currentYear, currentYear - 1, currentYear - 2].filter((y) => y >= 2008);
  const totalContributions = Object.values(activity).reduce((total, count) => total + count, 0);
  return {
    activity,
    totalContributions,
    windowDays: Object.keys(activity).length,
    year,
    availableYears,
    source: "contribution-calendar" as const,
  };
}

async function recentPublicEvents(username: string, year: number, currentYear: number) {
  if (year !== currentYear) {
    return {
      activity: {},
      totalContributions: null,
      windowDays: 0,
      year,
      availableYears: [currentYear],
      source: "recent-events" as const,
    };
  }
  const headers: HeadersInit = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`, {
    headers,
    next: { revalidate: 1800 },
  });
  if (!response.ok) throw new Error(response.status === 404 ? "GitHub profile not found." : `GitHub returned ${response.status}.`);
  const events = await response.json() as { type?: string; created_at?: string }[];
  const activity: Record<string, number> = {};
  const prefix = `${year}-`;
  for (const event of events) {
    if (!event.created_at || !["PushEvent", "PullRequestEvent", "IssuesEvent", "IssueCommentEvent", "CreateEvent", "CommitCommentEvent"].includes(event.type ?? "")) continue;
    const day = event.created_at.slice(0, 10);
    if (!day.startsWith(prefix)) continue;
    activity[day] = (activity[day] ?? 0) + 1;
  }
  return {
    activity,
    totalContributions: null,
    windowDays: 30,
    year,
    availableYears: [currentYear],
    source: "recent-events" as const,
  };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const username = params.get("username")?.trim();
  if (!username || username.length > 39 || !/^[a-zA-Z0-9-]+$/.test(username)) {
    return NextResponse.json({ error: "Enter a valid GitHub username." }, { status: 400 });
  }
  const currentYear = currentCalendarYear();
  const rawYear = Number(params.get("year"));
  const year =
    Number.isInteger(rawYear) && rawYear >= 2008 && rawYear <= currentYear
      ? rawYear
      : currentYear;
  try {
    const history = await contributionCalendar(username, year, currentYear);
    return NextResponse.json({ username, ...history });
  } catch {
    try {
      const history = await recentPublicEvents(username, year, currentYear);
      return NextResponse.json({ username, ...history });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "GitHub history is unavailable." }, { status: 502 });
    }
  }
}
