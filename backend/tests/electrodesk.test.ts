import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_DB = path.resolve("E:/ElectroDesk/backend/test_electrodesk.sqlite");
process.env.DATABASE_URL = `sqlite://${TEST_DB}`;
process.env.LLM_PROVIDER = "none";

const { app, initDbAndSeed } = await import("../src/app.js");
const { disposeDatabase, normalizeSqlitePath } = await import("../src/db/database.js");
const { LLMProvider } = await import("../src/services/llmProvider.js");

async function makeSamplePdfBuffer(partName = "LM7805X", manufacturer = "Texas Instruments"): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 72 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(12);
    doc.text(`${partName} Low-Dropout Voltage Regulator`);
    doc.text(`Manufacturer: ${manufacturer}`);
    doc.text("Package: SOT-223");
    doc.text("Operating Voltage: 4.5 V to 15.0 V");
    doc.text("Output Voltage: 3.3 V fixed");
    doc.text("Maximum output current: 800 mA");
    doc.text("Dropout voltage: 1.15 V at 800 mA");
    doc.text("Quiescent current: 4.2 mA");
    doc.text("Operating temperature: -40 C to +125 C");
    doc.addPage();
    doc.text("Absolute Maximum Ratings");
    doc.text("Maximum input voltage: 18 V");
    doc.text("Maximum junction temperature: 150 C");
    doc.text("Recommended PCB footprint: SOT-223 3-lead plus thermal tab");
    doc.text("Thermal shutdown and overcurrent protection included.");
    doc.end();
  });
}

async function makeBlankPdfBuffer(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER" });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.rect(100, 100, 200, 100).fill("#000000");
    doc.end();
  });
}

describe("ElectroDesk Node.js Backend End-to-End Suite", () => {
  beforeAll(async () => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    await initDbAndSeed();
  });

  afterAll(async () => {
    await disposeDatabase();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("serves health and open-workspace endpoints without login", async () => {
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body.app).toBe("ElectroDesk");
    expect(health.body.runtime).toBe("nodejs");
    expect(health.body.auth_mode).toBe("open_workspace");

    const me = await request(app).get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.email).toBe("workspace@electrodesk.local");

    const stats = await request(app).get("/api/dashboard/stats");
    expect(stats.status).toBe(200);
    expect(stats.body.counts).toBeDefined();
  });

  it("runs all deterministic electronics calculations, resistor tools, batteries, filters, and unit conversions", async () => {
    const ohm = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "ohms_law", inputs: { voltage: 12, resistance: 1000 } });
    expect(ohm.status).toBe(200);
    expect(ohm.body.outputs.current_mA).toBeCloseTo(12.0, 3);
    expect(ohm.body.outputs.power_mW).toBeCloseTo(144.0, 3);

    const led = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "led_resistor", inputs: { supply_voltage: 5, led_forward_voltage: 2.0, led_current: 20 } });
    expect(led.status).toBe(200);
    expect(led.body.outputs.standard_resistance_Ohm).toBe(150);

    const r4 = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "resistor_color_to_value", inputs: { bands: ["brown", "black", "red", "gold"] } });
    expect(r4.status).toBe(200);
    expect(r4.body.outputs.resistance_Ohm).toBe(1000);
    expect(r4.body.outputs.tolerance_pct).toBe(5);

    const r5 = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "resistor_color_to_value", inputs: { bands: ["red", "violet", "black", "brown", "brown"] } });
    expect(r5.status).toBe(200);
    expect(r5.body.outputs.resistance_Ohm).toBe(2700);

    const rEnc = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "resistor_value_to_color", inputs: { resistance: 4700, band_count: 4, tolerance_pct: 5 } });
    expect(rEnc.status).toBe(200);
    expect(rEnc.body.outputs.bands).toEqual(["yellow", "violet", "red", "gold"]);

    const bat = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "battery_backup_time", inputs: { chemistry: "li-ion", capacity_ah: 5.0, nominal_voltage: 3.7, load_power_w: 3.7 } });
    expect(bat.status).toBe(200);
    expect(bat.body.outputs.theoretical_runtime_hr).toBe(5.0);
    expect(bat.body.outputs.practical_runtime_hr).toBeLessThan(5.0);

    const batRt = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "battery_runtime", inputs: { chemistry: "lifepo4", capacity_mah: 3000, load_current_ma: 100 } });
    expect(batRt.status).toBe(200);
    expect(batRt.body.outputs.theoretical_runtime_hr).toBe(30.0);

    const lp = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "rc_lowpass", inputs: { resistance: 1, resistance_unit: "kOhm", capacitance: 100, capacitance_unit: "nF" } });
    const hp = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "rc_highpass", inputs: { resistance: 1, resistance_unit: "kOhm", capacitance: 100, capacitance_unit: "nF" } });
    expect(lp.status).toBe(200);
    expect(hp.status).toBe(200);
    expect(lp.body.calc_type).toBe("rc_lowpass");
    expect(hp.body.calc_type).toBe("rc_highpass");
    expect(hp.body.title).toContain("High-Pass");
    expect(lp.body.outputs.cutoff_frequency_Hz).toBeCloseTo(1591.5494, 2);

    const uTemp = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "unit_convert", inputs: { quantity: "temperature", value: 100, from_unit: "C", to_unit: "F" } });
    expect(uTemp.body.outputs.converted_value).toBe(212);

    const uPcb = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "unit_convert", inputs: { quantity: "pcb_dimension", value: 100, from_unit: "mil", to_unit: "mm" } });
    expect(uPcb.body.outputs.converted_value).toBeCloseTo(2.54, 4);

    const bad = await request(app)
      .post("/api/calculators/run")
      .send({ calc_type: "led_resistor", inputs: { supply_voltage: 1.5, led_forward_voltage: 3.3, led_current: 20 } });
    expect(bad.status).toBe(400);
  });

  it("computes PCB trace width, controlled impedance, annular ring, and dissipation", async () => {
    const ext = await request(app)
      .post("/api/calculators/pcb/run")
      .send({ calc_type: "trace_width", inputs: { current_a: 3.0, copper_oz: 1.0, temp_rise_c: 10.0, trace_length_mm: 50.0, layer: "external" } });
    const intl = await request(app)
      .post("/api/calculators/pcb/run")
      .send({ calc_type: "trace_width", inputs: { current_a: 3.0, copper_oz: 1.0, temp_rise_c: 10.0, trace_length_mm: 50.0, layer: "internal" } });
    expect(ext.status).toBe(200);
    expect(intl.status).toBe(200);
    expect(intl.body.outputs.required_width_mm).toBeGreaterThan(ext.body.outputs.required_width_mm);

    const imp = await request(app)
      .post("/api/calculators/pcb/run")
      .send({ calc_type: "impedance", inputs: { topology: "microstrip", dielectric_er: 4.4, trace_width_mm: 0.35, dielectric_height_mm: 0.2, copper_oz: 1.0 } });
    expect(imp.status).toBe(200);
    expect(imp.body.outputs.z0_Ohm).toBeGreaterThan(35);
    expect(imp.body.outputs.z0_Ohm).toBeLessThan(70);

    const ar = await request(app)
      .post("/api/calculators/pcb/run")
      .send({ calc_type: "annular_ring", inputs: { pad_diameter_mm: 0.4, finished_hole_mm: 0.3, drill_wander_mm: 0.05 } });
    expect(ar.status).toBe(200);
    expect(ar.body.outputs.ipc_class2_compliant).toBe(false);
  });

  it("manages projects without login and preserves optional account isolation", async () => {
    const proj = await request(app)
      .post("/api/projects")
      .send({ name: "Mini UPS for WiFi Router", description: "12V backup" });
    expect(proj.status).toBe(201);
    const pid = proj.body.id;

    const upd = await request(app)
      .put(`/api/projects/${pid}`)
      .send({ name: "Mini UPS v2", status: "archived" });
    expect(upd.status).toBe(200);
    expect(upd.body.name).toBe("Mini UPS v2");

    // Optional separate user cannot read workspace project
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ email: "isolated@example.com", full_name: "Isolated Eng", password: "A".repeat(80) + "1!" });
    expect(reg.status).toBe(201);
    const forbid = await request(app)
      .get(`/api/projects/${pid}`)
      .set("Authorization", `Bearer ${reg.body.access_token}`);
    expect(forbid.status).toBe(404);
  });

  it("extracts PDF datasheets, answers page-cited Q&A, handles scanned PDFs, and compares datasheets", async () => {
    const bad = await request(app)
      .post("/api/datasheets/upload")
      .attach("file", Buffer.from("NOT_A_PDF"), "bad.pdf");
    expect(bad.status).toBe(400);

    const pdf1 = await makeSamplePdfBuffer("LM7805X", "Texas Instruments");
    const pdf2 = await makeSamplePdfBuffer("NCP1117X", "onsemi");

    const up1 = await request(app)
      .post("/api/datasheets/upload")
      .attach("file", pdf1, "lm7805x.pdf");
    expect(up1.status).toBe(201);
    expect(up1.body.page_count).toBe(2);
    expect(up1.body.category).toBe("Voltage Regulator");

    const up2 = await request(app)
      .post("/api/datasheets/upload")
      .attach("file", pdf2, "ncp1117x.pdf");
    expect(up2.status).toBe(201);

    const qa1 = await request(app)
      .post(`/api/datasheets/${up1.body.id}/ask`)
      .send({ question: "What is the maximum output current and dropout voltage?" });
    expect(qa1.status).toBe(200);
    expect(qa1.body.found).toBe(true);
    expect(qa1.body.citations[0].page_number).toBe(1);

    const qa2 = await request(app)
      .post(`/api/datasheets/${up1.body.id}/ask`)
      .send({ question: "What is the CAN bus baud rate and Ethernet PHY register?" });
    expect(qa2.status).toBe(200);
    expect(qa2.body.found).toBe(false);

    const hist = await request(app).get(`/api/datasheets/${up1.body.id}/history`);
    expect(hist.status).toBe(200);
    expect(hist.body.length).toBe(2);

    const blankPdf = await makeBlankPdfBuffer();
    const scanUp = await request(app)
      .post("/api/datasheets/upload")
      .attach("file", blankPdf, "scanned.pdf");
    expect(scanUp.status).toBe(201);
    expect(scanUp.body.extraction_method).toBe("scanned_needs_ocr");

    const cmp = await request(app)
      .post("/api/datasheets/compare")
      .send({ datasheet_ids: [up1.body.id, up2.body.id] });
    expect(cmp.status).toBe(200);
    expect(cmp.body.comparison_rows.length).toBeGreaterThanOrEqual(4);
  });

  it("searches components with India links and evaluates IC replacements honestly", async () => {
    const s = await request(app).get("/api/components/search?q=AMS1117-3.3");
    expect(s.status).toBe(200);
    expect(s.body.matches[0].part_number).toBe("AMS1117-3.3");
    expect(
      s.body.supplier_listings.every(
        (l: any) => l.is_verified_api || l.stock_status === "Unknown availability"
      )
    ).toBe(true);

    const rep = await request(app).post("/api/components/replace").send({ part_number: "AMS1117-3.3" });
    expect(rep.status).toBe(200);
    expect(
      rep.body.recommendations.some(
        (x: any) =>
          ["LM1117IMPX-3.3", "NCP1117ST33T3G"].includes(x.suggested_replacement) &&
          x.classification.includes("Pin-compatible")
      )
    ).toBe(true);

    const mos = await request(app).post("/api/components/replace").send({ part_number: "IRLZ44N" });
    expect(mos.status).toBe(200);
    expect(
      mos.body.recommendations.some(
        (x: any) => x.suggested_replacement === "STP55NF06L" && x.classification.includes("Pin-compatible")
      )
    ).toBe(true);

    const unk = await request(app).post("/api/components/replace").send({ part_number: "NONEXISTENT_IC_9999" });
    expect(unk.status).toBe(200);
    expect(unk.body.verified).toBe(false);
  });

  it("detects MCU pin conflicts (ESP32 & STM32 EXTI/USB+CAN) and exports csv/xlsx/pdf/json", async () => {
    const res = await request(app)
      .post("/api/mcu/validate")
      .send({
        mcu_code: "ESP32",
        options: { wifi_enabled: true },
        assignments: [
          { pin_number: 6, peripheral_type: "GPIO", peripheral_instance: "GPIO", signal_name: "GPIO34", direction: "OUTPUT" },
          { pin_number: 20, peripheral_type: "GPIO", peripheral_instance: "GPIO", signal_name: "GPIO6", direction: "OUTPUT" },
          { pin_number: 10, peripheral_type: "ADC", peripheral_instance: "ADC2", signal_name: "ADC2_CH8", direction: "INPUT" },
          { pin_number: 33, peripheral_type: "I2C", peripheral_instance: "I2C0", signal_name: "I2C0_SDA", direction: "BIDIR" },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.has_conflicts).toBe(true);
    expect(res.body.summary.red).toBe(3);
    expect(res.body.summary.green).toBe(1);

    const stm = await request(app)
      .post("/api/mcu/validate")
      .send({
        mcu_code: "STM32F103",
        options: { usb_enabled: true },
        assignments: [
          { pin_number: 10, peripheral_type: "EXTI", peripheral_instance: "EXTI", signal_name: "EXTI_PA0", direction: "INPUT" },
          { pin_number: 18, peripheral_type: "EXTI", peripheral_instance: "EXTI", signal_name: "EXTI_PB0", direction: "INPUT" },
          { pin_number: 45, peripheral_type: "CAN", peripheral_instance: "CAN1", signal_name: "CAN_RX_REMAP", direction: "INPUT" },
        ],
      });
    expect(stm.status).toBe(200);
    expect(stm.body.summary.red).toBe(3);

    for (const fmt of ["csv", "xlsx", "pdf", "json"]) {
      const exp = await request(app)
        .post(`/api/mcu/export/${fmt}`)
        .send({
          mcu_code: "ESP32",
          assignments: [{ pin_number: 33, peripheral_type: "I2C", peripheral_instance: "I2C0", signal_name: "I2C0_SDA", direction: "BIDIR" }],
        });
      expect(exp.status).toBe(200);
      expect(exp.body.length ?? exp.text?.length ?? 0).toBeGreaterThan(20);
    }
  });

  it("analyzes CSV & XLSX BOMs, handles missing/duplicate parts, and exports reports", async () => {
    const csvData = Buffer.from(
      "RefDes,MPN,Manufacturer,Qty,Package\n" +
        "U1,ESP32-WROOM-32,Espressif,1,Module\n" +
        "U2,SPX1117M3-L-3-3,MaxLinear,1,SOT-223\n" +
        "U3,MCP2551-I/SN,Microchip,1,SOIC-8\n" +
        "R1,CUSTOM_UNKNOWN_PART_77,Unknown,4,0603\n",
      "utf-8"
    );

    const prev = await request(app).post("/api/bom/preview").attach("file", csvData, "test_bom.csv");
    expect(prev.status).toBe(200);
    expect(prev.body.auto_mapping.part_number).toBe("MPN");

    const up = await request(app).post("/api/bom/upload").attach("file", csvData, "test_bom.csv");
    expect(up.status).toBe(202);
    const bomId = up.body.id;

    let det: any;
    for (let i = 0; i < 25; i++) {
      const r = await request(app).get(`/api/bom/${bomId}`);
      det = r.body;
      if (det.status === "completed" || det.status === "failed") break;
      await new Promise((r) => setTimeout(r, 120));
    }
    expect(det.status).toBe("completed");
    expect(det.red_count).toBe(1);
    expect(det.orange_count).toBe(1);
    expect(det.yellow_count).toBe(1);
    expect(det.gray_count).toBe(1);

    for (const fmt of ["csv", "xlsx", "pdf"]) {
      const exp = await request(app).get(`/api/bom/${bomId}/export/${fmt}`);
      expect(exp.status).toBe(200);
      expect(exp.body.length ?? exp.text?.length ?? 0).toBeGreaterThan(100);
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("BOM");
    ws.addRow(["Designator", "Part#", "Mfg", "Qty"]);
    ws.addRow(["U10", "LM2596", "Texas Instruments", 1]);
    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());
    const upXlsx = await request(app).post("/api/bom/upload").attach("file", xlsxBuf, "board_bom.xlsx");
    expect(upXlsx.status).toBe(202);
  });

  it("runs Global AI Assistant deterministic math and compatibility warnings", async () => {
    const r = await request(app)
      .post("/api/assistant/ask")
      .send({
        message: "Can I connect this 5V sensor to ESP32? Also calculate LED resistor for 5V 20mA.",
        context_module: "global",
      });
    expect(r.status).toBe(200);
    expect(r.body.warnings.length).toBeGreaterThanOrEqual(1);
    expect(r.body.calculations.length).toBeGreaterThanOrEqual(1);
    expect(r.body.warnings[0]).toContain("3.3V");
  });

  it("parses multi-page TI LM340/LM78xx voltage regulator PDFs, leading-whitespace PDFs, upload-extracted fallback, and workspace settings/saved components", async () => {
    const lm340Pdf = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: "LETTER" });
      const chunks: Buffer[] = [];
      doc.on("data", (c) => chunks.push(Buffer.from(c)));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
      doc.text("Pin 1. Input");
      doc.text("2. Ground");
      doc.text("3. Output");
      doc.text("TEXAS INSTRUMENTS");
      doc.text("LM340, LM340A, LM7805, LM7812, LM7815");
      doc.text("SNOSBT0K – FEBRUARY 2000 – REVISED JULY 2016");
      doc.text("LM340, LM340A and LM78xx Wide VIN 1.5-A Fixed Voltage Regulators");
      doc.text("1 Features");
      doc.text("• Output Current up to 1.5 A");
      doc.text("• Available in Fixed 5-V, 12-V, and 15-V Options");
      doc.text("If adequate heat sinking is provided, they can deliver over 1.5-A output current.");
      doc.text("Device Information");
      doc.text("LM340x LM78xx DDPAK/TO-263 (3) SOT-223 (4) TO-220 (3) TO-3 (2)");
      doc.addPage();
      doc.text("5 Pin Configuration and Functions");
      doc.text("PIN NAME NO. I/O DESCRIPTION");
      doc.text("INPUT 1 I Input voltage pin");
      doc.text("GND 2 I/O Ground pin");
      doc.text("OUTPUT 3 O Output voltage pin");
      doc.addPage();
      doc.text("6.1 Absolute Maximum Ratings");
      doc.text("DC input voltage 35 V");
      doc.text("Maximum junction temperature 150 °C");
      doc.text("Storage temperature -65 150 °C");
      doc.text("6.3 Recommended Operating Conditions");
      doc.text("Temperature (TA) LM340A, LM340 0 125 °C");
      doc.text("6.4 Thermal Information");
      doc.text("RθJA Junction-to-ambient thermal resistance 23.9 44.8 62.1 39 °C/W");
      doc.addPage();
      doc.text("6.5 LM340A Electrical Characteristics, VO = 5 V, VI = 10 V");
      doc.text("VO Output voltage TJ = 25°C 4.9 5 5.1 V");
      doc.text("7.5 V <= VIN <= 20 V");
      doc.text("IQ Quiescent current TJ = 25°C 6 mA");
      doc.text("Dropout voltage TJ = 25°C, IO = 1 A 2 V");
      doc.text("Peak output current TJ = 25°C 2.4 A");
      doc.text("Internal Thermal Overload, Short-Circuit and SOA Protection");
      doc.end();
    });

    const paddedPdf = Buffer.concat([Buffer.from("\r\n  "), lm340Pdf]);
    const up = await request(app)
      .post("/api/datasheets/upload")
      .attach("file", paddedPdf, "lm340.pdf");
    expect(up.status).toBe(201);
    expect(up.body.page_count).toBe(4);
    expect(up.body.manufacturer).toBe("Texas Instruments");
    expect(up.body.part_number).toBe("LM340");
    expect(up.body.category).toBe("Voltage Regulator");
    expect(up.body.component_name).not.toBe("Pin 1. Input");
    expect(up.body.summary.category_specs.input_voltage_range.value).not.toBe("Not found");
    expect(up.body.summary.category_specs.dropout_voltage.value).toBe("2 V");
    expect(up.body.summary.category_specs.quiescent_current.value).toBe("6 mA");
    expect(up.body.summary.category_specs.protection_features.value).toContain("Short-Circuit");
    expect(up.body.summary.interfaces).not.toContain("CAN");
    expect(up.body.summary.recommended_operating_conditions.some((r: any) => r.line.includes("35 V"))).toBe(false);
    expect(Array.isArray(up.body.rag_chunks)).toBe(true);
    expect(up.body.rag_chunks.length).toBeGreaterThan(0);

    const statelessAsk = await request(app)
      .post("/api/datasheets/ask-stateless")
      .send({
        original_filename: "lm340.pdf",
        question: "What is the maximum input voltage?",
        chunks: up.body.rag_chunks,
      });
    expect(statelessAsk.status).toBe(200);
    expect(statelessAsk.body.found).toBe(true);
    expect(statelessAsk.body.citations.length).toBeGreaterThan(0);

    const ask = await request(app)
      .post(`/api/datasheets/${up.body.id}/ask`)
      .send({ question: "What is the maximum input voltage and dropout voltage?" });
    expect(ask.status).toBe(200);
    expect(ask.body.found).toBe(true);
    expect(ask.body.citations.length).toBeGreaterThan(0);

    const upClient = await request(app)
      .post("/api/datasheets/upload-extracted")
      .send({
        original_filename: "LM7805_Large.pdf",
        file_size: 12500000,
        pages: [
          { page_number: 1, text: "TEXAS INSTRUMENTS LM7805 Fixed 5-V Regulator TO-220 1.5 A", method: "client_text" },
          { page_number: 2, text: "Absolute Maximum Ratings\nDC input voltage 35 V\nDropout voltage 2 V", method: "client_text" },
        ],
      });
    expect(upClient.status).toBe(201);
    expect(upClient.body.page_count).toBe(2);
    expect(upClient.body.part_number).toBe("LM7805");

    const settingsPut = await request(app)
      .put("/api/settings")
      .send({ theme: "dark", unit_system: "SI", default_currency: "INR", llm_provider: "auto" });
    expect(settingsPut.status).toBe(200);
    expect(settingsPut.body.unit_system).toBe("SI");

    const savedPost = await request(app)
      .post("/api/saved-components")
      .send({ part_number: "LM340T-5.0/NOPB", manufacturer: "Texas Instruments", category: "Voltage Regulator", package: "TO-220" });
    expect(savedPost.status).toBe(201);
    const savedList = await request(app).get("/api/saved-components");
    expect(savedList.status).toBe(200);
    expect(savedList.body.some((s: any) => s.part_number === "LM340T-5.0/NOPB")).toBe(true);
    const savedDel = await request(app).delete(`/api/saved-components/${savedPost.body.id}`);
    expect(savedDel.status).toBe(200);
  });

  it("preserves POSIX /tmp sqlite paths without mkdir 'tmp', routes sk-ant keys properly, and recovers stale AI Assistant sessions", async () => {
    expect(normalizeSqlitePath("sqlite:///tmp/electrodesk.sqlite", "linux")).toBe("/tmp/electrodesk.sqlite");
    expect(normalizeSqlitePath("sqlite:///C:/temp/electrodesk.sqlite", "win32")).toBe("C:/temp/electrodesk.sqlite");
    expect(normalizeSqlitePath("sqlite://:memory:", "linux")).toBe(":memory:");

    const antLlm = new LLMProvider("auto", "sk-ant-api03-examplekey");
    expect(antLlm.resolveActive().provider).toBe("anthropic");
    const oaiLlm = new LLMProvider("auto", "sk-proj-examplekey");
    expect(oaiLlm.resolveActive().provider).toBe("openai");

    const staleConv = await request(app)
      .post("/api/assistant/ask")
      .send({
        conversation_id: 999999,
        message: "What is the dropout voltage of LM340?",
        context_module: "global",
      });
    expect(staleConv.status).toBe(200);
    expect(staleConv.body.conversation_id).toBeGreaterThan(0);
    expect(staleConv.body.citations.length).toBeGreaterThan(0);

    const ohmAsk = await request(app)
      .post("/api/assistant/ask")
      .send({
        conversation_id: staleConv.body.conversation_id,
        message: "What is current for 12V and 1kohm?",
        context_module: "calculators",
      });
    expect(ohmAsk.status).toBe(200);
    expect(ohmAsk.body.calculations.length).toBeGreaterThan(0);

    const hiAsk = await request(app)
      .post("/api/assistant/ask")
      .send({
        message: "hi",
        context_module: "datasheets",
        fallback_datasheet: {
          original_filename: "LM7805.pdf",
          chunks: [{ page_number: 4, section_title: "6.1 Absolute Maximum Ratings", content: "DC input voltage 35 V" }],
        },
      });
    expect(hiAsk.status).toBe(200);
    expect(hiAsk.body.answer).toContain("ElectroDesk AI Assistant");
  });
});
