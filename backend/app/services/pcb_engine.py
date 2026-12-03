from __future__ import annotations

import math
from typing import Any, Dict, List


COPPER_RHO_20C = 1.68e-8  # Ohm*m
COPPER_RHO_25C = 1.724e-8  # Ohm*m
COPPER_ALPHA = 0.00393  # /C

# IPC-2221 Table 6-1 electrical clearance (mm) breakpoints: (max_peak_V, B1_internal, B2_ext_uncoated, B4_ext_coated)
IPC2221_CLEARANCE_TABLE = [
    (15, 0.05, 0.10, 0.05),
    (30, 0.05, 0.10, 0.05),
    (50, 0.10, 0.60, 0.13),
    (100, 0.10, 0.60, 0.13),
    (150, 0.20, 0.60, 0.40),
    (170, 0.20, 1.25, 0.40),
    (250, 0.20, 1.25, 0.40),
    (300, 0.20, 1.25, 0.40),
    (500, 0.25, 2.50, 0.80),
]


def _pos(val: float, name: str) -> float:
    if val is None or math.isnan(val) or math.isinf(val) or val <= 0:
        raise ValueError(f"{name} must be positive")
    return float(val)


def oz_to_um(oz: float) -> float:
    return oz * 34.798  # 1 oz/ft^2 = 1.37 mil = 34.8 um


def oz_to_mil(oz: float) -> float:
    return oz * 1.37


def run_pcb_calculation(calc_type: str, inputs: Dict[str, Any]) -> Dict[str, Any]:
    handlers = {
        "trace_width": _pcb_trace_width,
        "impedance": _pcb_impedance,
        "via_current": _pcb_via_current,
        "via_resistance": _pcb_via_resistance,
        "copper_weight": _pcb_copper_weight,
        "layer_stackup": _pcb_layer_stackup,
        "diff_pair_spacing": _pcb_diff_pair_spacing,
        "pcb_power_dissipation": _pcb_power_dissipation,
        "track_voltage_drop": _pcb_track_voltage_drop,
        "pcb_thermal": _pcb_thermal,
        "annular_ring": _pcb_annular_ring,
        "pcb_clearance": _pcb_clearance,
        "drill_size": _pcb_drill_size,
        "pad_footprint": _pcb_pad_footprint,
    }
    if calc_type not in handlers:
        raise ValueError(f"Unknown PCB calculation type: {calc_type}")
    return handlers[calc_type](inputs)


def _pcb_trace_width(inp: Dict[str, Any]) -> Dict[str, Any]:
    current_a = _pos(float(inp["current_a"]), "Current (A)")
    copper_oz = _pos(float(inp.get("copper_oz", 1.0)), "Copper thickness (oz)")
    temp_rise_c = _pos(float(inp.get("temp_rise_c", 10.0)), "Temperature rise (C)")
    length_mm = _pos(float(inp.get("trace_length_mm", 50.0)), "Trace length (mm)")
    ambient_c = float(inp.get("ambient_c", 25.0))
    layer = str(inp.get("layer", "external")).strip().lower()
    if layer not in ("external", "internal"):
        raise ValueError("Layer must be 'external' or 'internal'")

    k = 0.048 if layer == "external" else 0.024
    b = 0.44
    c = 0.725

    area_mils2 = (current_a / (k * (temp_rise_c ** b))) ** (1.0 / c)
    thickness_mils = oz_to_mil(copper_oz)
    width_mils = area_mils2 / thickness_mils
    width_mm = width_mils * 0.0254

    area_m2 = area_mils2 * (2.54e-5 ** 2)
    t_trace = ambient_c + temp_rise_c
    rho_t = COPPER_RHO_25C * (1.0 + COPPER_ALPHA * (t_trace - 25.0))
    resistance_ohm = rho_t * (length_mm / 1000.0) / area_m2
    v_drop = current_a * resistance_ohm
    p_loss = (current_a ** 2) * resistance_ohm

    return {
        "calc_type": "trace_width",
        "category": "PCB Design Assistant",
        "title": f"IPC-2221 PCB Trace Width ({layer.title()} Layer)",
        "formula": "I = k * dT^0.44 * A^0.725  (IPC-2221; k=0.048 ext, k=0.024 int);  W = A / (oz * 1.37 mil)",
        "steps": [
            f"IPC-2221 constant k = {k} ({layer} layer), dT = {temp_rise_c} C",
            f"Required cross-sectional area = {area_mils2:.2f} mil^2 ({area_m2 * 1e6:.4f} mm^2)",
            f"Copper thickness ({copper_oz} oz) = {thickness_mils:.3f} mil ({oz_to_um(copper_oz):.1f} um)",
            f"Minimum trace width = {width_mm:.3f} mm ({width_mils:.2f} mil)",
            f"Trace resistance @ {t_trace:.1f} C over {length_mm} mm = {resistance_ohm * 1000:.2f} mOhm",
            f"Voltage drop = {v_drop * 1000:.2f} mV, Power loss = {p_loss * 1000:.2f} mW",
        ],
        "outputs": {
            "required_width_mm": round(width_mm, 4),
            "required_width_mil": round(width_mils, 2),
            "cross_section_mil2": round(area_mils2, 2),
            "resistance_Ohm": round(resistance_ohm, 5),
            "resistance_mOhm": round(resistance_ohm * 1000, 3),
            "voltage_drop_V": round(v_drop, 5),
            "voltage_drop_mV": round(v_drop * 1000, 2),
            "power_loss_W": round(p_loss, 5),
            "method": "IPC-2221",
        },
        "limitations": [
            "IPC-2221 is derived from legacy empirical curves without accounting for adjacent copper planes, via thermal conduction, or board thickness.",
            "For high-current or tight-space designs, IPC-2152 yields more accurate thermal margins; always validate against your PCB fabricator's design rules.",
        ],
        "explanation": "Computes minimum copper trace width for a target steady-state DC current and allowable temperature rise.",
    }


def _pcb_impedance(inp: Dict[str, Any]) -> Dict[str, Any]:
    mode = str(inp.get("topology", "microstrip")).strip().lower()
    er = _pos(float(inp.get("dielectric_er", 4.4)), "Dielectric constant Er")
    w_mm = _pos(float(inp["trace_width_mm"]), "Trace width (mm)")
    h_mm = _pos(float(inp["dielectric_height_mm"]), "Dielectric height H (mm)")
    t_oz = _pos(float(inp.get("copper_oz", 1.0)), "Copper thickness (oz)")
    t_mm = oz_to_um(t_oz) / 1000.0
    s_mm = float(inp.get("trace_spacing_mm", 0.2))

    if mode == "microstrip":
        z0 = (87.0 / math.sqrt(er + 1.41)) * math.log((5.98 * h_mm) / (0.8 * w_mm + t_mm))
        er_eff = (er + 1.0) / 2.0 + ((er - 1.0) / 2.0) * (1.0 / math.sqrt(1.0 + 12.0 * (h_mm / w_mm)))
        formula = "Z0 = (87 / sqrt(Er + 1.41)) * ln(5.98*H / (0.8*W + T))  [IPC-2141A Microstrip]"
        outputs = {
            "z0_Ohm": round(z0, 2),
            "effective_er": round(er_eff, 3),
            "prop_delay_ps_per_mm": round(3.3356 * math.sqrt(er_eff), 3),
        }
    elif mode == "stripline":
        # Total plane-to-plane dielectric B = 2*H + T for symmetric stripline where H is distance to nearest plane
        b_mm = float(inp.get("plane_to_plane_mm") or (2.0 * h_mm + t_mm))
        z0 = (60.0 / math.sqrt(er)) * math.log((4.0 * b_mm) / (0.67 * math.pi * (0.8 * w_mm + t_mm)))
        formula = "Z0 = (60 / sqrt(Er)) * ln(4*B / (0.67*pi*(0.8*W + T)))  [IPC-2141A Stripline]"
        outputs = {
            "z0_Ohm": round(z0, 2),
            "effective_er": round(er, 3),
            "plane_to_plane_B_mm": round(b_mm, 3),
            "prop_delay_ps_per_mm": round(3.3356 * math.sqrt(er), 3),
        }
    elif mode in ("differential", "diff_microstrip", "diff_stripline"):
        _pos(s_mm, "Trace spacing S (mm)")
        if mode == "diff_stripline":
            b_mm = float(inp.get("plane_to_plane_mm") or (2.0 * h_mm + t_mm))
            z0 = (60.0 / math.sqrt(er)) * math.log((4.0 * b_mm) / (0.67 * math.pi * (0.8 * w_mm + t_mm)))
            z_diff = 2.0 * z0 * (1.0 - 0.347 * math.exp(-2.9 * s_mm / b_mm))
            formula = "Z_diff ≈ 2 * Z0 * (1 - 0.347 * exp(-2.9 * S / B))  [Edge-coupled Stripline]"
        else:
            z0 = (87.0 / math.sqrt(er + 1.41)) * math.log((5.98 * h_mm) / (0.8 * w_mm + t_mm))
            z_diff = 2.0 * z0 * (1.0 - 0.48 * math.exp(-0.96 * s_mm / h_mm))
            formula = "Z_diff ≈ 2 * Z0 * (1 - 0.48 * exp(-0.96 * S / H))  [Edge-coupled Microstrip]"
        outputs = {
            "single_ended_z0_Ohm": round(z0, 2),
            "differential_zdiff_Ohm": round(z_diff, 2),
            "z_even_Ohm": round(z_diff / 2.0 + (z0 - z_diff / 2.0) * 2.0, 2),
            "z_odd_Ohm": round(z_diff / 2.0, 2),
        }
    else:
        raise ValueError("Topology must be microstrip, stripline, differential, diff_microstrip, or diff_stripline")

    return {
        "calc_type": "impedance",
        "category": "PCB Design Assistant",
        "title": f"Characteristic Impedance ({mode.replace('_', ' ').title()})",
        "formula": formula,
        "steps": [
            f"Inputs: Er={er}, W={w_mm} mm, H={h_mm} mm, T={t_mm:.4f} mm ({t_oz} oz), S={s_mm} mm",
            f"Calculated impedance: {outputs}",
        ],
        "outputs": outputs,
        "limitations": [
            "Closed-form IPC-2141A equations are approximations (typically ±5-10% accurate within 0.1 < W/H < 2.0).",
            "Soldermask coverage, glass weave resin content, and trapezoidal etch factor alter impedance; request controlled-impedance stackup confirmation from your PCB fab.",
        ],
        "explanation": "Estimates controlled-impedance trace geometry for high-speed interfaces (USB 90 Ohm, Ethernet/PCIe/HDMI 100 Ohm, DDR 50 Ohm).",
    }


def _pcb_via_current(inp: Dict[str, Any]) -> Dict[str, Any]:
    hole_mm = _pos(float(inp["finished_hole_mm"]), "Finished hole diameter (mm)")
    plating_um = _pos(float(inp.get("plating_thickness_um", 25.0)), "Copper plating thickness (um)")
    temp_rise_c = _pos(float(inp.get("temp_rise_c", 10.0)), "Temperature rise (C)")
    t_mm = plating_um / 1000.0
    # Cross-section of hollow copper cylinder barrel
    r_inner = hole_mm / 2.0
    r_outer = r_inner + t_mm
    area_mm2 = math.pi * ((r_outer ** 2) - (r_inner ** 2))
    area_mil2 = area_mm2 / (0.0254 ** 2)
    # IPC-2221 internal conductor limit (conservative for via barrel)
    i_max = 0.048 * (temp_rise_c ** 0.44) * (area_mil2 ** 0.725)
    return {
        "calc_type": "via_current",
        "category": "PCB Design Assistant",
        "title": "Via Current Carrying Capacity",
        "formula": "A_barrel = pi * ((D/2 + t)^2 - (D/2)^2),   I_max = 0.048 * dT^0.44 * A_mil2^0.725",
        "steps": [
            f"Barrel cross-section ({hole_mm} mm hole, {plating_um} um plating) = {area_mm2:.4f} mm^2 ({area_mil2:.1f} mil^2)",
            f"Estimated max current @ {temp_rise_c} C rise = {i_max:.2f} A",
        ],
        "outputs": {
            "barrel_area_mm2": round(area_mm2, 5),
            "barrel_area_mil2": round(area_mil2, 2),
            "max_current_A": round(i_max, 3),
        },
        "limitations": ["Assumes uniform barrel plating thickness; use multiple parallel vias for high-current power paths."],
        "explanation": "Estimates steady-state DC current capability of a plated through-hole via.",
    }


def _pcb_via_resistance(inp: Dict[str, Any]) -> Dict[str, Any]:
    hole_mm = _pos(float(inp["finished_hole_mm"]), "Finished hole diameter (mm)")
    board_mm = _pos(float(inp.get("board_thickness_mm", 1.6)), "Board thickness (mm)")
    plating_um = _pos(float(inp.get("plating_thickness_um", 25.0)), "Plating thickness (um)")
    t_mm = plating_um / 1000.0
    r_inner = hole_mm / 2.0
    area_m2 = math.pi * (((r_inner + t_mm) ** 2) - (r_inner ** 2)) * 1e-6
    r_ohm = COPPER_RHO_25C * (board_mm / 1000.0) / area_m2
    # Approximate via parasitic inductance in nH (H. Johnson formula)
    h_in = board_mm / 25.4
    d_in = hole_mm / 25.4
    l_nh = 5.08 * h_in * (math.log((4.0 * h_in) / d_in) + 1.0)
    return {
        "calc_type": "via_resistance",
        "category": "PCB Design Assistant",
        "title": "Via Resistance & Parasitic Inductance",
        "formula": "R_via = rho * L / A_barrel,   L_via ≈ 5.08*h*(ln(4*h/d) + 1) nH",
        "steps": [
            f"Via DC resistance = {r_ohm * 1000:.3f} mOhm",
            f"Via parasitic inductance ≈ {l_nh:.3f} nH",
        ],
        "outputs": {"via_resistance_mOhm": round(r_ohm * 1000, 4), "via_inductance_nH": round(l_nh, 3)},
        "limitations": ["Verify minimum plating thickness (typically 20-25 um for IPC Class 2) with fabricator."],
        "explanation": "Evaluates voltage drop and high-frequency parasitic inductance of a PCB via.",
    }


def _pcb_copper_weight(inp: Dict[str, Any]) -> Dict[str, Any]:
    val = _pos(float(inp["value"]), "Copper thickness value")
    unit = str(inp.get("unit", "oz")).lower()
    if unit == "oz":
        oz = val
    elif unit == "um":
        oz = val / 34.798
    elif unit == "mil":
        oz = val / 1.37
    elif unit == "mm":
        oz = (val * 1000.0) / 34.798
    else:
        raise ValueError("Unit must be oz, um, mil, or mm")
    return {
        "calc_type": "copper_weight",
        "category": "PCB Design Assistant",
        "title": "Copper Weight / Thickness Converter",
        "formula": "1 oz/ft^2 ≈ 34.8 um ≈ 1.37 mil ≈ 0.0348 mm",
        "steps": [f"{oz:.3f} oz = {oz_to_um(oz):.2f} um = {oz_to_mil(oz):.3f} mil"],
        "outputs": {
            "oz_per_ft2": round(oz, 4),
            "micrometers_um": round(oz_to_um(oz), 2),
            "mils": round(oz_to_mil(oz), 3),
            "millimeters_mm": round(oz_to_um(oz) / 1000.0, 4),
        },
        "limitations": ["External layers typically receive additional electroplating (+0.5 oz) over base foil."],
        "explanation": "Converts PCB copper foil weight (oz/ft²) to linear thickness units.",
    }


def _pcb_layer_stackup(inp: Dict[str, Any]) -> Dict[str, Any]:
    layers = int(inp.get("layer_count", 4))
    core_mm = _pos(float(inp.get("core_thickness_mm", 1.0)), "Core thickness (mm)")
    prepreg_mm = float(inp.get("prepreg_thickness_mm", 0.2))
    outer_oz = float(inp.get("outer_copper_oz", 1.0))
    inner_oz = float(inp.get("inner_copper_oz", 0.5))
    soldermask_mm = float(inp.get("soldermask_mm", 0.02))

    if layers == 2:
        total = core_mm + 2 * (oz_to_um(outer_oz) / 1000.0) + 2 * soldermask_mm
        dielectric_total = core_mm
    else:
        cores = max((layers // 2) - 1, 1)
        prepregs = max(layers - 2, 2) // 1
        copper_total = (2 * oz_to_um(outer_oz) + max(layers - 2, 0) * oz_to_um(inner_oz)) / 1000.0
        dielectric_total = cores * core_mm + (2 if layers == 4 else prepregs) * prepreg_mm
        total = dielectric_total + copper_total + 2 * soldermask_mm

    return {
        "calc_type": "layer_stackup",
        "category": "PCB Design Assistant",
        "title": f"{layers}-Layer PCB Stackup Thickness",
        "formula": "T_total = Sum(Cores) + Sum(Prepregs) + Sum(Copper) + 2 * Soldermask",
        "steps": [
            f"Layer count: {layers}",
            f"Dielectric total: {dielectric_total:.3f} mm",
            f"Estimated finished thickness: {total:.3f} mm",
        ],
        "outputs": {
            "layer_count": layers,
            "finished_thickness_mm": round(total, 3),
            "dielectric_thickness_mm": round(dielectric_total, 3),
            "standard_1_6mm_delta_mm": round(total - 1.6, 3),
        },
        "limitations": ["Prepreg pressed thickness varies with copper coverage density; confirm final stackup with PCB manufacturer."],
        "explanation": "Computes total laminated PCB thickness from core, prepreg, copper foil, and soldermask layers.",
    }


def _pcb_diff_pair_spacing(inp: Dict[str, Any]) -> Dict[str, Any]:
    target_zdiff = _pos(float(inp.get("target_zdiff_ohm", 90.0)), "Target differential impedance (Ohm)")
    er = _pos(float(inp.get("dielectric_er", 4.4)), "Dielectric constant Er")
    h_mm = _pos(float(inp.get("dielectric_height_mm", 0.2)), "Dielectric height H (mm)")
    t_oz = _pos(float(inp.get("copper_oz", 1.0)), "Copper thickness (oz)")
    t_mm = oz_to_um(t_oz) / 1000.0
    s_mm = _pos(float(inp.get("trace_spacing_mm", 0.15)), "Spacing S (mm)")

    # Solve microstrip width W numerically by bisection
    low, high = 0.05, 5.0
    best_w = 0.2
    for _ in range(50):
        mid = (low + high) / 2.0
        z0 = (87.0 / math.sqrt(er + 1.41)) * math.log((5.98 * h_mm) / (0.8 * mid + t_mm))
        z_diff = 2.0 * z0 * (1.0 - 0.48 * math.exp(-0.96 * s_mm / h_mm))
        best_w = mid
        if z_diff > target_zdiff:
            low = mid
        else:
            high = mid

    return {
        "calc_type": "diff_pair_spacing",
        "category": "PCB Design Assistant",
        "title": "Differential Pair Geometry Estimator",
        "formula": "Numerical solve of IPC-2141A edge-coupled microstrip for target Z_diff",
        "steps": [
            f"Target Z_diff = {target_zdiff} Ohm with spacing S = {s_mm} mm, H = {h_mm} mm, Er = {er}",
            f"Estimated trace width W = {best_w:.3f} mm ({best_w / 0.0254:.2f} mil)",
        ],
        "outputs": {
            "estimated_trace_width_mm": round(best_w, 4),
            "estimated_trace_width_mil": round(best_w / 0.0254, 2),
            "spacing_mm": s_mm,
            "target_zdiff_Ohm": target_zdiff,
        },
        "limitations": ["Requires fab impedance coupon validation before production release."],
        "explanation": "Finds trace width for a given spacing and dielectric height to hit USB (90 Ohm) or Ethernet/LVDS (100 Ohm) targets.",
    }


def _pcb_power_dissipation(inp: Dict[str, Any]) -> Dict[str, Any]:
    if "trace_width_mm" in inp and "board_area_cm2" not in inp:
        return _pcb_track_voltage_drop(inp)
    area_cm2 = _pos(float(inp.get("board_area_cm2", 25.0)), "Copper/PCB area (cm^2)")
    max_rise_c = _pos(float(inp.get("max_temp_rise_c", 20.0)), "Max allowable temp rise (C)")
    sides = int(inp.get("dissipating_sides", 2))
    h_conv = float(inp.get("convection_coeff_w_m2k", 11.0))
    area_m2 = (area_cm2 * 1e-4) * (2.0 if sides == 2 else 1.0)
    max_power_w = h_conv * area_m2 * max_rise_c
    return {
        "calc_type": "pcb_power_dissipation",
        "category": "PCB Design Assistant",
        "title": "PCB Power Dissipation Capacity",
        "formula": "P_max ≈ h_conv * A_eff * dT_max",
        "steps": [
            f"Effective surface area ({sides} sides) = {area_m2 * 1e4:.1f} cm^2",
            f"Max passive dissipation for {max_rise_c} C rise = {max_power_w:.2f} W",
        ],
        "outputs": {
            "max_dissipation_W": round(max_power_w, 3),
            "effective_area_cm2": round(area_m2 * 1e4, 2),
            "power_density_mW_per_cm2": round((max_power_w * 1000.0) / area_cm2, 2),
        },
        "limitations": ["Still-air natural convection estimate; forced airflow or metal-core PCBs increase capacity significantly."],
        "explanation": "Estimates maximum steady-state power a PCB area can passively dissipate before exceeding a target temperature rise.",
    }


def _pcb_track_voltage_drop(inp: Dict[str, Any]) -> Dict[str, Any]:
    current_a = _pos(float(inp["current_a"]), "Current (A)")
    width_mm = _pos(float(inp["trace_width_mm"]), "Trace width (mm)")
    length_mm = _pos(float(inp["trace_length_mm"]), "Trace length (mm)")
    copper_oz = _pos(float(inp.get("copper_oz", 1.0)), "Copper thickness (oz)")
    temp_c = float(inp.get("trace_temp_c", 25.0))
    t_mm = oz_to_um(copper_oz) / 1000.0
    area_m2 = (width_mm * 1e-3) * (t_mm * 1e-3)
    rho = COPPER_RHO_25C * (1.0 + COPPER_ALPHA * (temp_c - 25.0))
    r_ohm = rho * (length_mm * 1e-3) / area_m2
    v_drop = current_a * r_ohm
    p_loss = (current_a ** 2) * r_ohm
    return {
        "calc_type": "track_voltage_drop",
        "category": "PCB Design Assistant",
        "title": "PCB Track Resistance, Voltage Drop & Power Loss",
        "formula": "R = rho(T) * L / (W * T),   V_drop = I * R,   P_loss = I^2 * R",
        "steps": [
            f"Trace cross-section = {width_mm} mm * {t_mm*1000:.1f} um = {width_mm * t_mm:.4f} mm^2",
            f"Resistance = {r_ohm * 1000:.3f} mOhm, Voltage drop = {v_drop * 1000:.2f} mV, Loss = {p_loss * 1000:.2f} mW",
        ],
        "outputs": {
            "resistance_mOhm": round(r_ohm * 1000, 3),
            "voltage_drop_mV": round(v_drop * 1000, 3),
            "power_loss_mW": round(p_loss * 1000, 3),
        },
        "limitations": ["Does not include via or connector contact resistance."],
        "explanation": "Evaluates IR voltage droop and Joule heating along a fixed copper trace geometry.",
    }


def _pcb_thermal(inp: Dict[str, Any]) -> Dict[str, Any]:
    power_w = _pos(float(inp["total_power_w"]), "Total board power (W)")
    area_cm2 = _pos(float(inp["board_area_cm2"]), "Effective PCB copper area (cm^2)")
    t_amb = float(inp.get("ambient_temp_c", 25.0))
    sides = int(inp.get("dissipating_sides", 2))
    # Natural convection coefficient h ≈ 10-12 W/(m^2*K) in still air
    h_conv = float(inp.get("convection_coeff_w_m2k", 11.0))
    area_m2 = (area_cm2 * 1e-4) * (2.0 if sides == 2 else 1.0)
    delta_t = power_w / (h_conv * area_m2)
    t_board = t_amb + delta_t
    return {
        "calc_type": "pcb_thermal",
        "category": "PCB Design Assistant",
        "title": "PCB Natural Convection Temperature Rise",
        "formula": "dT ≈ P / (h_conv * A_eff)",
        "steps": [
            f"Effective surface area ({sides} sides) = {area_m2 * 1e4:.1f} cm^2",
            f"Temperature rise ≈ {delta_t:.1f} C -> Estimated board temp = {t_board:.1f} C",
        ],
        "outputs": {
            "temp_rise_C": round(delta_t, 2),
            "estimated_board_temp_C": round(t_board, 2),
            "power_density_mW_per_cm2": round((power_w * 1000.0) / area_cm2, 2),
        },
        "limitations": ["First-order uniform-temperature estimate in still air; hot spots around power ICs require local thermal vias or FEA."],
        "explanation": "Estimates average steady-state PCB surface temperature rise under natural convection.",
    }


def _pcb_annular_ring(inp: Dict[str, Any]) -> Dict[str, Any]:
    pad_mm = _pos(float(inp["pad_diameter_mm"]), "Pad diameter (mm)")
    hole_mm = _pos(float(inp["finished_hole_mm"]), "Finished hole diameter (mm)")
    drill_tol_mm = float(inp.get("drill_wander_mm", 0.05))
    if pad_mm <= hole_mm:
        raise ValueError("Pad diameter must exceed finished hole diameter.")
    nominal_ar = (pad_mm - hole_mm) / 2.0
    min_ar = (pad_mm - hole_mm - drill_tol_mm) / 2.0
    ipc_class2_pass = min_ar >= 0.05
    return {
        "calc_type": "annular_ring",
        "category": "PCB Design Assistant",
        "title": "PCB Annular Ring Calculator",
        "formula": "AR_nom = (D_pad - D_hole) / 2,   AR_min = (D_pad - D_hole - Tol) / 2",
        "steps": [
            f"Nominal annular ring = {nominal_ar:.3f} mm",
            f"Worst-case annular ring (with {drill_tol_mm} mm wander) = {min_ar:.3f} mm",
            f"IPC-2221 Class 2 (>= 0.05 mm): {'PASS' if ipc_class2_pass else 'FAIL / BREAKOUT RISK'}",
        ],
        "outputs": {
            "nominal_annular_ring_mm": round(nominal_ar, 4),
            "worst_case_annular_ring_mm": round(min_ar, 4),
            "ipc_class2_compliant": ipc_class2_pass,
        },
        "limitations": ["Verify exact drill registration tolerance (+/- 0.05 to 0.10 mm) with your PCB fab."],
        "explanation": "Checks copper pad ring margin around drilled holes to prevent drill breakout.",
    }


def _pcb_clearance(inp: Dict[str, Any]) -> Dict[str, Any]:
    peak_v = _pos(float(inp["peak_voltage_v"]), "Peak working voltage (V)")
    env = str(inp.get("environment", "external_uncoated")).lower()
    if peak_v <= 500:
        row = next(r for r in IPC2221_CLEARANCE_TABLE if peak_v <= r[0])
        b1, b2, b4 = row[1], row[2], row[3]
    else:
        excess = peak_v - 500.0
        b1 = 0.25 + excess * 0.0025
        b2 = 2.50 + excess * 0.005
        b4 = 0.80 + excess * 0.00305

    selected = b1 if env == "internal" else b4 if env == "external_coated" else b2
    return {
        "calc_type": "pcb_clearance",
        "category": "PCB Design Assistant",
        "title": "IPC-2221 Electrical Clearance",
        "formula": "IPC-2221 Table 6-1 Minimum Conductor Spacing vs Peak Voltage",
        "steps": [
            f"Peak voltage = {peak_v} V, Environment = {env}",
            f"Minimum required clearance = {selected:.3f} mm ({selected / 0.0254:.1f} mil)",
        ],
        "outputs": {
            "min_clearance_mm": round(selected, 4),
            "min_clearance_mil": round(selected / 0.0254, 2),
            "internal_b1_mm": round(b1, 4),
            "external_uncoated_b2_mm": round(b2, 4),
            "external_coated_b4_mm": round(b4, 4),
        },
        "limitations": ["Mains-connected or UL/IEC 62368-1 safety isolation requires creepage/clearance per Pollution Degree & Overvoltage Category."],
        "explanation": "Determines minimum copper-to-copper spacing to prevent arc-over at working peak voltage.",
    }


def _pcb_drill_size(inp: Dict[str, Any]) -> Dict[str, Any]:
    lead_max_mm = _pos(float(inp["max_lead_diameter_mm"]), "Max component lead diameter (mm)")
    level = str(inp.get("producibility_level", "B")).upper()
    allowance = 0.25 if level == "A" else 0.20 if level == "B" else 0.15
    finished_hole = round(lead_max_mm + allowance, 2)
    drill_tool = round(finished_hole + 0.10, 2)  # plating allowance ~0.10 mm
    pad_dia = round(finished_hole + (0.60 if level == "A" else 0.50 if level == "B" else 0.40), 2)
    return {
        "calc_type": "drill_size",
        "category": "PCB Design Assistant",
        "title": f"Through-Hole Drill & Pad Size (IPC-2221 Level {level})",
        "formula": "D_hole = D_lead_max + Allowance,   D_drill ≈ D_hole + 0.10 mm plating",
        "steps": [
            f"Finished hole = {lead_max_mm} + {allowance} = {finished_hole:.2f} mm",
            f"Recommended drill bit (with plating) = {drill_tool:.2f} mm",
            f"Recommended circular pad diameter = {pad_dia:.2f} mm",
        ],
        "outputs": {
            "finished_hole_mm": finished_hole,
            "recommended_drill_mm": drill_tool,
            "recommended_pad_mm": pad_dia,
        },
        "limitations": ["For square pins, use diagonal sqrt(W^2 + T^2) as max lead diameter."],
        "explanation": "Sizes plated through-holes for reliable solder wicking and lead insertion.",
    }


def _pcb_pad_footprint(inp: Dict[str, Any]) -> Dict[str, Any]:
    pkg = str(inp.get("package_preset", "0603")).upper()
    presets = {
        "0402": {"pad_w": 0.60, "pad_l": 0.60, "pitch_center": 1.00, "courtyard": "1.90 x 1.00 mm"},
        "0603": {"pad_w": 0.90, "pad_l": 0.90, "pitch_center": 1.60, "courtyard": "2.90 x 1.40 mm"},
        "0805": {"pad_w": 1.30, "pad_l": 1.10, "pitch_center": 1.90, "courtyard": "3.40 x 1.80 mm"},
        "1206": {"pad_w": 1.60, "pad_l": 1.20, "pitch_center": 3.00, "courtyard": "4.60 x 2.10 mm"},
    }
    if pkg in presets and inp.get("custom_length_mm") in (None, ""):
        p = presets[pkg]
        return {
            "calc_type": "pad_footprint",
            "category": "PCB Design Assistant",
            "title": f"SMD Pad & Footprint Dimensions ({pkg} Metric/Imperial)",
            "formula": "IPC-7351 Nominal (Density Level B) SMD Land Pattern",
            "steps": [f"Pad Width={p['pad_w']} mm, Pad Length={p['pad_l']} mm, Center-to-Center={p['pitch_center']} mm"],
            "outputs": {
                "package": pkg,
                "pad_width_mm": p["pad_w"],
                "pad_length_mm": p["pad_l"],
                "center_spacing_mm": p["pitch_center"],
                "courtyard_mm": p["courtyard"],
            },
            "limitations": ["Always cross-check component manufacturer datasheet recommended land pattern."],
            "explanation": "Provides standard IPC-7351 Level B SMD footprint dimensions.",
        }

    comp_len = _pos(float(inp["custom_length_mm"]), "Component length L (mm)")
    term_len = _pos(float(inp["terminal_length_mm"]), "Terminal length T (mm)")
    term_w = _pos(float(inp["terminal_width_mm"]), "Terminal width W (mm)")
    # IPC-7351 Level B nominal fillets
    toe, heel, side = 0.35, 0.35, 0.05
    pad_l = round(term_len + toe + heel, 3)
    pad_w = round(term_w + 2 * side, 3)
    center_to_center = round(comp_len - term_len + toe - heel, 3)
    return {
        "calc_type": "pad_footprint",
        "category": "PCB Design Assistant",
        "title": "Custom SMD Pad Estimator (IPC-7351 Nominal)",
        "formula": "Pad_L = T + Toe + Heel,   Pad_W = W + 2*Side",
        "steps": [f"Pad = {pad_w} x {pad_l} mm, Center spacing = {center_to_center} mm"],
        "outputs": {"pad_width_mm": pad_w, "pad_length_mm": pad_l, "center_spacing_mm": center_to_center},
        "limitations": ["Verify thermal relief and solder paste stencil aperture ratio (typically 1:1 or 90%)."],
        "explanation": "Calculates IPC-7351 Level B land pattern dimensions from component body and lead tolerances.",
    }
