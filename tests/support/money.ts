/** 245075 -> "$2,450.75", matching what the UI renders with en-CA formatting. */
export const formatCad = (cents: number): string =>
  (cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });

export const dollars = (amount: number): number => Math.round(amount * 100);
