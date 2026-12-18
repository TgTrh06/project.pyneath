import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('landing and Pyneath Chess Socratic routes', () => {
  it('opens the landing at the root and supports its section links', () => {
    for (const hash of ['', '#', '#home', '#how-it-works', '#experience', '#before-you-start', '#landing-main']) {
      expect(resolveHashView(hash)).toBe('landing');
    }
  });

  it('supports today, path, board, board/<id>, progress, onboarding, coach, settings, auth views, and falls back safely to today', () => {
    for (const view of [
      'login',
      'register',
      'guest',
      'onboarding',
      'today',
      'path',
      'board',
      'progress',
      'coach',
      'settings',
    ]) {
      expect(resolveHashView(`#${view}`)).toBe(view);
    }

    expect(resolveHashRoute('#board/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'board',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });

    // Legacy route aliases map safely
    expect(resolveHashView('#instructor')).toBe('coach');
    expect(resolveHashView('#benchmarks')).toBe('coach');
    expect(resolveHashView('#studio')).toBe('board');

    for (const retired of ['#not-a-page', '#lobby', '#tournament', '#room/abc', '#camps', '#planner']) {
      expect(resolveHashView(retired)).toBe('today');
    }
  });
});
