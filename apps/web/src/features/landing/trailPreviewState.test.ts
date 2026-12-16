import { describe, expect, it } from 'vitest';
import { initialPreviewState, previewReducer, trails } from './trailPreviewState';

describe('marten day-rescue simulator transitions', () => {
  it('starts on the first disruption scenario and protects a habit slot in every scenario', () => {
    expect(initialPreviewState).toEqual({ selected: 0, applied: false });
    expect(trails.length).toBe(3);
    for (const scenario of trails) {
      expect(scenario.slots.some(slot => slot.kind === 'habit' && slot.time === '17:30')).toBe(true);
    }
  });

  it('ignores out-of-range scenario indices', () => {
    expect(previewReducer(initialPreviewState, { type: 'select', index: -1 })).toEqual(initialPreviewState);
    expect(previewReducer(initialPreviewState, { type: 'select', index: trails.length })).toEqual(
      initialPreviewState,
    );
  });

  it.each(trails.map((_, index) => index))(
    'selects scenario %i, supports 1-tap apply/undo, and resets applied state when switching',
    index => {
      const selected = previewReducer(initialPreviewState, { type: 'select', index });
      expect(selected).toEqual({ selected: index, applied: false });

      const applied = previewReducer(selected, { type: 'apply' });
      expect(applied).toEqual({ selected: index, applied: true });

      const undone = previewReducer(applied, { type: 'undo' });
      expect(undone).toEqual({ selected: index, applied: false });

      const switched = previewReducer(applied, {
        type: 'select',
        index: (index + 1) % trails.length,
      });
      expect(switched).toEqual({ selected: (index + 1) % trails.length, applied: false });
    },
  );
});
