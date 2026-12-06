export interface PcbCalcResult {
  calc_type: string;
  category: string;
  title: string;
  formula: string;
  steps: string[];
  outputs: Record<string, unknown>;
  limitations: string[];
  explanation: string;
}

const COPPER_RHO_25C = 1.724e-8; // Ohm*m
const COPPER_ALPHA = 0.00393; // /C

const IPC2221_CLEARANCE_TABLE: Array<[number, number, number, number]> = [
  [15, 0.05, 0.1, 0.05],
  [30, 0.05, 0.1, 0.05],
  [50, 0.1, 0.6, 0.13],
  [100, 0.1, 0.6, 0.13],
  [150, 0.2, 0.6, 0.4],
  [170, 0.2, 1.25, 0.4],
  [250, 0.2, 1.25, 0.4],
  [300, 0.2, 1.25, 0.4],
  [500, 0.25, 2.5, 0.8],
];

function pos(val: unknown, name: string): number {
  const n = Number(val);
  if (val === undefined || val === null || val === "" || !Number.isFinite(n) || n <= 0) {
    throw new Error(`${name} must be positive`);
  }
  return n;
}

function round(val: number, digits = 4): number {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

export function ozToUm(oz: number): number {
  return oz * 34.798;
}

export function ozToMil(oz: number): number {
  return oz * 1.37;
}

export function runPcbCalculation(
  calcType: string,
  inputs: Record<string, any>
): PcbCalcResult {
  const handlers: Record<string, (inp: Record<string, any>) => PcbCalcResult> = {
    trace_width: pcbTraceWidth,
    impedance: pcbImpedance,
    via_current: pcbViaCurrent,
    via_resistance: pcbViaResistance,
    copper_weight: pcbCopperWeight,
    layer_stackup: pcbLayerStackup,
    diff_pair_spacing: pcbDiffPairSpacing,
    pcb_power_dissipation: pcbPowerDissipation,
    track_voltage_drop: pcbTrackVoltageDrop,
    pcb_thermal: pcbThermal,
    annular_ring: pcbAnnularRing,
    pcb_clearance: pcbClearance,
    drill_size: pcbDrillSize,
    pad_footprint: pcbPadFootprint,
  };
  const fn = handlers[calcType];
  if (!fn) throw new Error(`Unknown PCB calculation type: ${calcType}`);
  return fn(inputs);
}

function pcbTraceWidth(inp: Record<string, any>): PcbCalcResult {
  const currentA = pos(inp.current_a, "Current (A)");
  const copperOz = pos(inp.copper_oz ?? 1.0, "Copper thickness (oz)");
  const tempRiseC = pos(inp.temp_rise_c ?? 10.0, "Temperature rise (C)");
  const lengthMm = pos(inp.trace_length_mm ?? 50.0, "Trace length (mm)");
  const ambientC = Number(inp.ambient_c ?? 25.0);
  const layer = String(inp.layer ?? "external").trim().toLowerCase();
  if (layer !== "external" && layer !== "internal") {
    throw new Error("Layer must be 'external' or 'internal'");
  }

  const k = layer === "external" ? 0.048 : 0.024;
  const b = 0.44;
  const c = 0.725;

  const areaMils2 = (currentA / (k * tempRiseC ** b)) ** (1.0 / c);
  const thicknessMils = ozToMil(copperOz);
  const widthMils = areaMils2 / thicknessMils;
  const widthMm = widthMils * 0.0254;

  const areaM2 = areaMils2 * 2.54e-5 ** 2;
  const tTrace = ambientC + tempRiseC;
  const rhoT = COPPER_RHO_25C * (1.0 + COPPER_ALPHA * (tTrace - 25.0));
  const resistanceOhm = (rhoT * (lengthMm / 1000.0)) / areaM2;
  const vDrop = currentA * resistanceOhm;
  const pLoss = currentA ** 2 * resistanceOhm;

  return {
    calc_type: "trace_width",
    category: "PCB Design Assistant",
    title: `IPC-2221 PCB Trace Width (${layer === "external" ? "External" : "Internal"} Layer)`,
    formula: "I = k * dT^0.44 * A^0.725  (IPC-2221; k=0.048 ext, k=0.024 int);  W = A / (oz * 1.37 mil)",
    steps: [
      `IPC-2221 constant k = ${k} (${layer} layer), dT = ${tempRiseC} C`,
      `Required cross-sectional area = ${areaMils2.toFixed(2)} mil^2 (${(areaM2 * 1e6).toFixed(4)} mm^2)`,
      `Minimum trace width = ${widthMm.toFixed(3)} mm (${widthMils.toFixed(2)} mil)`,
      `Resistance @ ${tTrace.toFixed(1)} C = ${(resistanceOhm * 1000).toFixed(2)} mOhm, Voltage drop = ${(vDrop * 1000).toFixed(2)} mV`,
    ],
    outputs: {
      required_width_mm: round(widthMm, 4),
      required_width_mil: round(widthMils, 2),
      cross_section_mil2: round(areaMils2, 2),
      resistance_Ohm: round(resistanceOhm, 5),
      resistance_mOhm: round(resistanceOhm * 1000, 3),
      voltage_drop_V: round(vDrop, 5),
      voltage_drop_mV: round(vDrop * 1000, 2),
      power_loss_W: round(pLoss, 5),
      method: "IPC-2221",
    },
    limitations: [
      "IPC-2221 is derived from legacy empirical curves without accounting for adjacent copper planes, via thermal conduction, or board thickness.",
      "For high-current or tight-space designs, IPC-2152 yields more accurate thermal margins; always validate against your PCB fabricator's design rules.",
    ],
    explanation: "Computes minimum copper trace width for a target steady-state DC current and allowable temperature rise.",
  };
}

function pcbImpedance(inp: Record<string, any>): PcbCalcResult {
  const mode = String(inp.topology ?? "microstrip").trim().toLowerCase();
  const er = pos(inp.dielectric_er ?? 4.4, "Dielectric constant Er");
  const wMm = pos(inp.trace_width_mm, "Trace width (mm)");
  const hMm = pos(inp.dielectric_height_mm, "Dielectric height H (mm)");
  const tOz = pos(inp.copper_oz ?? 1.0, "Copper thickness (oz)");
  const tMm = ozToUm(tOz) / 1000.0;
  const sMm = Number(inp.trace_spacing_mm ?? 0.2);

  let formula = "";
  let outputs: Record<string, unknown> = {};

  if (mode === "microstrip") {
    const z0 = (87.0 / Math.sqrt(er + 1.41)) * Math.log((5.98 * hMm) / (0.8 * wMm + tMm));
    const erEff = (er + 1.0) / 2.0 + ((er - 1.0) / 2.0) * (1.0 / Math.sqrt(1.0 + 12.0 * (hMm / wMm)));
    formula = "Z0 = (87 / sqrt(Er + 1.41)) * ln(5.98*H / (0.8*W + T))  [IPC-2141A Microstrip]";
    outputs = { z0_Ohm: round(z0, 2), effective_er: round(erEff, 3), prop_delay_ps_per_mm: round(3.3356 * Math.sqrt(erEff), 3) };
  } else if (mode === "stripline") {
    const bMm = Number(inp.plane_to_plane_mm || 2.0 * hMm + tMm);
    const z0 = (60.0 / Math.sqrt(er)) * Math.log((4.0 * bMm) / (0.67 * Math.PI * (0.8 * wMm + tMm)));
    formula = "Z0 = (60 / sqrt(Er)) * ln(4*B / (0.67*pi*(0.8*W + T)))  [IPC-2141A Stripline]";
    outputs = { z0_Ohm: round(z0, 2), effective_er: round(er, 3), plane_to_plane_B_mm: round(bMm, 3), prop_delay_ps_per_mm: round(3.3356 * Math.sqrt(er), 3) };
  } else if (mode === "differential" || mode === "diff_microstrip" || mode === "diff_stripline") {
    pos(sMm, "Trace spacing S (mm)");
    let z0 = 0;
    let zDiff = 0;
    if (mode === "diff_stripline") {
      const bMm = Number(inp.plane_to_plane_mm || 2.0 * hMm + tMm);
      z0 = (60.0 / Math.sqrt(er)) * Math.log((4.0 * bMm) / (0.67 * Math.PI * (0.8 * wMm + tMm)));
      zDiff = 2.0 * z0 * (1.0 - 0.347 * Math.exp((-2.9 * sMm) / bMm));
      formula = "Z_diff ≈ 2 * Z0 * (1 - 0.347 * exp(-2.9 * S / B))  [Edge-coupled Stripline]";
    } else {
      z0 = (87.0 / Math.sqrt(er + 1.41)) * Math.log((5.98 * hMm) / (0.8 * wMm + tMm));
      zDiff = 2.0 * z0 * (1.0 - 0.48 * Math.exp((-0.96 * sMm) / hMm));
      formula = "Z_diff ≈ 2 * Z0 * (1 - 0.48 * exp(-0.96 * S / H))  [Edge-coupled Microstrip]";
    }
    outputs = {
      single_ended_z0_Ohm: round(z0, 2),
      differential_zdiff_Ohm: round(zDiff, 2),
      z_even_Ohm: round(zDiff / 2.0 + (z0 - zDiff / 2.0) * 2.0, 2),
      z_odd_Ohm: round(zDiff / 2.0, 2),
    };
  } else {
    throw new Error("Topology must be microstrip, stripline, differential, diff_microstrip, or diff_stripline");
  }

  return {
    calc_type: "impedance",
    category: "PCB Design Assistant",
    title: `Characteristic Impedance (${mode.replace(/_/g, " ")})`,
    formula,
    steps: [`Inputs: Er=${er}, W=${wMm} mm, H=${hMm} mm, T=${tMm.toFixed(4)} mm (${tOz} oz), S=${sMm} mm`, `Calculated: ${JSON.stringify(outputs)}`],
    outputs,
    limitations: [
      "Closed-form IPC-2141A equations are approximations (typically ±5-10% accurate within 0.1 < W/H < 2.0).",
      "Soldermask coverage, glass weave resin content, and trapezoidal etch factor alter impedance; request controlled-impedance stackup confirmation from your PCB fab.",
    ],
    explanation: "Estimates controlled-impedance trace geometry for high-speed interfaces (USB 90 Ohm, Ethernet/PCIe/HDMI 100 Ohm, DDR 50 Ohm).",
  };
}

function pcbViaCurrent(inp: Record<string, any>): PcbCalcResult {
  const holeMm = pos(inp.finished_hole_mm, "Finished hole diameter (mm)");
  const platingUm = pos(inp.plating_thickness_um ?? 25.0, "Copper plating thickness (um)");
  const tempRiseC = pos(inp.temp_rise_c ?? 10.0, "Temperature rise (C)");
  const tMm = platingUm / 1000.0;
  const rInner = holeMm / 2.0;
  const rOuter = rInner + tMm;
  const areaMm2 = Math.PI * (rOuter ** 2 - rInner ** 2);
  const areaMil2 = areaMm2 / 0.0254 ** 2;
  const iMax = 0.048 * tempRiseC ** 0.44 * areaMil2 ** 0.725;
  return {
    calc_type: "via_current",
    category: "PCB Design Assistant",
    title: "Via Current Carrying Capacity",
    formula: "A_barrel = pi * ((D/2 + t)^2 - (D/2)^2),   I_max = 0.048 * dT^0.44 * A_mil2^0.725",
    steps: [`Barrel cross-section = ${areaMm2.toFixed(4)} mm^2`, `Max current @ ${tempRiseC} C rise = ${iMax.toFixed(2)} A`],
    outputs: { barrel_area_mm2: round(areaMm2, 5), barrel_area_mil2: round(areaMil2, 2), max_current_A: round(iMax, 3) },
    limitations: ["Assumes uniform barrel plating thickness; use multiple parallel vias for high-current power paths."],
    explanation: "Estimates steady-state DC current capability of a plated through-hole via.",
  };
}

function pcbViaResistance(inp: Record<string, any>): PcbCalcResult {
  const holeMm = pos(inp.finished_hole_mm, "Finished hole diameter (mm)");
  const boardMm = pos(inp.board_thickness_mm ?? 1.6, "Board thickness (mm)");
  const platingUm = pos(inp.plating_thickness_um ?? 25.0, "Plating thickness (um)");
  const tMm = platingUm / 1000.0;
  const rInner = holeMm / 2.0;
  const areaM2 = Math.PI * ((rInner + tMm) ** 2 - rInner ** 2) * 1e-6;
  const rOhm = (COPPER_RHO_25C * (boardMm / 1000.0)) / areaM2;
  const hIn = boardMm / 25.4;
  const dIn = holeMm / 25.4;
  const lNh = 5.08 * hIn * (Math.log((4.0 * hIn) / dIn) + 1.0);
  return {
    calc_type: "via_resistance",
    category: "PCB Design Assistant",
    title: "Via Resistance & Parasitic Inductance",
    formula: "R_via = rho * L / A_barrel,   L_via ≈ 5.08*h*(ln(4*h/d) + 1) nH",
    steps: [`Via DC resistance = ${(rOhm * 1000).toFixed(3)} mOhm`, `Via inductance ≈ ${lNh.toFixed(3)} nH`],
    outputs: { via_resistance_mOhm: round(rOhm * 1000, 4), via_inductance_nH: round(lNh, 3) },
    limitations: ["Verify minimum plating thickness (typically 20-25 um for IPC Class 2) with fabricator."],
    explanation: "Evaluates voltage drop and high-frequency parasitic inductance of a PCB via.",
  };
}

function pcbCopperWeight(inp: Record<string, any>): PcbCalcResult {
  const val = pos(inp.value, "Copper thickness value");
  const unit = String(inp.unit ?? "oz").toLowerCase();
  const oz = unit === "oz" ? val : unit === "um" ? val / 34.798 : unit === "mil" ? val / 1.37 : unit === "mm" ? (val * 1000.0) / 34.798 : NaN;
  if (!Number.isFinite(oz)) throw new Error("Unit must be oz, um, mil, or mm");
  return {
    calc_type: "copper_weight",
    category: "PCB Design Assistant",
    title: "Copper Weight / Thickness Converter",
    formula: "1 oz/ft^2 ≈ 34.8 um ≈ 1.37 mil ≈ 0.0348 mm",
    steps: [`${oz.toFixed(3)} oz = ${ozToUm(oz).toFixed(2)} um = ${ozToMil(oz).toFixed(3)} mil`],
    outputs: { oz_per_ft2: round(oz, 4), micrometers_um: round(ozToUm(oz), 2), mils: round(ozToMil(oz), 3), millimeters_mm: round(ozToUm(oz) / 1000.0, 4) },
    limitations: ["External layers typically receive additional electroplating (+0.5 oz) over base foil."],
    explanation: "Converts PCB copper foil weight (oz/ft²) to linear thickness units.",
  };
}

function pcbLayerStackup(inp: Record<string, any>): PcbCalcResult {
  const layers = Math.trunc(Number(inp.layer_count ?? 4));
  const coreMm = pos(inp.core_thickness_mm ?? 1.0, "Core thickness (mm)");
  const prepregMm = Number(inp.prepreg_thickness_mm ?? 0.2);
  const outerOz = Number(inp.outer_copper_oz ?? 1.0);
  const innerOz = Number(inp.inner_copper_oz ?? 0.5);
  const soldermaskMm = Number(inp.soldermask_mm ?? 0.02);

  let dielectricTotal = coreMm;
  let total = 0;
  if (layers === 2) {
    total = coreMm + 2 * (ozToUm(outerOz) / 1000.0) + 2 * soldermaskMm;
  } else {
    const cores = Math.max(Math.floor(layers / 2) - 1, 1);
    const prepregs = Math.max(layers - 2, 2);
    const copperTotal = (2 * ozToUm(outerOz) + Math.max(layers - 2, 0) * ozToUm(innerOz)) / 1000.0;
    dielectricTotal = cores * coreMm + (layers === 4 ? 2 : prepregs) * prepregMm;
    total = dielectricTotal + copperTotal + 2 * soldermaskMm;
  }

  return {
    calc_type: "layer_stackup",
    category: "PCB Design Assistant",
    title: `${layers}-Layer PCB Stackup Thickness`,
    formula: "T_total = Sum(Cores) + Sum(Prepregs) + Sum(Copper) + 2 * Soldermask",
    steps: [`Layer count: ${layers}`, `Dielectric total: ${dielectricTotal.toFixed(3)} mm`, `Estimated finished thickness: ${total.toFixed(3)} mm`],
    outputs: { layer_count: layers, finished_thickness_mm: round(total, 3), dielectric_thickness_mm: round(dielectricTotal, 3), standard_1_6mm_delta_mm: round(total - 1.6, 3) },
    limitations: ["Prepreg pressed thickness varies with copper coverage density; confirm final stackup with PCB manufacturer."],
    explanation: "Computes total laminated PCB thickness from core, prepreg, copper foil, and soldermask layers.",
  };
}

function pcbDiffPairSpacing(inp: Record<string, any>): PcbCalcResult {
  const targetZdiff = pos(inp.target_zdiff_ohm ?? 90.0, "Target differential impedance (Ohm)");
  const er = pos(inp.dielectric_er ?? 4.4, "Dielectric constant Er");
  const hMm = pos(inp.dielectric_height_mm ?? 0.2, "Dielectric height H (mm)");
  const tOz = pos(inp.copper_oz ?? 1.0, "Copper thickness (oz)");
  const tMm = ozToUm(tOz) / 1000.0;
  const sMm = pos(inp.trace_spacing_mm ?? 0.15, "Spacing S (mm)");

  let low = 0.05;
  let high = 5.0;
  let bestW = 0.2;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2.0;
    const z0 = (87.0 / Math.sqrt(er + 1.41)) * Math.log((5.98 * hMm) / (0.8 * mid + tMm));
    const zDiff = 2.0 * z0 * (1.0 - 0.48 * Math.exp((-0.96 * sMm) / hMm));
    bestW = mid;
    if (zDiff > targetZdiff) low = mid;
    else high = mid;
  }

  return {
    calc_type: "diff_pair_spacing",
    category: "PCB Design Assistant",
    title: "Differential Pair Geometry Estimator",
    formula: "Numerical solve of IPC-2141A edge-coupled microstrip for target Z_diff",
    steps: [`Target Z_diff = ${targetZdiff} Ohm, S = ${sMm} mm`, `Estimated trace width W = ${bestW.toFixed(3)} mm (${(bestW / 0.0254).toFixed(2)} mil)`],
    outputs: { estimated_trace_width_mm: round(bestW, 4), estimated_trace_width_mil: round(bestW / 0.0254, 2), spacing_mm: sMm, target_zdiff_Ohm: targetZdiff },
    limitations: ["Requires fab impedance coupon validation before production release."],
    explanation: "Finds trace width for a given spacing and dielectric height to hit USB (90 Ohm) or Ethernet/LVDS (100 Ohm) targets.",
  };
}

function pcbPowerDissipation(inp: Record<string, any>): PcbCalcResult {
  if ("trace_width_mm" in inp && !("board_area_cm2" in inp)) {
    return pcbTrackVoltageDrop(inp);
  }
  const areaCm2 = pos(inp.board_area_cm2 ?? 25.0, "Copper/PCB area (cm^2)");
  const maxRiseC = pos(inp.max_temp_rise_c ?? 20.0, "Max allowable temp rise (C)");
  const sides = Math.trunc(Number(inp.dissipating_sides ?? 2));
  const hConv = Number(inp.convection_coeff_w_m2k ?? 11.0);
  const areaM2 = areaCm2 * 1e-4 * (sides === 2 ? 2.0 : 1.0);
  const maxPowerW = hConv * areaM2 * maxRiseC;
  return {
    calc_type: "pcb_power_dissipation",
    category: "PCB Design Assistant",
    title: "PCB Power Dissipation Capacity",
    formula: "P_max ≈ h_conv * A_eff * dT_max",
    steps: [`Effective surface area (${sides} sides) = ${(areaM2 * 1e4).toFixed(1)} cm^2`, `Max passive dissipation for ${maxRiseC} C rise = ${maxPowerW.toFixed(2)} W`],
    outputs: { max_dissipation_W: round(maxPowerW, 3), effective_area_cm2: round(areaM2 * 1e4, 2), power_density_mW_per_cm2: round((maxPowerW * 1000.0) / areaCm2, 2) },
    limitations: ["Still-air natural convection estimate; forced airflow or metal-core PCBs increase capacity significantly."],
    explanation: "Estimates maximum steady-state power a PCB area can passively dissipate before exceeding a target temperature rise.",
  };
}

function pcbTrackVoltageDrop(inp: Record<string, any>): PcbCalcResult {
  const currentA = pos(inp.current_a, "Current (A)");
  const widthMm = pos(inp.trace_width_mm, "Trace width (mm)");
  const lengthMm = pos(inp.trace_length_mm, "Trace length (mm)");
  const copperOz = pos(inp.copper_oz ?? 1.0, "Copper thickness (oz)");
  const tempC = Number(inp.trace_temp_c ?? 25.0);
  const tMm = ozToUm(copperOz) / 1000.0;
  const areaM2 = widthMm * 1e-3 * (tMm * 1e-3);
  const rho = COPPER_RHO_25C * (1.0 + COPPER_ALPHA * (tempC - 25.0));
  const rOhm = (rho * (lengthMm * 1e-3)) / areaM2;
  const vDrop = currentA * rOhm;
  const pLoss = currentA ** 2 * rOhm;
  return {
    calc_type: "track_voltage_drop",
    category: "PCB Design Assistant",
    title: "PCB Track Resistance, Voltage Drop & Power Loss",
    formula: "R = rho(T) * L / (W * T),   V_drop = I * R,   P_loss = I^2 * R",
    steps: [`Resistance = ${(rOhm * 1000).toFixed(3)} mOhm, Voltage drop = ${(vDrop * 1000).toFixed(2)} mV, Loss = ${(pLoss * 1000).toFixed(2)} mW`],
    outputs: { resistance_mOhm: round(rOhm * 1000, 3), voltage_drop_mV: round(vDrop * 1000, 3), power_loss_mW: round(pLoss * 1000, 3) },
    limitations: ["Does not include via or connector contact resistance."],
    explanation: "Evaluates IR voltage droop and Joule heating along a fixed copper trace geometry.",
  };
}

function pcbThermal(inp: Record<string, any>): PcbCalcResult {
  const powerW = pos(inp.total_power_w, "Total board power (W)");
  const areaCm2 = pos(inp.board_area_cm2, "Effective PCB copper area (cm^2)");
  const tAmb = Number(inp.ambient_temp_c ?? 25.0);
  const sides = Math.trunc(Number(inp.dissipating_sides ?? 2));
  const hConv = Number(inp.convection_coeff_w_m2k ?? 11.0);
  const areaM2 = areaCm2 * 1e-4 * (sides === 2 ? 2.0 : 1.0);
  const deltaT = powerW / (hConv * areaM2);
  const tBoard = tAmb + deltaT;
  return {
    calc_type: "pcb_thermal",
    category: "PCB Design Assistant",
    title: "PCB Natural Convection Temperature Rise",
    formula: "dT ≈ P / (h_conv * A_eff)",
    steps: [`Effective area = ${(areaM2 * 1e4).toFixed(1)} cm^2`, `Temperature rise ≈ ${deltaT.toFixed(1)} C -> Board temp = ${tBoard.toFixed(1)} C`],
    outputs: { temp_rise_C: round(deltaT, 2), estimated_board_temp_C: round(tBoard, 2), power_density_mW_per_cm2: round((powerW * 1000.0) / areaCm2, 2) },
    limitations: ["First-order uniform-temperature estimate in still air; hot spots around power ICs require local thermal vias or FEA."],
    explanation: "Estimates average steady-state PCB surface temperature rise under natural convection.",
  };
}

function pcbAnnularRing(inp: Record<string, any>): PcbCalcResult {
  const padMm = pos(inp.pad_diameter_mm, "Pad diameter (mm)");
  const holeMm = pos(inp.finished_hole_mm, "Finished hole diameter (mm)");
  const drillTolMm = Number(inp.drill_wander_mm ?? 0.05);
  if (padMm <= holeMm) throw new Error("Pad diameter must exceed finished hole diameter.");
  const nominalAr = (padMm - holeMm) / 2.0;
  const minAr = (padMm - holeMm - drillTolMm) / 2.0;
  const ipcClass2Pass = minAr >= 0.05;
  return {
    calc_type: "annular_ring",
    category: "PCB Design Assistant",
    title: "PCB Annular Ring Calculator",
    formula: "AR_nom = (D_pad - D_hole) / 2,   AR_min = (D_pad - D_hole - Tol) / 2",
    steps: [`Nominal = ${nominalAr.toFixed(3)} mm, Worst-case = ${minAr.toFixed(3)} mm`, `IPC-2221 Class 2 (>= 0.05 mm): ${ipcClass2Pass ? "PASS" : "FAIL / BREAKOUT RISK"}`],
    outputs: { nominal_annular_ring_mm: round(nominalAr, 4), worst_case_annular_ring_mm: round(minAr, 4), ipc_class2_compliant: ipcClass2Pass },
    limitations: ["Verify exact drill registration tolerance (+/- 0.05 to 0.10 mm) with your PCB fab."],
    explanation: "Checks copper pad ring margin around drilled holes to prevent drill breakout.",
  };
}

function pcbClearance(inp: Record<string, any>): PcbCalcResult {
  const peakV = pos(inp.peak_voltage_v, "Peak working voltage (V)");
  const env = String(inp.environment ?? "external_uncoated").toLowerCase();
  let b1 = 0;
  let b2 = 0;
  let b4 = 0;
  if (peakV <= 500) {
    const row = IPC2221_CLEARANCE_TABLE.find((r) => peakV <= r[0])!;
    [, b1, b2, b4] = row;
  } else {
    const excess = peakV - 500.0;
    b1 = 0.25 + excess * 0.0025;
    b2 = 2.5 + excess * 0.005;
    b4 = 0.8 + excess * 0.00305;
  }
  const selected = env === "internal" ? b1 : env === "external_coated" ? b4 : b2;
  return {
    calc_type: "pcb_clearance",
    category: "PCB Design Assistant",
    title: "IPC-2221 Electrical Clearance",
    formula: "IPC-2221 Table 6-1 Minimum Conductor Spacing vs Peak Voltage",
    steps: [`Peak voltage = ${peakV} V, Environment = ${env}`, `Minimum clearance = ${selected.toFixed(3)} mm (${(selected / 0.0254).toFixed(1)} mil)`],
    outputs: { min_clearance_mm: round(selected, 4), min_clearance_mil: round(selected / 0.0254, 2), internal_b1_mm: round(b1, 4), external_uncoated_b2_mm: round(b2, 4), external_coated_b4_mm: round(b4, 4) },
    limitations: ["Mains-connected or UL/IEC 62368-1 safety isolation requires creepage/clearance per Pollution Degree & Overvoltage Category."],
    explanation: "Determines minimum copper-to-copper spacing to prevent arc-over at working peak voltage.",
  };
}

function pcbDrillSize(inp: Record<string, any>): PcbCalcResult {
  const leadMaxMm = pos(inp.max_lead_diameter_mm, "Max component lead diameter (mm)");
  const level = String(inp.producibility_level ?? "B").toUpperCase();
  const allowance = level === "A" ? 0.25 : level === "B" ? 0.2 : 0.15;
  const finishedHole = round(leadMaxMm + allowance, 2);
  const drillTool = round(finishedHole + 0.1, 2);
  const padDia = round(finishedHole + (level === "A" ? 0.6 : level === "B" ? 0.5 : 0.4), 2);
  return {
    calc_type: "drill_size",
    category: "PCB Design Assistant",
    title: `Through-Hole Drill & Pad Size (IPC-2221 Level ${level})`,
    formula: "D_hole = D_lead_max + Allowance,   D_drill ≈ D_hole + 0.10 mm plating",
    steps: [`Finished hole = ${finishedHole.toFixed(2)} mm`, `Drill bit = ${drillTool.toFixed(2)} mm`, `Pad diameter = ${padDia.toFixed(2)} mm`],
    outputs: { finished_hole_mm: finishedHole, recommended_drill_mm: drillTool, recommended_pad_mm: padDia },
    limitations: ["For square pins, use diagonal sqrt(W^2 + T^2) as max lead diameter."],
    explanation: "Sizes plated through-holes for reliable solder wicking and lead insertion.",
  };
}

function pcbPadFootprint(inp: Record<string, any>): PcbCalcResult {
  const pkg = String(inp.package_preset ?? "0603").toUpperCase();
  const presets: Record<string, { padW: number; padL: number; pitchCenter: number; courtyard: string }> = {
    "0402": { padW: 0.6, padL: 0.6, pitchCenter: 1.0, courtyard: "1.90 x 1.00 mm" },
    "0603": { padW: 0.9, padL: 0.9, pitchCenter: 1.6, courtyard: "2.90 x 1.40 mm" },
    "0805": { padW: 1.3, padL: 1.1, pitchCenter: 1.9, courtyard: "3.40 x 1.80 mm" },
    "1206": { padW: 1.6, padL: 1.2, pitchCenter: 3.0, courtyard: "4.60 x 2.10 mm" },
  };
  if (pkg in presets && (inp.custom_length_mm === undefined || inp.custom_length_mm === null || inp.custom_length_mm === "")) {
    const p = presets[pkg];
    return {
      calc_type: "pad_footprint",
      category: "PCB Design Assistant",
      title: `SMD Pad & Footprint Dimensions (${pkg} Metric/Imperial)`,
      formula: "IPC-7351 Nominal (Density Level B) SMD Land Pattern",
      steps: [`Pad Width=${p.padW} mm, Pad Length=${p.padL} mm, Center-to-Center=${p.pitchCenter} mm`],
      outputs: { package: pkg, pad_width_mm: p.padW, pad_length_mm: p.padL, center_spacing_mm: p.pitchCenter, courtyard_mm: p.courtyard },
      limitations: ["Always cross-check component manufacturer datasheet recommended land pattern."],
      explanation: "Provides standard IPC-7351 Level B SMD footprint dimensions.",
    };
  }

  const compLen = pos(inp.custom_length_mm, "Component length L (mm)");
  const termLen = pos(inp.terminal_length_mm, "Terminal length T (mm)");
  const termW = pos(inp.terminal_width_mm, "Terminal width W (mm)");
  const toe = 0.35;
  const heel = 0.35;
  const side = 0.05;
  const padL = round(termLen + toe + heel, 3);
  const padW = round(termW + 2 * side, 3);
  const centerToCenter = round(compLen - termLen + toe - heel, 3);
  return {
    calc_type: "pad_footprint",
    category: "PCB Design Assistant",
    title: "Custom SMD Pad Estimator (IPC-7351 Nominal)",
    formula: "Pad_L = T + Toe + Heel,   Pad_W = W + 2*Side",
    steps: [`Pad = ${padW} x ${padL} mm, Center spacing = ${centerToCenter} mm`],
    outputs: { pad_width_mm: padW, pad_length_mm: padL, center_spacing_mm: centerToCenter },
    limitations: ["Verify thermal relief and solder paste stencil aperture ratio (typically 1:1 or 90%)."],
    explanation: "Calculates IPC-7351 Level B land pattern dimensions from component body and lead tolerances.",
  };
}
