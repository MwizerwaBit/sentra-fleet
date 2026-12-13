/**
 * Plate numbers are the vehicle's tag on the map and in lists.
 * Rwanda format (3 letters, 3 digits, 1 letter) is written "RAD 123 A" whatever the input spacing;
 * other formats (government, foreign, 24 V trucks from neighbours) are kept, upper-cased.
 */
export function normalizePlate(input: string): string {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = compact.match(/^([A-Z]{2,3})(\d{3})([A-Z])$/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : input.toUpperCase().replace(/\s+/g, " ").trim();
}
