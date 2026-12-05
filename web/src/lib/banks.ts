/**
 * The two room banks (#43). Both exist on the Open Bank Project sandbox before
 * anyone scans; a scan opens an account at one of them and never a bank.
 * Sentry is attached in our app to one bank id: Open Bank Project does not
 * know which bank has the guard.
 */

import { ibanIsValid } from "./iban"

export type RoomBank = { id: string; name: string; sentry: boolean }

export const BANKS: readonly RoomBank[] = [
  { id: "keen-cygnus-nightingale-5c32", name: "Keen Cygnus Nightingale Bank", sentry: true },
  { id: "umber-fontis-turtle-c1e9", name: "Umber Fontis Turtle Bank", sentry: false },
]

export const SENTRY_BANK = BANKS.find((bank) => bank.sentry)!
export const OPEN_BANK = BANKS.find((bank) => !bank.sentry)!

export function bankById(id: string) {
  return BANKS.find((bank) => bank.id === id)
}

export function visitPath(bankId: string) {
  return `/visit/${bankId}`
}

type RandomDigits = (length: number) => string

const cryptoDigits: RandomDigits = (length) => {
  const bytes = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(bytes, (byte) => byte % 10).join("")
}

/** A valid German IBAN (DE, 2 check digits, 8-digit bank code, 10-digit account). */
export function randomGermanIban(digits: RandomDigits = cryptoDigits) {
  const bban = digits(18)
  // check digits: 98 - (BBAN + "DE00" as digits) mod 97
  let remainder = 0
  for (const digit of bban + "131400") remainder = (remainder * 10 + Number(digit)) % 97
  const check = String(98 - remainder).padStart(2, "0")
  const iban = `DE${check}${bban}`
  if (!ibanIsValid(iban)) throw new Error("generated an invalid IBAN")
  return iban
}

const ADJECTIVES = ["Quiet", "Brisk", "Amber", "Lucky", "Plain", "Merry", "Steady", "Bright"]
const NOUNS = ["Heron", "Otter", "Lantern", "Pebble", "Comet", "Maple", "Ferry", "Kettle"]

/** A label like "Amber Otter 42" for the account. */
export function randomLabel(digits: RandomDigits = cryptoDigits) {
  const pick = <T,>(list: readonly T[]) => list[Number(digits(3)) % list.length]
  return `${pick(ADJECTIVES)} ${pick(NOUNS)} ${digits(2)}`
}

/** The product code sent with a new account. */
export const PRODUCT_CODE = "SENTRY_VISITOR"
