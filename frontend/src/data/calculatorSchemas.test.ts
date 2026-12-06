import { describe, expect, it } from "vitest";
import { ELECTRONICS_CALCULATORS, UNIT_CONVERTER_OPTIONS, getCalculatorGuidance } from "./calculatorSchemas";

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

  it("includes all 11 basic electronics tools and 10 battery calculations", () => {
    const basic = ELECTRONICS_CALCULATORS.filter((c) => c.category === "Basic Electronics");
    const battery = ELECTRONICS_CALCULATORS.filter((c) => c.category === "Battery Calculations");
    const power = ELECTRONICS_CALCULATORS.filter((c) => c.category === "Power Supply");
    const embedded = ELECTRONICS_CALCULATORS.filter((c) => c.category === "Embedded Circuits");
    expect(basic.length).toBe(11);
    expect(battery.length).toBe(10);
    expect(power.length).toBe(8);
    expect(embedded.length).toBe(12);
  });

  it("provides required parameters and expected outputs guidance for every calculator", () => {
    for (const calc of ELECTRONICS_CALCULATORS) {
      const g = getCalculatorGuidance(calc);
      expect(g.requiredRule.length).toBeGreaterThan(5);
      expect(g.expectedOutputs.length).toBeGreaterThan(0);
    }
    const ohm = ELECTRONICS_CALCULATORS.find((c) => c.id === "ohms_law")!;
    expect(getCalculatorGuidance(ohm).requiredRule).toContain("any 2");
  });
});
