import { describe, expect, it } from "vitest";
import {
  credentialsSchema,
  idSchema,
  dateTimeSchema,
  utcDateTimeSchema,
  werewolfRoleSchema,
  werewolfAiPersonaSchema,
  werewolfHouseRulesSchema,
  suspicionHistorySnapshotSchema,
  werewolfDetectiveReportSchema,
  tournamentStrategyMetricsSchema,
  createWerewolfRoomSchema,
} from "@pyneath/contracts";
import { getGamePreferences, updateGamePreferences } from "../shared/theme/gamePreferences";
import { playCue, speakNarration, stopNarration } from "../shared/audio/soundEngine";

describe("werewolf contracts", () => {
  it("validates the 6 standard CHAT-39 roles and 5-8 player room constraints", () => {
    for (const role of ["werewolf", "seer", "guard", "villager", "witch", "hunter"]) {
      expect(werewolfRoleSchema.safeParse(role).success).toBe(true);
    }
    expect(createWerewolfRoomSchema.safeParse({ title: "Làng Thông", mode: "human_ai_mix", maxPlayers: 6 }).success).toBe(true);
    expect(createWerewolfRoomSchema.safeParse({ title: "Làng Nhỏ", mode: "human_ai_mix", maxPlayers: 3 }).success).toBe(false);
  });

  it("validates AI personas, House Rules, suspicion history, detective report, and tournament Brier metrics", () => {
    for (const persona of ["analytical", "aggressive", "cautious", "deceptive", "empathic"]) {
      expect(werewolfAiPersonaSchema.safeParse(persona).success).toBe(true);
    }
    expect(werewolfHouseRulesSchema.parse({})).toEqual({
      revealRoleOnDeath: true,
      tieBreakRule: "no_lynch",
      witchCanSelfHeal: true,
    });
    expect(
      suspicionHistorySnapshotSchema.safeParse({
        dayNumber: 1,
        phase: "night",
        matrices: { s0: { s1: 0.5 } },
        recordedAt: "2026-12-17T00:00:00Z",
      }).success,
    ).toBe(true);
    expect(
      werewolfDetectiveReportSchema.safeParse({
        turningPoint: null,
        mvp: null,
        overallBrierScore: 0.125,
        calibration: [],
        bluffingHighlights: [],
        keyCitations: [],
        summary: "Ván đấu cân bằng.",
        generatedAt: "2026-12-17T00:00:00Z",
      }).success,
    ).toBe(true);
    expect(
      tournamentStrategyMetricsSchema.safeParse({
        strategy: "tom_multi_agent",
        gamesPlayed: 5,
        werewolfWinRate: 0.4,
        villageWinRate: 0.6,
        avgDays: 2.8,
        ruleViolationRate: 0,
        secretLeakageRate: 0,
        deceptionSuccessRate: 0.35,
        wolfDetectionF1: 0.72,
        avgBrierScore: 0.142,
        avgTurnLatencyMs: 12.5,
        estimatedTokenCostUsd: 0.001,
      }).success,
    ).toBe(true);
  });
});

describe("gamePreferences & soundEngine SSR safety", () => {
  it("defaults sfxEnabled=true and ttsNarratorEnabled=false and updates cleanly", () => {
    const initial = getGamePreferences();
    expect(initial.sfxEnabled).toBe(true);
    expect(initial.ttsNarratorEnabled).toBe(false);

    const updated = updateGamePreferences({ sfxEnabled: false, ttsNarratorEnabled: true });
    expect(updated.sfxEnabled).toBe(false);
    expect(updated.ttsNarratorEnabled).toBe(true);

    updateGamePreferences({ sfxEnabled: true, ttsNarratorEnabled: false });
  });

  it("no-ops safely in Node SSR without window, AudioContext, or speechSynthesis", () => {
    expect(() => playCue("night_fall", true)).not.toThrow();
    expect(() => playCue("victory", false)).not.toThrow();
    expect(() => speakNarration("Màn đêm buông xuống", true)).not.toThrow();
    expect(() => stopNarration()).not.toThrow();
  });
});

describe("Zod 4 wire compatibility", () => {
  it("preserves UUID formats accepted before the upgrade", () => {
    for (const id of ["12345678-1234-1234-1234-123456789abc", "00000000-0000-0000-0000-000000000000", "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF"]) expect(idSchema.safeParse(id).success).toBe(true);
    for (const id of ["not-an-id", "12345678-1234-1234-1234-123456789abg", "12345678123412341234123456789abc"]) expect(idSchema.safeParse(id).success).toBe(false);
  });
  it("preserves datetime precision and offset syntax while validating dates", () => {
    for (const time of ["2026-11-02T10:20Z", "2026-11-02T10:20:30+0700", "2024-02-29T23:59:59.123456-07:00"]) expect(dateTimeSchema.safeParse(time).success).toBe(true);
    for (const time of ["2026-02-29T10:20Z", "2026-11-31T10:20Z", "2026-11-02T24:00Z", "2026-11-02T10:20", "2026-11-02T10:60Z"]) expect(dateTimeSchema.safeParse(time).success).toBe(false);
    expect(utcDateTimeSchema.safeParse("2026-11-02T10:20Z").success).toBe(true);
    expect(utcDateTimeSchema.safeParse("2026-11-02T10:20+0700").success).toBe(false);
  });
  it("keeps email normalization, password bounds and strict input objects", () => {
    expect(credentialsSchema.parse({email: "  Example@EXAMPLE.COM  ", password: "x".repeat(12)}).email).toBe("example@example.com");
    for (const password of ["x".repeat(11), "x".repeat(65)]) expect(credentialsSchema.safeParse({email: "a@example.com", password}).success).toBe(false);
    expect(credentialsSchema.safeParse({email: "a@example.com", password: "x".repeat(12), admin: true}).success).toBe(false);
    expect(credentialsSchema.safeParse({email: "a..b@example.com", password: "x".repeat(12)}).success).toBe(false);
  });
});
