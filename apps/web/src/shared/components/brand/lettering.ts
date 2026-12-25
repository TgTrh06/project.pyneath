// Soft geometric-rounded Verune wordmark (Title Case) designed to pair harmoniously
// with the rounded Vero owl mascot and Be Vietnam Pro UI typography.
export const VERUNE_WORDMARK_VIEW_BOX = '0 0 99 21';
export const VERUNE_WORDMARK_STROKE_WIDTH = 3.05;

export interface WordmarkStrokeGlyph {
  letter: string;
  path: string;
}

export const VERUNE_GLYPHS: readonly WordmarkStrokeGlyph[] = [
  {
    letter: 'V',
    path: 'M2.6 2.5L8.7 16.4Q9.9 18.8 11.1 16.4L17.2 2.5',
  },
  {
    letter: 'e',
    path: 'M21 12.1H32.3C32.3 8.6 29.8 6.6 26.6 6.6C23.1 6.6 20.7 9.1 20.7 12.5C20.7 15.9 23.2 18.2 26.9 18.2C29.1 18.2 30.8 17.4 31.8 16.2',
  },
  {
    letter: 'r',
    path: 'M38.6 18V7.2M38.6 11.8C38.9 8.6 41.2 6.8 44.5 6.9',
  },
  {
    letter: 'u',
    path: 'M49.8 7.2V13.3C49.8 16.4 51.9 18.2 54.9 18.2C57.9 18.2 60.1 16.4 60.1 13.3V7.2M60.1 7.2V18',
  },
  {
    letter: 'n',
    path: 'M67.1 18V7.2M67.1 11.9C67.1 8.7 69.3 6.8 72.5 6.8C75.6 6.8 77.7 8.7 77.7 11.9V18',
  },
  {
    letter: 'e',
    path: 'M84.4 12.1H95.7C95.7 8.6 93.2 6.6 90 6.6C86.5 6.6 84.1 9.1 84.1 12.5C84.1 15.9 86.6 18.2 90.3 18.2C92.5 18.2 94.2 17.4 95.2 16.2',
  },
] as const;
