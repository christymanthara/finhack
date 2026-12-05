/**
 * IBAN checks. The country table (iban-formats.json) is generated from
 * schwifty's registry by `iban_rules.py`, so the format rules match the Python
 * prototype. This file runs on the server (the guard) and in the browser (the
 * form), so both apply the same rule.
 */

import formats from "./iban-formats.json"

type Formats = Record<string, { length: number; bban: string }>
const FORMATS = formats as Formats

export function compactIban(iban: string) {
  return iban.replace(/\s+/g, "").toUpperCase()
}

/** Two-letter country code of an IBAN, or null if it cannot be read. */
export function ibanCountry(iban: string) {
  const compact = compactIban(iban)
  return /^[A-Z]{2}/.test(compact) ? compact.slice(0, 2) : null
}

/** Why an IBAN is not valid, in plain words, or null if it is valid. */
export function ibanProblem(raw: string): string | null {
  const iban = compactIban(raw)
  if (!iban) return "Enter an IBAN."
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) {
    return "An IBAN starts with 2 letters and 2 digits, then letters and digits only."
  }
  const country = iban.slice(0, 2)
  const format = FORMATS[country]
  if (!format) return `Unknown country code ${country}.`
  if (iban.length !== format.length) {
    return `${country} IBANs have ${format.length} characters, this has ${iban.length}.`
  }
  if (!new RegExp(format.bban).test(iban.slice(4))) {
    return `The account part does not follow the ${country} format.`
  }
  let remainder = 0
  for (const character of iban.slice(4) + iban.slice(0, 4)) {
    const digits =
      character >= "A" && character <= "Z"
        ? String(character.charCodeAt(0) - 55)
        : character
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
    ? null
    : "The check digits do not match: this IBAN has a typo."
}

export function ibanIsValid(iban: string) {
  return ibanProblem(iban) === null
}
