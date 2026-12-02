/**
 * A product name for display. Names typed all in capitals ("THE 100 LYCHEE BOUQUET") are shown in
 * title case beside the others; any other name is shown exactly as typed. Bangla has no capitals,
 * so it is never changed.
 */
export function displayName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (letters.length < 3 || letters !== letters.toUpperCase()) return name;
  return name.toLowerCase().replace(/([a-z])/g, (c) => c.toUpperCase());
}

/**
 * The one line under a product's name: the first sentence of the description's first paragraph.
 * A paragraph that ends in a colon (it introduces a list, like the red roses' styles) ends in a
 * full stop instead, so the list stays in the full description below.
 */
export function ledeOf(description: string): string {
  const para = description.trim().split(/\n\s*\n/)[0]?.trim() ?? "";
  const sentence = para.split(/(?<=[.!?।])\s+/)[0]?.trim() ?? "";
  return sentence.replace(/:$/, ".");
}
