import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('landing and application routes', () => {
  it('opens the landing at the root and supports its section links', () => {
    for (const hash of ['', '#', '#home', '#how-it-works', '#experience', '#before-you-start', '#landing-main']) {
      expect(resolveHashView(hash)).toBe('landing');
    }
  });

  it('supports the 6 core personal productivity spaces plus unlisted evaluation routes and falls back safely for retired routes', () => {
    for (const view of ['login', 'register', 'return', 'projects', 'planner', 'habits', 'assistant', 'dashboard', 'settings', 'survey', 'workspace-init']) {
      expect(resolveHashView(`#${view}`)).toBe(view);
    }
    expect(resolveHashRoute('#session/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'session',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });
    for (const retired of ['#not-a-page', '#camps', '#pacts', '#memory', '#camp/f9194eb2-3b02-47da-97fe-9ac81a6095ca']) {
      expect(resolveHashView(retired)).toBe('return');
    }
  });
});
