export interface CalcResult {
  calc_type: string;
  category: string;
  title: string;
  formula: string;
  steps: string[];
  outputs: Record<string, unknown>;
  explanation: string;
  assumptions?: string[];
}

export const UNIT_MULTIPLIERS: Record<string, Record<string, number>> = {
  voltage: { nV: 1e-9, uV: 1e-6, mV: 1e-3, V: 1.0, kV: 1e3 },
  current: { pA: 1e-12, nA: 1e-9, uA: 1e-6, mA: 1e-3, A: 1.0, kA: 1e3 },
  resistance: { mOhm: 1e-3, Ohm: 1.0, kOhm: 1e3, MOhm: 1e6, GOhm: 1e9 },
  capacitance: { pF: 1e-12, nF: 1e-9, uF: 1e-6, mF: 1e-3, F: 1.0 },
  inductance: { nH: 1e-9, uH: 1e-6, mH: 1e-3, H: 1.0 },
  power: { uW: 1e-6, mW: 1e-3, W: 1.0, kW: 1e3 },
  frequency: { Hz: 1.0, kHz: 1e3, MHz: 1e6, GHz: 1e9 },
  time: { ns: 1e-9, us: 1e-6, ms: 1e-3, s: 1.0, min: 60.0, hr: 3600.0 },
  energy: { mJ: 1e-3, J: 1.0, kJ: 1e3, mWh: 3.6, Wh: 3600.0, kWh: 3.6e6 },
  length: { um: 1e-6, mm: 1e-3, cm: 1e-2, m: 1.0, mil: 2.54e-5, inch: 0.0254 },
  pcb_dimension: { um: 1e-6, mm: 1e-3, mil: 2.54e-5, inch: 0.0254 },
};

const E6_SERIES = [1.0, 1.5, 2.2, 3.3, 4.7, 6.8];
const E12_SERIES = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
const E24_SERIES = [
  1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
  3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
];
const E96_SERIES = [
  1.0, 1.02, 1.05, 1.07, 1.1, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.3,
  1.33, 1.37, 1.4, 1.43, 1.47, 1.5, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74,
  1.78, 1.82, 1.87, 1.91, 1.96, 2.0, 2.05, 2.1, 2.15, 2.21, 2.26, 2.32,
  2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.8, 2.87, 2.94, 3.01, 3.09,
  3.16, 3.24, 3.32, 3.4, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12,
  4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49,
  5.62, 5.76, 5.9, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32,
  7.5, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76,
];

const E_SERIES_MAP: Record<string, [number[], number]> = {
  E6: [E6_SERIES, 20.0],
  E12: [E12_SERIES, 10.0],
  E24: [E24_SERIES, 5.0],
  E96: [E96_SERIES, 1.0],
};

const RESISTOR_DIGITS: Record<string, number> = {
  black: 0, brown: 1, red: 2, orange: 3, yellow: 4,
  green: 5, blue: 6, violet: 7, grey: 8, white: 9,
};

const RESISTOR_MULTIPLIERS: Record<string, number> = {
  black: 1, brown: 10, red: 100, orange: 1000, yellow: 10000,
  green: 100000, blue: 1000000, violet: 10000000,
  grey: 100000000, white: 1000000000, gold: 0.1, silver: 0.01,
};

const RESISTOR_TOLERANCE: Record<string, number> = {
  brown: 1.0, red: 2.0, green: 0.5, blue: 0.25, violet: 0.1,
  grey: 0.05, gold: 5.0, silver: 10.0, none: 20.0,
};

const RESISTOR_TEMPCO: Record<string, number> = {
  black: 250, brown: 100, red: 50, orange: 15, yellow: 25, blue: 10, violet: 5,
};

interface BatteryChem {
  label: string;
  nominalV: number;
  fullV: number;
  cutoffV: number;
  dod: number;
  dischargeEff: number;
  chargeFactor: number;
}

const BATTERY_CHEMISTRIES: Record<string, BatteryChem> = {
  "li-ion": {
    label: "Li-ion (18650 / NMC)",
    nominalV: 3.7, fullV: 4.2, cutoffV: 3.0, dod: 0.85, dischargeEff: 0.90, chargeFactor: 1.20,
  },
  lipo: {
    label: "LiPo (Lithium Polymer)",
    nominalV: 3.7, fullV: 4.2, cutoffV: 3.2, dod: 0.80, dischargeEff: 0.90, chargeFactor: 1.18,
  },
  lifepo4: {
    label: "LiFePO4 (LFP)",
    nominalV: 3.2, fullV: 3.65, cutoffV: 2.5, dod: 0.90, dischargeEff: 0.94, chargeFactor: 1.12,
  },
  "lead-acid": {
    label: "Lead-Acid (SLA / AGM)",
    nominalV: 12.0, fullV: 12.7, cutoffV: 10.5, dod: 0.50, dischargeEff: 0.80, chargeFactor: 1.35,
  },
};

function round(val: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function fmtNum(val: number, sig = 4): string {
  return Number(val.toPrecision(sig)).toString();
}

export function toSi(value: number, unit: string, quantity: string): number {
  const table = UNIT_MULTIPLIERS[quantity];
  if (!table || !(unit in table)) {
    throw new Error(`Unsupported unit '${unit}' for quantity '${quantity}'`);
  }
  return Number(value) * table[unit];
}

export function fromSi(valueSi: number, unit: string, quantity: string): number {
  const table = UNIT_MULTIPLIERS[quantity];
  if (!table || !(unit in table)) {
    throw new Error(`Unsupported unit '${unit}' for quantity '${quantity}'`);
  }
  return Number(valueSi) / table[unit];
}

export function formatSiResistance(ohms: number): string {
  if (ohms >= 1e6) return `${fmtNum(ohms / 1e6)} MOhm`;
  if (ohms >= 1e3) return `${fmtNum(ohms / 1e3)} kOhm`;
  if (ohms < 1.0) return `${fmtNum(ohms * 1e3)} mOhm`;
  return `${fmtNum(ohms)} Ohm`;
}

export function formatSiCapacitance(farads: number): string {
  if (farads >= 1e-3) return `${fmtNum(farads * 1e3)} mF`;
  if (farads >= 1e-6) return `${fmtNum(farads * 1e6)} uF`;
  if (farads >= 1e-9) return `${fmtNum(farads * 1e9)} nF`;
  return `${fmtNum(farads * 1e12)} pF`;
}

export function formatSiFrequency(hz: number): string {
  if (hz >= 1e6) return `${fmtNum(hz / 1e6)} MHz`;
  if (hz >= 1e3) return `${fmtNum(hz / 1e3)} kHz`;
  return `${fmtNum(hz)} Hz`;
}

export function nearestStandardResistor(
  targetOhms: number,
  series = "E24"
): [number, number] {
  if (targetOhms <= 0) throw new Error("Target resistance must be positive");
  const [baseList, defaultTol] =
    E_SERIES_MAP[series.toUpperCase()] || [E24_SERIES, 5.0];
  const exponent = Math.floor(Math.log10(targetOhms));
  const candidates: number[] = [];
  for (const exp of [exponent - 1, exponent, exponent + 1]) {
    const scale = 10 ** exp;
    for (const val of baseList) {
      candidates.push(val * scale);
    }
  }
  let best = candidates[0];
  let bestDiff = Math.abs(best - targetOhms);
  for (const c of candidates) {
    const d = Math.abs(c - targetOhms);
    if (d < bestDiff) {
      best = c;
      bestDiff = d;
    }
  }
  return [round(best, 6), defaultTol];
}

function requirePos(val: unknown, name: string): number {
  const num = Number(val);
  if (val === undefined || val === null || val === "" || !Number.isFinite(num) || num <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
  return num;
}

function requireNonNeg(val: unknown, name: string): number {
  const num = Number(val);
  if (val === undefined || val === null || val === "" || !Number.isFinite(num) || num < 0) {
    throw new Error(`${name} must be non-negative`);
  }
  return num;
}

function requireFinite(val: unknown, name: string): number {
  const num = Number(val);
  if (val === undefined || val === null || val === "" || !Number.isFinite(num)) {
    throw new Error(`${name} must be a valid number`);
  }
  return num;
}

function parseNumberList(raw: unknown): number[] {
  const parts = Array.isArray(raw)
    ? raw.map((x) => String(x).trim()).filter(Boolean)
    : String(raw ?? "")
        .replace(/;/g, ",")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
  if (!parts.length) throw new Error("Provide at least one positive value.");
  return parts.map((x) => {
    const n = Number(x);
    if (!Number.isFinite(n)) throw new Error(`Invalid numeric value '${x}'`);
    return n;
  });
}

function getChem(name: unknown): BatteryChem {
  const key = String(name ?? "li-ion").trim().toLowerCase();
  const chem = BATTERY_CHEMISTRIES[key];
  if (!chem) {
    throw new Error(
      `Unsupported battery chemistry '${name}'. Choose from: li-ion, lipo, lifepo4, lead-acid.`
    );
  }
  return chem;
}

export function runCalculation(
  calcType: string,
  inputs: Record<string, any>
): CalcResult {
  const handlers: Record<string, (inp: Record<string, any>) => CalcResult> = {
    ohms_law: calcOhmsLaw,
    voltage: calcVoltage,
    current: calcCurrent,
    resistance: calcResistance,
    power: calcPower,
    series_resistance: calcSeriesResistance,
    parallel_resistance: calcParallelResistance,
    series_capacitance: calcSeriesCapacitance,
    parallel_capacitance: calcParallelCapacitance,
    series_inductance: calcSeriesInductance,
    led_resistor: calcLedResistor,
    resistor_color_to_value: calcResistorColorToValue,
    resistor_value_to_color: calcResistorValueToColor,
    e_series_lookup: calcESeriesLookup,
    battery_backup_time: calcBatteryBackupTime,
    battery_capacity: calcBatteryCapacity,
    battery_energy_wh: calcBatteryEnergyWh,
    series_battery: calcSeriesBattery,
    parallel_battery: calcParallelBattery,
    battery_discharge_current: calcBatteryDischargeCurrent,
    battery_c_rating: calcBatteryCRating,
    battery_runtime: calcBatteryRuntime,
    dc_load_power: calcDcLoadPower,
    battery_charge_time: calcBatteryChargeTime,
    linear_reg_dissipation: calcLinearRegDissipation,
    ldo_thermal: calcLdoThermal,
    buck_converter: calcBuckConverter,
    boost_converter: calcBoostConverter,
    psu_current_req: calcPsuCurrentReq,
    voltage_regulation: calcVoltageRegulation,
    heat_dissipation: calcHeatDissipation,
    series_parallel_power: calcSeriesParallelPower,
    voltage_divider: calcVoltageDivider,
    pullup_resistor: calcPullupResistor,
    pulldown_resistor: calcPulldownResistor,
    rc_time_constant: calcRcTimeConstant,
    rc_lowpass: (inp) => calcRcFilter({ ...inp, filter_kind: "lowpass" }),
    rc_highpass: (inp) => calcRcFilter({ ...inp, filter_kind: "highpass" }),
    mosfet_gate_resistor: calcMosfetGateResistor,
    bjt_base_resistor: calcBjtBaseResistor,
    relay_driver: calcRelayDriver,
    transistor_switching: calcTransistorSwitching,
    adc_scaling: calcAdcScaling,
    pwm_calculator: calcPwmCalculator,
    unit_convert: calcUnitConvert,
  };
  const fn = handlers[calcType];
  if (!fn) throw new Error(`Unknown calculation type: ${calcType}`);
  return fn(inputs);
}

function hasVal(v: unknown): boolean {
  return v !== undefined && v !== null && v !== "";
}

function calcOhmsLaw(inp: Record<string, any>): CalcResult {
  let vSi = hasVal(inp.voltage) ? toSi(requireFinite(inp.voltage, "Voltage"), inp.voltage_unit || "V", "voltage") : null;
  let iSi = hasVal(inp.current) ? toSi(requireFinite(inp.current, "Current"), inp.current_unit || "A", "current") : null;
  let rSi = hasVal(inp.resistance) ? toSi(requireFinite(inp.resistance, "Resistance"), inp.resistance_unit || "Ohm", "resistance") : null;
  let pSi = hasVal(inp.power) ? toSi(requireFinite(inp.power, "Power"), inp.power_unit || "W", "power") : null;

  const knownCount = [vSi, iSi, rSi, pSi].filter((x) => x !== null).length;
  if (knownCount < 2) {
    throw new Error("Provide at least two electrical quantities among Voltage, Current, Resistance, and Power.");
  }

  let steps: string[] = [];
  if (vSi !== null && iSi !== null) {
    requirePos(iSi, "Current");
    rSi = vSi / iSi;
    pSi = vSi * iSi;
    steps = [`R = V / I = ${fmtNum(vSi, 6)} V / ${fmtNum(iSi, 6)} A = ${fmtNum(rSi, 6)} Ohm`, `P = V * I = ${fmtNum(pSi, 6)} W`];
  } else if (vSi !== null && rSi !== null) {
    requirePos(rSi, "Resistance");
    iSi = vSi / rSi;
    pSi = (vSi ** 2) / rSi;
    steps = [`I = V / R = ${fmtNum(vSi, 6)} V / ${fmtNum(rSi, 6)} Ohm = ${fmtNum(iSi, 6)} A`, `P = V^2 / R = ${fmtNum(pSi, 6)} W`];
  } else if (iSi !== null && rSi !== null) {
    requireNonNeg(rSi, "Resistance");
    vSi = iSi * rSi;
    pSi = (iSi ** 2) * rSi;
    steps = [`V = I * R = ${fmtNum(iSi, 6)} A * ${fmtNum(rSi, 6)} Ohm = ${fmtNum(vSi, 6)} V`, `P = I^2 * R = ${fmtNum(pSi, 6)} W`];
  } else if (pSi !== null && vSi !== null) {
    requirePos(vSi, "Voltage");
    iSi = pSi / vSi;
    rSi = pSi > 0 ? (vSi ** 2) / pSi : Number.POSITIVE_INFINITY;
    steps = [`I = P / V = ${fmtNum(iSi, 6)} A`, `R = V^2 / P = ${fmtNum(rSi, 6)} Ohm`];
  } else if (pSi !== null && iSi !== null) {
    requirePos(iSi, "Current");
    vSi = pSi / iSi;
    rSi = pSi / (iSi ** 2);
    steps = [`V = P / I = ${fmtNum(vSi, 6)} V`, `R = P / I^2 = ${fmtNum(rSi, 6)} Ohm`];
  } else if (pSi !== null && rSi !== null) {
    requirePos(rSi, "Resistance");
    requireNonNeg(pSi, "Power");
    vSi = Math.sqrt(pSi * rSi);
    iSi = Math.sqrt(pSi / rSi);
    steps = [`V = sqrt(P * R) = ${fmtNum(vSi, 6)} V`, `I = sqrt(P / R) = ${fmtNum(iSi, 6)} A`];
  }

  return {
    calc_type: "ohms_law",
    category: "Basic Electronics",
    title: "Ohm's Law & Power",
    formula: "V = I * R,  P = V * I = I^2 * R = V^2 / R",
    steps,
    outputs: {
      voltage_V: round(vSi!, 6),
      current_A: round(iSi!, 6),
      current_mA: round(iSi! * 1e3, 4),
      resistance_Ohm: round(rSi!, 6),
      resistance_formatted: formatSiResistance(rSi!),
      power_W: round(pSi!, 6),
      power_mW: round(pSi! * 1e3, 4),
    },
    explanation: "Ohm's law relates voltage, current, and resistance in a linear resistive element, while Joule's law determines power dissipation.",
  };
}

function calcVoltage(inp: Record<string, any>): CalcResult {
  const iSi = toSi(requireNonNeg(inp.current, "Current"), inp.current_unit || "A", "current");
  const rSi = toSi(requireNonNeg(inp.resistance, "Resistance"), inp.resistance_unit || "Ohm", "resistance");
  const vSi = iSi * rSi;
  return {
    calc_type: "voltage",
    category: "Basic Electronics",
    title: "Voltage Calculation",
    formula: "V = I * R",
    steps: [`I = ${fmtNum(iSi, 6)} A`, `R = ${fmtNum(rSi, 6)} Ohm`, `V = ${fmtNum(vSi, 6)} V`],
    outputs: { voltage_V: round(vSi, 6), voltage_mV: round(vSi * 1e3, 4) },
    explanation: "Calculates the voltage drop across a resistive element carrying current I.",
  };
}

function calcCurrent(inp: Record<string, any>): CalcResult {
  const vSi = toSi(requireFinite(inp.voltage, "Voltage"), inp.voltage_unit || "V", "voltage");
  const rSi = toSi(requirePos(inp.resistance, "Resistance"), inp.resistance_unit || "Ohm", "resistance");
  const iSi = vSi / rSi;
  return {
    calc_type: "current",
    category: "Basic Electronics",
    title: "Current Calculation",
    formula: "I = V / R",
    steps: [`V = ${fmtNum(vSi, 6)} V`, `R = ${fmtNum(rSi, 6)} Ohm`, `I = ${fmtNum(iSi, 6)} A`],
    outputs: { current_A: round(iSi, 6), current_mA: round(iSi * 1e3, 4), current_uA: round(iSi * 1e6, 2) },
    explanation: "Computes steady-state DC current flowing through resistance R under potential difference V.",
  };
}

function calcResistance(inp: Record<string, any>): CalcResult {
  const vSi = toSi(requireFinite(inp.voltage, "Voltage"), inp.voltage_unit || "V", "voltage");
  const iSi = toSi(requirePos(inp.current, "Current"), inp.current_unit || "A", "current");
  const rSi = vSi / iSi;
  const [stdR] = nearestStandardResistor(Math.abs(rSi), "E24");
  return {
    calc_type: "resistance",
    category: "Basic Electronics",
    title: "Resistance Calculation",
    formula: "R = V / I",
    steps: [`V = ${fmtNum(vSi, 6)} V`, `I = ${fmtNum(iSi, 6)} A`, `R = ${fmtNum(rSi, 6)} Ohm`, `Nearest E24: ${formatSiResistance(stdR)}`],
    outputs: {
      resistance_Ohm: round(rSi, 6),
      resistance_formatted: formatSiResistance(rSi),
      nearest_E24_Ohm: stdR,
      nearest_E24_formatted: formatSiResistance(stdR),
    },
    explanation: "Computes required resistance and identifies the closest E24 standard resistor value.",
  };
}

function calcPower(inp: Record<string, any>): CalcResult {
  const vSi = toSi(requireFinite(inp.voltage, "Voltage"), inp.voltage_unit || "V", "voltage");
  const iSi = toSi(requireFinite(inp.current, "Current"), inp.current_unit || "A", "current");
  const pSi = vSi * iSi;
  return {
    calc_type: "power",
    category: "Basic Electronics",
    title: "Electrical Power Calculation",
    formula: "P = V * I",
    steps: [`V = ${fmtNum(vSi, 6)} V`, `I = ${fmtNum(iSi, 6)} A`, `P = ${fmtNum(pSi, 6)} W`],
    outputs: { power_W: round(pSi, 6), power_mW: round(pSi * 1e3, 4) },
    explanation: "Computes instantaneous/DC electrical power P = V * I. Size components for at least 2x steady-state dissipation.",
  };
}

function calcSeriesResistance(inp: Record<string, any>): CalcResult {
  const unit = inp.unit || "Ohm";
  const vals = parseNumberList(inp.values).map((v) => requireNonNeg(toSi(v, unit, "resistance"), "Resistor"));
  const total = vals.reduce((a, b) => a + b, 0);
  return {
    calc_type: "series_resistance",
    category: "Basic Electronics",
    title: "Series Resistance",
    formula: "R_total = R1 + R2 + ... + Rn",
    steps: [`Converted values (Ohm): ${vals.map((v) => round(v, 4)).join(", ")}`, `R_total = ${fmtNum(total, 6)} Ohm`],
    outputs: { total_resistance_Ohm: round(total, 6), formatted: formatSiResistance(total) },
    explanation: "Resistances in series add directly because the same current traverses every resistor.",
  };
}

function calcParallelResistance(inp: Record<string, any>): CalcResult {
  const unit = inp.unit || "Ohm";
  const vals = parseNumberList(inp.values).map((v) => requirePos(toSi(v, unit, "resistance"), "Resistor"));
  const invSum = vals.reduce((a, b) => a + 1.0 / b, 0);
  const total = 1.0 / invSum;
  return {
    calc_type: "parallel_resistance",
    category: "Basic Electronics",
    title: "Parallel Resistance",
    formula: "1 / R_total = 1/R1 + 1/R2 + ... + 1/Rn",
    steps: [`Conductance sum = ${fmtNum(invSum, 6)} S`, `R_total = ${fmtNum(total, 6)} Ohm`],
    outputs: { total_resistance_Ohm: round(total, 6), formatted: formatSiResistance(total) },
    explanation: "Total parallel resistance is always less than the smallest individual branch resistance.",
  };
}

function calcSeriesCapacitance(inp: Record<string, any>): CalcResult {
  const unit = inp.unit || "uF";
  const vals = parseNumberList(inp.values).map((v) => requirePos(toSi(v, unit, "capacitance"), "Capacitor"));
  const invSum = vals.reduce((a, b) => a + 1.0 / b, 0);
  const total = 1.0 / invSum;
  return {
    calc_type: "series_capacitance",
    category: "Basic Electronics",
    title: "Series Capacitance",
    formula: "1 / C_total = 1/C1 + 1/C2 + ... + 1/Cn",
    steps: [`C_total = ${total.toExponential(4)} F (${formatSiCapacitance(total)})`],
    outputs: { total_capacitance_F: total, total_capacitance_uF: round(total * 1e6, 6), formatted: formatSiCapacitance(total) },
    explanation: "Capacitors in series combine reciprocally like parallel resistors, increasing effective voltage rating when balanced.",
  };
}

function calcParallelCapacitance(inp: Record<string, any>): CalcResult {
  const unit = inp.unit || "uF";
  const vals = parseNumberList(inp.values).map((v) => requireNonNeg(toSi(v, unit, "capacitance"), "Capacitor"));
  const total = vals.reduce((a, b) => a + b, 0);
  return {
    calc_type: "parallel_capacitance",
    category: "Basic Electronics",
    title: "Parallel Capacitance",
    formula: "C_total = C1 + C2 + ... + Cn",
    steps: [`C_total = ${total.toExponential(4)} F (${formatSiCapacitance(total)})`],
    outputs: { total_capacitance_F: total, total_capacitance_uF: round(total * 1e6, 6), formatted: formatSiCapacitance(total) },
    explanation: "Parallel capacitors share the same voltage and sum their charge storage capacities.",
  };
}

function calcSeriesInductance(inp: Record<string, any>): CalcResult {
  const unit = inp.unit || "uH";
  const vals = parseNumberList(inp.values).map((v) => requireNonNeg(toSi(v, unit, "inductance"), "Inductor"));
  const total = vals.reduce((a, b) => a + b, 0);
  return {
    calc_type: "series_inductance",
    category: "Basic Electronics",
    title: "Series Inductance (Uncoupled)",
    formula: "L_total = L1 + L2 + ... + Ln  (M = 0)",
    steps: [`L_total = ${total.toExponential(4)} H (${fmtNum(total * 1e6)} uH)`],
    outputs: { total_inductance_H: total, total_inductance_uH: round(total * 1e6, 6), total_inductance_mH: round(total * 1e3, 6) },
    explanation: "Assumes zero mutual magnetic coupling between inductors placed in series.",
  };
}

function calcLedResistor(inp: Record<string, any>): CalcResult {
  const vSupply = requirePos(toSi(requireFinite(inp.supply_voltage, "Supply voltage"), inp.supply_unit || "V", "voltage"), "Supply voltage");
  const vLed = requireNonNeg(toSi(requireFinite(inp.led_forward_voltage, "LED forward voltage"), inp.led_voltage_unit || "V", "voltage"), "LED forward voltage");
  const iLed = requirePos(toSi(requireFinite(inp.led_current, "LED current"), inp.current_unit || "mA", "current"), "LED current");
  const ledCount = Math.trunc(Number(inp.led_series_count ?? 1));
  if (ledCount < 1) throw new Error("LED series count must be >= 1");
  const totalVf = vLed * ledCount;
  if (vSupply <= totalVf) {
    throw new Error(`Supply voltage (${vSupply.toFixed(2)} V) must exceed total LED forward voltage (${totalVf.toFixed(2)} V).`);
  }

  const vDrop = vSupply - totalVf;
  const rExact = vDrop / iLed;
  const [rStd] = nearestStandardResistor(rExact, inp.series || "E24");
  const iActual = vDrop / rStd;
  const pRes = (iActual ** 2) * rStd;
  const recRating = pRes * 2 <= 0.125 ? 0.125 : pRes * 2 <= 0.25 ? 0.25 : pRes * 2 <= 0.5 ? 0.5 : pRes * 2 <= 1.0 ? 1.0 : 2.0;

  return {
    calc_type: "led_resistor",
    category: "Basic Electronics",
    title: "LED Current Limiting Resistor",
    formula: "R = (V_supply - N * V_f) / I_f,   P_R = I_actual^2 * R",
    steps: [
      `Total LED forward drop = ${ledCount} * ${vLed.toFixed(3)} V = ${totalVf.toFixed(3)} V`,
      `Resistor voltage drop = ${vSupply.toFixed(3)} - ${totalVf.toFixed(3)} = ${vDrop.toFixed(3)} V`,
      `R_exact = ${rExact.toFixed(2)} Ohm -> Nearest E24: ${formatSiResistance(rStd)}`,
      `Actual LED current = ${(iActual * 1e3).toFixed(2)} mA, Resistor power = ${(pRes * 1e3).toFixed(2)} mW -> >= ${recRating} W`,
    ],
    outputs: {
      exact_resistance_Ohm: round(rExact, 3),
      standard_resistance_Ohm: rStd,
      standard_resistance_formatted: formatSiResistance(rStd),
      actual_led_current_mA: round(iActual * 1e3, 3),
      resistor_power_mW: round(pRes * 1e3, 3),
      recommended_wattage_W: recRating,
    },
    explanation: "Sizes the series current-limiting resistor and ensures at least 2x thermal derating on resistor wattage.",
  };
}

function calcResistorColorToValue(inp: Record<string, any>): CalcResult {
  const bands = Array.isArray(inp.bands) ? inp.bands.map((b: unknown) => String(b).trim().toLowerCase()) : [];
  if (![3, 4, 5, 6].includes(bands.length)) {
    throw new Error("Resistor must have 3, 4, 5, or 6 color bands.");
  }

  let ohms = 0;
  let tol = 20.0;
  let tempco: number | null = null;

  if (bands.length === 3 || bands.length === 4) {
    const d1 = RESISTOR_DIGITS[bands[0]];
    const d2 = RESISTOR_DIGITS[bands[1]];
    const mult = RESISTOR_MULTIPLIERS[bands[2]];
    tol = bands.length === 3 ? 20.0 : RESISTOR_TOLERANCE[bands[3]];
    if (d1 === undefined || d2 === undefined || mult === undefined || tol === undefined) {
      throw new Error("Invalid color band selection for 3/4-band resistor.");
    }
    ohms = (d1 * 10 + d2) * mult;
  } else {
    const d1 = RESISTOR_DIGITS[bands[0]];
    const d2 = RESISTOR_DIGITS[bands[1]];
    const d3 = RESISTOR_DIGITS[bands[2]];
    const mult = RESISTOR_MULTIPLIERS[bands[3]];
    tol = RESISTOR_TOLERANCE[bands[4]];
    if (d1 === undefined || d2 === undefined || d3 === undefined || mult === undefined || tol === undefined) {
      throw new Error("Invalid color band selection for 5/6-band resistor.");
    }
    ohms = (d1 * 100 + d2 * 10 + d3) * mult;
    if (bands.length === 6) {
      tempco = RESISTOR_TEMPCO[bands[5]] ?? null;
      if (tempco === null) throw new Error("Invalid temperature coefficient (6th) band color.");
    }
  }

  const minOhm = ohms * (1 - tol / 100.0);
  const maxOhm = ohms * (1 + tol / 100.0);
  const steps = [
    `Bands: ${bands.join(" -> ")}`,
    `Nominal Resistance: ${formatSiResistance(ohms)} (${ohms} Ohm)`,
    `Tolerance: ±${tol}% (${formatSiResistance(minOhm)} to ${formatSiResistance(maxOhm)})`,
  ];
  if (tempco !== null) steps.push(`TempCo: ${tempco} ppm/K`);

  return {
    calc_type: "resistor_color_to_value",
    category: "Resistor Tools",
    title: `${bands.length}-Band Resistor Color Decoder`,
    formula: "R = (Significant Digits) * 10^Multiplier ± Tolerance%",
    steps,
    outputs: {
      resistance_Ohm: round(ohms, 6),
      formatted: formatSiResistance(ohms),
      tolerance_pct: tol,
      min_Ohm: round(minOhm, 6),
      max_Ohm: round(maxOhm, 6),
      tempco_ppm_k: tempco,
    },
    explanation: "Decodes IEC 60062 resistor color markings into nominal resistance, tolerance bounds, and temperature coefficient.",
  };
}

function calcResistorValueToColor(inp: Record<string, any>): CalcResult {
  const ohms = requirePos(toSi(requireFinite(inp.resistance, "Resistance"), inp.unit || "Ohm", "resistance"), "Resistance");
  const bandCount = Math.trunc(Number(inp.band_count ?? 4));
  const tolPct = Number(inp.tolerance_pct ?? (bandCount === 4 ? 5.0 : 1.0));
  if (![3, 4, 5, 6].includes(bandCount)) throw new Error("band_count must be 3, 4, 5, or 6");

  const digitToColor: Record<number, string> = {};
  for (const [k, v] of Object.entries(RESISTOR_DIGITS)) digitToColor[v] = k;

  const multEntries = Object.entries(RESISTOR_MULTIPLIERS);
  const tolToColor: Record<number, string> = {};
  for (const [k, v] of Object.entries(RESISTOR_TOLERANCE)) tolToColor[v] = k;

  const sigDigits = bandCount <= 4 ? 2 : 3;
  let exp = Math.floor(Math.log10(ohms)) - (sigDigits - 1);
  let mantissa = Math.round(ohms / (10 ** exp));
  if (mantissa >= 10 ** sigDigits) {
    mantissa = Math.round(mantissa / 10);
    exp += 1;
  }
  const multVal = 10 ** exp;
  const multColor = multEntries.find(([, v]) => Math.abs(v - multVal) / Math.max(multVal, 1e-9) < 1e-6)?.[0];
  if (!multColor) {
    throw new Error("Resistance out of standard color-code multiplier range (0.01 Ohm to 999 GOhm).");
  }

  const digitsStr = String(Math.trunc(mantissa)).padStart(sigDigits, "0");
  const bands = [...digitsStr.split("").map((ch) => digitToColor[Number(ch)]), multColor];
  if (bandCount >= 4) {
    bands.push(tolToColor[tolPct] || (bandCount === 4 ? "gold" : "brown"));
  }
  if (bandCount === 6) {
    bands.push("brown");
  }

  const actualOhms = Number(digitsStr) * multVal;
  return {
    calc_type: "resistor_value_to_color",
    category: "Resistor Tools",
    title: `Resistance to ${bandCount}-Band Color Code`,
    formula: "Value = Digits * Multiplier",
    steps: [`Rounded value for ${sigDigits} significant digits: ${formatSiResistance(actualOhms)}`, `Color bands: ${bands.join(" - ")}`],
    outputs: {
      bands,
      encoded_resistance_Ohm: round(actualOhms, 6),
      formatted: formatSiResistance(actualOhms),
    },
    explanation: "Encodes a target resistance into standard IEC 60062 color bands.",
  };
}

function calcESeriesLookup(inp: Record<string, any>): CalcResult {
  const ohms = requirePos(toSi(requireFinite(inp.resistance, "Resistance"), inp.unit || "Ohm", "resistance"), "Resistance");
  const series = String(inp.series || "E24").toUpperCase();
  const [nearest, tol] = nearestStandardResistor(ohms, series);
  const errPct = ((nearest - ohms) / ohms) * 100.0;
  return {
    calc_type: "e_series_lookup",
    category: "Resistor Tools",
    title: `${series} Standard Resistor Lookup`,
    formula: `Nearest ${series} preferred value`,
    steps: [
      `Target: ${formatSiResistance(ohms)}`,
      `Closest ${series} value: ${formatSiResistance(nearest)} (±${tol}%)`,
      `Approximation error: ${errPct >= 0 ? "+" : ""}${errPct.toFixed(2)}%`,
    ],
    outputs: {
      target_Ohm: ohms,
      nearest_Ohm: nearest,
      nearest_formatted: formatSiResistance(nearest),
      series,
      tolerance_pct: tol,
      error_pct: round(errPct, 3),
    },
    explanation: "Finds the closest IEC 60063 preferred E-series value to replace an arbitrary calculated resistance.",
  };
}

function calcBatteryBackupTime(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const capAh = requirePos(inp.capacity_ah, "Battery capacity (Ah)");
  const vNom = requirePos(inp.nominal_voltage ?? chem.nominalV, "Nominal voltage");
  let pLoad: number;
  if (hasVal(inp.load_power_w)) {
    pLoad = requirePos(inp.load_power_w, "Load power (W)");
  } else if (hasVal(inp.load_current_a)) {
    pLoad = requirePos(inp.load_current_a, "Load current (A)") * vNom;
  } else {
    throw new Error("Provide load_power_w or load_current_a");
  }

  const eff = Number(inp.converter_efficiency ?? chem.dischargeEff);
  const dod = Number(inp.usable_dod ?? chem.dod);
  if (!(eff > 0 && eff <= 1.0) || !(dod > 0 && dod <= 1.0)) {
    throw new Error("Efficiency and usable DoD must be between 0 and 1.");
  }

  const seriesCells = hasVal(inp.series_cells)
    ? Math.trunc(requirePos(inp.series_cells, "Series cells"))
    : Math.max(1, Math.round(vNom / chem.nominalV));
  const cutoffV = Number(inp.cutoff_voltage_v ?? round(chem.cutoffV * seriesCells, 2));
  const energyWh = capAh * vNom;
  const theoreticalHr = energyWh / pLoad;
  const usableWh = energyWh * dod * eff;
  const practicalHr = usableWh / pLoad;

  return {
    calc_type: "battery_backup_time",
    category: "Battery Calculations",
    title: "Battery Backup Time",
    formula: "t_theoretical = (Ah * V_nom) / P_load;   t_practical = (Ah * V_nom * DoD * eta) / P_load",
    steps: [
      `Chemistry: ${chem.label} (estimated pack cutoff ${cutoffV} V across ${seriesCells}S)`,
      `Total nominal energy = ${capAh} Ah * ${vNom.toFixed(2)} V = ${energyWh.toFixed(2)} Wh`,
      `Theoretical runtime (100% DoD, 100% eff) = ${theoreticalHr.toFixed(2)} hr`,
      `Practical usable energy (DoD=${(dod * 100).toFixed(0)}%, eff=${(eff * 100).toFixed(0)}%) = ${usableWh.toFixed(2)} Wh`,
      `Practical estimated runtime @ ${pLoad.toFixed(2)} W = ${practicalHr.toFixed(2)} hr (${(practicalHr * 60).toFixed(0)} min)`,
    ],
    outputs: {
      total_energy_Wh: round(energyWh, 2),
      usable_energy_Wh: round(usableWh, 2),
      theoretical_runtime_hr: round(theoreticalHr, 2),
      practical_runtime_hr: round(practicalHr, 2),
      practical_runtime_min: round(practicalHr * 60, 1),
      assumed_dod: dod,
      assumed_efficiency: eff,
      cell_cutoff_V: chem.cutoffV,
      pack_cutoff_V: cutoffV,
      load_power_W: round(pLoad, 3),
    },
    explanation: "Clearly separates ideal theoretical energy runtime from practical runtime accounting for BMS cutoff (DoD), voltage sag, and DC-DC converter efficiency.",
  };
}

function calcBatteryCapacity(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const runtimeHr = requirePos(inp.target_runtime_hr, "Target runtime (hours)");
  const vNom = requirePos(inp.nominal_voltage ?? chem.nominalV, "Nominal voltage");
  const pLoad = requirePos(inp.load_power_w, "Load power (W)");
  const eff = Number(inp.converter_efficiency ?? chem.dischargeEff);
  const dod = Number(inp.usable_dod ?? chem.dod);
  const reqWh = (pLoad * runtimeHr) / (eff * dod);
  const reqAh = reqWh / vNom;
  return {
    calc_type: "battery_capacity",
    category: "Battery Calculations",
    title: "Required Battery Capacity",
    formula: "Ah = (P_load * t_hr) / (V_nom * DoD * eta)",
    steps: [
      `Required gross energy = (${pLoad} W * ${runtimeHr} hr) / (${eff} * ${dod}) = ${reqWh.toFixed(2)} Wh`,
      `Required capacity = ${reqWh.toFixed(2)} / ${vNom.toFixed(2)} = ${reqAh.toFixed(2)} Ah (${(reqAh * 1000).toFixed(0)} mAh)`,
    ],
    outputs: { required_capacity_Ah: round(reqAh, 3), required_capacity_mAh: round(reqAh * 1000, 0), required_energy_Wh: round(reqWh, 2) },
    explanation: "Sizes battery capacity with realistic depth-of-discharge and regulator losses.",
  };
}

function calcBatteryEnergyWh(inp: Record<string, any>): CalcResult {
  const ah = requirePos(inp.capacity_ah, "Capacity (Ah)");
  const v = requirePos(inp.voltage, "Voltage (V)");
  const wh = ah * v;
  return {
    calc_type: "battery_energy_wh",
    category: "Battery Calculations",
    title: "Battery Energy (Wh)",
    formula: "E(Wh) = Capacity(Ah) * Voltage(V)",
    steps: [`E = ${ah} Ah * ${v} V = ${wh.toFixed(3)} Wh = ${(wh * 3600).toFixed(1)} J`],
    outputs: { energy_Wh: round(wh, 3), energy_kWh: round(wh / 1000.0, 5), energy_J: round(wh * 3600.0, 1) },
    explanation: "Converts amp-hour rating at nominal voltage into stored energy in Watt-hours and Joules.",
  };
}

function calcSeriesBattery(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const ns = Math.trunc(requirePos(inp.series_cells, "Series cell count"));
  const capAh = requirePos(inp.cell_capacity_ah, "Cell capacity (Ah)");
  const vNom = ns * chem.nominalV;
  const vFull = ns * chem.fullV;
  const vCut = ns * chem.cutoffV;
  return {
    calc_type: "series_battery",
    category: "Battery Calculations",
    title: "Series Battery Pack Voltage",
    formula: "V_pack = N_s * V_cell,   Ah_pack = Ah_cell",
    steps: [
      `${ns}S ${chem.label} pack`,
      `Nominal: ${vNom.toFixed(2)} V, Full charge: ${vFull.toFixed(2)} V, Cutoff: ${vCut.toFixed(2)} V`,
      `Total Energy: ${(vNom * capAh).toFixed(2)} Wh`,
    ],
    outputs: { nominal_voltage_V: round(vNom, 2), full_charge_V: round(vFull, 2), cutoff_voltage_V: round(vCut, 2), capacity_Ah: capAh, energy_Wh: round(vNom * capAh, 2) },
    explanation: "Series cells sum voltages while amp-hour capacity remains equal to a single cell; requires cell balancing BMS.",
  };
}

function calcParallelBattery(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const npCells = Math.trunc(requirePos(inp.parallel_cells, "Parallel cell count"));
  const capAh = requirePos(inp.cell_capacity_ah, "Cell capacity (Ah)");
  const cRating = requirePos(inp.cell_c_rating ?? 1.0, "Cell max C-rating");
  const totalAh = npCells * capAh;
  const maxI = totalAh * cRating;
  return {
    calc_type: "parallel_battery",
    category: "Battery Calculations",
    title: "Parallel Battery Pack Capacity",
    formula: "Ah_pack = N_p * Ah_cell,   I_max = Ah_pack * C_rating",
    steps: [`${npCells}P ${chem.label} pack`, `Capacity: ${totalAh.toFixed(2)} Ah, Max current (${cRating}C): ${maxI.toFixed(2)} A`],
    outputs: { total_capacity_Ah: round(totalAh, 3), nominal_voltage_V: chem.nominalV, max_discharge_current_A: round(maxI, 2), energy_Wh: round(totalAh * chem.nominalV, 2) },
    explanation: "Parallel cells increase amp-hour capacity and current capability while maintaining nominal voltage.",
  };
}

function calcBatteryDischargeCurrent(inp: Record<string, any>): CalcResult {
  const pLoad = requirePos(inp.load_power_w, "Load power (W)");
  const vNom = requirePos(inp.pack_voltage_v, "Pack voltage (V)");
  const eff = Number(inp.efficiency ?? 0.90);
  const capAh = requirePos(inp.capacity_ah, "Pack capacity (Ah)");
  const iBat = pLoad / (vNom * eff);
  const cRate = iBat / capAh;
  return {
    calc_type: "battery_discharge_current",
    category: "Battery Calculations",
    title: "Battery Discharge Current & C-Rate",
    formula: "I_bat = P_load / (V_nom * eta),   C_rate = I_bat / Ah",
    steps: [`I_bat = ${pLoad} / (${vNom} * ${eff}) = ${iBat.toFixed(3)} A`, `Effective C-rate = ${cRate.toFixed(3)} C`],
    outputs: { discharge_current_A: round(iBat, 3), effective_c_rate: round(cRate, 3) },
    explanation: "Accounts for converter efficiency to determine actual current drawn from battery cells.",
  };
}

function calcBatteryCRating(inp: Record<string, any>): CalcResult {
  const capAh = requirePos(inp.capacity_ah, "Capacity (Ah)");
  const cRating = requirePos(inp.c_rating, "C-rating");
  const maxI = capAh * cRating;
  const minTimeHr = 1.0 / cRating;
  return {
    calc_type: "battery_c_rating",
    category: "Battery Calculations",
    title: "Battery C-Rating Current",
    formula: "I_max = C * Ah,   t_min = 1 / C (hours)",
    steps: [`Max current = ${cRating} * ${capAh} = ${maxI.toFixed(2)} A`, `Ideal full-rate duration = ${(minTimeHr * 60).toFixed(1)} min`],
    outputs: { max_current_A: round(maxI, 3), ideal_duration_min: round(minTimeHr * 60, 1) },
    explanation: "A 1C rate discharges the rated capacity in 1 hour; exceeding manufacturer continuous C-rating degrades cycle life and heats cells.",
  };
}

function calcBatteryRuntime(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const capMah = requirePos(inp.capacity_mah ?? Number(inp.capacity_ah ?? 2.5) * 1000.0, "Battery capacity (mAh)");
  const loadMa = requirePos(inp.load_current_ma ?? Number(inp.load_current_a ?? 0.1) * 1000.0, "Load current (mA)");
  const eff = Number(inp.converter_efficiency ?? chem.dischargeEff);
  const dod = Number(inp.usable_dod ?? chem.dod);
  if (!(eff > 0 && eff <= 1.0) || !(dod > 0 && dod <= 1.0)) {
    throw new Error("Efficiency and usable DoD must be between 0 and 1.");
  }
  const theoreticalHr = capMah / loadMa;
  const practicalHr = (capMah * dod * eff) / loadMa;
  return {
    calc_type: "battery_runtime",
    category: "Battery Calculations",
    title: "Estimated Battery Runtime (Current Draw)",
    formula: "t_theoretical = mAh / I_load_mA;   t_practical = (mAh * DoD * eta) / I_load_mA",
    steps: [
      `Chemistry: ${chem.label} (cutoff ${chem.cutoffV} V/cell, DoD=${(dod * 100).toFixed(0)}%, eta=${(eff * 100).toFixed(0)}%)`,
      `Theoretical runtime = ${capMah.toFixed(0)} mAh / ${loadMa.toFixed(2)} mA = ${theoreticalHr.toFixed(2)} hr`,
      `Practical estimated runtime = ${practicalHr.toFixed(2)} hr (${(practicalHr * 60).toFixed(0)} min)`,
    ],
    outputs: {
      theoretical_runtime_hr: round(theoreticalHr, 2),
      practical_runtime_hr: round(practicalHr, 2),
      practical_runtime_days: round(practicalHr / 24.0, 2),
      assumed_dod: dod,
      assumed_efficiency: eff,
      cell_cutoff_V: chem.cutoffV,
    },
    explanation: "Computes expected runtime from milliamp-hour capacity and average DC load current, distinguishing ideal vs practical BMS-limited duration.",
  };
}

function calcDcLoadPower(inp: Record<string, any>): CalcResult {
  const v = requirePos(inp.voltage_v, "System voltage (V)");
  const iActive = requireNonNeg(inp.active_current_ma, "Active current (mA)") / 1000.0;
  const iSleep = requireNonNeg(inp.sleep_current_ua ?? 0, "Sleep current (uA)") / 1e6;
  const duty = Number(inp.active_duty_pct ?? 100.0) / 100.0;
  if (!(duty >= 0 && duty <= 1.0)) throw new Error("Active duty cycle must be between 0% and 100%.");
  const iAvg = iActive * duty + iSleep * (1.0 - duty);
  const pAvg = v * iAvg;
  const dailyWh = pAvg * 24.0;
  return {
    calc_type: "dc_load_power",
    category: "Battery Calculations",
    title: "DC Duty-Cycled Load Consumption",
    formula: "I_avg = I_active * D + I_sleep * (1 - D),   P_avg = V * I_avg",
    steps: [
      `I_avg = ${(iAvg * 1e3).toFixed(3)} mA, P_avg = ${(pAvg * 1e3).toFixed(2)} mW`,
      `24h Energy = ${dailyWh.toFixed(3)} Wh/day`,
    ],
    outputs: { average_current_mA: round(iAvg * 1e3, 4), average_power_mW: round(pAvg * 1e3, 3), daily_energy_Wh: round(dailyWh, 4), daily_capacity_mAh: round(iAvg * 1000 * 24, 2) },
    explanation: "Essential for IoT nodes alternating between active radio transmission and deep sleep.",
  };
}

function calcBatteryChargeTime(inp: Record<string, any>): CalcResult {
  const chem = getChem(inp.chemistry || "li-ion");
  const capAh = requirePos(inp.capacity_ah, "Capacity (Ah)");
  const iChg = requirePos(inp.charge_current_a, "Charge current (A)");
  const dodUsed = Number(inp.depth_discharged ?? 1.0);
  const idealHr = (capAh * dodUsed) / iChg;
  const practicalHr = idealHr * chem.chargeFactor;
  return {
    calc_type: "battery_charge_time",
    category: "Battery Calculations",
    title: "Battery Charging Time Estimation",
    formula: "t_charge ≈ (Ah * DoD_used / I_charge) * CV_taper_factor",
    steps: [`Constant-current theoretical time: ${idealHr.toFixed(2)} hr`, `Including ${chem.label} CV taper factor (${chem.chargeFactor}x): ${practicalHr.toFixed(2)} hr`],
    outputs: { theoretical_charge_hr: round(idealHr, 2), practical_charge_hr: round(practicalHr, 2), cv_factor: chem.chargeFactor },
    explanation: "Accounts for constant-voltage (CV) tapering phase where charge current gradually decreases near 100% SoC.",
  };
}

function calcLinearRegDissipation(inp: Record<string, any>): CalcResult {
  const vIn = requirePos(inp.v_in, "Input voltage");
  const vOut = requirePos(inp.v_out, "Output voltage");
  const iOut = requireNonNeg(inp.i_out_ma, "Output current (mA)") / 1000.0;
  const iQ = requireNonNeg(inp.quiescent_current_ma ?? 5.0, "Quiescent current (mA)") / 1000.0;
  if (vIn <= vOut) throw new Error("Input voltage must be greater than output voltage for a linear regulator.");
  const pDiss = (vIn - vOut) * iOut + vIn * iQ;
  const eff = iOut + iQ > 0 ? ((vOut * iOut) / (vIn * (iOut + iQ))) * 100.0 : 0.0;
  return {
    calc_type: "linear_reg_dissipation",
    category: "Power Supply",
    title: "Linear Regulator Power Dissipation",
    formula: "P_diss = (V_in - V_out) * I_out + V_in * I_q",
    steps: [`Pass-element drop = ${(vIn - vOut).toFixed(2)} V`, `P_diss = ${pDiss.toFixed(3)} W`, `Efficiency = ${eff.toFixed(1)}%`],
    outputs: { power_dissipation_W: round(pDiss, 4), efficiency_pct: round(eff, 2) },
    explanation: "Linear regulators burn excess voltage as heat. Consider a buck converter if P_diss exceeds ~0.8W in small SMD packages.",
  };
}

function calcLdoThermal(inp: Record<string, any>): CalcResult {
  const res = calcLinearRegDissipation(inp);
  const pDiss = Number(res.outputs.power_dissipation_W);
  const tAmb = Number(inp.ambient_temp_c ?? 25.0);
  const rJa = requirePos(inp.r_theta_ja ?? 60.0, "R_theta_JA (C/W)");
  const tJMax = Number(inp.max_junction_temp_c ?? 125.0);
  const tJ = tAmb + pDiss * rJa;
  const margin = tJMax - tJ;
  return {
    calc_type: "ldo_thermal",
    category: "Power Supply",
    title: "LDO Thermal Junction Temperature",
    formula: "T_j = T_amb + P_diss * R_theta_JA",
    steps: [...res.steps, `T_j = ${tAmb} C + ${pDiss.toFixed(3)} W * ${rJa} C/W = ${tJ.toFixed(1)} C`, `Thermal margin to ${tJMax} C limit = ${margin.toFixed(1)} C`],
    outputs: { power_dissipation_W: pDiss, junction_temp_C: round(tJ, 2), thermal_margin_C: round(margin, 2), overtemperature_risk: tJ >= tJMax },
    explanation: "Verifies that the LDO junction stays safely below its datasheet Tj(max) at worst-case ambient temperature.",
  };
}

function calcBuckConverter(inp: Record<string, any>): CalcResult {
  const vIn = requirePos(inp.v_in, "Input voltage");
  const vOut = requirePos(inp.v_out, "Output voltage");
  const iOut = requirePos(inp.i_out, "Output current (A)");
  const eff = Number(inp.efficiency ?? 0.90);
  if (vOut >= vIn) throw new Error("Buck converter requires V_out < V_in.");
  if (!(eff >= 0.1 && eff <= 0.99)) throw new Error("Efficiency must be between 0.1 and 0.99.");
  const pOut = vOut * iOut;
  const pIn = pOut / eff;
  const pLoss = pIn - pOut;
  const iIn = pIn / vIn;
  const duty = vOut / (vIn * eff);
  return {
    calc_type: "buck_converter",
    category: "Power Supply",
    title: "Buck Converter Efficiency & Input Current",
    formula: "P_in = (V_out * I_out) / eta,   I_in = P_in / V_in,   D ≈ V_out / (V_in * eta)",
    steps: [`P_out = ${pOut.toFixed(2)} W, P_in = ${pIn.toFixed(2)} W, Loss = ${pLoss.toFixed(2)} W`, `Input current = ${iIn.toFixed(3)} A, Duty cycle = ${(Math.min(duty, 1.0) * 100).toFixed(1)}%`],
    outputs: { p_out_W: round(pOut, 3), p_in_W: round(pIn, 3), power_loss_W: round(pLoss, 3), input_current_A: round(iIn, 3), duty_cycle_pct: round(Math.min(duty, 1.0) * 100, 2) },
    explanation: "Estimates buck stage input current draw, power loss, and duty cycle.",
  };
}

function calcBoostConverter(inp: Record<string, any>): CalcResult {
  const vIn = requirePos(inp.v_in, "Input voltage");
  const vOut = requirePos(inp.v_out, "Output voltage");
  const iOut = requirePos(inp.i_out, "Output current (A)");
  const eff = Number(inp.efficiency ?? 0.88);
  if (vOut <= vIn) throw new Error("Boost converter requires V_out > V_in.");
  const pOut = vOut * iOut;
  const pIn = pOut / eff;
  const iIn = pIn / vIn;
  const duty = 1.0 - (vIn * eff) / vOut;
  return {
    calc_type: "boost_converter",
    category: "Power Supply",
    title: "Boost Converter Calculation",
    formula: "D = 1 - (V_in * eta) / V_out,   I_in_avg = (V_out * I_out) / (V_in * eta)",
    steps: [`Duty cycle D = ${(duty * 100).toFixed(1)}%`, `Average inductor current I_in = ${iIn.toFixed(3)} A`, `Power loss = ${(pIn - pOut).toFixed(2)} W`],
    outputs: { duty_cycle_pct: round(duty * 100, 2), input_current_A: round(iIn, 3), recommended_inductor_isat_A: round(iIn * 1.35, 3), power_loss_W: round(pIn - pOut, 3) },
    explanation: "Boost converters draw higher input current than output current; inductor saturation current must exceed peak switch current.",
  };
}

function calcPsuCurrentReq(inp: Record<string, any>): CalcResult {
  const loads = parseNumberList(inp.rail_currents_ma).map((x) => requireNonNeg(x, "Rail current"));
  const margin = Number(inp.safety_margin_pct ?? 25.0);
  const totalMa = loads.reduce((a, b) => a + b, 0);
  const recMa = totalMa * (1.0 + margin / 100.0);
  return {
    calc_type: "psu_current_req",
    category: "Power Supply",
    title: "Power Supply Current Budget",
    formula: "I_psu = Sum(I_loads) * (1 + margin%)",
    steps: [`Total steady load = ${totalMa.toFixed(1)} mA`, `With ${margin}% margin = ${recMa.toFixed(1)} mA (${(recMa / 1000).toFixed(3)} A)`],
    outputs: { total_load_mA: round(totalMa, 2), recommended_psu_mA: round(recMa, 2), recommended_psu_A: round(recMa / 1000.0, 3) },
    explanation: "Sums active sub-circuit currents with design headroom for startup surges and component tolerances.",
  };
}

function calcVoltageRegulation(inp: Record<string, any>): CalcResult {
  const vNl = requirePos(inp.v_no_load, "No-load voltage");
  const vFl = requirePos(inp.v_full_load, "Full-load voltage");
  const regPct = ((vNl - vFl) / vFl) * 100.0;
  return {
    calc_type: "voltage_regulation",
    category: "Power Supply",
    title: "Load Voltage Regulation %",
    formula: "%Reg = ((V_noload - V_fullload) / V_fullload) * 100",
    steps: [`%Reg = ((${vNl} - ${vFl}) / ${vFl}) * 100 = ${regPct.toFixed(3)}%`],
    outputs: { load_regulation_pct: round(regPct, 4), voltage_droop_mV: round((vNl - vFl) * 1000, 2) },
    explanation: "Lower load regulation percentage indicates a stiffer regulated power rail.",
  };
}

function calcHeatDissipation(inp: Record<string, any>): CalcResult {
  const pDiss = requirePos(inp.power_w, "Power dissipation (W)");
  const tJMax = Number(inp.t_j_max_c ?? 125.0);
  const tAmb = Number(inp.t_amb_c ?? 40.0);
  const rJc = requireNonNeg(inp.r_theta_jc ?? 3.0, "R_theta_JC");
  const rCs = requireNonNeg(inp.r_theta_cs ?? 0.5, "R_theta_CS");
  const maxTotalR = (tJMax - tAmb) / pDiss;
  const reqRSa = maxTotalR - rJc - rCs;
  return {
    calc_type: "heat_dissipation",
    category: "Power Supply",
    title: "Heatsink Thermal Resistance Sizing",
    formula: "R_theta_SA_max = (T_j_max - T_amb) / P - R_theta_JC - R_theta_CS",
    steps: [`Max allowable R_theta_JA = ${maxTotalR.toFixed(2)} C/W`, `Required heatsink R_theta_SA <= ${reqRSa.toFixed(2)} C/W`],
    outputs: { max_r_theta_ja_C_W: round(maxTotalR, 3), max_heatsink_r_theta_sa_C_W: round(reqRSa, 3), heatsink_feasible: reqRSa > 0 },
    explanation: "If required R_theta_SA is negative, forced airflow or lower dissipation is mandatory.",
  };
}

function calcSeriesParallelPower(inp: Record<string, any>): CalcResult {
  const vUnit = requirePos(inp.unit_voltage_v, "Unit voltage (V)");
  const iUnit = requirePos(inp.unit_current_a, "Unit current (A)");
  const ns = Math.trunc(requirePos(inp.series_count ?? 1, "Series count"));
  const npC = Math.trunc(requirePos(inp.parallel_count ?? 1, "Parallel count"));
  const vTot = vUnit * ns;
  const iTot = iUnit * npC;
  const pTot = vTot * iTot;
  return {
    calc_type: "series_parallel_power",
    category: "Power Supply",
    title: "Series & Parallel Power Array",
    formula: "V_total = N_s * V,   I_total = N_p * I,   P_total = V_total * I_total",
    steps: [`${ns}S x ${npC}P configuration`, `V_total = ${vTot} V, I_total = ${iTot} A, P_total = ${pTot} W`],
    outputs: { total_voltage_V: round(vTot, 3), total_current_A: round(iTot, 3), total_power_W: round(pTot, 3) },
    explanation: "Computes combined electrical output of series/parallel power sources or loads.",
  };
}

function calcVoltageDivider(inp: Record<string, any>): CalcResult {
  const vIn = requireFinite(inp.v_in, "Input voltage");
  const r1 = requirePos(toSi(requireFinite(inp.r1, "R1"), inp.r1_unit || "Ohm", "resistance"), "R1");
  const r2 = requirePos(toSi(requireFinite(inp.r2, "R2"), inp.r2_unit || "Ohm", "resistance"), "R2");
  let r2Eff = r2;
  if (hasVal(inp.r_load)) {
    const rlSi = requirePos(toSi(requireFinite(inp.r_load, "Load resistance"), inp.r_load_unit || "Ohm", "resistance"), "Load resistance");
    r2Eff = (r2 * rlSi) / (r2 + rlSi);
  }
  const vOut = vIn * (r2Eff / (r1 + r2Eff));
  const iDiv = vIn / (r1 + r2Eff);
  const rTh = (r1 * r2) / (r1 + r2);
  const pR1 = ((vIn - vOut) ** 2) / r1;
  const pR2 = (vOut ** 2) / r2;
  return {
    calc_type: "voltage_divider",
    category: "Embedded Circuits",
    title: "Voltage Divider Calculator",
    formula: "V_out = V_in * R2 / (R1 + R2),   R_th = R1 || R2",
    steps: [
      `R1 = ${formatSiResistance(r1)}, R2 = ${formatSiResistance(r2)}`,
      `V_out = ${vOut.toFixed(4)} V`,
      `Thevenin output impedance R_th = ${formatSiResistance(rTh)}`,
      `Quiescent divider current = ${(iDiv * 1e3).toFixed(3)} mA`,
    ],
    outputs: {
      v_out_V: round(vOut, 5),
      quiescent_current_mA: round(iDiv * 1e3, 4),
      thevenin_impedance_Ohm: round(rTh, 3),
      r1_power_mW: round(pR1 * 1e3, 4),
      r2_power_mW: round(pR2 * 1e3, 4),
    },
    explanation: "Includes optional load resistance loading effect and reports Thevenin source impedance (important when driving SAR ADCs).",
  };
}

function calcPullupResistor(inp: Record<string, any>): CalcResult {
  const vCc = requirePos(inp.v_cc, "Supply voltage Vcc");
  const vIhMin = Number(inp.v_ih_min ?? 0.7 * vCc);
  const vOlMax = Number(inp.v_ol_max ?? 0.4);
  const iOlMaxMa = requirePos(inp.i_ol_max_ma ?? 3.0, "Max sink current I_OL (mA)");
  const iLeakUa = requireNonNeg(inp.input_leakage_ua ?? 10.0, "Total input leakage (uA)");
  const cBusPf = Number(inp.bus_capacitance_pf ?? 100.0);
  const tRiseNs = Number(inp.max_rise_time_ns ?? 1000.0);

  const rMin = (vCc - vOlMax) / (iOlMaxMa / 1000.0);
  const rMaxLeak = (vCc - vIhMin) / Math.max(iLeakUa * 1e-6, 1e-9);
  const rMaxRise = (tRiseNs * 1e-9) / (0.8473 * Math.max(cBusPf * 1e-12, 1e-15));
  const rMax = Math.min(rMaxLeak, rMaxRise);
  const rRec = rMax > rMin ? Math.sqrt(rMin * rMax) : rMin;
  const [rStd] = nearestStandardResistor(rRec, "E24");

  return {
    calc_type: "pullup_resistor",
    category: "Embedded Circuits",
    title: "Pull-Up Resistor Calculator (Logic + Rise Time)",
    formula: "R_min = (Vcc - Vol_max)/Iol_max,  R_max_leak = (Vcc - Vih_min)/I_leak,  R_max_rise = t_r / (0.8473 * C_bus)",
    steps: [
      `R_min (sink current limit): ${formatSiResistance(rMin)}`,
      `R_max (leakage threshold): ${formatSiResistance(rMaxLeak)}`,
      `R_max (RC rise time ${tRiseNs} ns @ ${cBusPf} pF): ${formatSiResistance(rMaxRise)}`,
      `Valid window: ${formatSiResistance(rMin)} to ${formatSiResistance(rMax)}`,
      `Recommended E24 value: ${formatSiResistance(rStd)}`,
    ],
    outputs: {
      r_min_Ohm: round(rMin, 2),
      r_max_Ohm: round(rMax, 2),
      r_max_leakage_Ohm: round(rMaxLeak, 2),
      r_max_risetime_Ohm: round(rMaxRise, 2),
      recommended_E24_Ohm: rStd,
      recommended_formatted: formatSiResistance(rStd),
      window_valid: rMax > rMin,
    },
    explanation: "Balances low-level sink current capability (V_OL) against input high threshold leakage (V_IH) and bus capacitance rise time.",
  };
}

function calcPulldownResistor(inp: Record<string, any>): CalcResult {
  const vCc = requirePos(inp.v_cc, "Supply voltage Vcc");
  const vIlMax = Number(inp.v_il_max ?? 0.3 * vCc);
  const vOhMin = Number(inp.v_oh_min ?? 0.8 * vCc);
  const iOhMaxMa = requirePos(inp.i_oh_max_ma ?? 4.0, "Max source current I_OH (mA)");
  const iLeakUa = requireNonNeg(inp.input_leakage_ua ?? 10.0, "Input leakage (uA)");

  const rMin = vOhMin / (iOhMaxMa / 1000.0);
  const rMax = vIlMax / Math.max(iLeakUa * 1e-6, 1e-9);
  const rRec = rMax > rMin ? Math.min(Math.max(Math.sqrt(rMin * rMax), rMin), rMax) : rMin;
  const [rStd] = nearestStandardResistor(Math.min(rRec, 100000.0), "E24");
  return {
    calc_type: "pulldown_resistor",
    category: "Embedded Circuits",
    title: "Pull-Down Resistor Calculator",
    formula: "R_min = V_OH_min / I_OH_max,   R_max = V_IL_max / I_leak",
    steps: [`R_min: ${formatSiResistance(rMin)}`, `R_max: ${formatSiResistance(rMax)}`, `Recommended E24: ${formatSiResistance(rStd)}`],
    outputs: { r_min_Ohm: round(rMin, 2), r_max_Ohm: round(rMax, 2), recommended_E24_Ohm: rStd, recommended_formatted: formatSiResistance(rStd), window_valid: rMax > rMin },
    explanation: "Ensures floating CMOS inputs stay below V_IL(max) under leakage while avoiding overloading the driving pin when pulled HIGH.",
  };
}

function calcRcTimeConstant(inp: Record<string, any>): CalcResult {
  const r = requirePos(toSi(requireFinite(inp.resistance, "Resistance"), inp.resistance_unit || "Ohm", "resistance"), "Resistance");
  const c = requirePos(toSi(requireFinite(inp.capacitance, "Capacitance"), inp.capacitance_unit || "uF", "capacitance"), "Capacitance");
  const tau = r * c;
  return {
    calc_type: "rc_time_constant",
    category: "Embedded Circuits",
    title: "RC Time Constant",
    formula: "tau = R * C",
    steps: [
      `tau = ${fmtNum(tau * 1e3)} ms`,
      `63.2% (1*tau) = ${fmtNum(tau * 1e3)} ms, 95% (3*tau) = ${fmtNum(3 * tau * 1e3)} ms, 99.3% (5*tau) = ${fmtNum(5 * tau * 1e3)} ms`,
    ],
    outputs: { tau_s: tau, tau_ms: round(tau * 1e3, 6), tau_us: round(tau * 1e6, 4), settle_99_pct_ms: round(5 * tau * 1e3, 6) },
    explanation: "A capacitor charges or discharges to 63.2% in 1 time constant and reaches >99% steady-state in 5 time constants.",
  };
}

function calcRcFilter(inp: Record<string, any>): CalcResult {
  const r = requirePos(toSi(requireFinite(inp.resistance, "Resistance"), inp.resistance_unit || "Ohm", "resistance"), "Resistance");
  const c = requirePos(toSi(requireFinite(inp.capacitance, "Capacitance"), inp.capacitance_unit || "nF", "capacitance"), "Capacitance");
  const fc = 1.0 / (2.0 * Math.PI * r * c);
  const kind = inp.filter_kind === "highpass" ? "High-Pass" : "Low-Pass";
  return {
    calc_type: kind === "Low-Pass" ? "rc_lowpass" : "rc_highpass",
    category: "Embedded Circuits",
    title: `RC ${kind} Filter Cutoff (-3 dB)`,
    formula: "f_c = 1 / (2 * pi * R * C)",
    steps: [`f_c = 1 / (2 * pi * ${fmtNum(r)} * ${c.toExponential(4)}) = ${formatSiFrequency(fc)}`],
    outputs: { cutoff_frequency_Hz: round(fc, 4), formatted: formatSiFrequency(fc), tau_s: r * c },
    explanation: `First-order passive RC ${kind.toLowerCase()} filter exhibits -20 dB/decade roll-off beyond ${formatSiFrequency(fc)}.`,
  };
}

function calcMosfetGateResistor(inp: Record<string, any>): CalcResult {
  const vDrive = requirePos(inp.gate_drive_v, "Gate drive voltage");
  const iPeak = requirePos(inp.driver_peak_current_a, "Driver peak current (A)");
  const rGInt = requireNonNeg(inp.internal_gate_res_ohm ?? 1.5, "Internal Rg (Ohm)");
  const qGNc = requirePos(inp.total_gate_charge_nc ?? 20.0, "Total gate charge Qg (nC)");
  const fSwHz = toSi(requirePos(inp.switching_freq ?? 20.0, "Switching frequency"), inp.freq_unit || "kHz", "frequency");

  const rTotalMin = vDrive / iPeak;
  const rExt = Math.max(rTotalMin - rGInt, 2.2);
  const [rStd] = nearestStandardResistor(rExt, "E24");
  const iActualPeak = vDrive / (rStd + rGInt);
  const tSwNs = ((qGNc * 1e-9) / (iActualPeak * 0.5)) * 1e9;
  const pGateMw = qGNc * 1e-9 * vDrive * fSwHz * 1e3;

  return {
    calc_type: "mosfet_gate_resistor",
    category: "Embedded Circuits",
    title: "MOSFET Gate Resistor Estimation",
    formula: "R_g_ext >= (V_drive / I_peak) - R_g_int,   P_gate = Q_g * V_drive * f_sw",
    steps: [
      `Minimum total gate resistance = ${rTotalMin.toFixed(2)} Ohm`,
      `External Rg -> E24: ${rStd} Ohm`,
      `Estimated switching time ≈ ${tSwNs.toFixed(1)} ns, Gate driver power = ${pGateMw.toFixed(2)} mW`,
    ],
    outputs: { recommended_rg_Ohm: rStd, actual_peak_current_A: round(iActualPeak, 3), estimated_switching_ns: round(tSwNs, 2), gate_drive_power_mW: round(pGateMw, 3) },
    explanation: "Limits peak MCU/driver sink-source current and damps gate ringing while keeping switching losses low.",
  };
}

function calcBjtBaseResistor(inp: Record<string, any>): CalcResult {
  const vGpio = requirePos(inp.drive_voltage_v, "Drive voltage (V)");
  const vBe = Number(inp.v_be_sat_v ?? 0.7);
  const iC = requirePos(inp.collector_current_ma, "Collector current (mA)") / 1000.0;
  const betaMin = requirePos(inp.hfe_min ?? 100.0, "Minimum hFE");
  const overdrive = requirePos(inp.saturation_overdrive ?? 3.0, "Overdrive factor");
  if (vGpio <= vBe) throw new Error("Drive voltage must exceed V_BE(sat).");

  const iB = (iC / betaMin) * overdrive;
  const rB = (vGpio - vBe) / iB;
  const [rStd] = nearestStandardResistor(rB, "E24");
  const iBActual = (vGpio - vBe) / rStd;
  return {
    calc_type: "bjt_base_resistor",
    category: "Embedded Circuits",
    title: "BJT Base Saturation Resistor",
    formula: "I_B = (I_C / hFE_min) * overdrive,   R_B = (V_drive - V_BE) / I_B",
    steps: [`Required base current = ${(iB * 1e3).toFixed(2)} mA`, `R_B = ${rB.toFixed(1)} Ohm -> E24: ${formatSiResistance(rStd)}`],
    outputs: { base_current_mA: round(iBActual * 1e3, 3), exact_rb_Ohm: round(rB, 2), standard_rb_Ohm: rStd, formatted: formatSiResistance(rStd) },
    explanation: "Uses a saturation overdrive factor (typically 2x-5x) with minimum datasheet hFE so the BJT stays firmly in saturation.",
  };
}

function calcRelayDriver(inp: Record<string, any>): CalcResult {
  const vCoil = requirePos(inp.coil_voltage_v, "Relay coil voltage (V)");
  const rCoil = requirePos(inp.coil_resistance_ohm, "Coil resistance (Ohm)");
  const vGpio = requirePos(inp.mcu_gpio_v ?? 3.3, "MCU GPIO voltage (V)");
  const betaMin = requirePos(inp.transistor_hfe_min ?? 100.0, "hFE min");
  const iCoil = vCoil / rCoil;
  const pCoil = vCoil * iCoil;
  const bjt = calcBjtBaseResistor({
    drive_voltage_v: vGpio,
    collector_current_ma: iCoil * 1000.0,
    hfe_min: betaMin,
    saturation_overdrive: 3.0,
  });
  return {
    calc_type: "relay_driver",
    category: "Embedded Circuits",
    title: "Relay Driver & Flyback Sizing",
    formula: "I_coil = V_coil / R_coil,   R_B = (V_gpio - 0.7) / ((I_coil / hFE) * 3)",
    steps: [
      `Coil current = ${(iCoil * 1e3).toFixed(1)} mA (${(pCoil * 1e3).toFixed(0)} mW)`,
      `Base resistor R_B = ${bjt.outputs.formatted}`,
      `Flyback diode: Vr >= ${Math.max(vCoil * 2, 50).toFixed(0)} V, If_avg >= ${iCoil.toFixed(2)} A`,
    ],
    outputs: {
      coil_current_mA: round(iCoil * 1e3, 2),
      coil_power_mW: round(pCoil * 1e3, 1),
      base_resistor_Ohm: bjt.outputs.standard_rb_Ohm,
      gpio_current_mA: bjt.outputs.base_current_mA,
      min_diode_vr_V: Math.max(Math.round(vCoil * 2), 50),
    },
    explanation: "Always place a reverse-biased flyback diode directly across the relay coil to clamp inductive kickback.",
  };
}

function calcTransistorSwitching(inp: Record<string, any>): CalcResult {
  const vDs = requirePos(inp.supply_voltage_v, "Supply voltage (V)");
  const iLoad = requirePos(inp.load_current_a, "Load current (A)");
  const rDsOnMohm = requireNonNeg(inp.rds_on_mohm ?? 25.0, "RDS(on) (mOhm)");
  const tRiseNs = requireNonNeg(inp.t_rise_ns ?? 30.0, "t_rise (ns)");
  const tFallNs = requireNonNeg(inp.t_fall_ns ?? 30.0, "t_fall (ns)");
  const fSwHz = toSi(requireNonNeg(inp.f_sw ?? 20.0, "Switching frequency"), inp.freq_unit || "kHz", "frequency");
  const duty = Number(inp.duty_cycle_pct ?? 50.0) / 100.0;
  const pCond = (iLoad ** 2) * (rDsOnMohm / 1000.0) * duty;
  const pSw = 0.5 * vDs * iLoad * ((tRiseNs + tFallNs) * 1e-9) * fSwHz;
  const pTot = pCond + pSw;
  return {
    calc_type: "transistor_switching",
    category: "Embedded Circuits",
    title: "Transistor Conduction & Switching Loss",
    formula: "P_cond = I^2 * R_ds(on) * D,   P_sw = 0.5 * V_ds * I_d * (t_r + t_f) * f_sw",
    steps: [`Conduction loss = ${pCond.toFixed(4)} W`, `Switching loss = ${pSw.toFixed(4)} W`, `Total MOSFET loss = ${pTot.toFixed(4)} W`],
    outputs: { conduction_loss_W: round(pCond, 4), switching_loss_W: round(pSw, 4), total_loss_W: round(pTot, 4) },
    explanation: "Evaluates both ohmic conduction loss and dynamic transition loss for power MOSFET switches.",
  };
}

function calcAdcScaling(inp: Record<string, any>): CalcResult {
  const vInMax = requirePos(inp.v_in_max, "Max measured input voltage");
  const vAdcRef = requirePos(inp.v_adc_ref, "ADC reference voltage");
  const bits = Math.trunc(requirePos(inp.adc_bits ?? 12, "ADC resolution bits"));
  const rBottom = requirePos(toSi(requirePos(inp.r_bottom_kohm ?? 10.0, "R2"), "kOhm", "resistance"), "R2 (bottom resistor)");

  let rTopExact = 0.0;
  let rTopStd = 0.0;
  let actualVMax = vAdcRef;
  if (vInMax > vAdcRef) {
    rTopExact = rBottom * (vInMax / vAdcRef - 1.0);
    [rTopStd] = nearestStandardResistor(rTopExact, "E24");
    actualVMax = vAdcRef * (1.0 + rTopStd / rBottom);
  }
  const counts = 2 ** bits - 1;
  const lsbAdcMv = (vAdcRef / counts) * 1000.0;
  const lsbInputMv = (actualVMax / counts) * 1000.0;
  const rTh = rTopStd > 0 ? (rTopStd * rBottom) / (rTopStd + rBottom) : 0.0;
  return {
    calc_type: "adc_scaling",
    category: "Embedded Circuits",
    title: "ADC Input Voltage Scaling",
    formula: "R_top = R_bottom * (V_in_max / V_ref - 1),   LSB = V_in_scale / (2^N - 1)",
    steps: [
      `R_bottom = ${formatSiResistance(rBottom)}, Exact R_top = ${formatSiResistance(rTopExact)}`,
      `Standard E24 R_top = ${formatSiResistance(rTopStd)} -> Full-scale input = ${actualVMax.toFixed(3)} V`,
      `Input resolution (${bits}-bit) = ${lsbInputMv.toFixed(3)} mV/LSB`,
    ],
    outputs: {
      r_top_exact_Ohm: round(rTopExact, 1),
      r_top_E24_Ohm: rTopStd,
      r_bottom_Ohm: rBottom,
      full_scale_input_V: round(actualVMax, 4),
      adc_lsb_mV: round(lsbAdcMv, 4),
      input_lsb_mV: round(lsbInputMv, 4),
      thevenin_impedance_Ohm: round(rTh, 1),
    },
    explanation: "Add a small 10nF-100nF filter cap across R_bottom if source impedance exceeds 10 kOhm for SAR ADC sampling stability.",
  };
}

function calcPwmCalculator(inp: Record<string, any>): CalcResult {
  const fClk = toSi(requirePos(inp.timer_clock, "Timer clock"), inp.clock_unit || "MHz", "frequency");
  const psc = Math.trunc(requireNonNeg(inp.prescaler ?? 0, "Prescaler"));
  const arr = Math.trunc(requirePos(inp.auto_reload_arr, "Auto-reload ARR"));
  const ccr = Math.trunc(requireNonNeg(inp.compare_ccr ?? Math.floor(arr / 2), "Compare CCR"));
  const fPwm = fClk / ((psc + 1) * (arr + 1));
  const dutyPct = Math.min((ccr / (arr + 1)) * 100.0, 100.0);
  const resBits = Math.log2(arr + 1);
  return {
    calc_type: "pwm_calculator",
    category: "Embedded Circuits",
    title: "PWM Frequency & Duty Cycle",
    formula: "f_PWM = f_clk / ((PSC + 1) * (ARR + 1)),   Duty = CCR / (ARR + 1)",
    steps: [`f_PWM = ${formatSiFrequency(fPwm)}`, `Duty Cycle = ${dutyPct.toFixed(2)}%, Resolution = ${resBits.toFixed(2)} bits`],
    outputs: { pwm_frequency_Hz: round(fPwm, 4), pwm_frequency_formatted: formatSiFrequency(fPwm), period_us: round((1.0 / fPwm) * 1e6, 4), duty_cycle_pct: round(dutyPct, 3), resolution_bits: round(resBits, 2) },
    explanation: "Determines hardware timer PWM carrier frequency, period, and duty-cycle bit resolution.",
  };
}

function calcUnitConvert(inp: Record<string, any>): CalcResult {
  const quantity = String(inp.quantity || "").trim().toLowerCase();
  const value = requireFinite(inp.value, "Value");
  const fromU = String(inp.from_unit || "");
  const toU = String(inp.to_unit || "");

  if (quantity === "temperature") {
    const c = fromU === "C" ? value : fromU === "F" ? ((value - 32.0) * 5.0) / 9.0 : fromU === "K" ? value - 273.15 : null;
    if (c === null) throw new Error("Temperature unit must be C, F, or K");
    const res = toU === "C" ? c : toU === "F" ? (c * 9.0) / 5.0 + 32.0 : toU === "K" ? c + 273.15 : null;
    if (res === null) throw new Error("Target temperature unit must be C, F, or K");
    return {
      calc_type: "unit_convert",
      category: "Unit Converter",
      title: "Temperature Conversion",
      formula: "K = C + 273.15,   F = C * 9/5 + 32",
      steps: [`${value} ${fromU} = ${fmtNum(res)} ${toU}`],
      outputs: { converted_value: round(res, 6), unit: toU },
      explanation: "Exact SI/Imperial temperature conversion.",
    };
  }

  const siVal = toSi(value, fromU, quantity);
  const converted = fromSi(siVal, toU, quantity);
  return {
    calc_type: "unit_convert",
    category: "Unit Converter",
    title: `${quantity.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())} Unit Conversion`,
    formula: `1 ${fromU} -> SI -> ${toU}`,
    steps: [`${value} ${fromU} = ${fmtNum(siVal, 6)} (SI) = ${fmtNum(converted, 6)} ${toU}`],
    outputs: { converted_value: round(converted, 9), si_value: siVal, unit: toU },
    explanation: "Deterministic SI unit conversion.",
  };
}
