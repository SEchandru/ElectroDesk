from __future__ import annotations

import io
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import openpyxl
import pytest
from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

# Use isolated test DB
os.environ["DATABASE_URL"] = "sqlite:///E:/ElectroDesk/backend/test_electrodesk.db"
os.environ["LLM_PROVIDER"] = "none"

from app.database import Base, engine
from app.main import app, init_db_and_seed


@pytest.fixture(scope="module")
def client():
    test_db = Path("E:/ElectroDesk/backend/test_electrodesk.db")
    if test_db.exists():
        test_db.unlink()
    init_db_and_seed()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if test_db.exists():
        test_db.unlink()


def _make_sample_pdf_bytes(part_name: str = "XYZ1234", manufacturer: str = "Texas Instruments") -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.drawString(72, 740, f"{part_name} Low-Dropout Voltage Regulator")
    c.drawString(72, 720, f"Manufacturer: {manufacturer}")
    c.drawString(72, 700, "Package: SOT-223")
    c.drawString(72, 680, "Operating Voltage: 4.5 V to 15.0 V")
    c.drawString(72, 660, "Output Voltage: 3.3 V fixed")
    c.drawString(72, 640, "Maximum output current: 800 mA")
    c.drawString(72, 620, "Dropout voltage: 1.15 V at 800 mA")
    c.drawString(72, 600, "Quiescent current: 4.2 mA")
    c.drawString(72, 580, "Operating temperature: -40 C to +125 C")
    c.showPage()
    c.drawString(72, 740, "Absolute Maximum Ratings")
    c.drawString(72, 720, "Maximum input voltage: 18 V")
    c.drawString(72, 700, "Maximum junction temperature: 150 C")
    c.drawString(72, 680, "Recommended PCB footprint: SOT-223 3-lead plus thermal tab")
    c.drawString(72, 660, "Thermal shutdown and overcurrent protection included.")
    c.showPage()
    c.save()
    return buf.getvalue()


def _register_and_headers(client: TestClient, email: str, password: str = "EngineerPass123!") -> dict:
    resp = client.post("/api/auth/register", json={"email": email, "full_name": "Test Engineer", "password": password})
    if resp.status_code == 400:
        resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code in (200, 201), resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["app"] == "ElectroDesk"


def test_electronics_calculations(client: TestClient):
    # Ohm's Law: 12V / 1kOhm = 12mA, 144mW
    r = client.post("/api/calculators/run", json={"calc_type": "ohms_law", "inputs": {"voltage": 12, "resistance": 1000}})
    assert r.status_code == 200
    out = r.json()["outputs"]
    assert pytest.approx(out["current_mA"], rel=1e-3) == 12.0
    assert pytest.approx(out["power_mW"], rel=1e-3) == 144.0

    # LED Resistor: (5 - 2) / 0.02 = 150 Ohm
    r = client.post("/api/calculators/run", json={
        "calc_type": "led_resistor",
        "inputs": {"supply_voltage": 5, "led_forward_voltage": 2.0, "led_current": 20},
    })
    assert r.status_code == 200
    assert r.json()["outputs"]["standard_resistance_Ohm"] == 150.0

    # Resistor 4-band: brown-black-red-gold = 1kOhm +/-5%
    r = client.post("/api/calculators/run", json={
        "calc_type": "resistor_color_to_value",
        "inputs": {"bands": ["brown", "black", "red", "gold"]},
    })
    assert r.status_code == 200
    assert r.json()["outputs"]["resistance_Ohm"] == 1000.0
    assert r.json()["outputs"]["tolerance_pct"] == 5.0

    # Resistor 5-band: red-violet-black-brown-brown = 2.7kOhm +/-1%
    r = client.post("/api/calculators/run", json={
        "calc_type": "resistor_color_to_value",
        "inputs": {"bands": ["red", "violet", "black", "brown", "brown"]},
    })
    assert r.status_code == 200
    assert r.json()["outputs"]["resistance_Ohm"] == 2700.0
    assert r.json()["outputs"]["tolerance_pct"] == 1.0

    # Battery backup: theoretical vs practical separation
    r = client.post("/api/calculators/run", json={
        "calc_type": "battery_backup_time",
        "inputs": {"chemistry": "li-ion", "capacity_ah": 5.0, "nominal_voltage": 3.7, "load_power_w": 3.7},
    })
    assert r.status_code == 200
    bout = r.json()["outputs"]
    assert bout["theoretical_runtime_hr"] == 5.0
    assert bout["practical_runtime_hr"] < bout["theoretical_runtime_hr"]

    # Unit conversion: 1000 mV -> 1 V, 100 C -> 212 F
    r = client.post("/api/calculators/run", json={
        "calc_type": "unit_convert",
        "inputs": {"quantity": "voltage", "value": 1000, "from_unit": "mV", "to_unit": "V"},
    })
    assert r.json()["outputs"]["converted_value"] == 1.0
    r = client.post("/api/calculators/run", json={
        "calc_type": "unit_convert",
        "inputs": {"quantity": "temperature", "value": 100, "from_unit": "C", "to_unit": "F"},
    })
    assert r.json()["outputs"]["converted_value"] == 212.0

    # Invalid input error handling
    r = client.post("/api/calculators/run", json={"calc_type": "led_resistor", "inputs": {"supply_voltage": 1.5, "led_forward_voltage": 3.3, "led_current": 20}})
    assert r.status_code == 400

    # RC Low-pass vs High-pass distinctness & formula verification (1kOhm, 100nF -> fc ≈ 1591.55 Hz)
    r_lp = client.post("/api/calculators/run", json={
        "calc_type": "rc_lowpass",
        "inputs": {"resistance": 1, "resistance_unit": "kOhm", "capacitance": 100, "capacitance_unit": "nF"},
    })
    r_hp = client.post("/api/calculators/run", json={
        "calc_type": "rc_highpass",
        "inputs": {"resistance": 1, "resistance_unit": "kOhm", "capacitance": 100, "capacitance_unit": "nF"},
    })
    assert r_lp.status_code == 200 and r_hp.status_code == 200
    assert r_lp.json()["calc_type"] == "rc_lowpass"
    assert r_hp.json()["calc_type"] == "rc_highpass"
    assert "High-Pass" in r_hp.json()["title"]
    assert pytest.approx(r_lp.json()["outputs"]["cutoff_frequency_Hz"], rel=1e-3) == 1591.5494

    # Resistor 6-band + value-to-color + E-series
    r6 = client.post("/api/calculators/run", json={
        "calc_type": "resistor_color_to_value",
        "inputs": {"bands": ["brown", "black", "black", "brown", "brown", "red"]},
    })
    assert r6.status_code == 200
    assert r6.json()["outputs"]["resistance_Ohm"] == 1000.0
    assert r6.json()["outputs"]["tempco_ppm_k"] == 50

    r_enc = client.post("/api/calculators/run", json={
        "calc_type": "resistor_value_to_color",
        "inputs": {"resistance": 4700, "band_count": 4, "tolerance_pct": 5},
    })
    assert r_enc.status_code == 200
    assert r_enc.json()["outputs"]["bands"] == ["yellow", "violet", "red", "gold"]

    # Battery runtime (mA draw) & PCB dimension unit conversion (mil <-> mm)
    r_br = client.post("/api/calculators/run", json={
        "calc_type": "battery_runtime",
        "inputs": {"chemistry": "lifepo4", "capacity_mah": 3000, "load_current_ma": 100},
    })
    assert r_br.status_code == 200
    assert r_br.json()["outputs"]["theoretical_runtime_hr"] == 30.0
    assert r_br.json()["outputs"]["practical_runtime_hr"] < 30.0

    r_pcb_u = client.post("/api/calculators/run", json={
        "calc_type": "unit_convert",
        "inputs": {"quantity": "pcb_dimension", "value": 100, "from_unit": "mil", "to_unit": "mm"},
    })
    assert r_pcb_u.status_code == 200
    assert pytest.approx(r_pcb_u.json()["outputs"]["converted_value"], rel=1e-4) == 2.54

    # Pull-up, Voltage divider, ADC scaling, Buck/Boost, LDO thermal
    r_pu = client.post("/api/calculators/run", json={
        "calc_type": "pullup_resistor",
        "inputs": {"v_cc": 3.3, "v_ih_min": 2.31, "v_ol_max": 0.4, "i_ol_max_ma": 3.0, "input_leakage_ua": 10, "bus_capacitance_pf": 100, "max_rise_time_ns": 1000},
    })
    assert r_pu.status_code == 200 and r_pu.json()["outputs"]["window_valid"] is True

    r_adc = client.post("/api/calculators/run", json={
        "calc_type": "adc_scaling",
        "inputs": {"v_in_max": 15.0, "v_adc_ref": 3.3, "adc_bits": 12, "r_bottom_kohm": 10.0},
    })
    assert r_adc.status_code == 200 and r_adc.json()["outputs"]["full_scale_input_V"] >= 14.5


def test_pcb_calculations(client: TestClient):
    # IPC-2221 trace width external vs internal (internal must be wider than external for same current/dT)
    r_ext = client.post("/api/calculators/pcb/run", json={
        "calc_type": "trace_width",
        "inputs": {"current_a": 3.0, "copper_oz": 1.0, "temp_rise_c": 10.0, "trace_length_mm": 50.0, "layer": "external"},
    })
    r_int = client.post("/api/calculators/pcb/run", json={
        "calc_type": "trace_width",
        "inputs": {"current_a": 3.0, "copper_oz": 1.0, "temp_rise_c": 10.0, "trace_length_mm": 50.0, "layer": "internal"},
    })
    assert r_ext.status_code == 200 and r_int.status_code == 200
    assert r_int.json()["outputs"]["required_width_mm"] > r_ext.json()["outputs"]["required_width_mm"]

    # Microstrip impedance
    r_imp = client.post("/api/calculators/pcb/run", json={
        "calc_type": "impedance",
        "inputs": {"topology": "microstrip", "dielectric_er": 4.4, "trace_width_mm": 0.35, "dielectric_height_mm": 0.2, "copper_oz": 1.0},
    })
    assert r_imp.status_code == 200
    assert 35.0 < r_imp.json()["outputs"]["z0_Ohm"] < 70.0

    # Differential microstrip, via current, annular ring, clearance, pcb power dissipation
    r_diff = client.post("/api/calculators/pcb/run", json={
        "calc_type": "impedance",
        "inputs": {"topology": "diff_microstrip", "dielectric_er": 4.4, "trace_width_mm": 0.25, "dielectric_height_mm": 0.2, "copper_oz": 1.0, "trace_spacing_mm": 0.15},
    })
    assert r_diff.status_code == 200 and r_diff.json()["outputs"]["differential_zdiff_Ohm"] > 50.0

    r_ar_fail = client.post("/api/calculators/pcb/run", json={
        "calc_type": "annular_ring",
        "inputs": {"pad_diameter_mm": 0.4, "finished_hole_mm": 0.3, "drill_wander_mm": 0.05},
    })
    assert r_ar_fail.status_code == 200 and r_ar_fail.json()["outputs"]["ipc_class2_compliant"] is False

    r_pwr = client.post("/api/calculators/pcb/run", json={
        "calc_type": "pcb_power_dissipation",
        "inputs": {"board_area_cm2": 25.0, "max_temp_rise_c": 20.0, "dissipating_sides": 2},
    })
    assert r_pwr.status_code == 200 and r_pwr.json()["outputs"]["max_dissipation_W"] > 0


def test_projects_and_isolation(client: TestClient):
    h1 = _register_and_headers(client, "eng1@example.com")
    h2 = _register_and_headers(client, "eng2@example.com")

    # Test long password (>72 bytes) and whitespace-trimmed email
    long_pw = "A" * 90 + "1!"
    r_long = client.post("/api/auth/register", json={"email": "  longpw@example.com ", "full_name": "Long PW", "password": long_pw})
    assert r_long.status_code == 201, r_long.text
    r_login = client.post("/api/auth/login", json={"email": "longpw@example.com", "password": long_pw})
    assert r_login.status_code == 200, r_login.text

    p = client.post("/api/projects", headers=h1, json={"name": "Mini UPS for WiFi Router", "description": "12V backup"}).json()
    pid = p["id"]

    # User 2 must NOT see User 1's project
    r_forbid = client.get(f"/api/projects/{pid}", headers=h2)
    assert r_forbid.status_code == 404

    # Update & archive project
    r_upd = client.put(f"/api/projects/{pid}", headers=h1, json={"name": "Mini UPS v2", "status": "archived"})
    assert r_upd.status_code == 200 and r_upd.json()["name"] == "Mini UPS v2" and r_upd.json()["status"] == "archived"


def test_datasheet_reader_and_qa(client: TestClient):
    h1 = _register_and_headers(client, "eng1@example.com")
    pdf1 = _make_sample_pdf_bytes("LM7805X", "Texas Instruments")
    pdf2 = _make_sample_pdf_bytes("NCP1117X", "onsemi")

    # Reject invalid non-PDF file
    r_bad = client.post("/api/datasheets/upload", headers=h1, files={"file": ("bad.pdf", b"NOT_A_PDF", "application/pdf")})
    assert r_bad.status_code == 400

    # Upload valid PDFs
    r1 = client.post("/api/datasheets/upload", headers=h1, files={"file": ("lm7805x.pdf", pdf1, "application/pdf")})
    assert r1.status_code == 201, r1.text
    ds1 = r1.json()
    assert ds1["page_count"] == 2
    assert ds1["category"] == "Voltage Regulator"

    r2 = client.post("/api/datasheets/upload", headers=h1, files={"file": ("ncp1117x.pdf", pdf2, "application/pdf")})
    assert r2.status_code == 201
    ds2 = r2.json()

    # Supported question -> cites page number
    qa1 = client.post(f"/api/datasheets/{ds1['id']}/ask", headers=h1, json={"question": "What is the maximum output current and dropout voltage?"})
    assert qa1.status_code == 200
    assert qa1.json()["found"] is True
    assert len(qa1.json()["citations"]) >= 1
    assert qa1.json()["citations"][0]["page_number"] == 1

    # Unsupported question -> explicitly states not found
    qa2 = client.post(f"/api/datasheets/{ds1['id']}/ask", headers=h1, json={"question": "What is the CAN bus baud rate and Ethernet PHY register?"})
    assert qa2.status_code == 200
    assert qa2.json()["found"] is False

    # Persisted Q&A history check
    hist = client.get(f"/api/datasheets/{ds1['id']}/history", headers=h1)
    assert hist.status_code == 200 and len(hist.json()) == 2

    # Scanned (blank image/empty text) PDF upload -> gracefully flags scanned_needs_ocr
    buf_scan = io.BytesIO()
    c_scan = canvas.Canvas(buf_scan, pagesize=letter)
    c_scan.rect(100, 500, 200, 100, fill=1)
    c_scan.showPage()
    c_scan.save()
    r_scan = client.post("/api/datasheets/upload", headers=h1, files={"file": ("scanned_ic.pdf", buf_scan.getvalue(), "application/pdf")})
    assert r_scan.status_code == 201
    assert r_scan.json()["extraction_method"] == "scanned_needs_ocr"

    # Compare 2 datasheets
    cmp_r = client.post("/api/datasheets/compare", headers=h1, json={"datasheet_ids": [ds1["id"], ds2["id"]]})
    assert cmp_r.status_code == 200
    assert len(cmp_r.json()["comparison_rows"]) >= 4


def test_component_finder_and_ic_replacement(client: TestClient):
    r = client.get("/api/components/search?q=AMS1117-3.3")
    assert r.status_code == 200
    data = r.json()
    assert data["matches"][0]["part_number"] == "AMS1117-3.3"
    # Unconfigured APIs MUST show Unknown availability rather than fake In stock
    assert all(l["stock_status"] == "Unknown availability" for l in data["supplier_listings"] if not l["is_verified_api"])

    # Replacement finder: AMS1117-3.3 -> LM1117IMPX-3.3 or NCP1117ST33T3G (pin-compatible!)
    rep = client.post("/api/components/replace", json={"part_number": "AMS1117-3.3"})
    assert rep.status_code == 200
    recs = rep.json()["recommendations"]
    assert any(x["suggested_replacement"] in ("LM1117IMPX-3.3", "NCP1117ST33T3G") and "Pin-compatible" in x["classification"] for x in recs)

    # Unknown part must NOT invent compatibility
    rep_unk = client.post("/api/components/replace", json={"part_number": "NONEXISTENT_IC_9999"})
    assert rep_unk.status_code == 200
    assert rep_unk.json()["verified"] is False

    # Specification search filter & MOSFET TO-220 family replacement
    r_spec = client.get("/api/components/search?category=MOSFET&min_voltage_v=50")
    assert r_spec.status_code == 200
    assert any(m["part_number"] == "IRLZ44N" for m in r_spec.json()["matches"])

    rep_mos = client.post("/api/components/replace", json={"part_number": "IRLZ44N"})
    assert rep_mos.status_code == 200
    assert any(
        x["suggested_replacement"] == "STP55NF06L" and "Pin-compatible" in x["classification"]
        for x in rep_mos.json()["recommendations"]
    )


def test_mcu_pin_planner_conflicts_and_exports(client: TestClient):
    # Test ESP32 conflicts:
    # Pin 6 (GPIO34) as OUTPUT -> conflict (Input-only)
    # Pin 20 (GPIO6) as GPIO -> conflict (SPI Flash reserved)
    # Pin 10 (GPIO25) as ADC2 with wifi_enabled -> conflict
    # Pin 33 (GPIO21) as I2C0 SDA -> valid GREEN
    res = client.post("/api/mcu/validate", json={
        "mcu_code": "ESP32",
        "options": {"wifi_enabled": True},
        "assignments": [
            {"pin_number": 6, "peripheral_type": "GPIO", "peripheral_instance": "GPIO", "signal_name": "GPIO34", "direction": "OUTPUT"},
            {"pin_number": 20, "peripheral_type": "GPIO", "peripheral_instance": "GPIO", "signal_name": "GPIO6", "direction": "OUTPUT"},
            {"pin_number": 10, "peripheral_type": "ADC", "peripheral_instance": "ADC2", "signal_name": "ADC2_CH8", "direction": "INPUT"},
            {"pin_number": 33, "peripheral_type": "I2C", "peripheral_instance": "I2C0", "signal_name": "I2C0_SDA", "direction": "BIDIR"},
        ],
    })
    assert res.status_code == 200
    body = res.json()
    assert body["has_conflicts"] is True
    assert body["summary"]["red"] == 3
    assert body["summary"]["green"] == 1

    # Export CSV, XLSX, PDF, JSON
    for fmt in ("csv", "xlsx", "pdf", "json"):
        exp = client.post(f"/api/mcu/export/{fmt}", json={
            "mcu_code": "ESP32",
            "assignments": [{"pin_number": 33, "peripheral_type": "I2C", "peripheral_instance": "I2C0", "signal_name": "I2C0_SDA", "direction": "BIDIR"}],
        })
        assert exp.status_code == 200
        assert len(exp.content) > 20

    # STM32F103 EXTI line conflict (PA0 + PB0 both EXTI0) and USB+CAN conflict
    res_stm = client.post("/api/mcu/validate", json={
        "mcu_code": "STM32F103",
        "options": {"usb_enabled": True},
        "assignments": [
            {"pin_number": 10, "peripheral_type": "EXTI", "peripheral_instance": "EXTI", "signal_name": "EXTI_PA0", "direction": "INPUT"},
            {"pin_number": 18, "peripheral_type": "EXTI", "peripheral_instance": "EXTI", "signal_name": "EXTI_PB0", "direction": "INPUT"},
            {"pin_number": 45, "peripheral_type": "CAN", "peripheral_instance": "CAN1", "signal_name": "CAN_RX_REMAP", "direction": "INPUT"},
        ],
    })
    assert res_stm.status_code == 200
    assert res_stm.json()["has_conflicts"] is True
    assert res_stm.json()["summary"]["red"] == 3


def test_bom_analyzer_csv_xlsx_and_exports(client: TestClient):
    h1 = _register_and_headers(client, "eng1@example.com")
    csv_data = (
        "RefDes,MPN,Manufacturer,Qty,Package\n"
        "U1,ESP32-WROOM-32,Espressif,1,Module\n"
        "U2,SPX1117M3-L-3-3,MaxLinear,1,SOT-223\n"
        "U3,MCP2551-I/SN,Microchip,1,SOIC-8\n"
        "R1,CUSTOM_UNKNOWN_PART_77,Unknown,4,0603\n"
    ).encode("utf-8")

    prev = client.post("/api/bom/preview", headers=h1, files={"file": ("test_bom.csv", csv_data, "text/csv")})
    assert prev.status_code == 200
    assert prev.json()["auto_mapping"]["part_number"] == "MPN"

    up = client.post("/api/bom/upload", headers=h1, files={"file": ("test_bom.csv", csv_data, "text/csv")})
    assert up.status_code == 202
    bom_id = up.json()["id"]

    # Wait briefly for background processing in TestClient
    for _ in range(15):
        det = client.get(f"/api/bom/{bom_id}", headers=h1).json()
        if det["status"] in ("completed", "failed"):
            break
        time.sleep(0.2)

    assert det["status"] == "completed"
    assert det["red_count"] == 1      # SPX1117M3-L-3-3 Obsolete
    assert det["orange_count"] == 1   # MCP2551-I/SN NRND
    assert det["yellow_count"] == 1   # ESP32-WROOM-32 Active (unverified live inventory)
    assert det["gray_count"] == 1     # CUSTOM_UNKNOWN_PART_77 Unknown

    # Exports
    for fmt in ("csv", "xlsx", "pdf"):
        exp = client.get(f"/api/bom/{bom_id}/export/{fmt}", headers=h1)
        assert exp.status_code == 200
        assert len(exp.content) > 100


    # Also test Excel (.xlsx) BOM upload
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Designator", "Part#", "Mfg", "Qty"])
    ws.append(["U10", "LM2596", "Texas Instruments", 1])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    up_xlsx = client.post(
        "/api/bom/upload",
        headers=h1,
        files={"file": ("board_bom.xlsx", xlsx_buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert up_xlsx.status_code == 202

    # Missing part number column + duplicate part numbers in CSV BOM
    dup_csv = (
        "Designator,Mfg\n"
        "C1,Murata\n"
        "C2,Murata\n"
    ).encode("utf-8")
    up_missing = client.post("/api/bom/upload", headers=h1, files={"file": ("missing_mpn.csv", dup_csv, "text/csv")})
    assert up_missing.status_code == 202
    mid = up_missing.json()["id"]
    for _ in range(10):
        mdet = client.get(f"/api/bom/{mid}", headers=h1).json()
        if mdet["status"] in ("completed", "failed"):
            break
        time.sleep(0.2)
    assert mdet["status"] == "completed"
    assert mdet["gray_count"] == 2

    # Duplicate part numbers in BOM
    dup_pn_csv = (
        "RefDes,Part Number,Qty\n"
        "U1,AMS1117-3.3,1\n"
        "U2,AMS1117-3.3,1\n"
        "U3,SPX1117M3-L-3-3,1\n"
    ).encode("utf-8")
    up_dup = client.post("/api/bom/upload", headers=h1, files={"file": ("dup_bom.csv", dup_pn_csv, "text/csv")})
    assert up_dup.status_code == 202
    did = up_dup.json()["id"]
    for _ in range(10):
        ddet = client.get(f"/api/bom/{did}", headers=h1).json()
        if ddet["status"] in ("completed", "failed"):
            break
        time.sleep(0.2)
    assert ddet["status"] == "completed"
    assert ddet["total_items"] == 3 and ddet["red_count"] == 1 and ddet["yellow_count"] == 2


def test_global_assistant(client: TestClient):
    h1 = _register_and_headers(client, "eng1@example.com")
    r = client.post("/api/assistant/ask", headers=h1, json={
        "message": "Can I connect this 5V sensor to ESP32? Also calculate LED resistor for 5V 20mA.",
        "context_module": "global",
    })
    assert r.status_code == 200
    body = r.json()
    assert len(body["warnings"]) >= 1
    assert len(body["calculations"]) >= 1
    assert "3.3V" in body["warnings"][0]

    r_vd = client.post("/api/assistant/ask", headers=h1, json={
        "message": "Calculate voltage divider 12V with 10kOhm and 5kOhm",
        "context_module": "calculators",
    })
    assert r_vd.status_code == 200
    assert any(c["calc_type"] == "voltage_divider" for c in r_vd.json()["calculations"])
