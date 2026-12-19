const MST_WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3] as const;

export function normalizeMst(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, '').trim();
}

export function validateVnMst(raw: string | null | undefined): boolean {
  const cleaned = normalizeMst(raw);
  if (!cleaned) return false;
  let base10: string;
  if (/^\d{10}$/.test(cleaned)) {
    base10 = cleaned;
  } else if (/^\d{10}-\d{3}$/.test(cleaned)) {
    const [head, branch] = cleaned.split('-');
    if (branch === '000') return false;
    base10 = head;
  } else {
    return false;
  }
  let total = 0;
  for (let i = 0; i < 9; i++) {
    total += Number(base10[i]) * MST_WEIGHTS[i];
  }
  const rem = total % 11;
  if (rem === 0) return false;
  const expected = 10 - rem;
  return Number(base10[9]) === expected;
}

export const isValidVnTaxCode = validateVnMst;
