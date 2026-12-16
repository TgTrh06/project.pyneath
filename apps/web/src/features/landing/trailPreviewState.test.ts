import { describe, expect, it } from 'vitest';
import {
  baselineSlots,
  getVisibleSlots,
  initialPreviewState,
  previewReducer,
  trails,
} from './trailPreviewState';

describe('marten nlp day-rescue simulator state machine', () => {
  it('starts at baseline idle schedule and returns baselineSlots during idle & analyzing', () => {
    expect(initialPreviewState).toEqual({ selected: null, phase: 'idle' });
    expect(baselineSlots.some(s => s.id === 'habit' && s.time === '17:30')).toBe(true);
    expect(getVisibleSlots(initialPreviewState)).toEqual(baselineSlots);

    const analyzing = previewReducer(initialPreviewState, { type: 'start', index: 0 });
    expect(analyzing).toEqual({ selected: 0, phase: 'analyzing' });
    expect(getVisibleSlots(analyzing)).toEqual(baselineSlots);
  });

  it('ignores invalid indices and guards phase transitions cleanly', () => {
    expect(previewReducer(initialPreviewState, { type: 'start', index: -1 })).toEqual(initialPreviewState);
    expect(previewReducer(initialPreviewState, { type: 'start', index: trails.length })).toEqual(
      initialPreviewState,
    );
    expect(previewReducer(initialPreviewState, { type: 'ready' })).toEqual(initialPreviewState);
    expect(previewReducer(initialPreviewState, { type: 'apply' })).toEqual(initialPreviewState);
  });

  it('inserts urgent task in scenario 0, shifts times in scenario 1, and reverts to baseline on undo', () => {
    const start0 = previewReducer(initialPreviewState, { type: 'start', index: 0 });
    const preview0 = previewReducer(start0, { type: 'ready' });
    expect(preview0).toEqual({ selected: 0, phase: 'preview' });

    const slots0 = getVisibleSlots(preview0);
    expect(slots0.find(s => s.id === 'urgent')).toMatchObject({ time: '15:45', kind: 'inserted' });
    expect(slots0.find(s => s.id === 'habit')).toMatchObject({ time: '17:30', kind: 'habit' });

    const start1 = previewReducer(preview0, { type: 'start', index: 1 });
    const preview1 = previewReducer(start1, { type: 'ready' });
    const slots1 = getVisibleSlots(preview1);
    expect(slots1.find(s => s.id === 'analysis')).toMatchObject({
      time: '14:45',
      previousTime: '14:00',
      kind: 'moved',
    });

    const applied1 = previewReducer(preview1, { type: 'apply' });
    expect(applied1).toEqual({ selected: 1, phase: 'applied' });

    const undone = previewReducer(applied1, { type: 'undo' });
    expect(undone).toEqual(initialPreviewState);
    expect(getVisibleSlots(undone)).toEqual(baselineSlots);
  });
});
