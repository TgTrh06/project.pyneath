import { describe, expect, it } from 'vitest';
import {
  getActiveScenario,
  initialSimulatorState,
  SIMULATOR_SCENARIOS,
  simulatorReducer,
} from './trailPreviewState';

describe('werewolf hero Night/Day simulator state machine', () => {
  it('starts on Night 1 ACL scenario and exposes all 3 scenarios', () => {
    expect(SIMULATOR_SCENARIOS).toHaveLength(3);
    expect(initialSimulatorState).toEqual({
      scenarioId: 'night_acl',
      highlightedMsgId: null,
    });
    const active = getActiveScenario(initialSimulatorState);
    expect(active.mode).toBe('night');
    expect(active.aclNote).toContain('0% rò rỉ');
  });

  it('switches scenarios cleanly, toggles citation highlight, and resets state', () => {
    const dayState = simulatorReducer(initialSimulatorState, {
      type: 'select',
      scenarioId: 'day_citations',
    });
    expect(dayState.scenarioId).toBe('day_citations');
    expect(dayState.highlightedMsgId).toBeNull();
    expect(getActiveScenario(dayState).mode).toBe('day');

    const cited = simulatorReducer(dayState, { type: 'cite', messageId: 'sim-day-104' });
    expect(cited.highlightedMsgId).toBe('sim-day-104');

    const toggledOff = simulatorReducer(cited, { type: 'cite', messageId: 'sim-day-104' });
    expect(toggledOff.highlightedMsgId).toBeNull();

    const shield = simulatorReducer(cited, { type: 'select', scenarioId: 'prompt_shield' });
    expect(shield.scenarioId).toBe('prompt_shield');
    expect(shield.highlightedMsgId).toBeNull();
    expect(getActiveScenario(shield).statusBadge).toContain('55/55');

    expect(simulatorReducer(shield, { type: 'reset' })).toEqual(initialSimulatorState);
  });
});
