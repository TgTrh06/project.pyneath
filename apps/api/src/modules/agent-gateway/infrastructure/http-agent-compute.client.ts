import {
  agentHealthSchema,
  agentPlanResponseSchema,
  agentTraceEventSchema,
  type AgentHealth,
  type AgentPlanResponse,
  type AgentTraceEvent,
  type AgentWorkspaceSnapshot,
} from '@pyneath/contracts';
import type { AgentComputeClientPort } from '../application/agent-gateway.ports';
import { AgentServiceUnavailableError } from '../application/agent-gateway.service';

export interface HttpAgentComputeConfig {
  baseUrl: string;
  secret?: string;
  timeoutMs: number;
}

export class HttpAgentComputeClient implements AgentComputeClientPort {
  constructor(private readonly config: HttpAgentComputeConfig) {}

  private headers(accept = 'application/json'): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: accept,
    };
    if (this.config.secret) {
      headers['X-Agent-Internal-Secret'] = this.config.secret;
    }
    return headers;
  }

  async health(): Promise<AgentHealth> {
    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl.replace(/\/+$/, '')}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      throw new AgentServiceUnavailableError('Cannot reach Python agent-service health endpoint');
    }
    if (!response.ok) {
      throw new AgentServiceUnavailableError(`Agent service health returned ${response.status}`);
    }
    return agentHealthSchema.parse(await response.json());
  }

  async proposePlan(snapshot: AgentWorkspaceSnapshot): Promise<AgentPlanResponse> {
    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl.replace(/\/+$/, '')}/internal/v1/plan`, {
        method: 'POST',
        headers: this.headers('application/json'),
        body: JSON.stringify(snapshot),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      throw new AgentServiceUnavailableError('Cannot reach Python agent-service planner endpoint');
    }
    if (!response.ok) {
      throw new AgentServiceUnavailableError(`Agent service plan returned ${response.status}`);
    }
    return agentPlanResponseSchema.parse(await response.json());
  }

  async streamPlan(
    snapshot: AgentWorkspaceSnapshot,
    onTrace: (event: AgentTraceEvent) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AgentPlanResponse> {
    const timeoutSignal = AbortSignal.timeout(this.config.timeoutMs);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl.replace(/\/+$/, '')}/internal/v1/plan/stream`, {
        method: 'POST',
        headers: this.headers('text/event-stream'),
        body: JSON.stringify(snapshot),
        signal: combinedSignal,
      });
    } catch {
      throw new AgentServiceUnavailableError('Cannot reach Python agent-service SSE planner endpoint');
    }

    if (!response.ok) {
      throw new AgentServiceUnavailableError(`Agent service stream returned ${response.status}`);
    }
    if (!response.body) {
      throw new AgentServiceUnavailableError('Agent service stream response body is empty');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let completedPlan: AgentPlanResponse | null = null;

    const processFrame = async (rawFrame: string) => {
      const normalized = rawFrame.replace(/\r\n/g, '\n').trim();
      if (!normalized) return;

      let eventType = 'message';
      const dataLines: string[] = [];
      for (const line of normalized.split('\n')) {
        if (line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length === 0) return;

      const payloadText = dataLines.join('\n');
      if (eventType === 'trace') {
        const parsedTrace = agentTraceEventSchema.parse(JSON.parse(payloadText));
        await onTrace(parsedTrace);
      } else if (eventType === 'plan_complete') {
        completedPlan = agentPlanResponseSchema.parse(JSON.parse(payloadText));
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        let sepIndex = buffer.indexOf('\n\n');
        while (sepIndex !== -1) {
          const frame = buffer.slice(0, sepIndex);
          buffer = buffer.slice(sepIndex + 2);
          await processFrame(frame);
          sepIndex = buffer.indexOf('\n\n');
        }
      }

      buffer += decoder.decode().replace(/\r\n/g, '\n');
      if (buffer.trim()) {
        await processFrame(buffer);
      }
    } catch (error) {
      if (error instanceof AgentServiceUnavailableError) throw error;
      throw new AgentServiceUnavailableError('Interrupted while streaming agent execution trace');
    } finally {
      reader.releaseLock();
    }

    if (!completedPlan) {
      throw new AgentServiceUnavailableError('Agent service stream ended without plan_complete event');
    }
    return completedPlan;
  }
}
