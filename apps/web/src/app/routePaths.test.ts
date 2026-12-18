import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('landing and VIN-02 Socratic Studio routes', () => {
  it('opens the landing at the root and supports its section links', () => {
    for (const hash of ['', '#', '#home', '#how-it-works', '#experience', '#before-you-start', '#landing-main']) {
      expect(resolveHashView(hash)).toBe('landing');
    }
  });

  it('supports studio, studio/<id>, instructor, benchmarks, settings, auth views, and falls back safely to studio', () => {
    for (const view of ['login', 'register', 'guest', 'studio', 'instructor', 'benchmarks', 'settings']) {
      expect(resolveHashView(`#${view}`)).toBe(view);
    }
    expect(resolveHashRoute('#studio/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'studio',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });
    for (const retired of ['#not-a-page', '#lobby', '#tournament', '#room/abc', '#camps', '#planner']) {
      expect(resolveHashView(retired)).toBe('studio');
    }
  });
});
