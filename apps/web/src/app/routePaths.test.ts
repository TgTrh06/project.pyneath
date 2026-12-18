import { describe, expect, it } from 'vitest';
import { resolveHashRoute, resolveHashView } from './routePaths';

describe('landing and application routes', () => {
  it('opens the landing at the root and supports its section links', () => {
    for (const hash of ['', '#', '#home', '#how-it-works', '#experience', '#before-you-start', '#landing-main']) {
      expect(resolveHashView(hash)).toBe('landing');
    }
  });

  it('supports CHAT-39 Werewolf lobby, room, inspector, tournament, and falls back safely for retired routes', () => {
    for (const view of ['login', 'register', 'lobby', 'tournament', 'settings']) {
      expect(resolveHashView(`#${view}`)).toBe(view);
    }
    expect(resolveHashRoute('#join/pine01')).toEqual({
      view: 'join',
      id: 'PINE01',
    });
    expect(resolveHashRoute('#room/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'room',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });
    expect(resolveHashRoute('#inspector/f9194eb2-3b02-47da-97fe-9ac81a6095ca')).toEqual({
      view: 'inspector',
      id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
    });
    for (const retired of ['#not-a-page', '#camps', '#planner', '#focus', '#camp/f9194eb2-3b02-47da-97fe-9ac81a6095ca']) {
      expect(resolveHashView(retired)).toBe('lobby');
    }
  });
});
