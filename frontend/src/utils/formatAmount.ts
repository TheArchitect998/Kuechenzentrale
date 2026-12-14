const amountFormatter = new Intl.NumberFormat("de-DE", {
  useGrouping: false,
  maximumFractionDigits: 6,
});

export function formatAmount(amount: string | null): string {
  if (amount === null) {
    return "";
  }

  return amountFormatter.format(Number(amount));
}
