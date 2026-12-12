/**
 * Arabic-aware search normalisation (FR-011). The same function builds `product.search_text`
 * and normalises the customer's query, so both sides are compared in the same form:
 * - diacritics (tashkeel) and tatweel removed
 * - أ إ آ ٱ -> ا,  ة -> ه,  ى -> ي
 * - Arabic-Indic digits -> 0-9, Latin letters lower-case
 * - every other character (punctuation, `_`, `%`) becomes a space, so a query can never
 *   contain a LIKE wildcard
 */
const DIACRITICS = /[ً-ٰٟـ]/g;
const ARABIC_INDIC_DIGITS = /[٠-٩]/g;
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]+/gu;

export function normaliseSearchText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(ARABIC_INDIC_DIGITS, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(NOT_LETTER_OR_DIGIT, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** The value stored in `product.search_text`: name and code, both normalised. */
export function buildProductSearchText(nameAr: string, productCode: string): string {
  return `${normaliseSearchText(nameAr)} ${normaliseSearchText(productCode)}`.trim();
}
