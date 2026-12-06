export interface CalcField {
  key: string;
  label: string;
  type: "number" | "text" | "select";
  defaultValue: string | number;
  unitKey?: string;
  units?: string[];
  defaultUnit?: string;
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
}

export interface CalcDefinition {
  id: string;
  category: string;
  title: string;
  description: string;
  fields: CalcField[];
  requiredRule?: string;
  expectedOutputs?: string[];
}

export const ELECTRONICS_CALCULATORS: CalcDefinition[] = [
  // A. Basic Electronics
  {
    id: "ohms_law",
    category: "Basic Electronics",
    title: "Ohm's Law & Power",
    description: "Enter any two quantities (V, I, R, or P) to solve the remaining two.",
    requiredRule: "Provide any 2 of the 4 fields (Voltage, Current, Resistance, Power).",
    expectedOutputs: ["Voltage (V)", "Current (A / mA)", "Resistance (Ω)", "Power (W / mW)"],
    fields: [
      { key: "voltage", label: "Voltage (V)", type: "number", defaultValue: "12", unitKey: "voltage_unit", units: ["mV", "V", "kV"], defaultUnit: "V", required: false },
      { key: "current", label: "Current (I)", type: "number", defaultValue: "", unitKey: "current_unit", units: ["uA", "mA", "A"], defaultUnit: "A", placeholder: "Leave blank to solve", required: false },
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "1000", unitKey: "resistance_unit", units: ["mOhm", "Ohm", "kOhm", "MOhm"], defaultUnit: "Ohm", required: false },
      { key: "power", label: "Power (P)", type: "number", defaultValue: "", unitKey: "power_unit", units: ["mW", "W"], defaultUnit: "W", placeholder: "Optional", required: false },
    ],
  },
  {
    id: "voltage",
    category: "Basic Electronics",
    title: "Voltage Drop (V = I × R)",
    description: "Compute voltage across a resistance for a given current.",
    fields: [
      { key: "current", label: "Current (I)", type: "number", defaultValue: "20", unitKey: "current_unit", units: ["uA", "mA", "A"], defaultUnit: "mA" },
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "470", unitKey: "resistance_unit", units: ["Ohm", "kOhm"], defaultUnit: "Ohm" },
    ],
  },
  {
    id: "current",
    category: "Basic Electronics",
    title: "Current (I = V / R)",
    description: "Compute steady-state current through a resistance.",
    fields: [
      { key: "voltage", label: "Voltage (V)", type: "number", defaultValue: "5", unitKey: "voltage_unit", units: ["mV", "V"], defaultUnit: "V" },
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "1", unitKey: "resistance_unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "kOhm" },
    ],
  },
  {
    id: "resistance",
    category: "Basic Electronics",
    title: "Resistance (R = V / I)",
    description: "Calculate required resistance and nearest E24 standard value.",
    fields: [
      { key: "voltage", label: "Voltage (V)", type: "number", defaultValue: "3.3", unitKey: "voltage_unit", units: ["mV", "V"], defaultUnit: "V" },
      { key: "current", label: "Current (I)", type: "number", defaultValue: "15", unitKey: "current_unit", units: ["uA", "mA", "A"], defaultUnit: "mA" },
    ],
  },
  {
    id: "power",
    category: "Basic Electronics",
    title: "Electrical Power (P = V × I)",
    description: "Calculate DC power dissipation.",
    fields: [
      { key: "voltage", label: "Voltage (V)", type: "number", defaultValue: "12", unitKey: "voltage_unit", units: ["mV", "V"], defaultUnit: "V" },
      { key: "current", label: "Current (I)", type: "number", defaultValue: "500", unitKey: "current_unit", units: ["mA", "A"], defaultUnit: "mA" },
    ],
  },
  {
    id: "series_resistance",
    category: "Basic Electronics",
    title: "Series Resistance",
    description: "Sum multiple comma-separated resistors in series.",
    fields: [
      { key: "values", label: "Resistors (comma-separated)", type: "text", defaultValue: "100, 220, 470", unitKey: "unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "Ohm" },
    ],
  },
  {
    id: "parallel_resistance",
    category: "Basic Electronics",
    title: "Parallel Resistance",
    description: "Compute equivalent resistance of resistors in parallel.",
    fields: [
      { key: "values", label: "Resistors (comma-separated)", type: "text", defaultValue: "1000, 1000", unitKey: "unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "Ohm" },
    ],
  },
  {
    id: "series_capacitance",
    category: "Basic Electronics",
    title: "Series Capacitance",
    description: "Reciprocal equivalent capacitance for series capacitors.",
    fields: [
      { key: "values", label: "Capacitors (comma-separated)", type: "text", defaultValue: "10, 10", unitKey: "unit", units: ["pF", "nF", "uF", "mF"], defaultUnit: "uF" },
    ],
  },
  {
    id: "parallel_capacitance",
    category: "Basic Electronics",
    title: "Parallel Capacitance",
    description: "Total capacitance for parallel capacitors.",
    fields: [
      { key: "values", label: "Capacitors (comma-separated)", type: "text", defaultValue: "10, 22, 100", unitKey: "unit", units: ["pF", "nF", "uF", "mF"], defaultUnit: "uF" },
    ],
  },
  {
    id: "series_inductance",
    category: "Basic Electronics",
    title: "Series Inductance",
    description: "Total uncoupled series inductance.",
    fields: [
      { key: "values", label: "Inductors (comma-separated)", type: "text", defaultValue: "10, 22", unitKey: "unit", units: ["nH", "uH", "mH", "H"], defaultUnit: "uH" },
    ],
  },
  {
    id: "led_resistor",
    category: "Basic Electronics",
    title: "LED Current Limiting Resistor",
    description: "Exact & E24 resistor value, actual current, and wattage rating.",
    fields: [
      { key: "supply_voltage", label: "Supply Voltage", type: "number", defaultValue: "5", unitKey: "supply_unit", units: ["V", "mV"], defaultUnit: "V" },
      { key: "led_forward_voltage", label: "LED Forward Voltage (Vf)", type: "number", defaultValue: "2.0", unitKey: "led_voltage_unit", units: ["V", "mV"], defaultUnit: "V" },
      { key: "led_current", label: "Target LED Current (If)", type: "number", defaultValue: "15", unitKey: "current_unit", units: ["mA", "A"], defaultUnit: "mA" },
      { key: "led_series_count", label: "LEDs in Series", type: "number", defaultValue: "1" },
    ],
  },

  // B. Resistor Tools (plus custom visual resistor widget in UI)
  {
    id: "e_series_lookup",
    category: "Resistor Tools",
    title: "E-Series Standard Resistor Lookup",
    description: "Find nearest E6, E12, E24, or E96 standard resistor and % error.",
    fields: [
      { key: "resistance", label: "Target Resistance", type: "number", defaultValue: "348", unitKey: "unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "Ohm" },
      {
        key: "series", label: "E-Series", type: "select", defaultValue: "E24",
        options: [
          { value: "E6", label: "E6 (20%)" },
          { value: "E12", label: "E12 (10%)" },
          { value: "E24", label: "E24 (5%)" },
          { value: "E96", label: "E96 (1%)" },
        ],
      },
    ],
  },

  // C. Battery Calculations
  {
    id: "battery_backup_time",
    category: "Battery Calculations",
    title: "Battery Backup Time (Theoretical vs Practical)",
    description: "Compares ideal theoretical runtime with practical runtime using chemistry DoD & converter efficiency.",
    fields: [
      {
        key: "chemistry", label: "Chemistry", type: "select", defaultValue: "li-ion",
        options: [
          { value: "li-ion", label: "Li-ion (3.7V nom)" },
          { value: "lipo", label: "LiPo (3.7V nom)" },
          { value: "lifepo4", label: "LiFePO4 (3.2V nom)" },
          { value: "lead-acid", label: "Lead-Acid (12V nom)" },
        ],
      },
      { key: "capacity_ah", label: "Pack Capacity (Ah)", type: "number", defaultValue: "5.0" },
      { key: "nominal_voltage", label: "Pack Voltage (V)", type: "number", defaultValue: "11.1" },
      { key: "load_power_w", label: "Load Power (W)", type: "number", defaultValue: "10" },
      { key: "converter_efficiency", label: "Converter Efficiency (0-1)", type: "number", defaultValue: "0.90" },
      { key: "usable_dod", label: "Usable DoD (0-1)", type: "number", defaultValue: "0.85" },
    ],
  },
  {
    id: "battery_capacity",
    category: "Battery Calculations",
    title: "Required Battery Capacity (Ah)",
    description: "Size battery Ah for a target backup duration.",
    fields: [
      {
        key: "chemistry", label: "Chemistry", type: "select", defaultValue: "lifepo4",
        options: [
          { value: "li-ion", label: "Li-ion" },
          { value: "lipo", label: "LiPo" },
          { value: "lifepo4", label: "LiFePO4" },
          { value: "lead-acid", label: "Lead-Acid" },
        ],
      },
      { key: "target_runtime_hr", label: "Target Backup (Hours)", type: "number", defaultValue: "6" },
      { key: "nominal_voltage", label: "System Pack Voltage (V)", type: "number", defaultValue: "12.8" },
      { key: "load_power_w", label: "Load Power (W)", type: "number", defaultValue: "12" },
    ],
  },
  {
    id: "battery_energy_wh",
    category: "Battery Calculations",
    title: "Battery Energy (Wh / kWh / J)",
    description: "Convert Ah and voltage to stored energy.",
    fields: [
      { key: "capacity_ah", label: "Capacity (Ah)", type: "number", defaultValue: "7.2" },
      { key: "voltage", label: "Nominal Voltage (V)", type: "number", defaultValue: "12" },
    ],
  },
  {
    id: "series_battery",
    category: "Battery Calculations",
    title: "Series Battery Pack Voltage",
    description: "Calculate nominal, full-charge, and cutoff voltage for N series cells.",
    fields: [
      {
        key: "chemistry", label: "Cell Chemistry", type: "select", defaultValue: "li-ion",
        options: [
          { value: "li-ion", label: "Li-ion (3.7V)" },
          { value: "lipo", label: "LiPo (3.7V)" },
          { value: "lifepo4", label: "LiFePO4 (3.2V)" },
          { value: "lead-acid", label: "Lead-Acid (12V block)" },
        ],
      },
      { key: "series_cells", label: "Cells in Series (Ns)", type: "number", defaultValue: "3" },
      { key: "cell_capacity_ah", label: "Single Cell Capacity (Ah)", type: "number", defaultValue: "2.6" },
    ],
  },
  {
    id: "parallel_battery",
    category: "Battery Calculations",
    title: "Parallel Battery Capacity",
    description: "Calculate total pack capacity and continuous current limit.",
    fields: [
      {
        key: "chemistry", label: "Cell Chemistry", type: "select", defaultValue: "li-ion",
        options: [
          { value: "li-ion", label: "Li-ion" },
          { value: "lipo", label: "LiPo" },
          { value: "lifepo4", label: "LiFePO4" },
          { value: "lead-acid", label: "Lead-Acid" },
        ],
      },
      { key: "parallel_cells", label: "Cells in Parallel (Np)", type: "number", defaultValue: "2" },
      { key: "cell_capacity_ah", label: "Single Cell Capacity (Ah)", type: "number", defaultValue: "2.6" },
      { key: "cell_c_rating", label: "Max Continuous C-Rating", type: "number", defaultValue: "2" },
    ],
  },
  {
    id: "battery_discharge_current",
    category: "Battery Calculations",
    title: "Battery Discharge Current & C-Rate",
    description: "Compute actual battery draw including DC-DC losses.",
    fields: [
      { key: "load_power_w", label: "Load Power (W)", type: "number", defaultValue: "25" },
      { key: "pack_voltage_v", label: "Pack Voltage (V)", type: "number", defaultValue: "11.1" },
      { key: "capacity_ah", label: "Pack Capacity (Ah)", type: "number", defaultValue: "2.5" },
      { key: "efficiency", label: "Efficiency (0-1)", type: "number", defaultValue: "0.90" },
    ],
  },
  {
    id: "battery_c_rating",
    category: "Battery Calculations",
    title: "Battery C-Rating Current",
    description: "Maximum current from C-rate and capacity.",
    fields: [
      { key: "capacity_ah", label: "Capacity (Ah)", type: "number", defaultValue: "2.2" },
      { key: "c_rating", label: "C-Rating", type: "number", defaultValue: "10" },
    ],
  },
  {
    id: "battery_runtime",
    category: "Battery Calculations",
    title: "Estimated Battery Runtime (mA Load)",
    description: "Estimate theoretical vs practical runtime from mAh capacity and DC current draw.",
    fields: [
      {
        key: "chemistry", label: "Chemistry", type: "select", defaultValue: "li-ion",
        options: [
          { value: "li-ion", label: "Li-ion (3.7V nom)" },
          { value: "lipo", label: "LiPo (3.7V nom)" },
          { value: "lifepo4", label: "LiFePO4 (3.2V nom)" },
          { value: "lead-acid", label: "Lead-Acid (12V nom)" },
        ],
      },
      { key: "capacity_mah", label: "Battery Capacity (mAh)", type: "number", defaultValue: "2600" },
      { key: "load_current_ma", label: "Average Load Current (mA)", type: "number", defaultValue: "85" },
      { key: "converter_efficiency", label: "Regulator Efficiency (0-1)", type: "number", defaultValue: "0.90" },
      { key: "usable_dod", label: "Usable DoD (0-1)", type: "number", defaultValue: "0.85" },
    ],
  },
  {
    id: "dc_load_power",
    category: "Battery Calculations",
    title: "DC Duty-Cycled Load Consumption",
    description: "IoT active/sleep average current and daily Wh budget.",
    fields: [
      { key: "voltage_v", label: "System Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "active_current_ma", label: "Active Current (mA)", type: "number", defaultValue: "120" },
      { key: "sleep_current_ua", label: "Sleep Current (uA)", type: "number", defaultValue: "25" },
      { key: "active_duty_pct", label: "Active Duty Cycle (%)", type: "number", defaultValue: "5" },
    ],
  },
  {
    id: "battery_charge_time",
    category: "Battery Calculations",
    title: "Battery Charging Time Estimation",
    description: "Includes CC + CV taper phase multiplier.",
    fields: [
      {
        key: "chemistry", label: "Chemistry", type: "select", defaultValue: "li-ion",
        options: [
          { value: "li-ion", label: "Li-ion" },
          { value: "lipo", label: "LiPo" },
          { value: "lifepo4", label: "LiFePO4" },
          { value: "lead-acid", label: "Lead-Acid" },
        ],
      },
      { key: "capacity_ah", label: "Battery Capacity (Ah)", type: "number", defaultValue: "2.6" },
      { key: "charge_current_a", label: "Charge Current (A)", type: "number", defaultValue: "1.0" },
      { key: "depth_discharged", label: "Depth Discharged (0-1)", type: "number", defaultValue: "1.0" },
    ],
  },

  // D. Power Supply
  {
    id: "linear_reg_dissipation",
    category: "Power Supply",
    title: "Linear Regulator Power Dissipation",
    description: "Heat dissipated by AMS1117/LM7805 style linear regulators.",
    fields: [
      { key: "v_in", label: "Input Voltage (V)", type: "number", defaultValue: "12" },
      { key: "v_out", label: "Output Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "i_out_ma", label: "Load Current (mA)", type: "number", defaultValue: "300" },
      { key: "quiescent_current_ma", label: "Quiescent Current Iq (mA)", type: "number", defaultValue: "5" },
    ],
  },
  {
    id: "ldo_thermal",
    category: "Power Supply",
    title: "LDO Junction Thermal Check",
    description: "Verify junction temperature stays below Tj(max).",
    fields: [
      { key: "v_in", label: "Input Voltage (V)", type: "number", defaultValue: "5" },
      { key: "v_out", label: "Output Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "i_out_ma", label: "Load Current (mA)", type: "number", defaultValue: "500" },
      { key: "r_theta_ja", label: "Thermal Resistance RθJA (°C/W)", type: "number", defaultValue: "62" },
      { key: "ambient_temp_c", label: "Ambient Temp (°C)", type: "number", defaultValue: "35" },
      { key: "max_junction_temp_c", label: "Max Junction Temp (°C)", type: "number", defaultValue: "125" },
    ],
  },
  {
    id: "buck_converter",
    category: "Power Supply",
    title: "Buck Converter Efficiency & Input Draw",
    description: "Step-down switching stage power & duty cycle.",
    fields: [
      { key: "v_in", label: "Input Voltage (V)", type: "number", defaultValue: "12" },
      { key: "v_out", label: "Output Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "i_out", label: "Output Current (A)", type: "number", defaultValue: "2.0" },
      { key: "efficiency", label: "Estimated Efficiency (0-1)", type: "number", defaultValue: "0.90" },
    ],
  },
  {
    id: "boost_converter",
    category: "Power Supply",
    title: "Boost Converter Duty & Inductor Current",
    description: "Step-up converter average input current & inductor sizing.",
    fields: [
      { key: "v_in", label: "Input Voltage (V)", type: "number", defaultValue: "3.7" },
      { key: "v_out", label: "Output Voltage (V)", type: "number", defaultValue: "12" },
      { key: "i_out", label: "Output Current (A)", type: "number", defaultValue: "0.8" },
      { key: "efficiency", label: "Estimated Efficiency (0-1)", type: "number", defaultValue: "0.88" },
    ],
  },
  {
    id: "psu_current_req",
    category: "Power Supply",
    title: "Power Supply Current Budget",
    description: "Sum sub-system rail currents with design headroom.",
    fields: [
      { key: "rail_currents_ma", label: "Rail Currents (mA, comma-separated)", type: "text", defaultValue: "250, 80, 150, 45" },
      { key: "safety_margin_pct", label: "Safety Margin (%)", type: "number", defaultValue: "25" },
    ],
  },
  {
    id: "voltage_regulation",
    category: "Power Supply",
    title: "Load Voltage Regulation %",
    description: "Compute percentage voltage droop under full load.",
    fields: [
      { key: "v_no_load", label: "No-Load Voltage (V)", type: "number", defaultValue: "5.05" },
      { key: "v_full_load", label: "Full-Load Voltage (V)", type: "number", defaultValue: "4.92" },
    ],
  },
  {
    id: "heat_dissipation",
    category: "Power Supply",
    title: "Heatsink Thermal Resistance Sizing",
    description: "Determine maximum allowable RθSA for power semiconductors.",
    fields: [
      { key: "power_w", label: "Dissipated Power (W)", type: "number", defaultValue: "5.0" },
      { key: "t_j_max_c", label: "Max Junction Temp (°C)", type: "number", defaultValue: "125" },
      { key: "t_amb_c", label: "Max Ambient Temp (°C)", type: "number", defaultValue: "40" },
      { key: "r_theta_jc", label: "RθJC (°C/W)", type: "number", defaultValue: "2.5" },
      { key: "r_theta_cs", label: "RθCS Thermal Pad (°C/W)", type: "number", defaultValue: "0.5" },
    ],
  },
  {
    id: "series_parallel_power",
    category: "Power Supply",
    title: "Series & Parallel Power Array",
    description: "Combined voltage, current, and power of Ns × Np modules.",
    fields: [
      { key: "unit_voltage_v", label: "Unit Voltage (V)", type: "number", defaultValue: "12" },
      { key: "unit_current_a", label: "Unit Current (A)", type: "number", defaultValue: "2" },
      { key: "series_count", label: "Series Count (Ns)", type: "number", defaultValue: "2" },
      { key: "parallel_count", label: "Parallel Count (Np)", type: "number", defaultValue: "2" },
    ],
  },

  // E. Common Embedded Circuits
  {
    id: "voltage_divider",
    category: "Embedded Circuits",
    title: "Voltage Divider & Loading",
    description: "Compute Vout, divider current, and Thevenin source impedance.",
    fields: [
      { key: "v_in", label: "Input Voltage (V)", type: "number", defaultValue: "5" },
      { key: "r1", label: "Top Resistor R1", type: "number", defaultValue: "10", unitKey: "r1_unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "kOhm" },
      { key: "r2", label: "Bottom Resistor R2", type: "number", defaultValue: "20", unitKey: "r2_unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "kOhm" },
      { key: "r_load", label: "Optional Load Resistance", type: "number", defaultValue: "", unitKey: "r_load_unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "kOhm", placeholder: "Optional", required: false },
    ],
  },
  {
    id: "pullup_resistor",
    category: "Embedded Circuits",
    title: "Pull-Up Resistor (Leakage + Rise Time)",
    description: "Includes input leakage, V_IH/V_OL thresholds, and I2C/bus capacitance rise time.",
    fields: [
      { key: "v_cc", label: "Supply Voltage Vcc (V)", type: "number", defaultValue: "3.3" },
      { key: "v_ih_min", label: "Min Logic HIGH V_IH (V)", type: "number", defaultValue: "2.31" },
      { key: "v_ol_max", label: "Max Logic LOW V_OL (V)", type: "number", defaultValue: "0.4" },
      { key: "i_ol_max_ma", label: "Max Sink Current I_OL (mA)", type: "number", defaultValue: "3.0" },
      { key: "input_leakage_ua", label: "Total Leakage Current (uA)", type: "number", defaultValue: "10" },
      { key: "bus_capacitance_pf", label: "Bus Capacitance (pF)", type: "number", defaultValue: "100" },
      { key: "max_rise_time_ns", label: "Max Rise Time (ns)", type: "number", defaultValue: "1000" },
    ],
  },
  {
    id: "pulldown_resistor",
    category: "Embedded Circuits",
    title: "Pull-Down Resistor",
    description: "Balances V_IL leakage threshold against driver source current.",
    fields: [
      { key: "v_cc", label: "Supply Voltage Vcc (V)", type: "number", defaultValue: "3.3" },
      { key: "v_il_max", label: "Max Logic LOW V_IL (V)", type: "number", defaultValue: "0.8" },
      { key: "v_oh_min", label: "Min Output HIGH V_OH (V)", type: "number", defaultValue: "2.64" },
      { key: "i_oh_max_ma", label: "Max Source Current I_OH (mA)", type: "number", defaultValue: "4.0" },
      { key: "input_leakage_ua", label: "Input Leakage (uA)", type: "number", defaultValue: "10" },
    ],
  },
  {
    id: "rc_time_constant",
    category: "Embedded Circuits",
    title: "RC Time Constant (τ = R × C)",
    description: "1τ, 3τ, and 5τ charge/discharge settling times.",
    fields: [
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "10", unitKey: "resistance_unit", units: ["Ohm", "kOhm", "MOhm"], defaultUnit: "kOhm" },
      { key: "capacitance", label: "Capacitance (C)", type: "number", defaultValue: "1", unitKey: "capacitance_unit", units: ["pF", "nF", "uF", "mF"], defaultUnit: "uF" },
    ],
  },
  {
    id: "rc_lowpass",
    category: "Embedded Circuits",
    title: "RC Low-Pass Filter (-3 dB)",
    description: "Calculate -3 dB cutoff frequency fc = 1 / (2πRC).",
    fields: [
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "1", unitKey: "resistance_unit", units: ["Ohm", "kOhm"], defaultUnit: "kOhm" },
      { key: "capacitance", label: "Capacitance (C)", type: "number", defaultValue: "100", unitKey: "capacitance_unit", units: ["pF", "nF", "uF"], defaultUnit: "nF" },
    ],
  },
  {
    id: "rc_highpass",
    category: "Embedded Circuits",
    title: "RC High-Pass Filter (-3 dB)",
    description: "DC-blocking / high-pass -3 dB cutoff frequency.",
    fields: [
      { key: "resistance", label: "Resistance (R)", type: "number", defaultValue: "10", unitKey: "resistance_unit", units: ["Ohm", "kOhm"], defaultUnit: "kOhm" },
      { key: "capacitance", label: "Capacitance (C)", type: "number", defaultValue: "10", unitKey: "capacitance_unit", units: ["pF", "nF", "uF"], defaultUnit: "nF" },
    ],
  },
  {
    id: "mosfet_gate_resistor",
    category: "Embedded Circuits",
    title: "MOSFET Gate Resistor Estimation",
    description: "Size external Rg for gate driver current limits & Qg power.",
    fields: [
      { key: "gate_drive_v", label: "Gate Drive Voltage (V)", type: "number", defaultValue: "10" },
      { key: "driver_peak_current_a", label: "Driver Peak Current (A)", type: "number", defaultValue: "0.5" },
      { key: "internal_gate_res_ohm", label: "Internal Rg (Ohm)", type: "number", defaultValue: "1.5" },
      { key: "total_gate_charge_nc", label: "Gate Charge Qg (nC)", type: "number", defaultValue: "25" },
      { key: "switching_freq", label: "Switching Frequency", type: "number", defaultValue: "20", unitKey: "freq_unit", units: ["Hz", "kHz", "MHz"], defaultUnit: "kHz" },
    ],
  },
  {
    id: "bjt_base_resistor",
    category: "Embedded Circuits",
    title: "BJT Base Saturation Resistor",
    description: "Calculate R_B with forced-beta saturation overdrive.",
    fields: [
      { key: "drive_voltage_v", label: "GPIO Drive Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "collector_current_ma", label: "Collector Load Current (mA)", type: "number", defaultValue: "150" },
      { key: "hfe_min", label: "Minimum Datasheet hFE", type: "number", defaultValue: "100" },
      { key: "saturation_overdrive", label: "Overdrive Factor", type: "number", defaultValue: "3" },
    ],
  },
  {
    id: "relay_driver",
    category: "Embedded Circuits",
    title: "Relay Driver & Flyback Sizing",
    description: "Compute coil current, transistor base resistor, and diode rating.",
    fields: [
      { key: "coil_voltage_v", label: "Relay Coil Voltage (V)", type: "number", defaultValue: "5" },
      { key: "coil_resistance_ohm", label: "Coil Resistance (Ohm)", type: "number", defaultValue: "70" },
      { key: "mcu_gpio_v", label: "MCU GPIO Voltage (V)", type: "number", defaultValue: "3.3" },
      { key: "transistor_hfe_min", label: "NPN hFE min", type: "number", defaultValue: "100" },
    ],
  },
  {
    id: "transistor_switching",
    category: "Embedded Circuits",
    title: "MOSFET Conduction & Switching Loss",
    description: "Evaluate static I²R loss and dynamic turn-on/off loss.",
    fields: [
      { key: "supply_voltage_v", label: "Bus Voltage Vds (V)", type: "number", defaultValue: "24" },
      { key: "load_current_a", label: "Drain Current Id (A)", type: "number", defaultValue: "5" },
      { key: "rds_on_mohm", label: "RDS(on) (mOhm)", type: "number", defaultValue: "22" },
      { key: "t_rise_ns", label: "Rise Time (ns)", type: "number", defaultValue: "35" },
      { key: "t_fall_ns", label: "Fall Time (ns)", type: "number", defaultValue: "35" },
      { key: "f_sw", label: "Switching Freq", type: "number", defaultValue: "25", unitKey: "freq_unit", units: ["Hz", "kHz"], defaultUnit: "kHz" },
      { key: "duty_cycle_pct", label: "Duty Cycle (%)", type: "number", defaultValue: "60" },
    ],
  },
  {
    id: "adc_scaling",
    category: "Embedded Circuits",
    title: "ADC Input Voltage Scaling",
    description: "Size resistor divider for MCU ADC reference and compute mV/LSB.",
    fields: [
      { key: "v_in_max", label: "Max Input Voltage (V)", type: "number", defaultValue: "15" },
      { key: "v_adc_ref", label: "ADC Reference Vref (V)", type: "number", defaultValue: "3.3" },
      { key: "adc_bits", label: "ADC Resolution (bits)", type: "number", defaultValue: "12" },
      { key: "r_bottom_kohm", label: "Bottom Resistor R2 (kOhm)", type: "number", defaultValue: "10" },
    ],
  },
  {
    id: "pwm_calculator",
    category: "Embedded Circuits",
    title: "PWM Frequency & Duty Cycle",
    description: "Compute timer PWM carrier frequency, period, and bit resolution.",
    fields: [
      { key: "timer_clock", label: "Timer Clock", type: "number", defaultValue: "72", unitKey: "clock_unit", units: ["kHz", "MHz"], defaultUnit: "MHz" },
      { key: "prescaler", label: "Prescaler (PSC)", type: "number", defaultValue: "71" },
      { key: "auto_reload_arr", label: "Auto-Reload (ARR)", type: "number", defaultValue: "999" },
      { key: "compare_ccr", label: "Compare (CCR)", type: "number", defaultValue: "250" },
    ],
  },
];

export const UNIT_CONVERTER_OPTIONS: Record<string, string[]> = {
  voltage: ["nV", "uV", "mV", "V", "kV"],
  current: ["pA", "nA", "uA", "mA", "A", "kA"],
  resistance: ["mOhm", "Ohm", "kOhm", "MOhm", "GOhm"],
  capacitance: ["pF", "nF", "uF", "mF", "F"],
  inductance: ["nH", "uH", "mH", "H"],
  power: ["uW", "mW", "W", "kW"],
  frequency: ["Hz", "kHz", "MHz", "GHz"],
  time: ["ns", "us", "ms", "s", "min", "hr"],
  temperature: ["C", "F", "K"],
  energy: ["mJ", "J", "kJ", "mWh", "Wh", "kWh"],
  length: ["um", "mm", "cm", "m", "mil", "inch"],
  pcb_dimension: ["um", "mm", "mil", "inch"],
};

const EXPECTED_OUTPUTS_BY_ID: Record<string, string[]> = {
  ohms_law: ["Voltage (V)", "Current (A / mA)", "Resistance (Ω)", "Power (W / mW)"],
  voltage: ["Voltage Drop (V / mV)"],
  current: ["Steady-State Current (A / mA / µA)"],
  resistance: ["Exact Resistance (Ω)", "Nearest E24 Standard Value (Ω)"],
  power: ["DC Power (W / mW)"],
  series_resistance: ["Total Equivalent Resistance (Ω)", "Component Count"],
  parallel_resistance: ["Total Parallel Resistance (Ω)", "Component Count"],
  series_capacitance: ["Total Series Capacitance (F / µF / nF)"],
  parallel_capacitance: ["Total Parallel Capacitance (F / µF / nF)"],
  series_inductance: ["Total Series Inductance (H / mH / µH)"],
  led_resistor: ["Exact Series Resistor (Ω)", "Nearest Standard E24 (Ω)", "Actual LED Current (mA)", "Resistor Power & Wattage Rating"],
  e_series_lookup: ["Nearest Preferred Resistor (Ω)", "Standard Series Tolerance (%)", "Approximation Error (%)"],
  battery_backup_time: ["Theoretical Runtime (h)", "Practical Runtime (h)", "Usable Energy (Wh)", "Discharge Current (A)", "Cutoff Voltage (V)"],
  battery_capacity: ["Minimum Required Capacity (Ah)", "Recommended Practical Capacity (Ah)", "Total Energy Required (Wh)"],
  battery_energy_wh: ["Stored Energy (Wh / kWh / J)"],
  series_battery: ["Nominal Pack Voltage (V)", "Full-Charge Voltage (V)", "Cutoff Voltage (V)", "Pack Energy (Wh)"],
  parallel_battery: ["Total Capacity (Ah)", "Max Continuous Current (A)", "Pack Voltage (V)"],
  battery_discharge_current: ["Battery Draw Current (A)", "Discharge C-Rate", "Estimated Runtime (h)"],
  battery_c_rating: ["Max Discharge Current (A)", "Min Full-Load Duration (min)"],
  battery_runtime: ["Theoretical Runtime (h)", "Practical Runtime (h)", "Usable Energy (Wh)", "Cutoff Voltage (V)"],
  dc_load_power: ["Average Current (mA)", "Average Power (mW)", "Daily Energy Budget (mWh / mAh)"],
  battery_charge_time: ["Estimated Charge Time (h)", "CC Phase Time (h)", "Charge Rate (C)"],
  linear_reg_dissipation: ["Power Dissipated as Heat (W)", "Efficiency (%)", "Output Power (W)"],
  ldo_thermal: ["Power Dissipated (W)", "Estimated Junction Temp TJ (°C)", "Thermal Headroom (°C)"],
  buck_converter: ["Duty Cycle (%)", "Estimated Inductor Peak/Ripple Current (A)", "Input Current (A)", "Thermal Loss (W)"],
  boost_converter: ["Duty Cycle (%)", "Peak Switch Current (A)", "Average Input Current (A)", "Efficiency Loss (W)"],
  psu_current_req: ["Nominal Current (A)", "Recommended PSU Current Rating (A)", "Minimum Supply Power (W)"],
  voltage_regulation: ["Load/Line Regulation (%)", "Worst-Case Voltage Deviation (V)"],
  heat_dissipation: ["Max Allowable Heatsink RθSA (°C/W)", "Temperature Margin (°C)"],
  series_parallel_power: ["Total Pack Voltage (V)", "Total Capacity (Ah)", "Total Power/Energy (Wh)"],
  voltage_divider: ["Loaded & Unloaded Vout (V)", "Divider Quiescent Current (mA)", "Thevenin Impedance Rth (Ω)"],
  pullup_resistor: ["Min R_pullup (Ω)", "Max R_pullup for Leakage & Rise Time (Ω)", "Recommended Standard Value (Ω)"],
  pulldown_resistor: ["Max R_pulldown (Ω)", "Recommended Standard Value (Ω)", "Static Pull-Down Current (mA)"],
  rc_time_constant: ["Time Constant τ (ms)", "63.2% Charge Time (1τ)", "99.3% Settling Time (5τ)"],
  rc_lowpass: ["Cutoff Frequency fc (-3 dB)", "Phase Shift at fc (-45°)", "Passband/Stopband Roll-off (-20 dB/dec)"],
  rc_highpass: ["Cutoff Frequency fc (-3 dB)", "Phase Shift at fc (+45°)", "Lower-Band Attenuation"],
  mosfet_gate_resistor: ["Peak Gate Current (A)", "Switching Rise/Fall Estimate (ns)", "Gate Drive Power Loss (mW)"],
  bjt_base_resistor: ["Required Base Current Ib (mA)", "Recommended Base Resistor Rb (Ω)", "Nearest E24 Resistor (Ω)"],
  relay_driver: ["Base Resistor Rb (Ω)", "Minimum Transistor Ic Rating (mA)", "Flyback Diode Peak Current (mA)"],
  transistor_switching: ["Conduction Power Loss (mW)", "Switching Loss Estimate (mW)", "Total Device Dissipation (mW)"],
  adc_scaling: ["Scaled Divider Ratio", "Max Readable Input Voltage (V)", "ADC Voltage Resolution (mV/LSB)"],
  pwm_calculator: ["PWM Frequency (Hz / kHz)", "Period (µs)", "Duty Cycle (%)", "Effective Timer Resolution (bits)"],
  trace_width: ["Required Trace Width (mm & mil)", "Trace Cross-Section Area (mil²)", "DC Resistance (mΩ)", "Voltage Drop (V) & Power Loss (W)"],
  impedance: ["Single-Ended Z0 (Ω)", "Differential Zdiff (Ω)", "Effective Er & Propagation Delay (ps/mm)"],
  diff_pair_spacing: ["Recommended Trace Width W (mm & mil)", "Calculated Zdiff (Ω)", "Even/Odd Mode Impedance (Ω)"],
  via_current: ["Max Current Capacity (A)", "Via Barrel Cross-Section Area (mil²)"],
  via_resistance: ["DC Via Resistance (mΩ)", "Estimated Via Inductance (nH)"],
  copper_weight: ["Thickness (µm, mm, mil)", "Sheet Resistance (mΩ/sq)"],
  layer_stackup: ["Total Board Thickness (mm)", "Dielectric Breakdown Margin"],
  track_voltage_drop: ["Track Resistance (mΩ)", "Voltage Drop (mV)", "Power Loss (mW)"],
  pcb_thermal: ["Estimated Board Temp Rise (°C)", "Final Surface Temp (°C)"],
  pcb_power_dissipation: ["Max Allowed Dissipation (W)", "Required Copper/Airflow Guidance"],
  annular_ring: ["Finished Annular Ring (mm & mil)", "IPC Class 2/3 Pass Check"],
  pcb_clearance: ["Minimum Conductor Spacing (mm & mil)", "IPC-2221 Voltage Table Reference"],
  drill_size: ["Recommended Finished Drill Size (mm)", "Min Pad Diameter (mm)"],
  pad_footprint: ["IPC-7351 Pad Length/Width (mm)", "Pad Pitch & Courtyard Dimensions (mm)"],
};

export function getCalculatorGuidance(def: CalcDefinition): {
  requiredFields: string[];
  optionalFields: string[];
  requiredRule: string;
  expectedOutputs: string[];
} {
  const requiredFields = def.fields.filter((f) => f.required !== false).map((f) => f.label);
  const optionalFields = def.fields.filter((f) => f.required === false).map((f) => f.label);
  const requiredRule =
    def.requiredRule ||
    (optionalFields.length > 0
      ? `Required: ${requiredFields.join(", ")}. Optional: ${optionalFields.join(", ")}.`
      : `All ${requiredFields.length} marked (*) parameters are required.`);
  const expectedOutputs =
    def.expectedOutputs || EXPECTED_OUTPUTS_BY_ID[def.id] || ["Calculated values, formula used, and step-by-step derivation"];
  return { requiredFields, optionalFields, requiredRule, expectedOutputs };
}
