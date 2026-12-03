// Amounts are stored as integers in minor units (paise/cents)
export function formatMoney(minorUnits, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(minorUnits / 100);
}