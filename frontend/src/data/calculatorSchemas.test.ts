import { describe, expect, it } from "vitest";
import { ELECTRONICS_CALCULATORS, UNIT_CONVERTER_OPTIONS } from "./calculatorSchemas";

describe("ElectroDesk Calculator Schemas", () => {
  it("contains all required calculator categories", () => {
    const categories = new Set(ELECTRONICS_CALCULATORS.map((c) => c.category));
    expect(categories.has("Basic Electronics")).toBe(true);
    expect(categories.has("Resistor Tools")).toBe(true);
    expect(categories.has("Battery Calculations")).toBe(true);
    expect(categories.has("Power Supply")).toBe(true);
    expect(categories.has("Embedded Circuits")).toBe(true);
  });

  it("supports all 12 unit conversion quantities", () => {
    expect(Object.keys(UNIT_CONVERTER_OPTIONS).length).toBe(12);
    expect(UNIT_CONVERTER_OPTIONS.temperature).toEqual(["C", "F", "K"]);
  });
});
