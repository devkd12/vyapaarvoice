export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return paise / 100;
}

export function formatINR(
  paise: number,
  options?: { showDecimals?: boolean; includeSign?: boolean }
): string {
  const rupees = paiseToRupees(paise);
  const absRupees = Math.abs(rupees);
  const hasFraction = Math.round(Math.abs(paise)) % 100 !== 0;
  const showDecimals = options?.showDecimals ?? hasFraction;

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(absRupees);

  const prefix =
    paise < 0 ? '-₹' : options?.includeSign && paise > 0 ? '+₹' : '₹';
  return `${prefix}${formatted}`;
}

export function formatStock(qty: number, unit: string): string {
  const cleanQty = Number.isInteger(qty)
    ? qty.toString()
    : Number(qty.toFixed(2)).toString();
  return `${cleanQty} ${unit}`.trim();
}
