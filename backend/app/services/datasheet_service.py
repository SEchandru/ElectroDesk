from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from ..config import get_settings
from .llm_provider import (
    LLMProvider,
    cosine_dense,
    cosine_sparse,
    tokenize_technical_text,
)


CATEGORY_TEMPLATES: Dict[str, List[str]] = {
    "Microcontroller": [
        "core_architecture", "clock_frequency", "flash_memory", "sram",
        "gpio_count", "adc_resolution", "uart_interfaces", "spi_interfaces",
        "i2c_interfaces", "pwm_capabilities", "operating_voltage", "package_and_pinout",
    ],
    "Voltage Regulator": [
        "input_voltage_range", "output_voltage", "max_output_current", "dropout_voltage",
        "quiescent_current", "efficiency", "thermal_characteristics", "protection_features",
        "package_type",
    ],
    "Sensor": [
        "measurement_range", "accuracy", "resolution", "operating_voltage",
        "interface", "response_time", "operating_temperature", "calibration_requirements",
    ],
    "MOSFET": [
        "vds_max", "id_continuous", "rds_on", "vgs_th",
        "gate_charge_qg", "power_dissipation", "package",
    ],
    "General IC": [
        "operating_voltage", "max_voltage", "operating_current", "max_current",
        "power_rating", "operating_temperature", "pin_count", "communication_interfaces",
        "package_type",
    ],
}


KNOWN_MANUFACTURERS = [
    "Texas Instruments", "STMicroelectronics", "Espressif", "Microchip", "Analog Devices",
    "NXP", "Infineon", "ON Semiconductor", "onsemi", "Vishay", "Bosch", "Maxim Integrated",
    "Diodes Incorporated", "Renesas", "Nordic Semiconductor", "Raspberry Pi", "AMS",
    "Advanced Monolithic Systems", "Silicon Labs", "ROHM", "Toshiba", "Murata",
]


def extract_pdf_pages(file_path: Path) -> Tuple[List[Dict[str, Any]], str, str]:
    """
    Extract text page-by-page from a PDF.
    Returns (pages_data, extraction_method, ocr_status).
    pages_data: [{"page_number": int, "text": str, "method": str}]
    """
    settings = get_settings()
    pages: List[Dict[str, Any]] = []

    try:
        import pypdf

        reader = pypdf.PdfReader(str(file_path))
        for idx, page in enumerate(reader.pages, start=1):
            txt = page.extract_text() or ""
            pages.append({"page_number": idx, "text": txt.strip(), "method": "text"})
    except Exception:
        pages = []

    # Supplement empty pages with pdfplumber
    empty_pages = [p["page_number"] for p in pages if len(p["text"]) < 30]
    if not pages or len(empty_pages) > 0:
        try:
            import pdfplumber

            with pdfplumber.open(str(file_path)) as pdf:
                if not pages:
                    for idx, p in enumerate(pdf.pages, start=1):
                        pages.append({"page_number": idx, "text": (p.extract_text() or "").strip(), "method": "text"})
                else:
                    for p_info in pages:
                        if len(p_info["text"]) < 30 and p_info["page_number"] <= len(pdf.pages):
                            plumber_txt = (pdf.pages[p_info["page_number"] - 1].extract_text() or "").strip()
                            if len(plumber_txt) > len(p_info["text"]):
                                p_info["text"] = plumber_txt
        except Exception:
            pass

    total_chars = sum(len(p["text"]) for p in pages)
    still_empty = [p for p in pages if len(p["text"]) < 30]

    if not still_empty and total_chars > 0:
        return pages, "text", "not_needed"

    # Attempt OCR on scanned pages using pypdfium2 + pytesseract
    tesseract_exe = settings.TESSERACT_CMD or shutil.which("tesseract")
    if not tesseract_exe:
        if total_chars == 0:
            return pages, "scanned_needs_ocr", "tesseract_not_installed"
        return pages, "partial_text", "tesseract_not_installed"

    try:
        import pypdfium2 as pdfium
        import pytesseract

        if settings.TESSERACT_CMD:
            pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD

        pdf_doc = pdfium.PdfDocument(str(file_path))
        ocr_pages = 0
        for p_info in pages:
            if len(p_info["text"]) < 30:
                page_idx = p_info["page_number"] - 1
                if 0 <= page_idx < len(pdf_doc):
                    page_obj = pdf_doc[page_idx]
                    bitmap = page_obj.render(scale=2.0)
                    pil_img = bitmap.to_pil()
                    ocr_txt = pytesseract.image_to_string(pil_img) or ""
                    if ocr_txt.strip():
                        p_info["text"] = ocr_txt.strip()
                        p_info["method"] = "ocr"
                        ocr_pages += 1

        method = "ocr" if ocr_pages == len(pages) else "partial_ocr" if ocr_pages > 0 else "text"
        return pages, method, "completed" if ocr_pages > 0 else "no_text_detected"
    except Exception:
        return pages, "scanned_needs_ocr" if total_chars == 0 else "partial_text", "ocr_failed"


def chunk_datasheet_pages(pages: List[Dict[str, Any]], max_chars: int = 1200) -> List[Dict[str, Any]]:
    chunks: List[Dict[str, Any]] = []
    chunk_idx = 0
    for p in pages:
        text = p["text"]
        if not text:
            continue
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        section = lines[0][:120] if lines else f"Page {p['page_number']}"
        buf = ""
        for ln in lines:
            if len(buf) + len(ln) + 1 > max_chars and buf:
                chunks.append({
                    "page_number": p["page_number"],
                    "chunk_index": chunk_idx,
                    "section_title": section,
                    "content": buf.strip(),
                    "tokens": tokenize_technical_text(buf),
                })
                chunk_idx += 1
                buf = ln
            else:
                buf = f"{buf}\n{ln}" if buf else ln
        if buf.strip():
            chunks.append({
                "page_number": p["page_number"],
                "chunk_index": chunk_idx,
                "section_title": section,
                "content": buf.strip(),
                "tokens": tokenize_technical_text(buf),
            })
            chunk_idx += 1
    return chunks


def _find_with_page(pages: List[Dict[str, Any]], patterns: List[str]) -> Optional[Dict[str, Any]]:
    for pat in patterns:
        rx = re.compile(pat, re.IGNORECASE | re.MULTILINE)
        for p in pages:
            m = rx.search(p["text"])
            if m:
                val = m.group(1).strip() if m.lastindex else m.group(0).strip()
                snippet = m.group(0).strip().replace("\n", " ")[:180]
                return {"value": val, "page": p["page_number"], "evidence": snippet}
    return None


def detect_category(full_text: str) -> str:
    low = full_text.lower()
    scores = {
        "Microcontroller": sum(1 for kw in ("microcontroller", "mcu", "cortex-m", "xtensa", "flash memory", "sram", "gpio", "uart", "spi", "i2c", "adc") if kw in low),
        "Voltage Regulator": sum(1 for kw in ("voltage regulator", "ldo", "low-dropout", "dropout voltage", "quiescent current", "buck converter", "output voltage", "vout", "vin") if kw in low),
        "MOSFET": sum(1 for kw in ("mosfet", "rds(on)", "vds", "vgs(th)", "gate charge", "drain current", "n-channel", "p-channel") if kw in low),
        "Sensor": sum(1 for kw in ("sensor", "accelerometer", "gyroscope", "humidity", "temperature sensor", "pressure sensor", "measurement range", "sensitivity", "calibration") if kw in low),
    }
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] >= 2 else "General IC"


def extract_structured_summary(pages: List[Dict[str, Any]], filename: str) -> Dict[str, Any]:
    full_text = "\n".join(p["text"] for p in pages)
    if not full_text.strip():
        return {
            "component_name": Path(filename).stem,
            "manufacturer": "Unknown (Scanned PDF - OCR required)",
            "part_number": Path(filename).stem,
            "category": "General IC",
            "package": "Not extracted",
            "general_specs": {},
            "category_specs": {},
            "absolute_max_ratings": [],
            "recommended_operating_conditions": [],
            "electrical_characteristics": [],
            "interfaces": [],
        }

    category = detect_category(full_text)
    first_page = pages[0]["text"] if pages else ""

    # Manufacturer detection
    manufacturer = "Unknown"
    for mfg in KNOWN_MANUFACTURERS:
        if mfg.lower() in full_text[:6000].lower():
            manufacturer = mfg
            break

    # Part number heuristic from first page or filename
    pn_match = re.search(r"\b([A-Z]{2,6}[0-9]{2,5}[A-Z0-9\-]{0,10})\b", first_page)
    part_number = pn_match.group(1) if pn_match else Path(filename).stem
    first_lines = [ln.strip() for ln in first_page.splitlines() if len(ln.strip()) > 3]
    comp_name = first_lines[0][:100] if first_lines else part_number

    pkg_hit = _find_with_page(pages, [
        r"\b(LQFP-?\d+|QFN-?\d+|TQFP-?\d+|SOIC-?\d+|SOT-?223|SOT-?23(?:-\d)?|TO-?220|TO-?252|DPAK|DIP-?\d+|UFQFPN-?\d+|WROOM|LGA-?\d+|BGA-?\d+)\b"
    ])
    v_op_hit = _find_with_page(pages, [
        r"(?:operating|supply)\s+voltage[^\n:]*[:\s]+([0-9.]+\s*(?:V|mV)?\s*(?:to|-|~)\s*[0-9.]+\s*V)",
        r"(?:VDD|VCC|VIN)\s*(?:range|=|:)?\s*([0-9.]+\s*V?\s*(?:to|-)\s*[0-9.]+\s*V)",
    ])
    v_max_hit = _find_with_page(pages, [
        r"(?:maximum|abs(?:olute)?\s*max)[^\n]*(?:supply|input|drain[- ]source)?\s*voltage[^\n:]*[:\s]+([0-9.]+\s*V)",
        r"V(?:DD|CC|IN|DS)\s*\(?max\)?[^\n:]*[:\s]+([0-9.]+\s*V)",
    ])
    i_op_hit = _find_with_page(pages, [
        r"(?:operating|quiescent|supply)\s+current[^\n:]*[:\s]+([0-9.]+\s*(?:uA|mA|A))",
    ])
    i_max_hit = _find_with_page(pages, [
        r"(?:maximum|peak|continuous)\s+(?:output|drain|supply)?\s*current[^\n:]*[:\s]+([0-9.]+\s*(?:mA|A))",
    ])
    p_hit = _find_with_page(pages, [
        r"(?:power\s+dissipation|power\s+rating)[^\n:]*[:\s]+([0-9.]+\s*(?:mW|W))",
    ])
    temp_hit = _find_with_page(pages, [
        r"(?:operating\s+(?:junction|ambient)?\s*temperature)[^\n:]*[:\s]+([\-–−]?\d+\s*°?\s*C\s*(?:to|-|~)\s*\+?\d+\s*°?\s*C)",
        r"([\-−]\s*40\s*°?\s*C\s*(?:to|-)\s*\+?\s*(?:85|105|125|150)\s*°?\s*C)",
    ])
    pin_hit = _find_with_page(pages, [
        r"(\d{1,3})[- ]?(?:pin|lead)\s+(?:package|LQFP|QFN|SOIC|DIP|SOT|TQFP)",
    ])

    interfaces = []
    for iface in ("UART", "USART", "SPI", "I2C", "I²C", "CAN", "USB", "PWM", "ADC", "DAC", "SDIO", "Ethernet", "Wi-Fi", "Bluetooth", "BLE", "SWD", "JTAG"):
        if re.search(rf"\b{re.escape(iface)}\b", full_text, re.IGNORECASE):
            interfaces.append(iface)

    general_specs = {
        "operating_voltage": v_op_hit or {"value": "Not specified in extracted text", "page": None},
        "maximum_voltage": v_max_hit or {"value": "Not specified in extracted text", "page": None},
        "operating_current": i_op_hit or {"value": "Not specified in extracted text", "page": None},
        "maximum_current": i_max_hit or {"value": "Not specified in extracted text", "page": None},
        "power_rating": p_hit or {"value": "Not specified in extracted text", "page": None},
        "operating_temperature": temp_hit or {"value": "Not specified in extracted text", "page": None},
        "pin_count": pin_hit or {"value": "Not specified in extracted text", "page": None},
        "package_type": pkg_hit or {"value": "Not specified in extracted text", "page": None},
    }

    # Category-specific extractions
    cat_specs: Dict[str, Any] = {}
    if category == "Microcontroller":
        cat_specs["core_architecture"] = _find_with_page(pages, [r"(ARM\s+Cortex-M\d+\+?|Xtensa[^\n,]{0,30}|RISC-V[^\n,]{0,20}|AVR[^\n,]{0,20})"]) or {"value": "Not found", "page": None}
        cat_specs["clock_frequency"] = _find_with_page(pages, [r"(?:up\s+to|max(?:imum)?|clock)[^\n]{0,20}(\d+(?:\.\d+)?\s*(?:MHz|GHz))"]) or {"value": "Not found", "page": None}
        cat_specs["flash_memory"] = _find_with_page(pages, [r"(\d+\s*(?:KB|Kbytes|MB)\s*(?:of\s*)?Flash)"]) or {"value": "Not found", "page": None}
        cat_specs["sram"] = _find_with_page(pages, [r"(\d+\s*(?:KB|Kbytes)\s*(?:of\s*)?(?:SRAM|RAM))"]) or {"value": "Not found", "page": None}
        cat_specs["gpio_count"] = _find_with_page(pages, [r"(\d+\s*(?:GPIO|programmable\s+I/O))"]) or {"value": "Not found", "page": None}
        cat_specs["adc_resolution"] = _find_with_page(pages, [r"(\d+[- ]bit\s+ADC[^\n,.]{0,30})"]) or {"value": "Not found", "page": None}
        cat_specs["uart_interfaces"] = _find_with_page(pages, [r"(\d+\s*x?\s*(?:UART|USART)[^\n,.]{0,25})"]) or {"value": "Present" if any(x in interfaces for x in ("UART", "USART")) else "Not found", "page": 1 if any(x in interfaces for x in ("UART", "USART")) else None}
        cat_specs["spi_interfaces"] = _find_with_page(pages, [r"(\d+\s*x?\s*SPI[^\n,.]{0,25})"]) or {"value": "Present" if "SPI" in interfaces else "Not found", "page": 1 if "SPI" in interfaces else None}
        cat_specs["i2c_interfaces"] = _find_with_page(pages, [r"(\d+\s*x?\s*(?:I2C|I²C)[^\n,.]{0,25})"]) or {"value": "Present" if any(x in interfaces for x in ("I2C", "I²C")) else "Not found", "page": 1 if any(x in interfaces for x in ("I2C", "I²C")) else None}
        cat_specs["pwm_capabilities"] = _find_with_page(pages, [r"(\d+\s*(?:ch|channel|timer)[^\n,.]{0,20}PWM|PWM[^\n,.]{0,30})"]) or {"value": "Present" if "PWM" in interfaces else "Not found", "page": 1 if "PWM" in interfaces else None}
        cat_specs["operating_voltage"] = general_specs["operating_voltage"]
        cat_specs["package_and_pinout"] = general_specs["package_type"]
    elif category == "Voltage Regulator":
        cat_specs["input_voltage_range"] = v_op_hit or _find_with_page(pages, [r"input\s+voltage[^\n:]*[:\s]+([0-9.]+\s*V?\s*(?:to|-)\s*[0-9.]+\s*V)"]) or {"value": "Not found", "page": None}
        cat_specs["output_voltage"] = _find_with_page(pages, [r"output\s+voltage[^\n:]*[:\s]+([0-9.]+\s*V(?:\s*(?:to|-)\s*[0-9.]+\s*V)?)"]) or {"value": "Not found", "page": None}
        cat_specs["max_output_current"] = i_max_hit or {"value": "Not found", "page": None}
        cat_specs["dropout_voltage"] = _find_with_page(pages, [r"dropout\s+voltage[^\n:]*[:\s]+([0-9.]+\s*(?:mV|V))"]) or {"value": "Not found", "page": None}
        cat_specs["quiescent_current"] = _find_with_page(pages, [r"quiescent\s+current[^\n:]*[:\s]+([0-9.]+\s*(?:uA|mA))"]) or {"value": "Not found", "page": None}
        cat_specs["efficiency"] = _find_with_page(pages, [r"(?:efficiency|peak\s+efficiency)[^\n:]*[:\s]+([0-9.]+\s*%)"]) or {"value": "Linear (Vout/Vin)" if "ldo" in full_text.lower() or "linear" in full_text.lower() else "Not found", "page": None}
        cat_specs["thermal_characteristics"] = _find_with_page(pages, [r"(?:RθJA|theta\s*JA|thermal\s+resistance)[^\n:]*[:\s]+([0-9.]+\s*°?C/W)"]) or {"value": "Not found", "page": None}
        cat_specs["protection_features"] = _find_with_page(pages, [r"((?:thermal\s+shutdown|current\s+limit|overcurrent|short[- ]circuit)[^\n.]{0,80})"]) or {"value": "Not found", "page": None}
        cat_specs["package_type"] = general_specs["package_type"]
    elif category == "MOSFET":
        cat_specs["vds_max"] = _find_with_page(pages, [r"V(?:DSS|DS)[^\n:]*[:\s]+(\d+\s*V)"]) or v_max_hit or {"value": "Not found", "page": None}
        cat_specs["id_continuous"] = _find_with_page(pages, [r"I(?:D)[^\n:]*[:\s]+([0-9.]+\s*A)"]) or i_max_hit or {"value": "Not found", "page": None}
        cat_specs["rds_on"] = _find_with_page(pages, [r"RDS\(on\)[^\n:]*[:\s]+([0-9.]+\s*(?:mOhm|mΩ|Ohm|Ω))"]) or {"value": "Not found", "page": None}
        cat_specs["vgs_th"] = _find_with_page(pages, [r"VGS\(th\)[^\n:]*[:\s]+([0-9.]+\s*(?:to|-)?\s*[0-9.]*\s*V)"]) or {"value": "Not found", "page": None}
        cat_specs["gate_charge_qg"] = _find_with_page(pages, [r"(?:total\s+gate\s+charge|Qg)[^\n:]*[:\s]+([0-9.]+\s*nC)"]) or {"value": "Not found", "page": None}
        cat_specs["power_dissipation"] = general_specs["power_rating"]
        cat_specs["package"] = general_specs["package_type"]
    elif category == "Sensor":
        cat_specs["measurement_range"] = _find_with_page(pages, [r"(?:measurement|operating)\s+range[^\n:]*[:\s]+([^\n]{5,60})"]) or {"value": "Not found", "page": None}
        cat_specs["accuracy"] = _find_with_page(pages, [r"accuracy[^\n:]*[:\s]+([^\n]{3,50})"]) or {"value": "Not found", "page": None}
        cat_specs["resolution"] = _find_with_page(pages, [r"resolution[^\n:]*[:\s]+([^\n]{3,50})"]) or {"value": "Not found", "page": None}
        cat_specs["operating_voltage"] = general_specs["operating_voltage"]
        cat_specs["interface"] = {"value": ", ".join(interfaces) or "Not found", "page": 1 if interfaces else None}
        cat_specs["response_time"] = _find_with_page(pages, [r"(?:response\s+time|conversion\s+time|settling\s+time)[^\n:]*[:\s]+([^\n]{3,40})"]) or {"value": "Not found", "page": None}
        cat_specs["operating_temperature"] = general_specs["operating_temperature"]
        cat_specs["calibration_requirements"] = _find_with_page(pages, [r"(?:calibration|factory\s+calibrated)[^\n:]*[:\s]*([^\n]{3,70})"]) or {"value": "Not found", "page": None}
    else:
        cat_specs = general_specs

    # Extract section snippets for Absolute Max Ratings, Recommended Operating Conditions & Electrical Characteristics
    abs_max = []
    rec_op = []
    elec_chars = []
    for p in pages:
        txt = p["text"]
        if re.search(r"absolute\s+maximum\s+ratings", txt, re.IGNORECASE):
            for ln in txt.splitlines():
                if any(k in ln.lower() for k in ("voltage", "current", "temperature", "power", "storage", "esd")):
                    abs_max.append({"line": ln.strip()[:160], "page": p["page_number"]})
            abs_max = abs_max[:8]
        if re.search(r"recommended\s+operating\s+conditions", txt, re.IGNORECASE):
            for ln in txt.splitlines():
                if any(k in ln.lower() for k in ("voltage", "current", "temperature", "frequency", "vdd", "vcc")):
                    rec_op.append({"line": ln.strip()[:160], "page": p["page_number"]})
            rec_op = rec_op[:8]
        if re.search(r"electrical\s+characteristics", txt, re.IGNORECASE):
            for ln in txt.splitlines():
                if any(k in ln.lower() for k in ("v", "ma", "ua", "ohm", "mhz", "khz", "mv")):
                    elec_chars.append({"line": ln.strip()[:160], "page": p["page_number"]})
            elec_chars = elec_chars[:10]

    return {
        "component_name": comp_name,
        "manufacturer": manufacturer,
        "part_number": part_number,
        "category": category,
        "package": pkg_hit["value"] if pkg_hit else "Not specified",
        "general_specs": general_specs,
        "category_specs": cat_specs,
        "interfaces": interfaces,
        "absolute_max_ratings": abs_max,
        "recommended_operating_conditions": rec_op,
        "electrical_characteristics": elec_chars,
    }


async def retrieve_relevant_chunks(
    question: str,
    chunks: List[Any],
    llm: LLMProvider,
    top_k: int = 5,
) -> List[Tuple[float, Any]]:
    q_tokens = tokenize_technical_text(question)
    q_dense = None
    if llm.is_llm_configured and any(getattr(c, "embedding_json", None) for c in chunks):
        embs = await llm.embed_texts([question])
        if embs:
            q_dense = embs[0]

    scored: List[Tuple[float, Any]] = []
    q_lower = question.lower()
    stop_q = {"what", "which", "where", "when", "how", "does", "this", "that", "with", "from", "the", "and", "for", "can", "use", "work", "explain", "into", "about", "are"}
    q_domain_words = [w for w in re.findall(r"[a-zA-Z0-9._\-]{3,}", q_lower) if w not in stop_q]

    for ch in chunks:
        sparse_score = cosine_sparse(q_tokens, ch.tokens_json or {})
        dense_score = 0.0
        if q_dense and ch.embedding_json:
            dense_score = cosine_dense(q_dense, ch.embedding_json)
        content_low = ch.content.lower()
        exact_hits = sum(1 for word in q_domain_words if re.search(rf"\b{re.escape(word)}\b", content_low))
        if exact_hits == 0 and dense_score < 0.35:
            continue
        bonus = min(exact_hits * 0.04, 0.25)
        score = (0.65 * dense_score + 0.35 * sparse_score if q_dense else sparse_score) + bonus
        if score > 0.08:
            scored.append((score, ch))

    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[:top_k]


async def answer_datasheet_question(
    question: str,
    datasheet_name: str,
    chunks: List[Any],
    llm: LLMProvider,
) -> Dict[str, Any]:
    if not chunks:
        return {
            "answer": "No text could be extracted from this datasheet (for example, it may be a scanned PDF without OCR enabled). Cannot answer without verified source text.",
            "found": False,
            "citations": [],
            "mode": "unavailable",
        }

    top_chunks = await retrieve_relevant_chunks(question, chunks, llm, top_k=5)
    if not top_chunks or top_chunks[0][0] < 0.08:
        return {
            "answer": "This information was not found in the uploaded datasheet. No matching technical section was retrieved.",
            "found": False,
            "citations": [],
            "mode": "rag_deterministic",
        }

    citations = [
        {
            "page_number": ch.page_number,
            "section": ch.section_title,
            "score": round(score, 3),
            "excerpt": ch.content[:320],
        }
        for score, ch in top_chunks
    ]

    if llm.is_llm_configured:
        context_block = "\n\n".join(
            f"[Page {ch.page_number} | {ch.section_title}]\n{ch.content}"
            for _, ch in top_chunks
        )
        system_prompt = (
            "You are ElectroDesk Datasheet AI. Answer the engineer's technical question STRICTLY using ONLY "
            "the provided datasheet excerpts. Cite the exact page number like [Page X] for every technical claim. "
            "If the provided excerpts do not contain the requested specification or answer, state clearly: "
            "'This information was not found in the uploaded datasheet.' Never invent or assume specifications."
        )
        user_prompt = f"Datasheet: {datasheet_name}\n\nExcerpts:\n{context_block}\n\nQuestion: {question}"
        llm_answer = await llm.complete(system_prompt, user_prompt, temperature=0.05)
        if llm_answer:
            return {
                "answer": llm_answer,
                "found": "not found in the uploaded datasheet" not in llm_answer.lower(),
                "citations": citations,
                "mode": "rag_llm",
            }

    # Deterministic grounded synthesis when no external LLM key is configured
    best_lines: List[str] = []
    q_words = set(re.findall(r"[a-zA-Z0-9]{3,}", question.lower()))
    for score, ch in top_chunks[:3]:
        matched_sentences = []
        for ln in ch.content.splitlines():
            ln_s = ln.strip()
            if len(ln_s) < 6:
                continue
            if any(w in ln_s.lower() for w in q_words):
                matched_sentences.append(ln_s)
        snippet = " | ".join(matched_sentences[:4]) if matched_sentences else ch.content[:260].replace("\n", " ")
        best_lines.append(f"- **[Page {ch.page_number}]** ({ch.section_title}): {snippet}")

    answer_text = (
        f"Based on the extracted sections of **{datasheet_name}** (offline RAG retrieval — configure an LLM API key in Settings for conversational synthesis):\n\n"
        + "\n".join(best_lines)
    )
    return {
        "answer": answer_text,
        "found": True,
        "citations": citations,
        "mode": "rag_deterministic",
    }
