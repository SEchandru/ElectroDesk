import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  LLMProvider,
  cosineDense,
  cosineSparse,
  tokenizeTechnicalText,
} from "./llmProvider.js";

const require = createRequire(import.meta.url);
let pdfjsAssetConfig: {
  workerSrc: string;
  standardFontDataUrl: string;
  cMapUrl: string;
} | null = null;

function getPdfJsAssets() {
  if (!pdfjsAssetConfig) {
    const pdfjsPkgDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
    const workerPath = path.join(pdfjsPkgDir, "legacy", "build", "pdf.worker.mjs");
    const standardFontsDir = path.join(pdfjsPkgDir, "standard_fonts");
    const cmapsDir = path.join(pdfjsPkgDir, "cmaps");
    const workerUrl = pathToFileURL(workerPath).href;
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    pdfjsAssetConfig = {
      workerSrc: workerUrl,
      standardFontDataUrl: `${pathToFileURL(standardFontsDir).href}/`,
      cMapUrl: `${pathToFileURL(cmapsDir).href}/`,
    };
  }
  return pdfjsAssetConfig;
}

const KNOWN_MANUFACTURERS = [
  "Texas Instruments", "STMicroelectronics", "Espressif", "Microchip", "Analog Devices",
  "NXP", "Infineon", "ON Semiconductor", "onsemi", "Vishay", "Bosch", "Maxim Integrated",
  "Diodes Incorporated", "Renesas", "Nordic Semiconductor", "Raspberry Pi", "AMS",
  "Advanced Monolithic Systems", "Silicon Labs", "ROHM", "Toshiba", "Murata",
];

export interface PdfPageInfo {
  page_number: number;
  text: string;
  method: string;
}

export interface DatasheetChunk {
  page_number: number;
  chunk_index: number;
  section_title: string;
  content: string;
  tokens: Record<string, number>;
}

export async function extractPdfPages(
  source: string | Uint8Array
): Promise<{ pages: PdfPageInfo[]; method: string; ocrStatus: string; error?: string }> {
  const raw = typeof source === "string" ? fs.readFileSync(source) : source;
  const bytes = new Uint8Array(raw);
  const pages: PdfPageInfo[] = [];
  let extractError = "";

  try {
    const assets = getPdfJsAssets();
    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      useSystemFonts: true,
      disableFontFace: true,
      standardFontDataUrl: assets.standardFontDataUrl,
      cMapUrl: assets.cMapUrl,
      cMapPacked: true,
      verbosity: 0,
    });
    const doc = await loadingTask.promise;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = "";
      let lastY: number | null = null;
      for (const item of tc.items as any[]) {
        const str = String(item?.str ?? "");
        const y = Array.isArray(item?.transform) ? Number(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3.5 && currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine += (currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ") ? " " : "") + str;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push({ page_number: p, text: lines.join("\n").trim(), method: "text" });
    }
    await doc.destroy();
  } catch (err: any) {
    extractError = err?.message || String(err);
    console.error("[ElectroDesk PDF Extract Error]", extractError);
  }

  const totalChars = pages.reduce((acc, p) => acc + p.text.length, 0);
  const stillEmpty = pages.filter((p) => p.text.length < 30);

  if (pages.length > 0 && stillEmpty.length === 0 && totalChars > 0) {
    return { pages, method: "text", ocrStatus: "not_needed" };
  }

  if (totalChars === 0) {
    return {
      pages,
      method: "scanned_needs_ocr",
      ocrStatus: extractError ? `pdf_parse_error: ${extractError.slice(0, 120)}` : "ocr_not_configured",
      error: extractError || undefined,
    };
  }
  return { pages, method: "partial_text", ocrStatus: "ocr_not_configured" };
}

export function chunkDatasheetPages(
  pages: PdfPageInfo[],
  maxChars = 1200
): DatasheetChunk[] {
  const chunks: DatasheetChunk[] = [];
  let chunkIdx = 0;
  for (const p of pages) {
    if (!p.text) continue;
    const lines = p.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const section = lines[0]?.slice(0, 120) || `Page ${p.page_number}`;
    let buf = "";
    for (const ln of lines) {
      if (buf.length + ln.length + 1 > maxChars && buf) {
        chunks.push({
          page_number: p.page_number,
          chunk_index: chunkIdx++,
          section_title: section,
          content: buf.trim(),
          tokens: tokenizeTechnicalText(buf),
        });
        buf = ln;
      } else {
        buf = buf ? `${buf}\n${ln}` : ln;
      }
    }
    if (buf.trim()) {
      chunks.push({
        page_number: p.page_number,
        chunk_index: chunkIdx++,
        section_title: section,
        content: buf.trim(),
        tokens: tokenizeTechnicalText(buf),
      });
    }
  }
  return chunks;
}

function findWithPage(
  pages: PdfPageInfo[],
  patterns: RegExp[]
): { value: string; page: number; evidence: string } | null {
  for (const rx of patterns) {
    for (const p of pages) {
      const m = p.text.match(rx);
      if (m) {
        const val = (m[1] ?? m[0]).trim();
        const evidence = m[0].trim().replace(/\n/g, " ").slice(0, 180);
        return { value: val, page: p.page_number, evidence };
      }
    }
  }
  return null;
}

export function detectCategory(fullText: string): string {
  const low = fullText.toLowerCase();
  const scores: Record<string, number> = {
    Microcontroller: ["microcontroller", "mcu", "cortex-m", "xtensa", "flash memory", "sram", "gpio", "uart", "spi", "i2c", "adc"].filter((kw) => low.includes(kw)).length,
    "Voltage Regulator": ["voltage regulator", "ldo", "low-dropout", "dropout voltage", "quiescent current", "buck converter", "output voltage", "vout", "vin"].filter((kw) => low.includes(kw)).length,
    MOSFET: ["mosfet", "rds(on)", "vds", "vgs(th)", "gate charge", "drain current", "n-channel", "p-channel"].filter((kw) => low.includes(kw)).length,
    Sensor: ["sensor", "accelerometer", "gyroscope", "humidity", "temperature sensor", "pressure sensor", "measurement range", "sensitivity", "calibration"].filter((kw) => low.includes(kw)).length,
  };
  let best = "General IC";
  let bestScore = 0;
  for (const [k, s] of Object.entries(scores)) {
    if (s > bestScore) {
      best = k;
      bestScore = s;
    }
  }
  return bestScore >= 2 ? best : "General IC";
}

export function extractStructuredSummary(
  pages: PdfPageInfo[],
  filename: string
): Record<string, any> {
  const stem = path.basename(filename, path.extname(filename));
  const fullText = pages.map((p) => p.text).join("\n");
  if (!fullText.trim()) {
    return {
      component_name: stem,
      manufacturer: "Unknown (Scanned PDF - OCR required)",
      part_number: stem,
      category: "General IC",
      package: "Not extracted",
      general_specs: {},
      category_specs: {},
      absolute_max_ratings: [],
      recommended_operating_conditions: [],
      electrical_characteristics: [],
      interfaces: [],
    };
  }

  const category = detectCategory(fullText);
  const firstPage = pages[0]?.text || "";

  let manufacturer = "Unknown";
  const headLow = fullText.slice(0, 6000).toLowerCase();
  for (const mfg of KNOWN_MANUFACTURERS) {
    if (headLow.includes(mfg.toLowerCase())) {
      manufacturer = mfg;
      break;
    }
  }

  const pnMatch = firstPage.match(/\b([A-Z]{2,6}[0-9]{2,5}[A-Z0-9\-]{0,10})\b/);
  const partNumber = pnMatch ? pnMatch[1] : stem;
  const skipTitleRx =
    /^(?:pin\s*\d+|tab\/case|\d+\.\s*(?:ground|input|output)|product\s*folder|sample|technical\s*documents|tools\s*&|support\s*&|an\s+important\s+notice|www\.|copyright|snos|slvs|ds\d+|rev\.?\s*\d)/i;
  const candidateLines = firstPage
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 5 && !skipTitleRx.test(l) && !/^[0-9.\s-]+$/.test(l));
  const titlePriority =
    candidateLines.find((l) =>
      /(regulator|microcontroller|mosfet|sensor|amplifier|converter|transceiver|driver|controller|processor)/i.test(l)
    ) ||
    candidateLines.find((l) => partNumber && l.includes(partNumber) && l.length > partNumber.length + 3) ||
    candidateLines[0];
  const compName = (titlePriority || partNumber).slice(0, 120);

  const pkgPattern =
    /\b(DDPAK\/TO-?263|TO-?263|TO-?252|TO-?220(?:AB)?|TO-?3\b|SOT-?223|SOT-?23(?:-\d)?|LQFP-?\d+|TQFP-?\d+|QFN-?\d+|DFN-?\d+|SOIC-?\d+|TSSOP-?\d+|MSOP-?\d+|WSON-?\d+|DPAK|DIP-?\d+|UFQFPN-?\d+|WROOM|LGA-?\d+|BGA-?\d+)\b/gi;
  const pkgHits = Array.from(
    new Set(
      (firstPage + "\n" + (pages[3]?.text || ""))
        .match(pkgPattern)
        ?.map((s) => s.toUpperCase()) || []
    )
  ).filter((p) => !(p === "SOT-23" && firstPage.toUpperCase().includes("SOT-223")));
  const pkgHit =
    pkgHits.length > 0
      ? { value: pkgHits.slice(0, 5).join(", ").slice(0, 100), page: 1, evidence: pkgHits.join(", ") }
      : findWithPage(pages, [/\b(LQFP-?\d+|QFN-?\d+|TQFP-?\d+|SOIC-?\d+|SOT-?223|SOT-?23(?:-\d)?|TO-?220|TO-?263|TO-?252|TO-?3|DPAK|DIP-?\d+)\b/i]);

  const vOpHit = findWithPage(pages, [
    /(?:operating|supply|input)\s+voltage[^\n:]*[:\s]+([0-9.]+\s*(?:V|mV)?\s*(?:to|-|~)\s*[0-9.]+\s*V)/i,
    /([0-9.]+\s*V?\s*[≤<=]\s*V(?:IN|DD|CC|I)\s*[≤<=]\s*[0-9.]+\s*V)/i,
    /(?:VDD|VCC|VIN)\s*(?:range|=|:)?\s*([0-9.]+\s*V?\s*(?:to|-)\s*[0-9.]+\s*V)/i,
    /(?:accept|operate(?:\s+from)?)\s+(?:a\s+wide\s+input\s+voltage\s+)?up\s+to\s+([0-9.]+\s*V)\s*(?:of\s+input\s+voltage)?/i,
  ]);
  const vMaxHit = findWithPage(pages, [
    /(?:maximum|abs(?:olute)?\s*max)[^\n]*(?:supply|input|drain[- ]source)?\s*voltage[^\n:]*[:\s]+([0-9.]+\s*V)/i,
    /DC\s+input\s+voltage\s+(?:up\s+to\s+)?([0-9.]+\s*V)/i,
    /V(?:DD|CC|IN|DS)\s*\(?max\)?[^\n:]*[:\s]+([0-9.]+\s*V)/i,
    /up\s+to\s+([0-9.]+\s*V)\s+of\s+input\s+voltage/i,
  ]);
  const iOpHit = findWithPage(pages, [
    /(?:operating|quiescent|supply)\s+current[^\n]*?(\d+(?:\.\d+)?\s*(?:uA|µA|mA|A))\b/i,
  ]);
  const iMaxHit = findWithPage(pages, [
    /(?:output\s+current\s+up\s+to|deliver\s+over|exceed)\s+([0-9.]+[- ]?A)\b/i,
    /([0-9.]+-A)\s+(?:Fixed\s+Voltage|output\s+current)/i,
    /(?:maximum|peak|continuous)\s+(?:output|drain|supply)?\s*current[^\n]*?(\d+(?:\.\d+)?\s*(?:mA|A))\b/i,
  ]);
  const pHit = findWithPage(pages, [/(?:power\s+dissipation|power\s+rating|PD\s*[≤<=])[^\n]*?(\d+(?:\.\d+)?\s*(?:mW|W))\b/i]);
  const tempHit = findWithPage(pages, [
    /(?:operating\s+(?:junction|ambient)?\s*temperature)[^\n:]*[:\s]+([\-–−]?\d+\s*°?\s*C\s*(?:to|-|~)\s*\+?\d+\s*°?\s*C)/i,
    /([\-–−]?\d+\s*°?\s*C?\s*[≤<=]\s*T[JA]\s*[≤<=]\s*\+?\d+\s*°?\s*C)/i,
    /Temperature\s*\(TA\)[^\n]*?(\d+\s+\d+\s*°C)/i,
    /([\-−]\s*40\s*°?\s*C\s*(?:to|-)\s*\+?\s*(?:85|105|125|150)\s*°?\s*C)/i,
  ]);
  const pinHit = findWithPage(pages, [/(\d{1,3})[- ]?(?:pin|lead)\s+(?:package|LQFP|QFN|SOIC|DIP|SOT|TQFP|TO-220|TO-263|DDPAK)/i]);

  const caseSensitiveIfaces = ["UART", "USART", "SPI", "I2C", "I²C", "CAN", "USB", "PWM", "ADC", "DAC", "SDIO", "BLE", "SWD", "JTAG"];
  const caseInsensitiveIfaces = ["Ethernet", "Wi-Fi", "Bluetooth"];
  const interfaces = [
    ...caseSensitiveIfaces.filter((iface) =>
      new RegExp(`\\b${iface.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(fullText)
    ),
    ...caseInsensitiveIfaces.filter((iface) =>
      new RegExp(`\\b${iface.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(fullText)
    ),
  ];

  const notSpec = { value: "Not specified in extracted text", page: null };
  const generalSpecs: Record<string, any> = {
    operating_voltage: vOpHit || notSpec,
    maximum_voltage: vMaxHit || notSpec,
    operating_current: iOpHit || notSpec,
    maximum_current: iMaxHit || notSpec,
    power_rating: pHit || notSpec,
    operating_temperature: tempHit || notSpec,
    pin_count: pinHit || notSpec,
    package_type: pkgHit || notSpec,
  };

  let catSpecs: Record<string, any> = {};
  const notFound = { value: "Not found", page: null };

  if (category === "Microcontroller") {
    catSpecs = {
      core_architecture: findWithPage(pages, [/(ARM\s+Cortex-M\d+\+?|Xtensa[^\n,]{0,30}|RISC-V[^\n,]{0,20}|AVR[^\n,]{0,20})/i]) || notFound,
      clock_frequency: findWithPage(pages, [/(?:up\s+to|max(?:imum)?|clock)[^\n]{0,20}(\d+(?:\.\d+)?\s*(?:MHz|GHz))/i]) || notFound,
      flash_memory: findWithPage(pages, [/(\d+\s*(?:KB|Kbytes|MB)\s*(?:of\s*)?Flash)/i]) || notFound,
      sram: findWithPage(pages, [/(\d+\s*(?:KB|Kbytes)\s*(?:of\s*)?(?:SRAM|RAM))/i]) || notFound,
      gpio_count: findWithPage(pages, [/(\d+\s*(?:GPIO|programmable\s+I\/O))/i]) || notFound,
      adc_resolution: findWithPage(pages, [/(\d+[- ]bit\s+ADC[^\n,.]{0,30})/i]) || notFound,
      uart_interfaces: findWithPage(pages, [/(\d+\s*x?\s*(?:UART|USART)[^\n,.]{0,25})/i]) || { value: interfaces.some((x) => x === "UART" || x === "USART") ? "Present" : "Not found", page: interfaces.some((x) => x === "UART" || x === "USART") ? 1 : null },
      spi_interfaces: findWithPage(pages, [/(\d+\s*x?\s*SPI[^\n,.]{0,25})/i]) || { value: interfaces.includes("SPI") ? "Present" : "Not found", page: interfaces.includes("SPI") ? 1 : null },
      i2c_interfaces: findWithPage(pages, [/(\d+\s*x?\s*(?:I2C|I²C)[^\n,.]{0,25})/i]) || { value: interfaces.some((x) => x === "I2C" || x === "I²C") ? "Present" : "Not found", page: interfaces.some((x) => x === "I2C" || x === "I²C") ? 1 : null },
      pwm_capabilities: findWithPage(pages, [/(\d+\s*(?:ch|channel|timer)[^\n,.]{0,20}PWM|PWM[^\n,.]{0,30})/i]) || { value: interfaces.includes("PWM") ? "Present" : "Not found", page: interfaces.includes("PWM") ? 1 : null },
      operating_voltage: generalSpecs.operating_voltage,
      package_and_pinout: generalSpecs.package_type,
    };
  } else if (category === "Voltage Regulator") {
    catSpecs = {
      input_voltage_range:
        vOpHit ||
        vMaxHit ||
        findWithPage(pages, [/input\s+voltage[^\n:]*[:\s]+([0-9.]+\s*V?\s*(?:to|-)\s*[0-9.]+\s*V)/i]) ||
        notFound,
      output_voltage:
        findWithPage(pages, [
          /Fixed\s+([0-9.-]+V(?:,\s*[0-9.-]+V)*(?:,?\s*and\s+[0-9.-]+V)?\s*Options)/i,
          /outputs?\s+ranging\s+from\s+([0-9.]+\s*V\s+to\s+[0-9.]+\s*V)/i,
          /output\s+voltage[^\n:]*[:\s]+([0-9.]+\s*V(?:\s*(?:to|-)\s*[0-9.]+\s*V)?)/i,
        ]) || notFound,
      max_output_current: iMaxHit || notFound,
      dropout_voltage: findWithPage(pages, [/dropout\s+voltage[^\n]*?(\d+(?:\.\d+)?\s*(?:mV|V))\b/i]) || notFound,
      quiescent_current: findWithPage(pages, [/quiescent\s+current[^\n]*?(\d+(?:\.\d+)?\s*(?:uA|µA|mA))\b/i]) || notFound,
      efficiency: findWithPage(pages, [/(?:efficiency|peak\s+efficiency)[^\n:]*[:\s]+([0-9.]+\s*%)/i]) || { value: /ldo|linear|fixed\s+voltage\s+regulator/i.test(fullText) ? "Linear (Vout/Vin)" : "Not found", page: null },
      thermal_characteristics:
        findWithPage(pages, [
          /(?:RθJA|theta\s*JA|thermal\s+resistance)[^\n]*?(\d+(?:\.\d+)?\s*°?C\/W)/i,
        ]) || notFound,
      protection_features:
        findWithPage(pages, [
          /((?:Internal\s+)?(?:Thermal\s+Overload|thermal\s+shutdown|current[- ]limit(?:ing)?|overcurrent|short[- ]circuit)[^\n]{0,90})/i,
        ]) || notFound,
      package_type: generalSpecs.package_type,
    };
  } else if (category === "MOSFET") {
    catSpecs = {
      vds_max: findWithPage(pages, [/V(?:DSS|DS)[^\n:]*[:\s]+(\d+\s*V)/i]) || vMaxHit || notFound,
      id_continuous: findWithPage(pages, [/I(?:D)[^\n:]*[:\s]+([0-9.]+\s*A)/i]) || iMaxHit || notFound,
      rds_on: findWithPage(pages, [/RDS\(on\)[^\n:]*[:\s]+([0-9.]+\s*(?:mOhm|mΩ|Ohm|Ω))/i]) || notFound,
      vgs_th: findWithPage(pages, [/VGS\(th\)[^\n:]*[:\s]+([0-9.]+\s*(?:to|-)?\s*[0-9.]*\s*V)/i]) || notFound,
      gate_charge_qg: findWithPage(pages, [/(?:total\s+gate\s+charge|Qg)[^\n:]*[:\s]+([0-9.]+\s*nC)/i]) || notFound,
      power_dissipation: generalSpecs.power_rating,
      package: generalSpecs.package_type,
    };
  } else if (category === "Sensor") {
    catSpecs = {
      measurement_range: findWithPage(pages, [/(?:measurement|operating)\s+range[^\n:]*[:\s]+([^\n]{5,60})/i]) || notFound,
      accuracy: findWithPage(pages, [/accuracy[^\n:]*[:\s]+([^\n]{3,50})/i]) || notFound,
      resolution: findWithPage(pages, [/resolution[^\n:]*[:\s]+([^\n]{3,50})/i]) || notFound,
      operating_voltage: generalSpecs.operating_voltage,
      interface: { value: interfaces.join(", ") || "Not found", page: interfaces.length ? 1 : null },
      response_time: findWithPage(pages, [/(?:response\s+time|conversion\s+time|settling\s+time)[^\n:]*[:\s]+([^\n]{3,40})/i]) || notFound,
      operating_temperature: generalSpecs.operating_temperature,
      calibration_requirements: findWithPage(pages, [/(?:calibration|factory\s+calibrated)[^\n:]*[:\s]*([^\n]{3,70})/i]) || notFound,
    };
  } else {
    catSpecs = generalSpecs;
  }

  let absMax: Array<{ line: string; page: number }> = [];
  let recOp: Array<{ line: string; page: number }> = [];
  let elecChars: Array<{ line: string; page: number }> = [];

  for (const p of pages) {
    const lines = p.text.split(/\r?\n/);
    let section: "none" | "abs" | "rec" | "elec" = "none";
    for (const rawLn of lines) {
      const ln = rawLn.trim();
      if (!ln) continue;
      if (/^(?:\d+(?:\.\d+)?\s+)?absolute\s+maximum\s+ratings\b/i.test(ln)) {
        section = "abs";
        continue;
      }
      if (/^(?:\d+(?:\.\d+)?\s+)?recommended\s+operating\s+conditions\b/i.test(ln)) {
        section = "rec";
        continue;
      }
      if (/^(?:\d+(?:\.\d+)?\s+)?(?:[A-Za-z0-9\/ ]+\s+)?electrical\s+characteristics\b/i.test(ln)) {
        section = "elec";
        continue;
      }
      if (/^(?:\d+(?:\.\d+)?\s+)?(?:esd\s+ratings|thermal\s+information|typical\s+characteristics|detailed\s+description|application\s+and)\b/i.test(ln)) {
        section = "none";
        continue;
      }

      if (section === "abs" && absMax.length < 10 && /(voltage|current|temperature|power|storage|lead|esd)/i.test(ln) && !/^\(\d+\)/.test(ln)) {
        absMax.push({ line: ln.slice(0, 160), page: p.page_number });
      } else if (section === "rec" && recOp.length < 10 && /(voltage|current|temperature|frequency|vdd|vcc|vin|ta\b|tj\b)/i.test(ln) && !/^over\s+operating/i.test(ln)) {
        recOp.push({ line: ln.slice(0, 160), page: p.page_number });
      } else if (section === "elec" && elecChars.length < 12 && /(\bv\b|\bma\b|\bua\b|\bmv\b|\bohm\b|mhz|khz|dropout|quiescent|regulation|noise|ripple)/i.test(ln) && !/^\(\d+\)/.test(ln)) {
        elecChars.push({ line: ln.slice(0, 160), page: p.page_number });
      }
    }
  }

  return {
    component_name: compName,
    manufacturer,
    part_number: partNumber,
    category,
    package: pkgHit ? pkgHit.value : "Not specified",
    general_specs: generalSpecs,
    category_specs: catSpecs,
    interfaces,
    absolute_max_ratings: absMax,
    recommended_operating_conditions: recOp,
    electrical_characteristics: elecChars,
  };
}

export interface StoredChunk {
  page_number: number;
  section_title: string;
  content: string;
  tokens: Record<string, number>;
  embedding?: number[] | null;
}

const STOP_Q = new Set([
  "what", "which", "where", "when", "how", "does", "this", "that", "with",
  "from", "the", "and", "for", "can", "use", "work", "explain", "into", "about", "are",
]);

export async function retrieveRelevantChunks(
  question: string,
  chunks: StoredChunk[],
  llm: LLMProvider,
  topK = 5
): Promise<Array<{ score: number; chunk: StoredChunk }>> {
  const qTokens = tokenizeTechnicalText(question);
  let qDense: number[] | null = null;
  if (llm.isLlmConfigured && chunks.some((c) => c.embedding && c.embedding.length > 0)) {
    const embs = await llm.embedTexts([question]);
    if (embs && embs.length > 0) qDense = embs[0];
  }

  const qDomainWords = (question.toLowerCase().match(/[a-zA-Z0-9._\-]{3,}/g) || []).filter(
    (w) => !STOP_Q.has(w)
  );

  const scored: Array<{ score: number; chunk: StoredChunk }> = [];
  for (const ch of chunks) {
    const sparseScore = cosineSparse(qTokens, ch.tokens || {});
    const denseScore = qDense && ch.embedding ? cosineDense(qDense, ch.embedding) : 0;
    const contentLow = ch.content.toLowerCase();
    let exactHits = 0;
    for (const word of qDomainWords) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(contentLow)) {
        exactHits++;
      }
    }
    if (exactHits === 0 && denseScore < 0.35) continue;
    const bonus = Math.min(exactHits * 0.04, 0.25);
    const score = (qDense ? 0.65 * denseScore + 0.35 * sparseScore : sparseScore) + bonus;
    if (score > 0.08) {
      scored.push({ score, chunk: ch });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export async function answerDatasheetQuestion(
  question: string,
  datasheetName: string,
  chunks: StoredChunk[],
  llm: LLMProvider
): Promise<Record<string, any>> {
  if (!chunks.length) {
    return {
      answer:
        "No text could be extracted from this datasheet (for example, it may be a scanned PDF without OCR enabled). Cannot answer without verified source text.",
      found: false,
      citations: [],
      mode: "unavailable",
    };
  }

  const topChunks = await retrieveRelevantChunks(question, chunks, llm, 5);
  if (!topChunks.length || topChunks[0].score < 0.08) {
    return {
      answer:
        "This information was not found in the uploaded datasheet. No matching technical section was retrieved.",
      found: false,
      citations: [],
      mode: "rag_deterministic",
    };
  }

  const citations = topChunks.map(({ score, chunk }) => ({
    page_number: chunk.page_number,
    section: chunk.section_title,
    score: Number(score.toFixed(3)),
    excerpt: chunk.content.slice(0, 320),
  }));

  if (llm.isLlmConfigured) {
    const contextBlock = topChunks
      .map(({ chunk }) => `[Page ${chunk.page_number} | ${chunk.section_title}]\n${chunk.content}`)
      .join("\n\n");
    const systemPrompt =
      "You are ElectroDesk Datasheet AI. Answer the engineer's technical question STRICTLY using ONLY " +
      "the provided datasheet excerpts. Cite the exact page number like [Page X] for every technical claim. " +
      "If the provided excerpts do not contain the requested specification or answer, state clearly: " +
      "'This information was not found in the uploaded datasheet.' Never invent or assume specifications.";
    const userPrompt = `Datasheet: ${datasheetName}\n\nExcerpts:\n${contextBlock}\n\nQuestion: ${question}`;
    const llmAnswer = await llm.complete(systemPrompt, userPrompt, 0.05);
    if (llmAnswer) {
      return {
        answer: llmAnswer,
        found: !llmAnswer.toLowerCase().includes("not found in the uploaded datasheet"),
        citations,
        mode: "rag_llm",
      };
    }
  }

  const qWords = new Set(question.toLowerCase().match(/[a-zA-Z0-9]{3,}/g) || []);
  const bestLines: string[] = [];
  for (const { chunk } of topChunks.slice(0, 3)) {
    const matched: string[] = [];
    for (const ln of chunk.content.split(/\r?\n/)) {
      const lns = ln.trim();
      if (lns.length < 6) continue;
      const low = lns.toLowerCase();
      if ([...qWords].some((w) => low.includes(w))) {
        matched.push(lns);
      }
    }
    const snippet = matched.length
      ? matched.slice(0, 4).join(" | ")
      : chunk.content.slice(0, 260).replace(/\n/g, " ");
    bestLines.push(`- **[Page ${chunk.page_number}]** (${chunk.section_title}): ${snippet}`);
  }

  return {
    answer:
      `Based on the extracted sections of **${datasheetName}** (offline RAG retrieval — configure an LLM API key in Settings for conversational synthesis):\n\n` +
      bestLines.join("\n"),
    found: true,
    citations,
    mode: "rag_deterministic",
  };
}
