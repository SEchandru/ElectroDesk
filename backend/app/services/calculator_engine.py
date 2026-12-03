from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple


UNIT_MULTIPLIERS: Dict[str, Dict[str, float]] = {
    "voltage": {"nV": 1e-9, "uV": 1e-6, "mV": 1e-3, "V": 1.0, "kV": 1e3},
    "current": {"pA": 1e-12, "nA": 1e-9, "uA": 1e-6, "mA": 1e-3, "A": 1.0, "kA": 1e3},
    "resistance": {"mOhm": 1e-3, "Ohm": 1.0, "kOhm": 1e3, "MOhm": 1e6, "GOhm": 1e9},
    "capacitance": {"pF": 1e-12, "nF": 1e-9, "uF": 1e-6, "mF": 1e-3, "F": 1.0},
    "inductance": {"nH": 1e-9, "uH": 1e-6, "mH": 1e-3, "H": 1.0},
    "power": {"uW": 1e-6, "mW": 1e-3, "W": 1.0, "kW": 1e3},
    "frequency": {"Hz": 1.0, "kHz": 1e3, "MHz": 1e6, "GHz": 1e9},
    "time": {"ns": 1e-9, "us": 1e-6, "ms": 1e-3, "s": 1.0, "min": 60.0, "hr": 3600.0},
    "energy": {"mJ": 1e-3, "J": 1.0, "kJ": 1e3, "mWh": 3.6, "Wh": 3600.0, "kWh": 3.6e6},
    "length": {"um": 1e-6, "mm": 1e-3, "cm": 1e-2, "m": 1.0, "mil": 2.54e-5, "inch": 0.0254},
    "pcb_dimension": {"um": 1e-6, "mm": 1e-3, "mil": 2.54e-5, "inch": 0.0254},
}


E6_SERIES = [1.0, 1.5, 2.2, 3.3, 4.7, 6.8]
E12_SERIES = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]
E24_SERIES = [
    1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
    3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
]
E96_SERIES = [
    1.00, 1.02, 1.05, 1.07, 1.10, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.30,
    1.33, 1.37, 1.40, 1.43, 1.47, 1.50, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74,
    1.78, 1.82, 1.87, 1.91, 1.96, 2.00, 2.05, 2.10, 2.15, 2.21, 2.26, 2.32,
    2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.80, 2.87, 2.94, 3.01, 3.09,
    3.16, 3.24, 3.32, 3.40, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12,
    4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49,
    5.62, 5.76, 5.90, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32,
    7.50, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76,
]

E_SERIES_MAP = {
    "E6": (E6_SERIES, 20.0),
    "E12": (E12_SERIES, 10.0),
    "E24": (E24_SERIES, 5.0),
    "E96": (E96_SERIES, 1.0),
}

RESISTOR_DIGITS = {
    "black": 0, "brown": 1, "red": 2, "orange": 3, "yellow": 4,
    "green": 5, "blue": 6, "violet": 7, "grey": 8, "white": 9,
}

RESISTOR_MULTIPLIERS = {
    "black": 1, "brown": 10, "red": 100, "orange": 1_000, "yellow": 10_000,
    "green": 100_000, "blue": 1_000_000, "violet": 10_000_000,
    "grey": 100_000_000, "white": 1_000_000_000,
    "gold": 0.1, "silver": 0.01,
}

RESISTOR_TOLERANCE = {
    "brown": 1.0, "red": 2.0, "green": 0.5, "blue": 0.25, "violet": 0.1,
    "grey": 0.05, "gold": 5.0, "silver": 10.0, "none": 20.0,
}

RESISTOR_TEMPCO = {
    "black": 250, "brown": 100, "red": 50, "orange": 15,
    "yellow": 25, "blue": 10, "violet": 5,
}

BATTERY_CHEMISTRIES = {
    "li-ion": {
        "label": "Li-ion (18650 / NMC)",
        "nominal_v": 3.7,
        "full_v": 4.2,
        "cutoff_v": 3.0,
        "dod": 0.85,
        "discharge_eff": 0.90,
        "charge_factor": 1.20,
    },
    "lipo": {
        "label": "LiPo (Lithium Polymer)",
        "nominal_v": 3.7,
        "full_v": 4.2,
        "cutoff_v": 3.2,
        "dod": 0.80,
        "discharge_eff": 0.90,
        "charge_factor": 1.18,
    },
    "lifepo4": {
        "label": "LiFePO4 (LFP)",
        "nominal_v": 3.2,
        "full_v": 3.65,
        "cutoff_v": 2.5,
        "dod": 0.90,
        "discharge_eff": 0.94,
        "charge_factor": 1.12,
    },
    "lead-acid": {
        "label": "Lead-Acid (SLA / AGM)",
        "nominal_v": 12.0,
        "full_v": 12.7,
        "cutoff_v": 10.5,
        "dod": 0.50,
        "discharge_eff": 0.80,
        "charge_factor": 1.35,
    },
}


def to_si(value: float, unit: str, quantity: str) -> float:
    table = UNIT_MULTIPLIERS.get(quantity)
    if not table or unit not in table:
        raise ValueError(f"Unsupported unit '{unit}' for quantity '{quantity}'")
    return float(value) * table[unit]


def from_si(value_si: float, unit: str, quantity: str) -> float:
    table = UNIT_MULTIPLIERS.get(quantity)
    if not table or unit not in table:
        raise ValueError(f"Unsupported unit '{unit}' for quantity '{quantity}'")
    return float(value_si) / table[unit]


def format_si_resistance(ohms: float) -> str:
    if ohms >= 1e6:
        return f"{ohms / 1e6:.4g} MOhm"
    if ohms >= 1e3:
        return f"{ohms / 1e3:.4g} kOhm"
    if ohms < 1.0:
        return f"{ohms * 1e3:.4g} mOhm"
    return f"{ohms:.4g} Ohm"


def format_si_capacitance(farads: float) -> str:
    if farads >= 1e-3:
        return f"{farads * 1e3:.4g} mF"
    if farads >= 1e-6:
        return f"{farads * 1e6:.4g} uF"
    if farads >= 1e-9:
        return f"{farads * 1e9:.4g} nF"
    return f"{farads * 1e12:.4g} pF"


def format_si_frequency(hz: float) -> str:
    if hz >= 1e6:
        return f"{hz / 1e6:.4g} MHz"
    if hz >= 1e3:
        return f"{hz / 1e3:.4g} kHz"
    return f"{hz:.4g} Hz"


def nearest_standard_resistor(target_ohms: float, series: str = "E24") -> Tuple[float, float]:
    if target_ohms <= 0:
        raise ValueError("Target resistance must be positive")
    base_list, default_tol = E_SERIES_MAP.get(series.upper(), (E24_SERIES, 5.0))
    exponent = math.floor(math.log10(target_ohms))
    candidates: List[float] = []
    for exp in (exponent - 1, exponent, exponent + 1):
        scale = 10 ** exp
        for val in base_list:
            candidates.append(val * scale)
    nearest = min(candidates, key=lambda c: abs(c - target_ohms))
    return round(nearest, 6), default_tol


def _require_pos(val: float, name: str) -> float:
    if val is None or math.isnan(val) or math.isinf(val) or val <= 0:
        raise ValueError(f"{name} must be a positive number")
    return float(val)


def _require_nonneg(val: float, name: str) -> float:
    if val is None or math.isnan(val) or math.isinf(val) or val < 0:
        raise ValueError(f"{name} must be non-negative")
    return float(val)


def run_calculation(calc_type: str, inputs: Dict[str, Any]) -> Dict[str, Any]:
    handlers = {
        # Basic electronics
        "ohms_law": _calc_ohms_law,
        "voltage": _calc_voltage,
        "current": _calc_current,
        "resistance": _calc_resistance,
        "power": _calc_power,
        "series_resistance": _calc_series_resistance,
        "parallel_resistance": _calc_parallel_resistance,
        "series_capacitance": _calc_series_capacitance,
        "parallel_capacitance": _calc_parallel_capacitance,
        "series_inductance": _calc_series_inductance,
        "led_resistor": _calc_led_resistor,
        # Resistor tools
        "resistor_color_to_value": _calc_resistor_color_to_value,
        "resistor_value_to_color": _calc_resistor_value_to_color,
        "e_series_lookup": _calc_e_series_lookup,
        # Battery
        "battery_backup_time": _calc_battery_backup_time,
        "battery_capacity": _calc_battery_capacity,
        "battery_energy_wh": _calc_battery_energy_wh,
        "series_battery": _calc_series_battery,
        "parallel_battery": _calc_parallel_battery,
        "battery_discharge_current": _calc_battery_discharge_current,
        "battery_c_rating": _calc_battery_c_rating,
        "battery_runtime": _calc_battery_runtime,
        "dc_load_power": _calc_dc_load_power,
        "battery_charge_time": _calc_battery_charge_time,
        # Power supply
        "linear_reg_dissipation": _calc_linear_reg_dissipation,
        "ldo_thermal": _calc_ldo_thermal,
        "buck_converter": _calc_buck_converter,
        "boost_converter": _calc_boost_converter,
        "psu_current_req": _calc_psu_current_req,
        "voltage_regulation": _calc_voltage_regulation,
        "heat_dissipation": _calc_heat_dissipation,
        "series_parallel_power": _calc_series_parallel_power,
        # Embedded circuits
        "voltage_divider": _calc_voltage_divider,
        "pullup_resistor": _calc_pullup_resistor,
        "pulldown_resistor": _calc_pulldown_resistor,
        "rc_time_constant": _calc_rc_time_constant,
        "rc_lowpass": lambda inp: _calc_rc_filter({**inp, "filter_kind": "lowpass"}),
        "rc_highpass": lambda inp: _calc_rc_filter({**inp, "filter_kind": "highpass"}),
        "mosfet_gate_resistor": _calc_mosfet_gate_resistor,
        "bjt_base_resistor": _calc_bjt_base_resistor,
        "relay_driver": _calc_relay_driver,
        "transistor_switching": _calc_transistor_switching,
        "adc_scaling": _calc_adc_scaling,
        "pwm_calculator": _calc_pwm_calculator,
        # Unit converter
        "unit_convert": _calc_unit_convert,
    }
    if calc_type not in handlers:
        raise ValueError(f"Unknown calculation type: {calc_type}")
    return handlers[calc_type](inputs)


def _calc_ohms_law(inp: Dict[str, Any]) -> Dict[str, Any]:
    v = inp.get("voltage")
    i = inp.get("current")
    r = inp.get("resistance")
    p = inp.get("power")
    v_u = inp.get("voltage_unit", "V")
    i_u = inp.get("current_unit", "A")
    r_u = inp.get("resistance_unit", "Ohm")
    p_u = inp.get("power_unit", "W")

    v_si = to_si(float(v), v_u, "voltage") if v not in (None, "") else None
    i_si = to_si(float(i), i_u, "current") if i not in (None, "") else None
    r_si = to_si(float(r), r_u, "resistance") if r not in (None, "") else None
    p_si = to_si(float(p), p_u, "power") if p not in (None, "") else None

    known = [x for x in (v_si, i_si, r_si, p_si) if x is not None]
    if len(known) < 2:
        raise ValueError("Provide at least two electrical quantities among Voltage, Current, Resistance, and Power.")

    steps = []
    if v_si is not None and i_si is not None:
        _require_pos(i_si, "Current")
        r_si = v_si / i_si
        p_si = v_si * i_si
        steps = [f"R = V / I = {v_si:.6g} V / {i_si:.6g} A = {r_si:.6g} Ohm", f"P = V * I = {p_si:.6g} W"]
    elif v_si is not None and r_si is not None:
        _require_pos(r_si, "Resistance")
        i_si = v_si / r_si
        p_si = (v_si ** 2) / r_si
        steps = [f"I = V / R = {v_si:.6g} V / {r_si:.6g} Ohm = {i_si:.6g} A", f"P = V^2 / R = {p_si:.6g} W"]
    elif i_si is not None and r_si is not None:
        _require_nonneg(r_si, "Resistance")
        v_si = i_si * r_si
        p_si = (i_si ** 2) * r_si
        steps = [f"V = I * R = {i_si:.6g} A * {r_si:.6g} Ohm = {v_si:.6g} V", f"P = I^2 * R = {p_si:.6g} W"]
    elif p_si is not None and v_si is not None:
        _require_pos(v_si, "Voltage")
        i_si = p_si / v_si
        r_si = (v_si ** 2) / p_si if p_si > 0 else float("inf")
        steps = [f"I = P / V = {i_si:.6g} A", f"R = V^2 / P = {r_si:.6g} Ohm"]
    elif p_si is not None and i_si is not None:
        _require_pos(i_si, "Current")
        v_si = p_si / i_si
        r_si = p_si / (i_si ** 2)
        steps = [f"V = P / I = {v_si:.6g} V", f"R = P / I^2 = {r_si:.6g} Ohm"]
    elif p_si is not None and r_si is not None:
        _require_pos(r_si, "Resistance")
        _require_nonneg(p_si, "Power")
        v_si = math.sqrt(p_si * r_si)
        i_si = math.sqrt(p_si / r_si)
        steps = [f"V = sqrt(P * R) = {v_si:.6g} V", f"I = sqrt(P / R) = {i_si:.6g} A"]

    return {
        "calc_type": "ohms_law",
        "category": "Basic Electronics",
        "title": "Ohm's Law & Power",
        "formula": "V = I * R,  P = V * I = I^2 * R = V^2 / R",
        "steps": steps,
        "outputs": {
            "voltage_V": round(v_si, 6),
            "current_A": round(i_si, 6),
            "current_mA": round(i_si * 1e3, 4),
            "resistance_Ohm": round(r_si, 6),
            "resistance_formatted": format_si_resistance(r_si),
            "power_W": round(p_si, 6),
            "power_mW": round(p_si * 1e3, 4),
        },
        "explanation": "Ohm's law relates voltage, current, and resistance in a linear resistive element, while Joule's law determines power dissipation.",
    }


def _calc_voltage(inp: Dict[str, Any]) -> Dict[str, Any]:
    i_si = to_si(_require_nonneg(float(inp["current"]), "Current"), inp.get("current_unit", "A"), "current")
    r_si = to_si(_require_nonneg(float(inp["resistance"]), "Resistance"), inp.get("resistance_unit", "Ohm"), "resistance")
    v_si = i_si * r_si
    return {
        "calc_type": "voltage",
        "category": "Basic Electronics",
        "title": "Voltage Calculation",
        "formula": "V = I * R",
        "steps": [f"I = {i_si:.6g} A", f"R = {r_si:.6g} Ohm", f"V = {i_si:.6g} * {r_si:.6g} = {v_si:.6g} V"],
        "outputs": {"voltage_V": round(v_si, 6), "voltage_mV": round(v_si * 1e3, 4)},
        "explanation": "Calculates the voltage drop across a resistive element carrying current I.",
    }


def _calc_current(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_si = to_si(float(inp["voltage"]), inp.get("voltage_unit", "V"), "voltage")
    r_si = to_si(_require_pos(float(inp["resistance"]), "Resistance"), inp.get("resistance_unit", "Ohm"), "resistance")
    i_si = v_si / r_si
    return {
        "calc_type": "current",
        "category": "Basic Electronics",
        "title": "Current Calculation",
        "formula": "I = V / R",
        "steps": [f"V = {v_si:.6g} V", f"R = {r_si:.6g} Ohm", f"I = {v_si:.6g} / {r_si:.6g} = {i_si:.6g} A"],
        "outputs": {"current_A": round(i_si, 6), "current_mA": round(i_si * 1e3, 4), "current_uA": round(i_si * 1e6, 2)},
        "explanation": "Computes steady-state DC current flowing through resistance R under potential difference V.",
    }


def _calc_resistance(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_si = to_si(float(inp["voltage"]), inp.get("voltage_unit", "V"), "voltage")
    i_si = to_si(_require_pos(float(inp["current"]), "Current"), inp.get("current_unit", "A"), "current")
    r_si = v_si / i_si
    std_r, tol = nearest_standard_resistor(abs(r_si), "E24")
    return {
        "calc_type": "resistance",
        "category": "Basic Electronics",
        "title": "Resistance Calculation",
        "formula": "R = V / I",
        "steps": [f"V = {v_si:.6g} V", f"I = {i_si:.6g} A", f"R = {r_si:.6g} Ohm", f"Nearest E24: {format_si_resistance(std_r)}"],
        "outputs": {
            "resistance_Ohm": round(r_si, 6),
            "resistance_formatted": format_si_resistance(r_si),
            "nearest_E24_Ohm": std_r,
            "nearest_E24_formatted": format_si_resistance(std_r),
        },
        "explanation": "Computes required resistance and identifies the closest E24 standard resistor value.",
    }


def _calc_power(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_si = to_si(float(inp["voltage"]), inp.get("voltage_unit", "V"), "voltage")
    i_si = to_si(float(inp["current"]), inp.get("current_unit", "A"), "current")
    p_si = v_si * i_si
    return {
        "calc_type": "power",
        "category": "Basic Electronics",
        "title": "Electrical Power Calculation",
        "formula": "P = V * I",
        "steps": [f"V = {v_si:.6g} V", f"I = {i_si:.6g} A", f"P = {p_si:.6g} W"],
        "outputs": {"power_W": round(p_si, 6), "power_mW": round(p_si * 1e3, 4)},
        "explanation": "Computes instantaneous/DC electrical power P = V * I. Size components for at least 2x steady-state dissipation.",
    }


def _parse_number_list(raw: Any) -> List[float]:
    if isinstance(raw, list):
        vals = [float(x) for x in raw if str(x).strip() != ""]
    else:
        vals = [float(x.strip()) for x in str(raw).replace(";", ",").split(",") if x.strip()]
    if not vals:
        raise ValueError("Provide at least one positive value.")
    return vals


def _calc_series_resistance(inp: Dict[str, Any]) -> Dict[str, Any]:
    unit = inp.get("unit", "Ohm")
    vals = [_require_nonneg(to_si(v, unit, "resistance"), "Resistor") for v in _parse_number_list(inp["values"])]
    total = sum(vals)
    return {
        "calc_type": "series_resistance",
        "category": "Basic Electronics",
        "title": "Series Resistance",
        "formula": "R_total = R1 + R2 + ... + Rn",
        "steps": [f"Converted values (Ohm): {[round(v, 4) for v in vals]}", f"R_total = {total:.6g} Ohm"],
        "outputs": {"total_resistance_Ohm": round(total, 6), "formatted": format_si_resistance(total)},
        "explanation": "Resistances in series add directly because the same current traverses every resistor.",
    }


def _calc_parallel_resistance(inp: Dict[str, Any]) -> Dict[str, Any]:
    unit = inp.get("unit", "Ohm")
    vals = [_require_pos(to_si(v, unit, "resistance"), "Resistor") for v in _parse_number_list(inp["values"])]
    inv_sum = sum(1.0 / v for v in vals)
    total = 1.0 / inv_sum
    return {
        "calc_type": "parallel_resistance",
        "category": "Basic Electronics",
        "title": "Parallel Resistance",
        "formula": "1 / R_total = 1/R1 + 1/R2 + ... + 1/Rn",
        "steps": [f"Conductance sum = {inv_sum:.6g} S", f"R_total = 1 / {inv_sum:.6g} = {total:.6g} Ohm"],
        "outputs": {"total_resistance_Ohm": round(total, 6), "formatted": format_si_resistance(total)},
        "explanation": "Total parallel resistance is always less than the smallest individual branch resistance.",
    }


def _calc_series_capacitance(inp: Dict[str, Any]) -> Dict[str, Any]:
    unit = inp.get("unit", "uF")
    vals = [_require_pos(to_si(v, unit, "capacitance"), "Capacitor") for v in _parse_number_list(inp["values"])]
    inv_sum = sum(1.0 / v for v in vals)
    total = 1.0 / inv_sum
    return {
        "calc_type": "series_capacitance",
        "category": "Basic Electronics",
        "title": "Series Capacitance",
        "formula": "1 / C_total = 1/C1 + 1/C2 + ... + 1/Cn",
        "steps": [f"C_total = {total:.6e} F ({format_si_capacitance(total)})"],
        "outputs": {"total_capacitance_F": total, "total_capacitance_uF": round(total * 1e6, 6), "formatted": format_si_capacitance(total)},
        "explanation": "Capacitors in series combine reciprocally like parallel resistors, increasing effective voltage rating when balanced.",
    }


def _calc_parallel_capacitance(inp: Dict[str, Any]) -> Dict[str, Any]:
    unit = inp.get("unit", "uF")
    vals = [_require_nonneg(to_si(v, unit, "capacitance"), "Capacitor") for v in _parse_number_list(inp["values"])]
    total = sum(vals)
    return {
        "calc_type": "parallel_capacitance",
        "category": "Basic Electronics",
        "title": "Parallel Capacitance",
        "formula": "C_total = C1 + C2 + ... + Cn",
        "steps": [f"C_total = {total:.6e} F ({format_si_capacitance(total)})"],
        "outputs": {"total_capacitance_F": total, "total_capacitance_uF": round(total * 1e6, 6), "formatted": format_si_capacitance(total)},
        "explanation": "Parallel capacitors share the same voltage and sum their charge storage capacities.",
    }


def _calc_series_inductance(inp: Dict[str, Any]) -> Dict[str, Any]:
    unit = inp.get("unit", "uH")
    vals = [_require_nonneg(to_si(v, unit, "inductance"), "Inductor") for v in _parse_number_list(inp["values"])]
    total = sum(vals)
    return {
        "calc_type": "series_inductance",
        "category": "Basic Electronics",
        "title": "Series Inductance (Uncoupled)",
        "formula": "L_total = L1 + L2 + ... + Ln  (M = 0)",
        "steps": [f"L_total = {total:.6e} H ({total * 1e6:.4g} uH)"],
        "outputs": {"total_inductance_H": total, "total_inductance_uH": round(total * 1e6, 6), "total_inductance_mH": round(total * 1e3, 6)},
        "explanation": "Assumes zero mutual magnetic coupling between inductors placed in series.",
    }


def _calc_led_resistor(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_supply = _require_pos(to_si(float(inp["supply_voltage"]), inp.get("supply_unit", "V"), "voltage"), "Supply voltage")
    v_led = _require_nonneg(to_si(float(inp["led_forward_voltage"]), inp.get("led_voltage_unit", "V"), "voltage"), "LED forward voltage")
    i_led = _require_pos(to_si(float(inp["led_current"]), inp.get("current_unit", "mA"), "current"), "LED current")
    led_count = int(inp.get("led_series_count", 1))
    if led_count < 1:
        raise ValueError("LED series count must be >= 1")
    total_vf = v_led * led_count
    if v_supply <= total_vf:
        raise ValueError(f"Supply voltage ({v_supply:.2f} V) must exceed total LED forward voltage ({total_vf:.2f} V).")

    v_drop = v_supply - total_vf
    r_exact = v_drop / i_led
    r_std, _ = nearest_standard_resistor(r_exact, inp.get("series", "E24"))
    i_actual = v_drop / r_std
    p_res = (i_actual ** 2) * r_std
    rec_rating = 0.125 if p_res * 2 <= 0.125 else 0.25 if p_res * 2 <= 0.25 else 0.5 if p_res * 2 <= 0.5 else 1.0 if p_res * 2 <= 1.0 else 2.0

    return {
        "calc_type": "led_resistor",
        "category": "Basic Electronics",
        "title": "LED Current Limiting Resistor",
        "formula": "R = (V_supply - N * V_f) / I_f,   P_R = I_actual^2 * R",
        "steps": [
            f"Total LED forward drop = {led_count} * {v_led:.3f} V = {total_vf:.3f} V",
            f"Resistor voltage drop = {v_supply:.3f} - {total_vf:.3f} = {v_drop:.3f} V",
            f"R_exact = {v_drop:.3f} / {i_led:.6g} A = {r_exact:.2f} Ohm",
            f"Nearest standard E24 resistor = {format_si_resistance(r_std)}",
            f"Actual LED current with {format_si_resistance(r_std)} = {i_actual * 1e3:.2f} mA",
            f"Resistor power dissipation = {p_res * 1e3:.2f} mW -> recommend >= {rec_rating} W resistor",
        ],
        "outputs": {
            "exact_resistance_Ohm": round(r_exact, 3),
            "standard_resistance_Ohm": r_std,
            "standard_resistance_formatted": format_si_resistance(r_std),
            "actual_led_current_mA": round(i_actual * 1e3, 3),
            "resistor_power_mW": round(p_res * 1e3, 3),
            "recommended_wattage_W": rec_rating,
        },
        "explanation": "Sizes the series current-limiting resistor and ensures at least 2x thermal derating on resistor wattage.",
    }


def _calc_resistor_color_to_value(inp: Dict[str, Any]) -> Dict[str, Any]:
    bands = [str(b).strip().lower() for b in inp.get("bands", [])]
    if len(bands) not in (3, 4, 5, 6):
        raise ValueError("Resistor must have 3, 4, 5, or 6 color bands.")

    if len(bands) in (3, 4):
        d1 = RESISTOR_DIGITS.get(bands[0])
        d2 = RESISTOR_DIGITS.get(bands[1])
        mult = RESISTOR_MULTIPLIERS.get(bands[2])
        tol = 20.0 if len(bands) == 3 else RESISTOR_TOLERANCE.get(bands[3])
        if d1 is None or d2 is None or mult is None or tol is None:
            raise ValueError("Invalid color band selection for 3/4-band resistor.")
        ohms = (d1 * 10 + d2) * mult
        tempco = None
    else:
        d1 = RESISTOR_DIGITS.get(bands[0])
        d2 = RESISTOR_DIGITS.get(bands[1])
        d3 = RESISTOR_DIGITS.get(bands[2])
        mult = RESISTOR_MULTIPLIERS.get(bands[3])
        tol = RESISTOR_TOLERANCE.get(bands[4])
        if d1 is None or d2 is None or d3 is None or mult is None or tol is None:
            raise ValueError("Invalid color band selection for 5/6-band resistor.")
        ohms = (d1 * 100 + d2 * 10 + d3) * mult
        tempco = RESISTOR_TEMPCO.get(bands[5]) if len(bands) == 6 else None
        if len(bands) == 6 and tempco is None:
            raise ValueError("Invalid temperature coefficient (6th) band color.")

    min_ohm = ohms * (1 - tol / 100.0)
    max_ohm = ohms * (1 + tol / 100.0)
    return {
        "calc_type": "resistor_color_to_value",
        "category": "Resistor Tools",
        "title": f"{len(bands)}-Band Resistor Color Decoder",
        "formula": "R = (Significant Digits) * 10^Multiplier ± Tolerance%",
        "steps": [
            f"Bands: {' -> '.join(bands)}",
            f"Nominal Resistance: {format_si_resistance(ohms)} ({ohms:.6g} Ohm)",
            f"Tolerance: ±{tol}% ({format_si_resistance(min_ohm)} to {format_si_resistance(max_ohm)})",
        ] + ([f"TempCo: {tempco} ppm/K"] if tempco is not None else []),
        "outputs": {
            "resistance_Ohm": round(ohms, 6),
            "formatted": format_si_resistance(ohms),
            "tolerance_pct": tol,
            "min_Ohm": round(min_ohm, 6),
            "max_Ohm": round(max_ohm, 6),
            "tempco_ppm_k": tempco,
        },
        "explanation": "Decodes IEC 60062 resistor color markings into nominal resistance, tolerance bounds, and temperature coefficient.",
    }


def _calc_resistor_value_to_color(inp: Dict[str, Any]) -> Dict[str, Any]:
    ohms = _require_pos(to_si(float(inp["resistance"]), inp.get("unit", "Ohm"), "resistance"), "Resistance")
    band_count = int(inp.get("band_count", 4))
    tol_pct = float(inp.get("tolerance_pct", 5.0 if band_count == 4 else 1.0))
    if band_count not in (3, 4, 5, 6):
        raise ValueError("band_count must be 3, 4, 5, or 6")

    digit_to_color = {v: k for k, v in RESISTOR_DIGITS.items()}
    mult_to_color = {v: k for k, v in RESISTOR_MULTIPLIERS.items()}
    tol_to_color = {v: k for k, v in RESISTOR_TOLERANCE.items()}

    sig_digits = 2 if band_count in (3, 4) else 3
    exp = math.floor(math.log10(ohms)) - (sig_digits - 1)
    mantissa = round(ohms / (10 ** exp))
    if mantissa >= 10 ** sig_digits:
        mantissa = round(mantissa / 10)
        exp += 1
    mult_val = 10 ** exp
    if mult_val not in mult_to_color:
        raise ValueError("Resistance out of standard color-code multiplier range (0.01 Ohm to 999 GOhm).")

    digits_str = str(int(mantissa)).zfill(sig_digits)
    bands = [digit_to_color[int(ch)] for ch in digits_str] + [mult_to_color[mult_val]]
    if band_count >= 4:
        bands.append(tol_to_color.get(tol_pct, "gold" if band_count == 4 else "brown"))
    if band_count == 6:
        bands.append("brown")  # 100 ppm/K default

    actual_ohms = int(digits_str) * mult_val
    return {
        "calc_type": "resistor_value_to_color",
        "category": "Resistor Tools",
        "title": f"Resistance to {band_count}-Band Color Code",
        "formula": "Value = Digits * Multiplier",
        "steps": [f"Rounded value for {sig_digits} significant digits: {format_si_resistance(actual_ohms)}", f"Color bands: {' - '.join(bands)}"],
        "outputs": {
            "bands": bands,
            "encoded_resistance_Ohm": actual_ohms,
            "formatted": format_si_resistance(actual_ohms),
        },
        "explanation": "Encodes a target resistance into standard IEC 60062 color bands.",
    }


def _calc_e_series_lookup(inp: Dict[str, Any]) -> Dict[str, Any]:
    ohms = _require_pos(to_si(float(inp["resistance"]), inp.get("unit", "Ohm"), "resistance"), "Resistance")
    series = str(inp.get("series", "E24")).upper()
    nearest, tol = nearest_standard_resistor(ohms, series)
    err_pct = ((nearest - ohms) / ohms) * 100.0
    return {
        "calc_type": "e_series_lookup",
        "category": "Resistor Tools",
        "title": f"{series} Standard Resistor Lookup",
        "formula": f"Nearest {series} preferred value",
        "steps": [
            f"Target: {format_si_resistance(ohms)}",
            f"Closest {series} value: {format_si_resistance(nearest)} (±{tol}%)",
            f"Approximation error: {err_pct:+.2f}%",
        ],
        "outputs": {
            "target_Ohm": ohms,
            "nearest_Ohm": nearest,
            "nearest_formatted": format_si_resistance(nearest),
            "series": series,
            "tolerance_pct": tol,
            "error_pct": round(err_pct, 3),
        },
        "explanation": "Finds the closest IEC 60063 preferred E-series value to replace an arbitrary calculated resistance.",
    }


def _get_chem(name: str) -> Dict[str, Any]:
    key = str(name).strip().lower()
    if key not in BATTERY_CHEMISTRIES:
        raise ValueError(f"Unsupported battery chemistry '{name}'. Choose from: li-ion, lipo, lifepo4, lead-acid.")
    return BATTERY_CHEMISTRIES[key]


def _calc_battery_backup_time(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    cap_ah = _require_pos(float(inp["capacity_ah"]), "Battery capacity (Ah)")
    v_nom = float(inp.get("nominal_voltage") or chem["nominal_v"])
    _require_pos(v_nom, "Nominal voltage")
    load_w = inp.get("load_power_w")
    load_a = inp.get("load_current_a")
    if load_w not in (None, ""):
        p_load = _require_pos(float(load_w), "Load power (W)")
    elif load_a not in (None, ""):
        p_load = _require_pos(float(load_a), "Load current (A)") * v_nom
    else:
        raise ValueError("Provide load_power_w or load_current_a")

    eff = float(inp.get("converter_efficiency", chem["discharge_eff"]))
    dod = float(inp.get("usable_dod", chem["dod"]))
    if not (0 < eff <= 1.0) or not (0 < dod <= 1.0):
        raise ValueError("Efficiency and usable DoD must be between 0 and 1.")

    series_cells = max(1, int(round(v_nom / chem["nominal_v"]))) if inp.get("series_cells") in (None, "") else int(_require_pos(float(inp["series_cells"]), "Series cells"))
    cutoff_v = float(inp.get("cutoff_voltage_v") or round(chem["cutoff_v"] * series_cells, 2))
    energy_wh = cap_ah * v_nom
    theoretical_hr = energy_wh / p_load
    usable_wh = energy_wh * dod * eff
    practical_hr = usable_wh / p_load

    return {
        "calc_type": "battery_backup_time",
        "category": "Battery Calculations",
        "title": "Battery Backup Time",
        "formula": "t_theoretical = (Ah * V_nom) / P_load;   t_practical = (Ah * V_nom * DoD * eta) / P_load",
        "steps": [
            f"Chemistry: {chem['label']} (estimated pack cutoff {cutoff_v} V across {series_cells}S)",
            f"Total nominal energy = {cap_ah:.3g} Ah * {v_nom:.2f} V = {energy_wh:.2f} Wh",
            f"Theoretical runtime (100% DoD, 100% eff) = {theoretical_hr:.2f} hr",
            f"Practical usable energy (DoD={dod*100:.0f}%, eff={eff*100:.0f}%) = {usable_wh:.2f} Wh",
            f"Practical estimated runtime @ {p_load:.2f} W load = {practical_hr:.2f} hr ({practical_hr * 60:.0f} min)",
        ],
        "outputs": {
            "total_energy_Wh": round(energy_wh, 2),
            "usable_energy_Wh": round(usable_wh, 2),
            "theoretical_runtime_hr": round(theoretical_hr, 2),
            "practical_runtime_hr": round(practical_hr, 2),
            "practical_runtime_min": round(practical_hr * 60, 1),
            "assumed_dod": dod,
            "assumed_efficiency": eff,
            "cell_cutoff_V": chem["cutoff_v"],
            "pack_cutoff_V": cutoff_v,
            "load_power_W": round(p_load, 3),
        },
        "explanation": "Clearly separates ideal theoretical energy runtime from practical runtime accounting for BMS cutoff (DoD), voltage sag, and DC-DC converter efficiency.",
    }


def _calc_battery_capacity(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    runtime_hr = _require_pos(float(inp["target_runtime_hr"]), "Target runtime (hours)")
    v_nom = _require_pos(float(inp.get("nominal_voltage") or chem["nominal_v"]), "Nominal voltage")
    p_load = _require_pos(float(inp["load_power_w"]), "Load power (W)")
    eff = float(inp.get("converter_efficiency", chem["discharge_eff"]))
    dod = float(inp.get("usable_dod", chem["dod"]))
    req_wh = (p_load * runtime_hr) / (eff * dod)
    req_ah = req_wh / v_nom
    return {
        "calc_type": "battery_capacity",
        "category": "Battery Calculations",
        "title": "Required Battery Capacity",
        "formula": "Ah = (P_load * t_hr) / (V_nom * DoD * eta)",
        "steps": [
            f"Required gross energy = ({p_load} W * {runtime_hr} hr) / ({eff} * {dod}) = {req_wh:.2f} Wh",
            f"Required capacity = {req_wh:.2f} / {v_nom:.2f} = {req_ah:.2f} Ah ({req_ah * 1000:.0f} mAh)",
        ],
        "outputs": {"required_capacity_Ah": round(req_ah, 3), "required_capacity_mAh": round(req_ah * 1000, 0), "required_energy_Wh": round(req_wh, 2)},
        "explanation": "Sizes battery capacity with realistic depth-of-discharge and regulator losses.",
    }


def _calc_battery_energy_wh(inp: Dict[str, Any]) -> Dict[str, Any]:
    ah = _require_pos(float(inp["capacity_ah"]), "Capacity (Ah)")
    v = _require_pos(float(inp["voltage"]), "Voltage (V)")
    wh = ah * v
    return {
        "calc_type": "battery_energy_wh",
        "category": "Battery Calculations",
        "title": "Battery Energy (Wh)",
        "formula": "E(Wh) = Capacity(Ah) * Voltage(V)",
        "steps": [f"E = {ah} Ah * {v} V = {wh:.3f} Wh = {wh * 3600:.1f} J"],
        "outputs": {"energy_Wh": round(wh, 3), "energy_kWh": round(wh / 1000.0, 5), "energy_J": round(wh * 3600.0, 1)},
        "explanation": "Converts amp-hour rating at nominal voltage into stored energy in Watt-hours and Joules.",
    }


def _calc_series_battery(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    ns = int(_require_pos(float(inp["series_cells"]), "Series cell count"))
    cap_ah = _require_pos(float(inp["cell_capacity_ah"]), "Cell capacity (Ah)")
    v_nom = ns * chem["nominal_v"]
    v_full = ns * chem["full_v"]
    v_cut = ns * chem["cutoff_v"]
    return {
        "calc_type": "series_battery",
        "category": "Battery Calculations",
        "title": "Series Battery Pack Voltage",
        "formula": "V_pack = N_s * V_cell,   Ah_pack = Ah_cell",
        "steps": [
            f"{ns}S {chem['label']} pack",
            f"Nominal: {v_nom:.2f} V, Full charge: {v_full:.2f} V, Cutoff: {v_cut:.2f} V",
            f"Total Energy: {v_nom * cap_ah:.2f} Wh",
        ],
        "outputs": {
            "nominal_voltage_V": round(v_nom, 2),
            "full_charge_V": round(v_full, 2),
            "cutoff_voltage_V": round(v_cut, 2),
            "capacity_Ah": cap_ah,
            "energy_Wh": round(v_nom * cap_ah, 2),
        },
        "explanation": "Series cells sum voltages while amp-hour capacity remains equal to a single cell; requires cell balancing BMS.",
    }


def _calc_parallel_battery(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    np_cells = int(_require_pos(float(inp["parallel_cells"]), "Parallel cell count"))
    cap_ah = _require_pos(float(inp["cell_capacity_ah"]), "Cell capacity (Ah)")
    c_rating = _require_pos(float(inp.get("cell_c_rating", 1.0)), "Cell max C-rating")
    total_ah = np_cells * cap_ah
    max_i = total_ah * c_rating
    return {
        "calc_type": "parallel_battery",
        "category": "Battery Calculations",
        "title": "Parallel Battery Pack Capacity",
        "formula": "Ah_pack = N_p * Ah_cell,   I_max = Ah_pack * C_rating",
        "steps": [
            f"{np_cells}P {chem['label']} pack",
            f"Capacity: {total_ah:.2f} Ah, Nominal Voltage: {chem['nominal_v']} V",
            f"Max continuous discharge current ({c_rating}C): {max_i:.2f} A",
        ],
        "outputs": {
            "total_capacity_Ah": round(total_ah, 3),
            "nominal_voltage_V": chem["nominal_v"],
            "max_discharge_current_A": round(max_i, 2),
            "energy_Wh": round(total_ah * chem["nominal_v"], 2),
        },
        "explanation": "Parallel cells increase amp-hour capacity and current capability while maintaining nominal voltage.",
    }


def _calc_battery_discharge_current(inp: Dict[str, Any]) -> Dict[str, Any]:
    p_load = _require_pos(float(inp["load_power_w"]), "Load power (W)")
    v_nom = _require_pos(float(inp["pack_voltage_v"]), "Pack voltage (V)")
    eff = float(inp.get("efficiency", 0.90))
    cap_ah = _require_pos(float(inp["capacity_ah"]), "Pack capacity (Ah)")
    i_bat = p_load / (v_nom * eff)
    c_rate = i_bat / cap_ah
    return {
        "calc_type": "battery_discharge_current",
        "category": "Battery Calculations",
        "title": "Battery Discharge Current & C-Rate",
        "formula": "I_bat = P_load / (V_nom * eta),   C_rate = I_bat / Ah",
        "steps": [f"I_bat = {p_load} / ({v_nom} * {eff}) = {i_bat:.3f} A", f"Effective C-rate = {c_rate:.3f} C"],
        "outputs": {"discharge_current_A": round(i_bat, 3), "effective_c_rate": round(c_rate, 3)},
        "explanation": "Accounts for converter efficiency to determine actual current drawn from battery cells.",
    }


def _calc_battery_c_rating(inp: Dict[str, Any]) -> Dict[str, Any]:
    cap_ah = _require_pos(float(inp["capacity_ah"]), "Capacity (Ah)")
    c_rating = _require_pos(float(inp["c_rating"]), "C-rating")
    max_i = cap_ah * c_rating
    min_time_hr = 1.0 / c_rating
    return {
        "calc_type": "battery_c_rating",
        "category": "Battery Calculations",
        "title": "Battery C-Rating Current",
        "formula": "I_max = C * Ah,   t_min = 1 / C (hours)",
        "steps": [f"Max current = {c_rating} * {cap_ah} = {max_i:.2f} A", f"Ideal full-rate duration = {min_time_hr * 60:.1f} min"],
        "outputs": {"max_current_A": round(max_i, 3), "ideal_duration_min": round(min_time_hr * 60, 1)},
        "explanation": "A 1C rate discharges the rated capacity in 1 hour; exceeding manufacturer continuous C-rating degrades cycle life and heats cells.",
    }


def _calc_battery_runtime(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    cap_mah = _require_pos(float(inp.get("capacity_mah") or float(inp.get("capacity_ah", 2.5)) * 1000.0), "Battery capacity (mAh)")
    load_ma = _require_pos(float(inp.get("load_current_ma") or float(inp.get("load_current_a", 0.1)) * 1000.0), "Load current (mA)")
    eff = float(inp.get("converter_efficiency", chem["discharge_eff"]))
    dod = float(inp.get("usable_dod", chem["dod"]))
    if not (0 < eff <= 1.0) or not (0 < dod <= 1.0):
        raise ValueError("Efficiency and usable DoD must be between 0 and 1.")

    theoretical_hr = cap_mah / load_ma
    practical_hr = (cap_mah * dod * eff) / load_ma
    return {
        "calc_type": "battery_runtime",
        "category": "Battery Calculations",
        "title": "Estimated Battery Runtime (Current Draw)",
        "formula": "t_theoretical = mAh / I_load_mA;   t_practical = (mAh * DoD * eta) / I_load_mA",
        "steps": [
            f"Chemistry: {chem['label']} (cutoff {chem['cutoff_v']} V/cell, DoD={dod*100:.0f}%, eta={eff*100:.0f}%)",
            f"Theoretical runtime = {cap_mah:.0f} mAh / {load_ma:.2f} mA = {theoretical_hr:.2f} hr",
            f"Practical estimated runtime = {practical_hr:.2f} hr ({practical_hr * 60:.0f} min)",
        ],
        "outputs": {
            "theoretical_runtime_hr": round(theoretical_hr, 2),
            "practical_runtime_hr": round(practical_hr, 2),
            "practical_runtime_days": round(practical_hr / 24.0, 2),
            "assumed_dod": dod,
            "assumed_efficiency": eff,
            "cell_cutoff_V": chem["cutoff_v"],
        },
        "explanation": "Computes expected runtime from milliamp-hour capacity and average DC load current, distinguishing ideal vs practical BMS-limited duration.",
    }


def _calc_dc_load_power(inp: Dict[str, Any]) -> Dict[str, Any]:
    v = _require_pos(float(inp["voltage_v"]), "System voltage (V)")
    i_active = _require_nonneg(float(inp["active_current_ma"]), "Active current (mA)") / 1000.0
    i_sleep = _require_nonneg(float(inp.get("sleep_current_ua", 0)), "Sleep current (uA)") / 1e6
    duty = float(inp.get("active_duty_pct", 100.0)) / 100.0
    if not (0 <= duty <= 1.0):
        raise ValueError("Active duty cycle must be between 0% and 100%.")
    i_avg = i_active * duty + i_sleep * (1.0 - duty)
    p_avg = v * i_avg
    daily_wh = p_avg * 24.0
    return {
        "calc_type": "dc_load_power",
        "category": "Battery Calculations",
        "title": "DC Duty-Cycled Load Consumption",
        "formula": "I_avg = I_active * D + I_sleep * (1 - D),   P_avg = V * I_avg",
        "steps": [
            f"I_avg = {i_active*1e3:.2f}mA * {duty:.2f} + {i_sleep*1e6:.1f}uA * {1-duty:.2f} = {i_avg*1e3:.3f} mA",
            f"P_avg = {v} V * {i_avg:.6g} A = {p_avg * 1e3:.2f} mW",
            f"24h Energy = {daily_wh:.3f} Wh/day",
        ],
        "outputs": {
            "average_current_mA": round(i_avg * 1e3, 4),
            "average_power_mW": round(p_avg * 1e3, 3),
            "daily_energy_Wh": round(daily_wh, 4),
            "daily_capacity_mAh": round(i_avg * 1000 * 24, 2),
        },
        "explanation": "Essential for IoT nodes alternating between active radio transmission and deep sleep.",
    }


def _calc_battery_charge_time(inp: Dict[str, Any]) -> Dict[str, Any]:
    chem = _get_chem(inp.get("chemistry", "li-ion"))
    cap_ah = _require_pos(float(inp["capacity_ah"]), "Capacity (Ah)")
    i_chg = _require_pos(float(inp["charge_current_a"]), "Charge current (A)")
    dod_used = float(inp.get("depth_discharged", 1.0))
    factor = chem["charge_factor"]
    ideal_hr = (cap_ah * dod_used) / i_chg
    practical_hr = ideal_hr * factor
    return {
        "calc_type": "battery_charge_time",
        "category": "Battery Calculations",
        "title": "Battery Charging Time Estimation",
        "formula": "t_charge ≈ (Ah * DoD_used / I_charge) * CV_taper_factor",
        "steps": [
            f"Constant-current theoretical time: {ideal_hr:.2f} hr",
            f"Including {chem['label']} CV taper / efficiency factor ({factor}x): {practical_hr:.2f} hr",
        ],
        "outputs": {"theoretical_charge_hr": round(ideal_hr, 2), "practical_charge_hr": round(practical_hr, 2), "cv_factor": factor},
        "explanation": "Accounts for constant-voltage (CV) tapering phase where charge current gradually decreases near 100% SoC.",
    }


def _calc_linear_reg_dissipation(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_in = _require_pos(float(inp["v_in"]), "Input voltage")
    v_out = _require_pos(float(inp["v_out"]), "Output voltage")
    i_out = _require_nonneg(float(inp["i_out_ma"]), "Output current (mA)") / 1000.0
    i_q = _require_nonneg(float(inp.get("quiescent_current_ma", 5.0)), "Quiescent current (mA)") / 1000.0
    if v_in <= v_out:
        raise ValueError("Input voltage must be greater than output voltage for a linear regulator.")
    p_diss = (v_in - v_out) * i_out + v_in * i_q
    eff = ((v_out * i_out) / (v_in * (i_out + i_q))) * 100.0 if (i_out + i_q) > 0 else 0.0
    return {
        "calc_type": "linear_reg_dissipation",
        "category": "Power Supply",
        "title": "Linear Regulator Power Dissipation",
        "formula": "P_diss = (V_in - V_out) * I_out + V_in * I_q",
        "steps": [
            f"Pass-element drop = {v_in - v_out:.2f} V",
            f"P_diss = ({v_in} - {v_out}) * {i_out:.4f} + {v_in} * {i_q:.4f} = {p_diss:.3f} W",
            f"Efficiency = {eff:.1f}%",
        ],
        "outputs": {"power_dissipation_W": round(p_diss, 4), "efficiency_pct": round(eff, 2)},
        "explanation": "Linear regulators burn excess voltage as heat. Consider a buck converter if P_diss exceeds ~0.8W in small SMD packages.",
    }


def _calc_ldo_thermal(inp: Dict[str, Any]) -> Dict[str, Any]:
    res = _calc_linear_reg_dissipation(inp)
    p_diss = res["outputs"]["power_dissipation_W"]
    t_amb = float(inp.get("ambient_temp_c", 25.0))
    r_ja = _require_pos(float(inp.get("r_theta_ja", 60.0)), "R_theta_JA (C/W)")
    t_j_max = float(inp.get("max_junction_temp_c", 125.0))
    t_j = t_amb + p_diss * r_ja
    margin = t_j_max - t_j
    return {
        "calc_type": "ldo_thermal",
        "category": "Power Supply",
        "title": "LDO Thermal Junction Temperature",
        "formula": "T_j = T_amb + P_diss * R_theta_JA",
        "steps": res["steps"] + [
            f"T_j = {t_amb} C + {p_diss:.3f} W * {r_ja} C/W = {t_j:.1f} C",
            f"Thermal margin to {t_j_max} C limit = {margin:.1f} C",
        ],
        "outputs": {
            "power_dissipation_W": p_diss,
            "junction_temp_C": round(t_j, 2),
            "thermal_margin_C": round(margin, 2),
            "overtemperature_risk": t_j >= t_j_max,
        },
        "explanation": "Verifies that the LDO junction stays safely below its datasheet Tj(max) at worst-case ambient temperature.",
    }


def _calc_buck_converter(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_in = _require_pos(float(inp["v_in"]), "Input voltage")
    v_out = _require_pos(float(inp["v_out"]), "Output voltage")
    i_out = _require_pos(float(inp["i_out"]), "Output current (A)")
    eff = float(inp.get("efficiency", 0.90))
    if v_out >= v_in:
        raise ValueError("Buck converter requires V_out < V_in.")
    if not (0.1 <= eff <= 0.99):
        raise ValueError("Efficiency must be between 0.1 and 0.99.")
    p_out = v_out * i_out
    p_in = p_out / eff
    p_loss = p_in - p_out
    i_in = p_in / v_in
    duty = v_out / (v_in * eff)
    return {
        "calc_type": "buck_converter",
        "category": "Power Supply",
        "title": "Buck Converter Efficiency & Input Current",
        "formula": "P_in = (V_out * I_out) / eta,   I_in = P_in / V_in,   D ≈ V_out / (V_in * eta)",
        "steps": [
            f"P_out = {p_out:.2f} W, P_in = {p_in:.2f} W, Loss = {p_loss:.2f} W",
            f"Average input current = {i_in:.3f} A, Estimated duty cycle = {min(duty, 1.0)*100:.1f}%",
        ],
        "outputs": {
            "p_out_W": round(p_out, 3),
            "p_in_W": round(p_in, 3),
            "power_loss_W": round(p_loss, 3),
            "input_current_A": round(i_in, 3),
            "duty_cycle_pct": round(min(duty, 1.0) * 100, 2),
        },
        "explanation": "Estimates buck stage input current draw, power loss, and duty cycle.",
    }


def _calc_boost_converter(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_in = _require_pos(float(inp["v_in"]), "Input voltage")
    v_out = _require_pos(float(inp["v_out"]), "Output voltage")
    i_out = _require_pos(float(inp["i_out"]), "Output current (A)")
    eff = float(inp.get("efficiency", 0.88))
    if v_out <= v_in:
        raise ValueError("Boost converter requires V_out > V_in.")
    p_out = v_out * i_out
    p_in = p_out / eff
    i_in = p_in / v_in
    duty = 1.0 - ((v_in * eff) / v_out)
    return {
        "calc_type": "boost_converter",
        "category": "Power Supply",
        "title": "Boost Converter Calculation",
        "formula": "D = 1 - (V_in * eta) / V_out,   I_in_avg = (V_out * I_out) / (V_in * eta)",
        "steps": [
            f"Duty cycle D = {duty * 100:.1f}%",
            f"Average inductor/input current I_in = {i_in:.3f} A (size inductor saturation > 1.3 * I_in)",
            f"Power loss = {p_in - p_out:.2f} W",
        ],
        "outputs": {
            "duty_cycle_pct": round(duty * 100, 2),
            "input_current_A": round(i_in, 3),
            "recommended_inductor_isat_A": round(i_in * 1.35, 3),
            "power_loss_W": round(p_in - p_out, 3),
        },
        "explanation": "Boost converters draw higher input current than output current; inductor saturation current must exceed peak switch current.",
    }


def _calc_psu_current_req(inp: Dict[str, Any]) -> Dict[str, Any]:
    loads = _parse_number_list(inp["rail_currents_ma"])
    margin = float(inp.get("safety_margin_pct", 25.0))
    total_ma = sum(_require_nonneg(x, "Rail current") for x in loads)
    recommended_ma = total_ma * (1.0 + margin / 100.0)
    return {
        "calc_type": "psu_current_req",
        "category": "Power Supply",
        "title": "Power Supply Current Budget",
        "formula": "I_psu = Sum(I_loads) * (1 + margin%)",
        "steps": [f"Total steady load = {total_ma:.1f} mA", f"With {margin}% margin = {recommended_ma:.1f} mA ({recommended_ma/1000:.3f} A)"],
        "outputs": {"total_load_mA": round(total_ma, 2), "recommended_psu_mA": round(recommended_ma, 2), "recommended_psu_A": round(recommended_ma / 1000.0, 3)},
        "explanation": "Sums active sub-circuit currents with design headroom for startup surges and component tolerances.",
    }


def _calc_voltage_regulation(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_nl = _require_pos(float(inp["v_no_load"]), "No-load voltage")
    v_fl = _require_pos(float(inp["v_full_load"]), "Full-load voltage")
    reg_pct = ((v_nl - v_fl) / v_fl) * 100.0
    return {
        "calc_type": "voltage_regulation",
        "category": "Power Supply",
        "title": "Load Voltage Regulation %",
        "formula": "%Reg = ((V_noload - V_fullload) / V_fullload) * 100",
        "steps": [f"%Reg = (({v_nl} - {v_fl}) / {v_fl}) * 100 = {reg_pct:.3f}%"],
        "outputs": {"load_regulation_pct": round(reg_pct, 4), "voltage_droop_mV": round((v_nl - v_fl) * 1000, 2)},
        "explanation": "Lower load regulation percentage indicates a stiffer regulated power rail.",
    }


def _calc_heat_dissipation(inp: Dict[str, Any]) -> Dict[str, Any]:
    p_diss = _require_pos(float(inp["power_w"]), "Power dissipation (W)")
    t_j_max = float(inp.get("t_j_max_c", 125.0))
    t_amb = float(inp.get("t_amb_c", 40.0))
    r_jc = _require_nonneg(float(inp.get("r_theta_jc", 3.0)), "R_theta_JC")
    r_cs = _require_nonneg(float(inp.get("r_theta_cs", 0.5)), "R_theta_CS")
    max_total_r = (t_j_max - t_amb) / p_diss
    req_r_sa = max_total_r - r_jc - r_cs
    return {
        "calc_type": "heat_dissipation",
        "category": "Power Supply",
        "title": "Heatsink Thermal Resistance Sizing",
        "formula": "R_theta_SA_max = (T_j_max - T_amb) / P - R_theta_JC - R_theta_CS",
        "steps": [
            f"Max allowable R_theta_JA = ({t_j_max} - {t_amb}) / {p_diss} = {max_total_r:.2f} C/W",
            f"Required heatsink R_theta_SA <= {req_r_sa:.2f} C/W",
        ],
        "outputs": {"max_r_theta_ja_C_W": round(max_total_r, 3), "max_heatsink_r_theta_sa_C_W": round(req_r_sa, 3), "heatsink_feasible": req_r_sa > 0},
        "explanation": "If required R_theta_SA is negative, forced airflow or lower dissipation is mandatory.",
    }


def _calc_series_parallel_power(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_unit = _require_pos(float(inp["unit_voltage_v"]), "Unit voltage (V)")
    i_unit = _require_pos(float(inp["unit_current_a"]), "Unit current (A)")
    ns = int(_require_pos(float(inp.get("series_count", 1)), "Series count"))
    np_c = int(_require_pos(float(inp.get("parallel_count", 1)), "Parallel count"))
    v_tot = v_unit * ns
    i_tot = i_unit * np_c
    p_tot = v_tot * i_tot
    return {
        "calc_type": "series_parallel_power",
        "category": "Power Supply",
        "title": "Series & Parallel Power Array",
        "formula": "V_total = N_s * V,   I_total = N_p * I,   P_total = V_total * I_total",
        "steps": [f"{ns}S x {np_c}P configuration", f"V_total = {v_tot} V, I_total = {i_tot} A, P_total = {p_tot} W"],
        "outputs": {"total_voltage_V": round(v_tot, 3), "total_current_A": round(i_tot, 3), "total_power_W": round(p_tot, 3)},
        "explanation": "Computes combined electrical output of series/parallel power sources or loads.",
    }


def _calc_voltage_divider(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_in = float(inp["v_in"])
    r1 = _require_pos(to_si(float(inp["r1"]), inp.get("r1_unit", "Ohm"), "resistance"), "R1")
    r2 = _require_pos(to_si(float(inp["r2"]), inp.get("r2_unit", "Ohm"), "resistance"), "R2")
    r_load = inp.get("r_load")
    if r_load not in (None, ""):
        rl_si = _require_pos(to_si(float(r_load), inp.get("r_load_unit", "Ohm"), "resistance"), "Load resistance")
        r2_eff = (r2 * rl_si) / (r2 + rl_si)
    else:
        r2_eff = r2

    v_out = v_in * (r2_eff / (r1 + r2_eff))
    i_div = v_in / (r1 + r2_eff)
    r_th = (r1 * r2) / (r1 + r2)
    p_r1 = ((v_in - v_out) ** 2) / r1
    p_r2 = (v_out ** 2) / r2
    return {
        "calc_type": "voltage_divider",
        "category": "Embedded Circuits",
        "title": "Voltage Divider Calculator",
        "formula": "V_out = V_in * R2 / (R1 + R2),   R_th = R1 || R2",
        "steps": [
            f"R1 = {format_si_resistance(r1)}, R2 = {format_si_resistance(r2)}",
            f"V_out = {v_in} * ({r2_eff:.4g} / {r1 + r2_eff:.4g}) = {v_out:.4f} V",
            f"Thevenin output impedance R_th = {format_si_resistance(r_th)}",
            f"Quiescent divider current = {i_div * 1e3:.3f} mA",
        ],
        "outputs": {
            "v_out_V": round(v_out, 5),
            "quiescent_current_mA": round(i_div * 1e3, 4),
            "thevenin_impedance_Ohm": round(r_th, 3),
            "r1_power_mW": round(p_r1 * 1e3, 4),
            "r2_power_mW": round(p_r2 * 1e3, 4),
        },
        "explanation": "Includes optional load resistance loading effect and reports Thevenin source impedance (important when driving SAR ADCs).",
    }


def _calc_pullup_resistor(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_cc = _require_pos(float(inp["v_cc"]), "Supply voltage Vcc")
    v_ih_min = float(inp.get("v_ih_min", 0.7 * v_cc))
    v_ol_max = float(inp.get("v_ol_max", 0.4))
    i_ol_max_ma = _require_pos(float(inp.get("i_ol_max_ma", 3.0)), "Max sink current I_OL (mA)")
    i_leak_ua = _require_nonneg(float(inp.get("input_leakage_ua", 10.0)), "Total input leakage (uA)")
    c_bus_pf = float(inp.get("bus_capacitance_pf", 100.0))
    t_rise_ns = float(inp.get("max_rise_time_ns", 1000.0))  # 1000 ns = I2C standard mode

    r_min = (v_cc - v_ol_max) / (i_ol_max_ma / 1000.0)
    r_max_leak = (v_cc - v_ih_min) / max(i_leak_ua * 1e-6, 1e-9)
    r_max_rise = (t_rise_ns * 1e-9) / (0.8473 * max(c_bus_pf * 1e-12, 1e-15))
    r_max = min(r_max_leak, r_max_rise)
    r_rec = math.sqrt(r_min * r_max) if r_max > r_min else r_min
    r_std, _ = nearest_standard_resistor(r_rec, "E24")

    return {
        "calc_type": "pullup_resistor",
        "category": "Embedded Circuits",
        "title": "Pull-Up Resistor Calculator (Logic + Rise Time)",
        "formula": "R_min = (Vcc - Vol_max)/Iol_max,  R_max_leak = (Vcc - Vih_min)/I_leak,  R_max_rise = t_r / (0.8473 * C_bus)",
        "steps": [
            f"R_min (sink current limit): {format_si_resistance(r_min)}",
            f"R_max (leakage threshold): {format_si_resistance(r_max_leak)}",
            f"R_max (RC rise time {t_rise_ns} ns @ {c_bus_pf} pF): {format_si_resistance(r_max_rise)}",
            f"Valid window: {format_si_resistance(r_min)} to {format_si_resistance(r_max)}",
            f"Recommended E24 value: {format_si_resistance(r_std)}",
        ],
        "outputs": {
            "r_min_Ohm": round(r_min, 2),
            "r_max_Ohm": round(r_max, 2),
            "r_max_leakage_Ohm": round(r_max_leak, 2),
            "r_max_risetime_Ohm": round(r_max_rise, 2),
            "recommended_E24_Ohm": r_std,
            "recommended_formatted": format_si_resistance(r_std),
            "window_valid": r_max > r_min,
        },
        "explanation": "Balances low-level sink current capability (V_OL) against input high threshold leakage (V_IH) and bus capacitance rise time.",
    }


def _calc_pulldown_resistor(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_cc = _require_pos(float(inp["v_cc"]), "Supply voltage Vcc")
    v_il_max = float(inp.get("v_il_max", 0.3 * v_cc))
    v_oh_min = float(inp.get("v_oh_min", 0.8 * v_cc))
    i_oh_max_ma = _require_pos(float(inp.get("i_oh_max_ma", 4.0)), "Max source current I_OH (mA)")
    i_leak_ua = _require_nonneg(float(inp.get("input_leakage_ua", 10.0)), "Input leakage (uA)")

    r_min = v_oh_min / (i_oh_max_ma / 1000.0)
    r_max = v_il_max / max(i_leak_ua * 1e-6, 1e-9)
    r_rec = min(max(math.sqrt(r_min * r_max), r_min), r_max) if r_max > r_min else r_min
    # Practical pull-down typically capped around 10k-100k for noise immunity
    r_practical = min(r_rec, 100_000.0)
    r_std, _ = nearest_standard_resistor(r_practical, "E24")
    return {
        "calc_type": "pulldown_resistor",
        "category": "Embedded Circuits",
        "title": "Pull-Down Resistor Calculator",
        "formula": "R_min = V_OH_min / I_OH_max,   R_max = V_IL_max / I_leak",
        "steps": [
            f"R_min (source load limit): {format_si_resistance(r_min)}",
            f"R_max (leakage V_IL limit): {format_si_resistance(r_max)}",
            f"Recommended practical E24 value (noise immunity): {format_si_resistance(r_std)}",
        ],
        "outputs": {
            "r_min_Ohm": round(r_min, 2),
            "r_max_Ohm": round(r_max, 2),
            "recommended_E24_Ohm": r_std,
            "recommended_formatted": format_si_resistance(r_std),
            "window_valid": r_max > r_min,
        },
        "explanation": "Ensures floating CMOS inputs stay below V_IL(max) under leakage while avoiding overloading the driving pin when pulled HIGH.",
    }


def _calc_rc_time_constant(inp: Dict[str, Any]) -> Dict[str, Any]:
    r = _require_pos(to_si(float(inp["resistance"]), inp.get("resistance_unit", "Ohm"), "resistance"), "Resistance")
    c = _require_pos(to_si(float(inp["capacitance"]), inp.get("capacitance_unit", "uF"), "capacitance"), "Capacitance")
    tau = r * c
    return {
        "calc_type": "rc_time_constant",
        "category": "Embedded Circuits",
        "title": "RC Time Constant",
        "formula": "tau = R * C",
        "steps": [
            f"tau = {r:.4g} Ohm * {c:.4e} F = {tau:.6e} s ({tau * 1e3:.4g} ms)",
            f"63.2% charge (1*tau) = {tau * 1e3:.4g} ms",
            f"95.0% charge (3*tau) = {3 * tau * 1e3:.4g} ms",
            f"99.3% charge (5*tau) = {5 * tau * 1e3:.4g} ms",
        ],
        "outputs": {
            "tau_s": tau,
            "tau_ms": round(tau * 1e3, 6),
            "tau_us": round(tau * 1e6, 4),
            "settle_99_pct_ms": round(5 * tau * 1e3, 6),
        },
        "explanation": "A capacitor charges or discharges to 63.2% in 1 time constant and reaches >99% steady-state in 5 time constants.",
    }


def _calc_rc_filter(inp: Dict[str, Any]) -> Dict[str, Any]:
    r = _require_pos(to_si(float(inp["resistance"]), inp.get("resistance_unit", "Ohm"), "resistance"), "Resistance")
    c = _require_pos(to_si(float(inp["capacitance"]), inp.get("capacitance_unit", "nF"), "capacitance"), "Capacitance")
    fc = 1.0 / (2.0 * math.pi * r * c)
    kind = "Low-Pass" if inp.get("filter_kind", "lowpass") == "lowpass" else "High-Pass"
    return {
        "calc_type": "rc_lowpass" if kind == "Low-Pass" else "rc_highpass",
        "category": "Embedded Circuits",
        "title": f"RC {kind} Filter Cutoff (-3 dB)",
        "formula": "f_c = 1 / (2 * pi * R * C)",
        "steps": [f"f_c = 1 / (2 * pi * {r:.4g} * {c:.4e}) = {format_si_frequency(fc)}"],
        "outputs": {"cutoff_frequency_Hz": round(fc, 4), "formatted": format_si_frequency(fc), "tau_s": r * c},
        "explanation": f"First-order passive RC {kind.lower()} filter exhibits -20 dB/decade roll-off beyond {format_si_frequency(fc)}.",
    }


def _calc_mosfet_gate_resistor(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_drive = _require_pos(float(inp["gate_drive_v"]), "Gate drive voltage")
    i_peak = _require_pos(float(inp["driver_peak_current_a"]), "Driver peak current (A)")
    r_g_int = _require_nonneg(float(inp.get("internal_gate_res_ohm", 1.5)), "Internal Rg (Ohm)")
    q_g_nc = _require_pos(float(inp.get("total_gate_charge_nc", 20.0)), "Total gate charge Qg (nC)")
    f_sw_hz = to_si(_require_pos(float(inp.get("switching_freq", 20.0)), "Switching frequency"), inp.get("freq_unit", "kHz"), "frequency")

    r_total_min = v_drive / i_peak
    r_ext = max(r_total_min - r_g_int, 2.2)
    r_std, _ = nearest_standard_resistor(r_ext, "E24")
    i_actual_peak = v_drive / (r_std + r_g_int)
    t_sw_ns = (q_g_nc * 1e-9 / (i_actual_peak * 0.5)) * 1e9
    p_gate_mw = (q_g_nc * 1e-9) * v_drive * f_sw_hz * 1e3
    return {
        "calc_type": "mosfet_gate_resistor",
        "category": "Embedded Circuits",
        "title": "MOSFET Gate Resistor Estimation",
        "formula": "R_g_ext >= (V_drive / I_peak) - R_g_int,   P_gate = Q_g * V_drive * f_sw",
        "steps": [
            f"Minimum total gate resistance = {v_drive} / {i_peak} = {r_total_min:.2f} Ohm",
            f"External Rg (subtracting {r_g_int} Ohm internal) = {r_ext:.2f} Ohm -> E24: {r_std} Ohm",
            f"Estimated gate rise/switching time ≈ {t_sw_ns:.1f} ns",
            f"Gate driver power = {p_gate_mw:.2f} mW",
        ],
        "outputs": {
            "recommended_rg_Ohm": r_std,
            "actual_peak_current_A": round(i_actual_peak, 3),
            "estimated_switching_ns": round(t_sw_ns, 2),
            "gate_drive_power_mW": round(p_gate_mw, 3),
        },
        "explanation": "Limits peak MCU/driver sink-source current and damps gate ringing while keeping switching losses low.",
    }


def _calc_bjt_base_resistor(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_gpio = _require_pos(float(inp["drive_voltage_v"]), "Drive voltage (V)")
    v_be = float(inp.get("v_be_sat_v", 0.7))
    i_c = _require_pos(float(inp["collector_current_ma"]), "Collector current (mA)") / 1000.0
    beta_min = _require_pos(float(inp.get("hfe_min", 100.0)), "Minimum hFE")
    overdrive = _require_pos(float(inp.get("saturation_overdrive", 3.0)), "Overdrive factor")
    if v_gpio <= v_be:
        raise ValueError("Drive voltage must exceed V_BE(sat).")

    i_b = (i_c / beta_min) * overdrive
    r_b = (v_gpio - v_be) / i_b
    r_std, _ = nearest_standard_resistor(r_b, "E24")
    i_b_actual = (v_gpio - v_be) / r_std
    return {
        "calc_type": "bjt_base_resistor",
        "category": "Embedded Circuits",
        "title": "BJT Base Saturation Resistor",
        "formula": "I_B = (I_C / hFE_min) * overdrive,   R_B = (V_drive - V_BE) / I_B",
        "steps": [
            f"Required saturated base current = ({i_c*1e3:.1f} mA / {beta_min}) * {overdrive} = {i_b*1e3:.2f} mA",
            f"R_B = ({v_gpio} - {v_be}) / {i_b:.6g} = {r_b:.1f} Ohm -> E24: {format_si_resistance(r_std)}",
        ],
        "outputs": {
            "base_current_mA": round(i_b_actual * 1e3, 3),
            "exact_rb_Ohm": round(r_b, 2),
            "standard_rb_Ohm": r_std,
            "formatted": format_si_resistance(r_std),
        },
        "explanation": "Uses a saturation overdrive factor (typically 2x-5x) with minimum datasheet hFE so the BJT stays firmly in saturation.",
    }


def _calc_relay_driver(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_coil = _require_pos(float(inp["coil_voltage_v"]), "Relay coil voltage (V)")
    r_coil = _require_pos(float(inp["coil_resistance_ohm"]), "Coil resistance (Ohm)")
    v_gpio = _require_pos(float(inp.get("mcu_gpio_v", 3.3)), "MCU GPIO voltage (V)")
    beta_min = _require_pos(float(inp.get("transistor_hfe_min", 100.0)), "hFE min")
    i_coil = v_coil / r_coil
    p_coil = v_coil * i_coil
    bjt = _calc_bjt_base_resistor({
        "drive_voltage_v": v_gpio,
        "collector_current_ma": i_coil * 1000.0,
        "hfe_min": beta_min,
        "saturation_overdrive": 3.0,
    })
    return {
        "calc_type": "relay_driver",
        "category": "Embedded Circuits",
        "title": "Relay Driver & Flyback Sizing",
        "formula": "I_coil = V_coil / R_coil,   R_B = (V_gpio - 0.7) / ((I_coil / hFE) * 3)",
        "steps": [
            f"Coil current = {v_coil} / {r_coil} = {i_coil * 1e3:.1f} mA ({p_coil * 1e3:.0f} mW)",
            f"Base resistor R_B = {bjt['outputs']['formatted']} (MCU GPIO sink/source {bjt['outputs']['base_current_mA']} mA)",
            f"Flyback diode: Vr >= {max(v_coil * 2, 50):.0f} V, If_avg >= {i_coil:.2f} A (e.g. 1N4007 / 1N4148 for small coils)",
        ],
        "outputs": {
            "coil_current_mA": round(i_coil * 1e3, 2),
            "coil_power_mW": round(p_coil * 1e3, 1),
            "base_resistor_Ohm": bjt["outputs"]["standard_rb_Ohm"],
            "gpio_current_mA": bjt["outputs"]["base_current_mA"],
            "min_diode_vr_V": max(round(v_coil * 2, 0), 50),
        },
        "explanation": "Always place a reverse-biased flyback diode directly across the relay coil to clamp inductive kickback.",
    }


def _calc_transistor_switching(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_ds = _require_pos(float(inp["supply_voltage_v"]), "Supply voltage (V)")
    i_load = _require_pos(float(inp["load_current_a"]), "Load current (A)")
    r_ds_on_mohm = _require_nonneg(float(inp.get("rds_on_mohm", 25.0)), "RDS(on) (mOhm)")
    t_rise_ns = _require_nonneg(float(inp.get("t_rise_ns", 30.0)), "t_rise (ns)")
    t_fall_ns = _require_nonneg(float(inp.get("t_fall_ns", 30.0)), "t_fall (ns)")
    f_sw_hz = to_si(_require_nonneg(float(inp.get("f_sw", 20.0)), "Switching frequency"), inp.get("freq_unit", "kHz"), "frequency")
    duty = float(inp.get("duty_cycle_pct", 50.0)) / 100.0
    p_cond = (i_load ** 2) * (r_ds_on_mohm / 1000.0) * duty
    p_sw = 0.5 * v_ds * i_load * ((t_rise_ns + t_fall_ns) * 1e-9) * f_sw_hz
    p_tot = p_cond + p_sw
    return {
        "calc_type": "transistor_switching",
        "category": "Embedded Circuits",
        "title": "Transistor Conduction & Switching Loss",
        "formula": "P_cond = I^2 * R_ds(on) * D,   P_sw = 0.5 * V_ds * I_d * (t_r + t_f) * f_sw",
        "steps": [f"Conduction loss = {p_cond:.4f} W", f"Switching loss = {p_sw:.4f} W", f"Total MOSFET loss = {p_tot:.4f} W"],
        "outputs": {"conduction_loss_W": round(p_cond, 4), "switching_loss_W": round(p_sw, 4), "total_loss_W": round(p_tot, 4)},
        "explanation": "Evaluates both ohmic conduction loss and dynamic transition loss for power MOSFET switches.",
    }


def _calc_adc_scaling(inp: Dict[str, Any]) -> Dict[str, Any]:
    v_in_max = _require_pos(float(inp["v_in_max"]), "Max measured input voltage")
    v_adc_ref = _require_pos(float(inp["v_adc_ref"]), "ADC reference voltage")
    bits = int(_require_pos(float(inp.get("adc_bits", 12)), "ADC resolution bits"))
    r_bottom = _require_pos(to_si(float(inp.get("r_bottom_kohm", 10.0)), "kOhm", "resistance"), "R2 (bottom resistor)")
    if v_in_max <= v_adc_ref:
        r_top_exact = 0.0
        r_top_std = 0.0
        actual_v_max = v_adc_ref
    else:
        r_top_exact = r_bottom * ((v_in_max / v_adc_ref) - 1.0)
        r_top_std, _ = nearest_standard_resistor(r_top_exact, "E24")
        actual_v_max = v_adc_ref * (1.0 + r_top_std / r_bottom)
    counts = (2 ** bits) - 1
    lsb_adc_mv = (v_adc_ref / counts) * 1000.0
    lsb_input_mv = (actual_v_max / counts) * 1000.0
    r_th = (r_top_std * r_bottom) / (r_top_std + r_bottom) if r_top_std > 0 else 0.0
    return {
        "calc_type": "adc_scaling",
        "category": "Embedded Circuits",
        "title": "ADC Input Voltage Scaling",
        "formula": "R_top = R_bottom * (V_in_max / V_ref - 1),   LSB = V_in_scale / (2^N - 1)",
        "steps": [
            f"R_bottom = {format_si_resistance(r_bottom)}, Exact R_top = {format_si_resistance(r_top_exact)}",
            f"Standard E24 R_top = {format_si_resistance(r_top_std)} -> Full-scale input = {actual_v_max:.3f} V",
            f"Input resolution ({bits}-bit) = {lsb_input_mv:.3f} mV/LSB, Source Z = {format_si_resistance(r_th)}",
        ],
        "outputs": {
            "r_top_exact_Ohm": round(r_top_exact, 1),
            "r_top_E24_Ohm": r_top_std,
            "r_bottom_Ohm": r_bottom,
            "full_scale_input_V": round(actual_v_max, 4),
            "adc_lsb_mV": round(lsb_adc_mv, 4),
            "input_lsb_mV": round(lsb_input_mv, 4),
            "thevenin_impedance_Ohm": round(r_th, 1),
        },
        "explanation": "Add a small 10nF-100nF filter cap across R_bottom if source impedance exceeds 10 kOhm for SAR ADC sampling stability.",
    }


def _calc_pwm_calculator(inp: Dict[str, Any]) -> Dict[str, Any]:
    f_clk = to_si(_require_pos(float(inp["timer_clock"]), "Timer clock"), inp.get("clock_unit", "MHz"), "frequency")
    psc = int(_require_nonneg(float(inp.get("prescaler", 0)), "Prescaler"))
    arr = int(_require_pos(float(inp["auto_reload_arr"]), "Auto-reload ARR"))
    ccr = int(_require_nonneg(float(inp.get("compare_ccr", arr // 2)), "Compare CCR"))
    f_pwm = f_clk / ((psc + 1) * (arr + 1))
    duty_pct = min((ccr / (arr + 1)) * 100.0, 100.0)
    res_bits = math.log2(arr + 1)
    return {
        "calc_type": "pwm_calculator",
        "category": "Embedded Circuits",
        "title": "PWM Frequency & Duty Cycle",
        "formula": "f_PWM = f_clk / ((PSC + 1) * (ARR + 1)),   Duty = CCR / (ARR + 1)",
        "steps": [
            f"f_PWM = {f_clk:.4g} Hz / (({psc}+1)*({arr}+1)) = {format_si_frequency(f_pwm)}",
            f"Duty Cycle = {duty_pct:.2f}%, Resolution = {res_bits:.2f} bits",
        ],
        "outputs": {
            "pwm_frequency_Hz": round(f_pwm, 4),
            "pwm_frequency_formatted": format_si_frequency(f_pwm),
            "period_us": round((1.0 / f_pwm) * 1e6, 4),
            "duty_cycle_pct": round(duty_pct, 3),
            "resolution_bits": round(res_bits, 2),
        },
        "explanation": "Determines hardware timer PWM carrier frequency, period, and duty-cycle bit resolution.",
    }


def _calc_unit_convert(inp: Dict[str, Any]) -> Dict[str, Any]:
    quantity = str(inp["quantity"]).strip().lower()
    value = float(inp["value"])
    from_u = str(inp["from_unit"])
    to_u = str(inp["to_unit"])

    if quantity == "temperature":
        c = value if from_u == "C" else (value - 32.0) * 5.0 / 9.0 if from_u == "F" else value - 273.15 if from_u == "K" else None
        if c is None:
            raise ValueError("Temperature unit must be C, F, or K")
        res = c if to_u == "C" else c * 9.0 / 5.0 + 32.0 if to_u == "F" else c + 273.15 if to_u == "K" else None
        if res is None:
            raise ValueError("Target temperature unit must be C, F, or K")
        return {
            "calc_type": "unit_convert",
            "category": "Unit Converter",
            "title": "Temperature Conversion",
            "formula": "K = C + 273.15,   F = C * 9/5 + 32",
            "steps": [f"{value} {from_u} = {res:.4g} {to_u}"],
            "outputs": {"converted_value": round(res, 6), "unit": to_u},
            "explanation": "Exact SI/Imperial temperature conversion.",
        }

    si_val = to_si(value, from_u, quantity)
    converted = from_si(si_val, to_u, quantity)
    return {
        "calc_type": "unit_convert",
        "category": "Unit Converter",
        "title": f"{quantity.replace('_', ' ').title()} Unit Conversion",
        "formula": f"1 {from_u} -> SI -> {to_u}",
        "steps": [f"{value} {from_u} = {si_val:.6g} (SI) = {converted:.6g} {to_u}"],
        "outputs": {"converted_value": round(converted, 9), "si_value": si_val, "unit": to_u},
        "explanation": "Deterministic SI unit conversion.",
    }
