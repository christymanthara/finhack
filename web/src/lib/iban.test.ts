import { describe, expect, test } from "vitest"
import { compactIban, ibanCountry, ibanIsValid, ibanProblem } from "./iban"
import { classifyObpAnswer, obpIbanDirectory } from "./obp"

describe("IBAN format", () => {
  test("valid IBANs pass, with spaces and lowercase", () => {
    for (const iban of [
      "IT60X0542811101000000123456",
      "IT60 X054 2811 1010 0000 0123 456",
      "de89370400440532013000",
      "GB82WEST12345698765432",
    ]) {
      expect(ibanIsValid(iban), iban).toBe(true)
    }
  })

  test("wrong check digits, wrong length, wrong shape and unknown countries fail", () => {
    expect(ibanProblem("IT60X0542811101000000123457")).toMatch(/check digits/)
    expect(ibanProblem("DE89370400440532013001")).toMatch(/check digits/)
    expect(ibanProblem("IT60")).toMatch(/starts with 2 letters/)
    expect(ibanProblem("NOTANIBAN123")).toMatch(/starts with 2 letters/)
    expect(ibanProblem("XX0012345678901234")).toMatch(/Unknown country/)
    expect(ibanProblem("IT60X054281110100000012345")).toMatch(/27 characters/)
    expect(ibanProblem("")).toMatch(/Enter an IBAN/)
    for (const bad of ["", "NOTANIBAN123", "IT60", "12345678901234567890"]) {
      expect(ibanIsValid(bad), bad).toBe(false)
    }
  })

  test("country and compact form", () => {
    expect(ibanCountry("de89 3704 0044 0532 0130 00")).toBe("DE")
    expect(ibanCountry("12")).toBeNull()
    expect(compactIban(" it60 x054 ")).toBe("IT60X054")
  })
})

describe("OBP answers", () => {
  test("are read as exists, missing or unknown", () => {
    expect(classifyObpAnswer(200, "{}")).toBe(true)
    expect(classifyObpAnswer(400, "OBP-20019: no owner view")).toBe(true)
    expect(classifyObpAnswer(404, "OBP-30073: Bank Account not found")).toBe(false)
    expect(classifyObpAnswer(401, "login")).toBeNull()
    expect(classifyObpAnswer(500, "boom")).toBeNull()
    expect(classifyObpAnswer(404, "something else")).toBeNull()
  })

  test("a network error is unknown, and the request names the IBAN routing", async () => {
    const seen: unknown[] = []
    const ok = obpIbanDirectory(async (body) => {
      seen.push(body)
      return { status: 404, message: "OBP-30073" }
    })
    expect(await ok.exists("de89 3704 0044 0532 0130 00")).toBe(false)
    expect(seen[0]).toEqual({
      account_routing: { scheme: "IBAN", address: "DE89370400440532013000" },
    })
    const broken = obpIbanDirectory(async () => {
      throw new Error("network down")
    })
    expect(await broken.exists("DE89370400440532013000")).toBeNull()
  })
})
