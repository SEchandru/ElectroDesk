from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from ..models import MCUModel, MCUPin, PeripheralMapping


def _esp32_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "ESP32",
        "name": "ESP32-WROOM-32 (ESP32-D0WDQ6)",
        "family": "ESP32",
        "manufacturer": "Espressif Systems",
        "architecture": "Xtensa Dual-Core LX6 32-bit @ 240 MHz",
        "package": "Module 38-Pin (SMD)",
        "pin_count": 38,
        "flash_kb": 4096,
        "sram_kb": 520,
        "core_voltage": "3.3V",
        "io_voltage": "3.3V (NOT 5V tolerant)",
        "reference_manual_url": "https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf",
        "notes": "GPIO34-39 are input-only without internal pull-ups/pull-downs. GPIO6-11 connect to internal SPI flash. ADC2 channels cannot be used while Wi-Fi is active.",
    }
    pins = [
        (1, "GND", "", "POWER", "Ground", [], "0V", 0, False, True, "Power ground"),
        (2, "3V3", "", "POWER", "3.3V Supply", [], "3.3V", 0, False, True, "3.3V power rail"),
        (3, "EN", "", "CTRL", "Chip Enable (Active High)", ["INPUT"], "3.3V", 0, False, True, "Reset/Enable pin (requires RC delay)"),
        (4, "SENSOR_VP", "GPIO36", "GPIO", "ADC1_CH0 / Input Only", ["INPUT"], "3.3V", 0, False, False, "", "Input-only, no internal pull-up/down"),
        (5, "SENSOR_VN", "GPIO39", "GPIO", "ADC1_CH3 / Input Only", ["INPUT"], "3.3V", 0, False, False, "", "Input-only, no internal pull-up/down"),
        (6, "IO34", "GPIO34", "GPIO", "ADC1_CH6 / Input Only", ["INPUT"], "3.3V", 0, False, False, "", "Input-only, no internal pull-up/down"),
        (7, "IO35", "GPIO35", "GPIO", "ADC1_CH7 / Input Only", ["INPUT"], "3.3V", 0, False, False, "", "Input-only, no internal pull-up/down"),
        (8, "IO32", "GPIO32", "GPIO", "GPIO / ADC1_CH4 / Touch9", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (9, "IO33", "GPIO33", "GPIO", "GPIO / ADC1_CH5 / Touch8", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (10, "IO25", "GPIO25", "GPIO", "GPIO / DAC1 / ADC2_CH8", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "ADC2 unavailable when Wi-Fi active"),
        (11, "IO26", "GPIO26", "GPIO", "GPIO / DAC2 / ADC2_CH9", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "ADC2 unavailable when Wi-Fi active"),
        (12, "IO27", "GPIO27", "GPIO", "GPIO / ADC2_CH7 / Touch7", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "ADC2 unavailable when Wi-Fi active"),
        (13, "IO14", "GPIO14", "GPIO", "GPIO / HSPI_CLK / ADC2_CH6", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "Outputs PWM signal at boot; ADC2 Wi-Fi conflict"),
        (14, "IO12", "GPIO12", "GPIO", "GPIO / HSPI_MISO / MTDI", ["INPUT", "OUTPUT"], "3.3V", 40, True, False, "", "Strapping pin: HIGH at boot selects 1.8V flash (causes boot failure on 3.3V module!)"),
        (15, "GND_2", "", "POWER", "Ground", [], "0V", 0, False, True, "Power ground"),
        (16, "IO13", "GPIO13", "GPIO", "GPIO / HSPI_MOSI / ADC2_CH4", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "ADC2 unavailable when Wi-Fi active"),
        (17, "SHD/SD2", "GPIO9", "GPIO", "SPI Flash D2", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (18, "SWP/SD3", "GPIO10", "GPIO", "SPI Flash D3", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (19, "SCS/CMD", "GPIO11", "GPIO", "SPI Flash CMD", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (20, "SCK/CLK", "GPIO6", "GPIO", "SPI Flash CLK", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (21, "SDO/SD0", "GPIO7", "GPIO", "SPI Flash D0", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (22, "SDI/SD1", "GPIO8", "GPIO", "SPI Flash D1", ["INPUT", "OUTPUT"], "3.3V", 20, False, True, "Connected to internal SPI Flash"),
        (23, "IO15", "GPIO15", "GPIO", "GPIO / HSPI_CS0 / MTDO", ["INPUT", "OUTPUT"], "3.3V", 40, True, False, "", "Strapping pin: LOW silences boot log; outputs PWM at boot"),
        (24, "IO2", "GPIO2", "GPIO", "GPIO / ADC2_CH2 / Touch2", ["INPUT", "OUTPUT"], "3.3V", 40, True, False, "", "Strapping pin: must be floating/LOW to enter serial bootloader"),
        (25, "IO0", "GPIO0", "GPIO", "GPIO / BOOT / ADC2_CH1", ["INPUT", "OUTPUT"], "3.3V", 40, True, False, "", "Boot strapping pin: LOW enters UART download mode"),
        (26, "IO4", "GPIO4", "GPIO", "GPIO / ADC2_CH0 / Touch0", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "ADC2 unavailable when Wi-Fi active"),
        (27, "IO16", "GPIO16", "GPIO", "GPIO / U2RXD", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "Unavailable on WROVER PSRAM modules"),
        (28, "IO17", "GPIO17", "GPIO", "GPIO / U2TXD", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "Unavailable on WROVER PSRAM modules"),
        (29, "IO5", "GPIO5", "GPIO", "GPIO / VSPI_CS0", ["INPUT", "OUTPUT"], "3.3V", 40, True, False, "", "Strapping pin: controls SDIO timing; outputs PWM at boot"),
        (30, "IO18", "GPIO18", "GPIO", "GPIO / VSPI_CLK", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (31, "IO19", "GPIO19", "GPIO", "GPIO / VSPI_MISO", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (32, "NC", "", "NC", "No Connect", [], "0V", 0, False, True, "Not connected"),
        (33, "IO21", "GPIO21", "GPIO", "GPIO / I2C0_SDA", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (34, "RXD0", "GPIO3", "GPIO", "U0RXD (Programming/Log)", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "Primary UART0 RX programming/console pin"),
        (35, "TXD0", "GPIO1", "GPIO", "U0TXD (Programming/Log)", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, "", "Primary UART0 TX programming/console pin"),
        (36, "IO22", "GPIO22", "GPIO", "GPIO / I2C0_SCL", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (37, "IO23", "GPIO23", "GPIO", "GPIO / VSPI_MOSI", ["INPUT", "OUTPUT"], "3.3V", 40, False, False, ""),
        (38, "GND_3", "", "POWER", "Ground", [], "0V", 0, False, True, "Power ground"),
    ]

    formatted_pins: List[Dict[str, Any]] = []
    adc1_gpios = {"GPIO36": "ADC1_CH0", "GPIO39": "ADC1_CH3", "GPIO34": "ADC1_CH6", "GPIO35": "ADC1_CH7", "GPIO32": "ADC1_CH4", "GPIO33": "ADC1_CH5"}
    adc2_gpios = {"GPIO4": "ADC2_CH0", "GPIO0": "ADC2_CH1", "GPIO2": "ADC2_CH2", "GPIO15": "ADC2_CH3", "GPIO13": "ADC2_CH4", "GPIO12": "ADC2_CH5", "GPIO14": "ADC2_CH6", "GPIO27": "ADC2_CH7", "GPIO25": "ADC2_CH8", "GPIO26": "ADC2_CH9"}

    for item in pins:
        pnum, pname, gpio, port, dfunc, dirs, vtol, max_ma, strap, resv, rreason, *rest = item
        notes = rest[0] if rest else ""
        periphs: List[Dict[str, str]] = []
        if gpio and not resv:
            periphs.append({"type": "GPIO", "instance": "GPIO", "signal": gpio, "af": "GPIO Matrix", "restrictions": "Input-only" if "OUTPUT" not in dirs else ""})
            periphs.append({"type": "EXTI", "instance": "EXTI", "signal": f"INT_{gpio}", "af": "GPIO Matrix", "restrictions": ""})
            if "OUTPUT" in dirs:
                for u_inst in ("UART0", "UART1", "UART2"):
                    periphs.append({"type": "UART", "instance": u_inst, "signal": f"{u_inst}_TX", "af": "GPIO Matrix", "restrictions": "UART0 shared with USB-UART bridge" if u_inst == "UART0" else ""})
                    periphs.append({"type": "UART", "instance": u_inst, "signal": f"{u_inst}_RX", "af": "GPIO Matrix", "restrictions": ""})
                for i_inst in ("I2C0", "I2C1"):
                    periphs.append({"type": "I2C", "instance": i_inst, "signal": f"{i_inst}_SDA", "af": "GPIO Matrix", "restrictions": "Requires external pull-up"})
                    periphs.append({"type": "I2C", "instance": i_inst, "signal": f"{i_inst}_SCL", "af": "GPIO Matrix", "restrictions": "Requires external pull-up"})
                for s_inst in ("VSPI", "HSPI"):
                    for sig in ("MOSI", "MISO", "SCK", "CS"):
                        periphs.append({"type": "SPI", "instance": s_inst, "signal": f"{s_inst}_{sig}", "af": "GPIO Matrix", "restrictions": ""})
                periphs.append({"type": "PWM", "instance": "LEDC", "signal": f"LEDC_PWM", "af": "GPIO Matrix", "restrictions": ""})
                periphs.append({"type": "TIMER", "instance": "MCPWM", "signal": "TIMER_CH", "af": "GPIO Matrix", "restrictions": ""})
                periphs.append({"type": "CAN", "instance": "TWAI", "signal": "CAN_TX/RX", "af": "GPIO Matrix", "restrictions": "Requires external CAN transceiver"})
            else:
                for u_inst in ("UART0", "UART1", "UART2"):
                    periphs.append({"type": "UART", "instance": u_inst, "signal": f"{u_inst}_RX", "af": "GPIO Matrix (Input)", "restrictions": "Input-only pin"})
                for s_inst in ("VSPI", "HSPI"):
                    periphs.append({"type": "SPI", "instance": s_inst, "signal": f"{s_inst}_MISO", "af": "GPIO Matrix (Input)", "restrictions": "Input-only pin"})
            if gpio in adc1_gpios:
                periphs.append({"type": "ADC", "instance": "ADC1", "signal": adc1_gpios[gpio], "af": "Direct Analog", "restrictions": "12-bit SAR ADC1 (Wi-Fi safe)"})
            if gpio in adc2_gpios:
                periphs.append({"type": "ADC", "instance": "ADC2", "signal": adc2_gpios[gpio], "af": "Direct Analog", "restrictions": "ADC2 blocked when Wi-Fi is active"})
            if gpio in ("GPIO0", "GPIO1", "GPIO3"):
                periphs.append({"type": "BOOT", "instance": "BOOT", "signal": "BOOT/UART0", "af": "Bootloader", "restrictions": "Boot & programming"})

        formatted_pins.append({
            "pin_number": pnum, "pin_name": pname, "gpio_name": gpio, "port": port,
            "default_function": dfunc, "direction_capabilities": dirs,
            "voltage_tolerance": vtol, "max_current_ma": max_ma,
            "is_strapping": strap, "is_reserved": resv, "reserved_reason": rreason,
            "notes": notes, "peripherals": periphs,
        })
    return mcu, formatted_pins


def _esp32_s3_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "ESP32-S3",
        "name": "ESP32-S3-WROOM-1",
        "family": "ESP32-S3",
        "manufacturer": "Espressif Systems",
        "architecture": "Xtensa Dual-Core LX7 32-bit @ 240 MHz",
        "package": "Module 41-Pin (SMD)",
        "pin_count": 41,
        "flash_kb": 8192,
        "sram_kb": 512,
        "core_voltage": "3.3V",
        "io_voltage": "3.3V (NOT 5V tolerant)",
        "reference_manual_url": "https://www.espressif.com/sites/default/files/documentation/esp32-s3_technical_reference_manual_en.pdf",
        "notes": "Native USB OTG/JTAG on GPIO19/GPIO20. Strapping pins: GPIO0, GPIO3, GPIO45, GPIO46. GPIO35-37 reserved on Octal PSRAM variants.",
    }
    pins_spec = [
        (1, "GND", "", True, "Ground", False, []),
        (2, "3V3", "", True, "3.3V Supply", False, []),
        (3, "EN", "", True, "Chip Enable", False, []),
        (4, "IO4", "GPIO4", False, "", False, ["ADC1_CH3"]),
        (5, "IO5", "GPIO5", False, "", False, ["ADC1_CH4"]),
        (6, "IO6", "GPIO6", False, "", False, ["ADC1_CH5"]),
        (7, "IO7", "GPIO7", False, "", False, ["ADC1_CH6"]),
        (8, "IO15", "GPIO15", False, "", False, ["ADC2_CH4"]),
        (9, "IO16", "GPIO16", False, "", False, ["ADC2_CH5"]),
        (10, "IO17", "GPIO17", False, "", False, ["ADC2_CH6"]),
        (11, "IO18", "GPIO18", False, "", False, ["ADC2_CH7"]),
        (12, "IO8", "GPIO8", False, "", False, ["ADC1_CH7"]),
        (13, "IO19", "GPIO19", False, "", False, ["ADC2_CH8", "USB_D-"]),
        (14, "IO20", "GPIO20", False, "", False, ["ADC2_CH9", "USB_D+"]),
        (15, "IO3", "GPIO3", False, "", True, ["ADC1_CH2"]),
        (16, "IO46", "GPIO46", False, "", True, ["INPUT_ONLY"]),
        (17, "IO9", "GPIO9", False, "", False, ["ADC1_CH8"]),
        (18, "IO10", "GPIO10", False, "", False, ["ADC1_CH9"]),
        (19, "IO11", "GPIO11", False, "", False, ["ADC2_CH0"]),
        (20, "IO12", "GPIO12", False, "", False, ["ADC2_CH1"]),
        (21, "IO13", "GPIO13", False, "", False, ["ADC2_CH2"]),
        (22, "IO14", "GPIO14", False, "", False, ["ADC2_CH3"]),
        (23, "IO21", "GPIO21", False, "", False, []),
        (24, "IO47", "GPIO47", False, "", False, []),
        (25, "IO48", "GPIO48", False, "", False, []),
        (26, "IO45", "GPIO45", False, "", True, []),
        (27, "IO0", "GPIO0", False, "", True, ["BOOT"]),
        (28, "IO35", "GPIO35", True, "Reserved for Octal PSRAM (on R8 variants)", False, []),
        (29, "IO36", "GPIO36", True, "Reserved for Octal PSRAM (on R8 variants)", False, []),
        (30, "IO37", "GPIO37", True, "Reserved for Octal PSRAM (on R8 variants)", False, []),
        (31, "IO38", "GPIO38", False, "", False, []),
        (32, "IO39", "GPIO39", False, "", False, []),
        (33, "IO40", "GPIO40", False, "", False, []),
        (34, "IO41", "GPIO41", False, "", False, []),
        (35, "IO42", "GPIO42", False, "", False, []),
        (36, "RXD0", "GPIO44", False, "", False, ["U0RXD"]),
        (37, "TXD0", "GPIO43", False, "", False, ["U0TXD"]),
        (38, "IO2", "GPIO2", False, "", False, ["ADC1_CH1"]),
        (39, "IO1", "GPIO1", False, "", False, ["ADC1_CH0"]),
        (40, "GND_2", "", True, "Ground", False, []),
        (41, "EPAD", "", True, "Thermal Ground Pad", False, []),
    ]
    formatted: List[Dict[str, Any]] = []
    for pnum, pname, gpio, resv, rreason, strap, tags in pins_spec:
        input_only = "INPUT_ONLY" in tags
        dirs = [] if resv else (["INPUT"] if input_only else ["INPUT", "OUTPUT"])
        periphs = []
        if gpio and not resv:
            periphs.append({"type": "GPIO", "instance": "GPIO", "signal": gpio, "af": "GPIO Matrix", "restrictions": "Input-only" if input_only else ""})
            periphs.append({"type": "EXTI", "instance": "EXTI", "signal": f"INT_{gpio}", "af": "GPIO Matrix", "restrictions": ""})
            if not input_only:
                for u in ("UART0", "UART1", "UART2"):
                    periphs.append({"type": "UART", "instance": u, "signal": f"{u}_TX", "af": "GPIO Matrix", "restrictions": ""})
                    periphs.append({"type": "UART", "instance": u, "signal": f"{u}_RX", "af": "GPIO Matrix", "restrictions": ""})
                for i2c in ("I2C0", "I2C1"):
                    periphs.append({"type": "I2C", "instance": i2c, "signal": f"{i2c}_SDA", "af": "GPIO Matrix", "restrictions": ""})
                    periphs.append({"type": "I2C", "instance": i2c, "signal": f"{i2c}_SCL", "af": "GPIO Matrix", "restrictions": ""})
                for spi in ("SPI2", "SPI3"):
                    for sig in ("MOSI", "MISO", "SCK", "CS"):
                        periphs.append({"type": "SPI", "instance": spi, "signal": f"{spi}_{sig}", "af": "GPIO Matrix", "restrictions": ""})
                periphs.append({"type": "PWM", "instance": "LEDC", "signal": "LEDC_PWM", "af": "GPIO Matrix", "restrictions": ""})
                periphs.append({"type": "CAN", "instance": "TWAI", "signal": "TWAI_TX/RX", "af": "GPIO Matrix", "restrictions": ""})
            for t in tags:
                if t.startswith("ADC1"):
                    periphs.append({"type": "ADC", "instance": "ADC1", "signal": t, "af": "Direct Analog", "restrictions": "Wi-Fi safe"})
                elif t.startswith("ADC2"):
                    periphs.append({"type": "ADC", "instance": "ADC2", "signal": t, "af": "Direct Analog", "restrictions": "ADC2 unavailable when Wi-Fi active"})
                elif t.startswith("USB_"):
                    periphs.append({"type": "USB", "instance": "USB_OTG", "signal": t, "af": "Direct PHY", "restrictions": "Native USB OTG / Serial JTAG"})
                elif t in ("BOOT", "U0RXD", "U0TXD"):
                    periphs.append({"type": "BOOT", "instance": "BOOT", "signal": t, "af": "Bootloader", "restrictions": "Boot/programming interface"})
        note_parts = []
        if strap:
            note_parts.append("Strapping pin — avoid external heavy pull during reset")
        if "USB_D-" in tags or "USB_D+" in tags:
            note_parts.append("Native USB OTG D-/D+ pin")
        if any(t.startswith("ADC2") for t in tags):
            note_parts.append("ADC2 unavailable during Wi-Fi")
        formatted.append({
            "pin_number": pnum, "pin_name": pname, "gpio_name": gpio,
            "port": "POWER" if resv and not gpio else "GPIO",
            "default_function": ", ".join(tags) if tags else ("Power/Ctrl" if resv else "GPIO"),
            "direction_capabilities": dirs, "voltage_tolerance": "3.3V", "max_current_ma": 0 if resv else 40,
            "is_strapping": strap, "is_reserved": resv, "reserved_reason": rreason,
            "notes": "; ".join(note_parts), "peripherals": periphs,
        })
    return mcu, formatted


def _stm32f103_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "STM32F103",
        "name": "STM32F103C8T6 (LQFP48)",
        "family": "STM32F103",
        "manufacturer": "STMicroelectronics",
        "architecture": "ARM Cortex-M3 @ 72 MHz",
        "package": "LQFP48",
        "pin_count": 48,
        "flash_kb": 64,
        "sram_kb": 20,
        "core_voltage": "3.3V (2.0V-3.6V)",
        "io_voltage": "3.3V (FT pins 5V-tolerant)",
        "reference_manual_url": "https://www.st.com/resource/en/datasheet/stm32f103c8.pdf",
        "notes": "Fixed peripheral alternate-function mapping (no free crossbar). PC13-PC15 limited to 3mA. PA13/PA14 are SWD debug pins. USB and CAN cannot be used simultaneously.",
    }
    # Complete LQFP48 pinout of STM32F103C8T6
    raw = [
        (1, "VBAT", "", "POWER", "3.3V", 0, False, True, "Backup battery supply", []),
        (2, "PC13", "PC13", "PC", "3.3V", 3, False, False, "", [("GPIO", "GPIO", "PC13", "Max 3mA sink/source")]),
        (3, "PC14", "PC14", "PC", "3.3V", 3, False, False, "", [("GPIO", "GPIO", "PC14", "OSC32_IN; max 3mA")]),
        (4, "PC15", "PC15", "PC", "3.3V", 3, False, False, "", [("GPIO", "GPIO", "PC15", "OSC32_OUT; max 3mA")]),
        (5, "PD0", "PD0", "PD", "3.3V", 20, False, True, "HSE OSC_IN (8 MHz crystal)", []),
        (6, "PD1", "PD1", "PD", "3.3V", 20, False, True, "HSE OSC_OUT (8 MHz crystal)", []),
        (7, "NRST", "", "CTRL", "3.3V", 0, False, True, "Hardware Reset", []),
        (8, "VSSA", "", "POWER", "0V", 0, False, True, "Analog Ground", []),
        (9, "VDDA", "", "POWER", "3.3V", 0, False, True, "Analog Supply", []),
        (10, "PA0", "PA0", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA0", ""), ("ADC", "ADC1", "ADC1_IN0", "Not 5V tolerant"), ("UART", "USART2", "USART2_CTS", ""), ("PWM", "TIM2", "TIM2_CH1", ""), ("TIMER", "TIM2", "TIM2_CH1", ""), ("EXTI", "EXTI", "EXTI0", "")]),
        (11, "PA1", "PA1", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA1", ""), ("ADC", "ADC1", "ADC1_IN1", "Not 5V tolerant"), ("UART", "USART2", "USART2_RTS", ""), ("PWM", "TIM2", "TIM2_CH2", ""), ("TIMER", "TIM2", "TIM2_CH2", ""), ("EXTI", "EXTI", "EXTI1", "")]),
        (12, "PA2", "PA2", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA2", ""), ("ADC", "ADC1", "ADC1_IN2", "Not 5V tolerant"), ("UART", "USART2", "USART2_TX", ""), ("PWM", "TIM2", "TIM2_CH3", ""), ("TIMER", "TIM2", "TIM2_CH3", "")]),
        (13, "PA3", "PA3", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA3", ""), ("ADC", "ADC1", "ADC1_IN3", "Not 5V tolerant"), ("UART", "USART2", "USART2_RX", ""), ("PWM", "TIM2", "TIM2_CH4", ""), ("TIMER", "TIM2", "TIM2_CH4", "")]),
        (14, "PA4", "PA4", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA4", ""), ("ADC", "ADC1", "ADC1_IN4", "Not 5V tolerant"), ("SPI", "SPI1", "SPI1_NSS", "")]),
        (15, "PA5", "PA5", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA5", ""), ("ADC", "ADC1", "ADC1_IN5", "Not 5V tolerant"), ("SPI", "SPI1", "SPI1_SCK", "")]),
        (16, "PA6", "PA6", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA6", ""), ("ADC", "ADC1", "ADC1_IN6", "Not 5V tolerant"), ("SPI", "SPI1", "SPI1_MISO", ""), ("PWM", "TIM3", "TIM3_CH1", ""), ("TIMER", "TIM3", "TIM3_CH1", "")]),
        (17, "PA7", "PA7", "PA", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PA7", ""), ("ADC", "ADC1", "ADC1_IN7", "Not 5V tolerant"), ("SPI", "SPI1", "SPI1_MOSI", ""), ("PWM", "TIM3", "TIM3_CH2", ""), ("TIMER", "TIM3", "TIM3_CH2", "")]),
        (18, "PB0", "PB0", "PB", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PB0", ""), ("ADC", "ADC1", "ADC1_IN8", "Not 5V tolerant"), ("PWM", "TIM3", "TIM3_CH3", ""), ("TIMER", "TIM3", "TIM3_CH3", "")]),
        (19, "PB1", "PB1", "PB", "3.3V", 20, False, False, "", [("GPIO", "GPIO", "PB1", ""), ("ADC", "ADC1", "ADC1_IN9", "Not 5V tolerant"), ("PWM", "TIM3", "TIM3_CH4", ""), ("TIMER", "TIM3", "TIM3_CH4", "")]),
        (20, "PB2", "PB2", "PB", "5V (FT)", 20, True, False, "", [("GPIO", "GPIO", "PB2", "BOOT1 pin"), ("BOOT", "BOOT", "BOOT1", "Boot mode selection")]),
        (21, "PB10", "PB10", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB10", ""), ("I2C", "I2C2", "I2C2_SCL", "Needs external pull-up"), ("UART", "USART3", "USART3_TX", "")]),
        (22, "PB11", "PB11", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB11", ""), ("I2C", "I2C2", "I2C2_SDA", "Needs external pull-up"), ("UART", "USART3", "USART3_RX", "")]),
        (23, "VSS_1", "", "POWER", "0V", 0, False, True, "Digital Ground", []),
        (24, "VDD_1", "", "POWER", "3.3V", 0, False, True, "Digital Supply", []),
        (25, "PB12", "PB12", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB12", ""), ("SPI", "SPI2", "SPI2_NSS", ""), ("I2C", "I2C2", "I2C2_SMBA", "")]),
        (26, "PB13", "PB13", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB13", ""), ("SPI", "SPI2", "SPI2_SCK", "")]),
        (27, "PB14", "PB14", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB14", ""), ("SPI", "SPI2", "SPI2_MISO", "")]),
        (28, "PB15", "PB15", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB15", ""), ("SPI", "SPI2", "SPI2_MOSI", "")]),
        (29, "PA8", "PA8", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA8", ""), ("PWM", "TIM1", "TIM1_CH1", ""), ("TIMER", "TIM1", "TIM1_CH1", "")]),
        (30, "PA9", "PA9", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA9", ""), ("UART", "USART1", "USART1_TX", ""), ("PWM", "TIM1", "TIM1_CH2", ""), ("TIMER", "TIM1", "TIM1_CH2", "")]),
        (31, "PA10", "PA10", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA10", ""), ("UART", "USART1", "USART1_RX", ""), ("PWM", "TIM1", "TIM1_CH3", ""), ("TIMER", "TIM1", "TIM1_CH3", "")]),
        (32, "PA11", "PA11", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA11", ""), ("USB", "USB", "USB_DM", "USB & CAN share SRAM"), ("CAN", "CAN1", "CAN_RX", "Conflicts with USB"), ("PWM", "TIM1", "TIM1_CH4", "")]),
        (33, "PA12", "PA12", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA12", ""), ("USB", "USB", "USB_DP", "USB & CAN share SRAM"), ("CAN", "CAN1", "CAN_TX", "Conflicts with USB")]),
        (34, "PA13", "PA13", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA13", "Disables SWDIO debug!"), ("BOOT", "SWD", "SWDIO", "Default ST-Link Debug")]),
        (35, "VSS_2", "", "POWER", "0V", 0, False, True, "Digital Ground", []),
        (36, "VDD_2", "", "POWER", "3.3V", 0, False, True, "Digital Supply", []),
        (37, "PA14", "PA14", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA14", "Disables SWCLK debug!"), ("BOOT", "SWD", "SWCLK", "Default ST-Link Debug")]),
        (38, "PA15", "PA15", "PA", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PA15", ""), ("SPI", "SPI1", "SPI1_NSS_REMAP", "JTAG JTDI default")]),
        (39, "PB3", "PB3", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB3", ""), ("SPI", "SPI1", "SPI1_SCK_REMAP", "JTDO default")]),
        (40, "PB4", "PB4", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB4", ""), ("SPI", "SPI1", "SPI1_MISO_REMAP", "NJTRST default")]),
        (41, "PB5", "PB5", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB5", ""), ("SPI", "SPI1", "SPI1_MOSI_REMAP", ""), ("I2C", "I2C1", "I2C1_SMBA", "")]),
        (42, "PB6", "PB6", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB6", ""), ("I2C", "I2C1", "I2C1_SCL", ""), ("UART", "USART1", "USART1_TX_REMAP", ""), ("PWM", "TIM4", "TIM4_CH1", ""), ("TIMER", "TIM4", "TIM4_CH1", "")]),
        (43, "PB7", "PB7", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB7", ""), ("I2C", "I2C1", "I2C1_SDA", ""), ("UART", "USART1", "USART1_RX_REMAP", ""), ("PWM", "TIM4", "TIM4_CH2", ""), ("TIMER", "TIM4", "TIM4_CH2", "")]),
        (44, "BOOT0", "", "CTRL", "3.3V", 0, True, True, "BOOT0 dedicated strapping pin", []),
        (45, "PB8", "PB8", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB8", ""), ("I2C", "I2C1", "I2C1_SCL_REMAP", ""), ("CAN", "CAN1", "CAN_RX_REMAP", ""), ("PWM", "TIM4", "TIM4_CH3", "")]),
        (46, "PB9", "PB9", "PB", "5V (FT)", 20, False, False, "", [("GPIO", "GPIO", "PB9", ""), ("I2C", "I2C1", "I2C1_SDA_REMAP", ""), ("CAN", "CAN1", "CAN_TX_REMAP", ""), ("PWM", "TIM4", "TIM4_CH4", "")]),
        (47, "VSS_3", "", "POWER", "0V", 0, False, True, "Digital Ground", []),
        (48, "VDD_3", "", "POWER", "3.3V", 0, False, True, "Digital Supply", []),
    ]
    formatted = []
    for pnum, pname, gpio, port, vtol, max_ma, strap, resv, rreason, periphs_list in raw:
        periphs = [
            {"type": t, "instance": inst, "signal": sig, "af": "AF0/Remap", "restrictions": rest}
            for t, inst, sig, rest in periphs_list
        ]
        if gpio and not resv:
            periphs.append({"type": "EXTI", "instance": "EXTI", "signal": f"EXTI_{gpio}", "af": "AFIO", "restrictions": "Only one port per EXTI line number"})
        formatted.append({
            "pin_number": pnum, "pin_name": pname, "gpio_name": gpio, "port": port,
            "default_function": periphs[0]["signal"] if periphs else rreason,
            "direction_capabilities": [] if resv else ["INPUT", "OUTPUT"],
            "voltage_tolerance": vtol, "max_current_ma": max_ma,
            "is_strapping": strap, "is_reserved": resv, "reserved_reason": rreason,
            "notes": f"{'5V tolerant (FT)' if 'FT' in vtol else '3.3V max ONLY'}; max {max_ma}mA",
            "peripherals": periphs,
        })
    return mcu, formatted


def _stm32f4_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "STM32F4",
        "name": "STM32F401CCU6 (UFQFPN48)",
        "family": "STM32F4",
        "manufacturer": "STMicroelectronics",
        "architecture": "ARM Cortex-M4F @ 84 MHz",
        "package": "UFQFPN48",
        "pin_count": 48,
        "flash_kb": 256,
        "sram_kb": 64,
        "core_voltage": "3.3V (1.7V-3.6V)",
        "io_voltage": "3.3V (FT pins 5V-tolerant)",
        "reference_manual_url": "https://www.st.com/resource/en/datasheet/stm32f401cc.pdf",
        "notes": "Cortex-M4 with FPU and AF0-AF15 multiplexer. USB OTG FS on PA11/PA12. SWD debug on PA13/PA14.",
    }
    # Reuse LQFP48-compatible core pin structure with STM32F401-specific AF updates (USART6, SPI3, I2C3)
    _, base_pins = _stm32f103_pins()
    for p in base_pins:
        if p["gpio_name"] == "PA11":
            p["peripherals"] = [
                {"type": "GPIO", "instance": "GPIO", "signal": "PA11", "af": "GPIO", "restrictions": ""},
                {"type": "USB", "instance": "USB_OTG_FS", "signal": "OTG_FS_DM", "af": "AF10", "restrictions": "Native USB FS"},
                {"type": "UART", "instance": "USART6", "signal": "USART6_TX", "af": "AF08", "restrictions": ""},
                {"type": "PWM", "instance": "TIM1", "signal": "TIM1_CH4", "af": "AF01", "restrictions": ""},
            ]
        elif p["gpio_name"] == "PA12":
            p["peripherals"] = [
                {"type": "GPIO", "instance": "GPIO", "signal": "PA12", "af": "GPIO", "restrictions": ""},
                {"type": "USB", "instance": "USB_OTG_FS", "signal": "OTG_FS_DP", "af": "AF10", "restrictions": "Native USB FS"},
                {"type": "UART", "instance": "USART6", "signal": "USART6_RX", "af": "AF08", "restrictions": ""},
            ]
        elif p["gpio_name"] == "PA8":
            p["peripherals"].append({"type": "I2C", "instance": "I2C3", "signal": "I2C3_SCL", "af": "AF04", "restrictions": ""})
        elif p["gpio_name"] == "PB4":
            p["peripherals"].append({"type": "I2C", "instance": "I2C3", "signal": "I2C3_SDA", "af": "AF09", "restrictions": ""})
        elif p["gpio_name"] == "PB3":
            p["peripherals"].append({"type": "SPI", "instance": "SPI3", "signal": "SPI3_SCK", "af": "AF06", "restrictions": ""})
    return mcu, base_pins


def _atmega328p_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "ATMEGA328P",
        "name": "ATmega328P-AU (TQFP32)",
        "family": "ATmega328P",
        "manufacturer": "Microchip Technology",
        "architecture": "8-bit AVR RISC @ 16/20 MHz",
        "package": "TQFP32",
        "pin_count": 32,
        "flash_kb": 32,
        "sram_kb": 2,
        "core_voltage": "5.0V (1.8V-5.5V)",
        "io_voltage": "5.0V",
        "reference_manual_url": "https://ww1.microchip.com/downloads/en/DeviceDoc/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf",
        "notes": "ADC6 and ADC7 on TQFP32 are analog-input ONLY (no digital GPIO). PC4/PC5 are hardware I2C (TWI). PB2-PB5 are hardware SPI.",
    }
    raw = [
        (1, "PD3", "PD3", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD3", ""), ("PWM", "TIMER2", "OC2B", ""), ("EXTI", "EXTI", "INT1", "")]),
        (2, "PD4", "PD4", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD4", "")]),
        (3, "GND_1", "", "POWER", True, "Ground", [], []),
        (4, "VCC_1", "", "POWER", True, "VCC Supply", [], []),
        (5, "GND_2", "", "POWER", True, "Ground", [], []),
        (6, "VCC_2", "", "POWER", True, "VCC Supply", [], []),
        (7, "PB6", "PB6", "PB", True, "XTAL1 (16 MHz crystal)", ["INPUT", "OUTPUT"], []),
        (8, "PB7", "PB7", "PB", True, "XTAL2 (16 MHz crystal)", ["INPUT", "OUTPUT"], []),
        (9, "PD5", "PD5", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD5", ""), ("PWM", "TIMER0", "OC0B", "")]),
        (10, "PD6", "PD6", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD6", ""), ("PWM", "TIMER0", "OC0A", "")]),
        (11, "PD7", "PD7", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD7", "")]),
        (12, "PB0", "PB0", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB0", ""), ("TIMER", "TIMER1", "ICP1", "")]),
        (13, "PB1", "PB1", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB1", ""), ("PWM", "TIMER1", "OC1A", ""), ("TIMER", "TIMER1", "OC1A", "")]),
        (14, "PB2", "PB2", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB2", ""), ("SPI", "SPI0", "SS", ""), ("PWM", "TIMER1", "OC1B", "")]),
        (15, "PB3", "PB3", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB3", ""), ("SPI", "SPI0", "MOSI", ""), ("PWM", "TIMER2", "OC2A", "")]),
        (16, "PB4", "PB4", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB4", ""), ("SPI", "SPI0", "MISO", "")]),
        (17, "PB5", "PB5", "PB", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PB5", ""), ("SPI", "SPI0", "SCK", "")]),
        (18, "AVCC", "", "POWER", True, "Analog VCC", [], []),
        (19, "ADC6", "ADC6", "ADC", False, "", ["INPUT"], [("ADC", "ADC0", "ADC6", "Analog input ONLY (no digital GPIO)")]),
        (20, "AREF", "", "POWER", True, "ADC Reference", [], []),
        (21, "GND_3", "", "POWER", True, "Analog Ground", [], []),
        (22, "ADC7", "ADC7", "ADC", False, "", ["INPUT"], [("ADC", "ADC0", "ADC7", "Analog input ONLY (no digital GPIO)")]),
        (23, "PC0", "PC0", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC0", ""), ("ADC", "ADC0", "ADC0", "")]),
        (24, "PC1", "PC1", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC1", ""), ("ADC", "ADC0", "ADC1", "")]),
        (25, "PC2", "PC2", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC2", ""), ("ADC", "ADC0", "ADC2", "")]),
        (26, "PC3", "PC3", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC3", ""), ("ADC", "ADC0", "ADC3", "")]),
        (27, "PC4", "PC4", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC4", ""), ("ADC", "ADC0", "ADC4", ""), ("I2C", "TWI0", "SDA", "")]),
        (28, "PC5", "PC5", "PC", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PC5", ""), ("ADC", "ADC0", "ADC5", ""), ("I2C", "TWI0", "SCL", "")]),
        (29, "PC6", "PC6", "PC", True, "RESET (Active Low; fuse needed to disable)", ["INPUT"], [("BOOT", "RESET", "RESET", "ISP programming reset")]),
        (30, "PD0", "PD0", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD0", ""), ("UART", "USART0", "RXD", "Shared with USB-Serial bootloader")]),
        (31, "PD1", "PD1", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD1", ""), ("UART", "USART0", "TXD", "Shared with USB-Serial bootloader")]),
        (32, "PD2", "PD2", "PD", False, "", ["INPUT", "OUTPUT"], [("GPIO", "GPIO", "PD2", ""), ("EXTI", "EXTI", "INT0", "")]),
    ]
    formatted = []
    for pnum, pname, gpio, port, resv, rreason, dirs, per_list in raw:
        periphs = [{"type": t, "instance": inst, "signal": sig, "af": "AVR Mux", "restrictions": rest} for t, inst, sig, rest in per_list]
        formatted.append({
            "pin_number": pnum, "pin_name": pname, "gpio_name": gpio, "port": port,
            "default_function": periphs[0]["signal"] if periphs else rreason,
            "direction_capabilities": dirs, "voltage_tolerance": "5.0V", "max_current_ma": 0 if resv else 40,
            "is_strapping": False, "is_reserved": resv, "reserved_reason": rreason,
            "notes": "Analog input only" if pname in ("ADC6", "ADC7") else rreason,
            "peripherals": periphs,
        })
    return mcu, formatted


def _rp2040_pins() -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    mcu = {
        "code": "RP2040",
        "name": "Raspberry Pi RP2040 (Pico GP0-GP29)",
        "family": "RP2040",
        "manufacturer": "Raspberry Pi Ltd",
        "architecture": "Dual ARM Cortex-M0+ @ 133 MHz + 8 PIO State Machines",
        "package": "QFN-56 (Pico 40-Pin Header)",
        "pin_count": 30,
        "flash_kb": 2048,
        "sram_kb": 264,
        "core_voltage": "1.1V (Core) / 3.3V (IO)",
        "io_voltage": "3.3V (NOT 5V tolerant)",
        "reference_manual_url": "https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf",
        "notes": "Only GP26-GP29 support ADC0-ADC3. Peripherals follow strict 4-pin repeating mux slices (UART0/1, SPI0/1, I2C0/1, PWM0-7 A/B).",
    }
    formatted = []
    for gp in range(30):
        # Exact RP2040 Table 2 GPIO function mapping!
        pwm_slice = (gp // 2) % 8
        pwm_ch = "A" if gp % 2 == 0 else "B"
        i2c_inst = "I2C0" if (gp % 4) in (0, 1) else "I2C1"
        i2c_sig = "SDA" if gp % 2 == 0 else "SCL"
        spi_inst = "SPI0" if ((gp // 4) % 2 == 0) else "SPI1"
        spi_sigs = ["RX (MISO)", "CSn", "SCK", "TX (MOSI)"]
        spi_sig = spi_sigs[gp % 4]

        uart_map = {
            0: ("UART0", "TX"), 1: ("UART0", "RX"),
            4: ("UART1", "TX"), 5: ("UART1", "RX"),
            8: ("UART1", "TX"), 9: ("UART1", "RX"),
            12: ("UART0", "TX"), 13: ("UART0", "RX"),
            16: ("UART0", "TX"), 17: ("UART0", "RX"),
            20: ("UART1", "TX"), 21: ("UART1", "RX"),
            24: ("UART1", "TX"), 25: ("UART1", "RX"),
            28: ("UART0", "TX"), 29: ("UART0", "RX"),
        }
        periphs = [
            {"type": "GPIO", "instance": "SIO", "signal": f"GP{gp}", "af": "F5 (SIO)", "restrictions": ""},
            {"type": "EXTI", "instance": "SIO", "signal": f"INT_GP{gp}", "af": "F5 (SIO)", "restrictions": ""},
            {"type": "PWM", "instance": f"PWM{pwm_slice}", "signal": f"PWM{pwm_slice}_{pwm_ch}", "af": "F4 (PWM)", "restrictions": f"Shares PWM slice {pwm_slice} frequency with GP{gp ^ 1}"},
            {"type": "I2C", "instance": i2c_inst, "signal": f"{i2c_inst}_{i2c_sig}", "af": "F3 (I2C)", "restrictions": ""},
            {"type": "SPI", "instance": spi_inst, "signal": f"{spi_inst}_{spi_sig}", "af": "F1 (SPI)", "restrictions": ""},
        ]
        if gp in uart_map:
            u_inst, u_dir = uart_map[gp]
            periphs.append({"type": "UART", "instance": u_inst, "signal": f"{u_inst}_{u_dir}", "af": "F2 (UART)", "restrictions": ""})
        if gp in (26, 27, 28, 29):
            periphs.append({"type": "ADC", "instance": "ADC0", "signal": f"ADC{gp - 26}", "af": "Analog", "restrictions": "12-bit SAR ADC"})

        formatted.append({
            "pin_number": gp + 1, "pin_name": f"GP{gp}", "gpio_name": f"GP{gp}", "port": "BANK0",
            "default_function": f"GP{gp} / PWM{pwm_slice}_{pwm_ch}",
            "direction_capabilities": ["INPUT", "OUTPUT"], "voltage_tolerance": "3.3V", "max_current_ma": 12,
            "is_strapping": False, "is_reserved": False, "reserved_reason": "",
            "notes": f"PWM Slice {pwm_slice}{pwm_ch}; {i2c_inst}_{i2c_sig}; {spi_inst}_{spi_sig}",
            "peripherals": periphs,
        })
    return mcu, formatted


def seed_mcu_database(db: Session) -> None:
    builders = [
        _esp32_pins,
        _esp32_s3_pins,
        _stm32f103_pins,
        _stm32f4_pins,
        _atmega328p_pins,
        _rp2040_pins,
    ]
    for builder in builders:
        mcu_data, pins_data = builder()
        existing = db.query(MCUModel).filter(MCUModel.code == mcu_data["code"]).first()
        if existing:
            continue
        mcu = MCUModel(**mcu_data)
        db.add(mcu)
        db.flush()
        for p_info in pins_data:
            periphs = p_info.pop("peripherals", [])
            pin = MCUPin(mcu_id=mcu.id, **p_info)
            db.add(pin)
            db.flush()
            for pm in periphs:
                db.add(PeripheralMapping(
                    mcu_id=mcu.id,
                    pin_id=pin.id,
                    peripheral_type=pm["type"],
                    peripheral_instance=pm["instance"],
                    signal_name=pm["signal"],
                    alternate_function=pm["af"],
                    restrictions=pm["restrictions"],
                ))
    db.commit()


def validate_pin_assignments(
    mcu: MCUModel,
    pins: List[MCUPin],
    mappings: List[PeripheralMapping],
    requested: List[Dict[str, Any]],
    options: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Validates requested pin assignments against verified MCU hardware constraints.
    requested item: {pin_number, peripheral_type, peripheral_instance, signal_name, direction, external_voltage_v}
    """
    options = options or {}
    wifi_enabled = bool(options.get("wifi_enabled", mcu.family in ("ESP32", "ESP32-S3")))
    usb_enabled = bool(options.get("usb_enabled", False))
    swd_enabled = bool(options.get("swd_enabled", True))

    pin_by_num = {p.pin_number: p for p in pins}
    map_by_pin: Dict[int, List[PeripheralMapping]] = {}
    for m in mappings:
        map_by_pin.setdefault(m.pin_id, []).append(m)

    # Track duplicate pin usage, peripheral signal collisions, PWM slices, EXTI lines, USB/CAN
    pin_usage_count: Dict[int, int] = {}
    signal_usage: Dict[str, List[int]] = {}
    pwm_slices_used: Dict[str, List[int]] = {}
    exti_line_usage: Dict[str, List[int]] = {}
    can_used = False
    usb_used = usb_enabled

    for req in requested:
        pnum = int(req["pin_number"])
        pin_usage_count[pnum] = pin_usage_count.get(pnum, 0) + 1
        sig_key = f"{req.get('peripheral_instance','')}:{req.get('signal_name','')}"
        signal_usage.setdefault(sig_key, []).append(pnum)
        if req.get("peripheral_type") == "CAN":
            can_used = True
        if req.get("peripheral_type") == "USB":
            usb_used = True
        if req.get("peripheral_type") == "PWM" and mcu.code == "RP2040":
            inst = req.get("peripheral_instance", "")
            pwm_slices_used.setdefault(inst, []).append(pnum)
        if req.get("peripheral_type") == "EXTI" and mcu.family in ("STM32F103", "STM32F4"):
            pin_obj = pin_by_num.get(pnum)
            if pin_obj and pin_obj.gpio_name:
                digits = "".join(ch for ch in pin_obj.gpio_name if ch.isdigit())
                if digits:
                    exti_line_usage.setdefault(digits, []).append(pnum)

    results: List[Dict[str, Any]] = []
    counts = {"green": 0, "yellow": 0, "red": 0}

    for req in requested:
        pnum = int(req["pin_number"])
        ptype = str(req.get("peripheral_type", "GPIO")).upper()
        pinst = str(req.get("peripheral_instance", ""))
        psig = str(req.get("signal_name", ""))
        direction = str(req.get("direction", "BIDIR")).upper()
        ext_v = req.get("external_voltage_v")

        pin = pin_by_num.get(pnum)
        if not pin:
            results.append({**req, "status": "RED", "issues": ["Pin number does not exist on selected MCU"], "suggestions": []})
            counts["red"] += 1
            continue

        conflicts: List[str] = []
        warnings: List[str] = []

        if pin.is_reserved:
            conflicts.append(f"Pin {pin.pin_name} is hardware-reserved ({pin.reserved_reason}).")

        if pin_usage_count.get(pnum, 0) > 1:
            conflicts.append(f"Multiple peripherals assigned to physical pin {pin.pin_name} (#{pnum}).")

        if direction == "OUTPUT" and "OUTPUT" not in (pin.direction_capabilities or []):
            conflicts.append(f"{pin.pin_name} ({pin.gpio_name}) is INPUT-ONLY and cannot drive OUTPUT.")

        # Verify peripheral capability exists on this pin
        pin_maps = map_by_pin.get(pin.id, [])
        allowed = any(
            pm.peripheral_type == ptype and (not pinst or pm.peripheral_instance == pinst or pm.signal_name == psig)
            for pm in pin_maps
        )
        if not pin.is_reserved and not allowed:
            conflicts.append(f"Pin {pin.pin_name} does not support {ptype} ({pinst} {psig}) in hardware mux.")

        # Duplicate same signal on two pins (non-GPIO; include STM32 hardware timer channels)
        sig_key = f"{pinst}:{psig}"
        is_fixed_timer_ch = ptype in ("PWM", "TIMER") and mcu.family in ("STM32F103", "STM32F4", "ATmega328P")
        if (ptype not in ("GPIO", "EXTI", "PWM", "TIMER") or is_fixed_timer_ch) and len(signal_usage.get(sig_key, [])) > 1:
            conflicts.append(f"Peripheral signal {pinst} {psig} assigned to multiple pins.")

        if ptype == "EXTI" and mcu.family in ("STM32F103", "STM32F4") and pin.gpio_name:
            exti_num = "".join(ch for ch in pin.gpio_name if ch.isdigit())
            if exti_num and len(exti_line_usage.get(exti_num, [])) > 1:
                conflicts.append(f"STM32 EXTI line EXTI{exti_num} can only be mapped to one GPIO port at a time.")

        # Voltage tolerance check
        if ext_v is not None and float(ext_v) > 3.6 and "5V" not in pin.voltage_tolerance:
            conflicts.append(f"External voltage {ext_v}V exceeds {pin.voltage_tolerance} rating on {pin.pin_name} (requires level shifter!).")

        # MCU-specific rules
        if pin.is_strapping:
            warnings.append(f"Boot-strapping pin ({pin.notes or 'check boot logic level'}).")

        if mcu.family in ("ESP32", "ESP32-S3"):
            if ptype == "ADC" and pinst == "ADC2" and wifi_enabled:
                conflicts.append("ESP32 ADC2 cannot be used simultaneously with Wi-Fi; use an ADC1 pin.")
            if pin.gpio_name in ("GPIO1", "GPIO3", "GPIO43", "GPIO44"):
                warnings.append("Shared with UART0 programming/debug console.")
            if mcu.code == "ESP32-S3" and pin.gpio_name in ("GPIO19", "GPIO20") and usb_enabled and ptype != "USB":
                conflicts.append("GPIO19/GPIO20 reserved for native USB OTG when USB is enabled.")

        if mcu.family in ("STM32F103", "STM32F4"):
            if swd_enabled and pin.gpio_name in ("PA13", "PA14") and ptype != "BOOT":
                warnings.append("Reassigning PA13/PA14 disables SWD ST-Link debugging.")
            if pin.gpio_name in ("PC13", "PC14", "PC15"):
                warnings.append("Low-current backup domain pin (3 mA max sink/source).")
            if mcu.code == "STM32F103" and can_used and usb_used:
                conflicts.append("STM32F103 USB and CAN1 share packet buffer SRAM and PA11/PA12 and cannot operate simultaneously.")

        if mcu.code == "RP2040" and ptype == "PWM" and len(pwm_slices_used.get(pinst, [])) > 1:
            warnings.append(f"RP2040 {pinst} channels A and B share the same hardware counter frequency.")

        # Suggest alternative pins if conflict or warning
        suggestions: List[str] = []
        if conflicts:
            assigned_nums = set(pin_usage_count.keys())
            for candidate_pin in pins:
                if candidate_pin.pin_number in assigned_nums or candidate_pin.is_reserved:
                    continue
                if direction == "OUTPUT" and "OUTPUT" not in (candidate_pin.direction_capabilities or []):
                    continue
                c_maps = map_by_pin.get(candidate_pin.id, [])
                if any(
                    pm.peripheral_type == ptype
                    and not (mcu.family in ("ESP32", "ESP32-S3") and ptype == "ADC" and pm.peripheral_instance == "ADC2" and wifi_enabled)
                    for pm in c_maps
                ):
                    suggestions.append(f"Pin {candidate_pin.pin_number} ({candidate_pin.pin_name})")
                    if len(suggestions) >= 4:
                        break

        status = "RED" if conflicts else "YELLOW" if warnings else "GREEN"
        counts[status.lower()] += 1
        results.append({
            "pin_number": pnum,
            "pin_name": pin.pin_name,
            "gpio_name": pin.gpio_name,
            "peripheral_type": ptype,
            "peripheral_instance": pinst,
            "signal_name": psig,
            "direction": direction,
            "status": status,
            "issues": conflicts + warnings,
            "suggestions": suggestions,
        })

    return {
        "mcu_code": mcu.code,
        "mcu_name": mcu.name,
        "summary": counts,
        "has_conflicts": counts["red"] > 0,
        "assignments": results,
    }
