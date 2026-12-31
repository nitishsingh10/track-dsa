import assert from "node:assert/strict";
import test from "node:test";

import {
  parseWorkspaceView,
  resolveSkeletonVariant,
  skeletonVariantFromSearch,
} from "../src/lib/workspace-view.ts";

test("parseWorkspaceView maps all valid workspace routes accurately", () => {
  assert.equal(parseWorkspaceView("overview"), "overview");
  assert.equal(parseWorkspaceView("leaderboard"), "leaderboard");
  assert.equal(parseWorkspaceView("topics"), "topics");
  assert.equal(parseWorkspaceView("questions"), "questions");
  assert.equal(parseWorkspaceView("profile"), "profile");
  assert.equal(parseWorkspaceView("LEADERBOARD"), "leaderboard");
});

test("parseWorkspaceView safely defaults missing or invalid values to overview", () => {
  assert.equal(parseWorkspaceView(null), "overview");
  assert.equal(parseWorkspaceView(undefined), "overview");
  assert.equal(parseWorkspaceView(""), "overview");
  assert.equal(parseWorkspaceView("unknown-route"), "overview");
});

test("resolveSkeletonVariant never falls back to overview when view is pending or unknown", () => {
  assert.equal(resolveSkeletonVariant("pending"), "pending");
  assert.equal(resolveSkeletonVariant(null), "pending");
  assert.equal(resolveSkeletonVariant(undefined), "pending");
  assert.equal(resolveSkeletonVariant("leaderboard"), "leaderboard");
  assert.equal(resolveSkeletonVariant("topics"), "topics");
  assert.equal(resolveSkeletonVariant("questions"), "questions");
  assert.equal(resolveSkeletonVariant("profile"), "profile");
  assert.equal(resolveSkeletonVariant("overview"), "overview");
});

test("skeletonVariantFromSearch selects destination skeleton directly from query string", () => {
  assert.equal(skeletonVariantFromSearch("?view=leaderboard"), "leaderboard");
  assert.equal(skeletonVariantFromSearch("?view=topics&semester=3&topic=Trees"), "topics");
  assert.equal(skeletonVariantFromSearch("?view=questions"), "questions");
  assert.equal(skeletonVariantFromSearch("?view=profile&candidate=abc"), "profile");
  assert.equal(skeletonVariantFromSearch("?view=overview"), "overview");
  assert.equal(skeletonVariantFromSearch(""), "overview");
  assert.equal(skeletonVariantFromSearch(null), "overview");
});
