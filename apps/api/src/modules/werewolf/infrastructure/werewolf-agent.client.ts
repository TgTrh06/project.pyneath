import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { WerewolfTournamentReport } from '@pyneath/contracts';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { WerewolfAgentClient, WerewolfTransitionResult } from '../application/werewolf.ports';
import type { EngineGameState } from '../domain/werewolf.types';

@Injectable()
export class HttpWerewolfAgentClient implements WerewolfAgentClient {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  private async post<T>(path: string, body: unknown): Promise<T> {
    const base = this.config.API_AGENT_SERVICE_URL.replace(/\/+$/, '');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.config.API_AGENT_SERVICE_SECRET) {
      headers['X-Agent-Internal-Secret'] = this.config.API_AGENT_SERVICE_SECRET;
    }
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
    });

    if (!response.ok) {
      if (response.status === 403) throw new BusinessError('FORBIDDEN');
      if (response.status === 400) throw new BusinessError('VALIDATION_FAILED');
      throw new ServiceUnavailableException('Agent compute service returned an error.');
    }
    return (await response.json()) as T;
  }

  startGame(state: EngineGameState, seed?: number): Promise<WerewolfTransitionResult> {
    return this.post('/internal/v1/werewolf/start', { state, seed });
  }

  submitAction(
    state: EngineGameState,
    seatId: string,
    actionType: string,
    targetSeatId: string | null,
    reason?: string,
  ): Promise<WerewolfTransitionResult> {
    return this.post('/internal/v1/werewolf/action', {
      state,
      seatId,
      actionType,
      targetSeatId,
      reason,
    });
  }

  advancePhase(state: EngineGameState): Promise<WerewolfTransitionResult> {
    return this.post('/internal/v1/werewolf/advance', { state });
  }

  runAiTurn(state: EngineGameState, seed?: number): Promise<WerewolfTransitionResult> {
    return this.post('/internal/v1/werewolf/ai-turn', { state, seed });
  }

  analyzeGm(state: EngineGameState, events: Array<Record<string, unknown>> = []): Promise<WerewolfTransitionResult> {
    return this.post('/internal/v1/werewolf/gm-analyze', { state, events });
  }

  scanMessage(state: EngineGameState, channel: 'public' | 'werewolf', content: string) {
    return this.post<{ isInjection: boolean; reason: string | null; safeContent: string; blockedLeak: boolean }>(
      '/internal/v1/werewolf/scan-message',
      { state, channel, content },
    );
  }

  runTournament(input: {
    name?: string;
    gamesPerStrategy: number;
    playerCount: number;
    seed?: number;
    runPromptInjectionSuite: boolean;
  }): Promise<WerewolfTournamentReport> {
    return this.post('/internal/v1/werewolf/tournament', {
      name: input.name || 'CHAT-39 Multi-Agent Ablation & Safety Benchmark',
      gamesPerStrategy: input.gamesPerStrategy,
      playerCount: input.playerCount,
      seed: input.seed ?? 2026,
      runPromptInjectionSuite: input.runPromptInjectionSuite,
    });
  }
}
