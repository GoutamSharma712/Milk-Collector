/** Match server money semantics (paise integers, same rounding). */

export const PAISE_PER_RUPEE = 100;

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * PAISE_PER_RUPEE);
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE_PER_RUPEE;
}

export function milkAmountPaise(
  liters: number,
  fatReading: number,
  rupeesPerFatPointPerLiterPaise: number
): number {
  const raw = liters * fatReading * rupeesPerFatPointPerLiterPaise;
  return Math.round(raw);
}

export function paiseJson(paise: number): { paise: number; rupees: number } {
  return { paise, rupees: Math.round(paiseToRupees(paise) * 100) / 100 };
}
