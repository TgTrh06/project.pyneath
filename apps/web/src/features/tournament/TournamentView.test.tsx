import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TournamentView } from './TournamentView';

describe('TournamentView UI structure', () => {
  it('renders benchmark form, prompt-injection toggle, and run action button', () => {
    const html = renderToStaticMarkup(<TournamentView onNotice={() => {}} />);
    expect(html).toContain('Đấu Trường AI &amp; Benchmark Bảo Mật');
    expect(html).toContain('run-tournament-btn');
    expect(html).toContain('55 Prompt Injection');
  });
});
