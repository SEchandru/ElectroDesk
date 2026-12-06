import { getConfig } from "../config.js";
import { insert, queryOne } from "../db/database.js";

export const INDIAN_SUPPLIERS: Array<[string, string, (q: string) => string]> = [
  ["Mouser India", "IN", (q) => `https://www.mouser.in/c/?q=${encodeURIComponent(q)}`],
  ["DigiKey India", "IN", (q) => `https://www.digikey.in/en/products/result?keywords=${encodeURIComponent(q)}`],
  ["element14 India", "IN", (q) => `https://in.element14.com/search?st=${encodeURIComponent(q)}`],
  ["RS India", "IN", (q) => `https://in.rsdelivers.com/search?q=${encodeURIComponent(q)}`],
  ["Robu.in", "IN", (q) => `https://robu.in/?s=${encodeURIComponent(q)}&post_type=product`],
  ["ElectronicsComp", "IN", (q) => `https://www.electronicscomp.com/index.php?route=product/search&search=${encodeURIComponent(q)}`],
];

export const VERIFIED_CATALOG: Array<Record<string, any>> = [
  {
    part_number: "ESP32-WROOM-32",
    manufacturer_name: "Espressif Systems",
    name: "Wi-Fi + BLE MCU Module (4MB Flash)",
    category: "Wireless MCU Module",
    package: "Module-38 (18x25.5mm)",
    description: "Dual-core Xtensa LX6 240MHz Wi-Fi 802.11b/g/n and Bluetooth 4.2 BR/EDR + BLE module with 4MB SPI flash and PCB antenna.",
    datasheet_url: "https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 3.0, vin_max_v: 3.6, vout_v: null, max_current_ma: 500, temp_min_c: -40, temp_max_c: 85, interfaces: ["UART", "SPI", "I2C", "PWM", "ADC", "Wi-Fi", "BLE"], flash_mb: 4, sram_kb: 520, clock_mhz: 240 },
    pinout: [
      { pin: 1, name: "GND", func: "POWER_GND" }, { pin: 2, name: "3V3", func: "POWER_VCC" },
      { pin: 3, name: "EN", func: "RESET_EN" }, { pin: 4, name: "SENSOR_VP", func: "ADC1_CH0_IN" },
      { pin: 25, name: "IO0", func: "BOOT_GPIO0" }, { pin: 33, name: "IO21", func: "I2C_SDA" },
      { pin: 34, name: "RXD0", func: "UART0_RX" }, { pin: 35, name: "TXD0", func: "UART0_TX" },
      { pin: 36, name: "IO22", func: "I2C_SCL" }, { pin: 38, name: "GND", func: "POWER_GND" },
    ],
  },
  {
    part_number: "ESP32-S3-WROOM-1",
    manufacturer_name: "Espressif Systems",
    name: "Wi-Fi + BLE 5.0 MCU Module (LX7 + USB OTG)",
    category: "Wireless MCU Module",
    package: "Module-41 (18x25.5mm)",
    description: "Dual-core Xtensa LX7 240MHz Wi-Fi + BLE 5.0 module with vector AI instructions and native USB OTG.",
    datasheet_url: "https://www.espressif.com/sites/default/files/documentation/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 3.0, vin_max_v: 3.6, max_current_ma: 500, temp_min_c: -40, temp_max_c: 85, interfaces: ["UART", "SPI", "I2C", "USB", "PWM", "ADC", "Wi-Fi", "BLE 5"], flash_mb: 8, sram_kb: 512, clock_mhz: 240 },
    pinout: [
      { pin: 1, name: "GND", func: "POWER_GND" }, { pin: 2, name: "3V3", func: "POWER_VCC" },
      { pin: 3, name: "EN", func: "RESET_EN" }, { pin: 13, name: "IO19", func: "USB_DM" },
      { pin: 14, name: "IO20", func: "USB_DP" }, { pin: 27, name: "IO0", func: "BOOT_GPIO0" },
    ],
  },
  {
    part_number: "AMS1117-3.3",
    manufacturer_name: "Advanced Monolithic Systems",
    name: "1A Low Dropout Fixed 3.3V Linear Regulator",
    category: "Voltage Regulator",
    package: "SOT-223",
    description: "1A 3.3V fixed LDO linear voltage regulator; SOT-223 pinout: Pin 1 GND/ADJ, Pin 2 VOUT (+Tab), Pin 3 VIN.",
    datasheet_url: "http://www.advanced-monolithic.com/pdf/ds1117.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.75, vin_max_v: 15.0, vout_v: 3.3, max_current_ma: 1000, dropout_v: 1.1, iq_ma: 5.0, temp_min_c: -40, temp_max_c: 125, r_theta_ja: 90 },
    pinout: [
      { pin: 1, name: "ADJ/GND", func: "GND" }, { pin: 2, name: "VOUT", func: "VOUT" },
      { pin: 3, name: "VIN", func: "VIN" }, { pin: 4, name: "TAB", func: "VOUT" },
    ],
  },
  {
    part_number: "LM1117IMPX-3.3",
    manufacturer_name: "Texas Instruments",
    name: "800mA Low-Dropout Fixed 3.3V Linear Regulator",
    category: "Voltage Regulator",
    package: "SOT-223",
    description: "800mA 3.3V LDO regulator with thermal shutdown and current limit; same SOT-223 pinout as AMS1117-3.3 (check output cap ESR).",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/lm1117.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.75, vin_max_v: 15.0, vout_v: 3.3, max_current_ma: 800, dropout_v: 1.2, iq_ma: 5.0, temp_min_c: -40, temp_max_c: 125, r_theta_ja: 62 },
    pinout: [
      { pin: 1, name: "ADJ/GND", func: "GND" }, { pin: 2, name: "VOUT", func: "VOUT" },
      { pin: 3, name: "VIN", func: "VIN" }, { pin: 4, name: "TAB", func: "VOUT" },
    ],
  },
  {
    part_number: "NCP1117ST33T3G",
    manufacturer_name: "onsemi",
    name: "1A 3.3V Positive Fixed LDO Regulator",
    category: "Voltage Regulator",
    package: "SOT-223",
    description: "1A 3.3V LDO regulator; pin-for-pin SOT-223 compatible with AMS1117-3.3 with 18V max input.",
    datasheet_url: "https://www.onsemi.com/pdf/datasheet/ncp1117-d.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.7, vin_max_v: 20.0, vout_v: 3.3, max_current_ma: 1000, dropout_v: 1.15, iq_ma: 5.0, temp_min_c: -40, temp_max_c: 125, r_theta_ja: 85 },
    pinout: [
      { pin: 1, name: "ADJ/GND", func: "GND" }, { pin: 2, name: "VOUT", func: "VOUT" },
      { pin: 3, name: "VIN", func: "VIN" }, { pin: 4, name: "TAB", func: "VOUT" },
    ],
  },
  {
    part_number: "AP2112K-3.3",
    manufacturer_name: "Diodes Incorporated",
    name: "600mA CMOS LDO Regulator (Low Dropout, Low Iq)",
    category: "Voltage Regulator",
    package: "SOT-23-5",
    description: "600mA 3.3V ultra-low dropout (250mV) CMOS LDO with Enable pin and 55uA quiescent current.",
    datasheet_url: "https://www.diodes.com/assets/Datasheets/AP2112.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.5, vin_max_v: 6.0, vout_v: 3.3, max_current_ma: 600, dropout_v: 0.25, iq_ma: 0.055, temp_min_c: -40, temp_max_c: 85 },
    pinout: [
      { pin: 1, name: "VIN", func: "VIN" }, { pin: 2, name: "GND", func: "GND" },
      { pin: 3, name: "EN", func: "ENABLE" }, { pin: 4, name: "NC", func: "NC" },
      { pin: 5, name: "VOUT", func: "VOUT" },
    ],
  },
  {
    part_number: "MCP1700-3302E",
    manufacturer_name: "Microchip Technology",
    name: "250mA Low Quiescent Current 3.3V LDO",
    category: "Voltage Regulator",
    package: "SOT-23-3",
    description: "1.6uA quiescent current 250mA 3.3V LDO ideal for battery-powered IoT sensors.",
    datasheet_url: "https://ww1.microchip.com/downloads/en/DeviceDoc/MCP1700-Low-Quiescent-Current-LDO-20001826F.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.3, vin_max_v: 6.0, vout_v: 3.3, max_current_ma: 250, dropout_v: 0.178, iq_ma: 0.0016, temp_min_c: -40, temp_max_c: 125 },
    pinout: [
      { pin: 1, name: "GND", func: "GND" }, { pin: 2, name: "VOUT", func: "VOUT" }, { pin: 3, name: "VIN", func: "VIN" },
    ],
  },
  {
    part_number: "LM2596",
    manufacturer_name: "Texas Instruments",
    name: "3A 150kHz Step-Down Buck Switching Regulator",
    category: "Voltage Regulator",
    package: "TO-263-5 (D2PAK)",
    description: "SIMPLE SWITCHER 4.5V-40V input, 3A step-down buck converter IC.",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/lm2596.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.5, vin_max_v: 40.0, vout_v: 3.3, max_current_ma: 3000, switching_khz: 150, temp_min_c: -40, temp_max_c: 125 },
    pinout: [
      { pin: 1, name: "VIN", func: "VIN" }, { pin: 2, name: "OUT", func: "SW_OUT" },
      { pin: 3, name: "GND", func: "GND" }, { pin: 4, name: "FB", func: "FEEDBACK" },
      { pin: 5, name: "ON/OFF", func: "ENABLE" },
    ],
  },
  {
    part_number: "XL4015",
    manufacturer_name: "XLSEMI",
    name: "5A 180kHz 36V Buck DC-DC Converter",
    category: "Voltage Regulator",
    package: "TO-263-5",
    description: "5A 180kHz PWM buck converter; higher current alternative to LM2596 with modified feedback/passive design.",
    datasheet_url: "http://www.xlsemi.com/datasheet/XL4015%20datasheet.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 8.0, vin_max_v: 36.0, vout_v: 1.25, max_current_ma: 5000, switching_khz: 180, temp_min_c: -40, temp_max_c: 125 },
    pinout: [
      { pin: 1, name: "GND", func: "GND" }, { pin: 2, name: "FB", func: "FEEDBACK" },
      { pin: 3, name: "SW", func: "SW_OUT" }, { pin: 4, name: "SW", func: "SW_OUT" },
      { pin: 5, name: "VIN", func: "VIN" },
    ],
  },
  {
    part_number: "IRLZ44N",
    manufacturer_name: "Infineon Technologies",
    name: "55V 47A Logic-Level N-Channel Power MOSFET",
    category: "MOSFET",
    package: "TO-220AB",
    description: "Logic-level N-channel HEXFET MOSFET; RDS(on)=22mOhm @ VGS=10V, 25mOhm @ VGS=5V.",
    datasheet_url: "https://www.infineon.com/dgdl/Infineon-IRLZ44N-DataSheet-v01_01-EN.pdf",
    lifecycle_status: "Active",
    specs: { vds_max_v: 55, id_max_a: 47, rds_on_mohm: 22, vgs_th_v: 2.0, qg_nc: 48, pd_w: 110, temp_min_c: -55, temp_max_c: 175 },
    pinout: [
      { pin: 1, name: "G", func: "GATE" }, { pin: 2, name: "D", func: "DRAIN" }, { pin: 3, name: "S", func: "SOURCE" },
    ],
  },
  {
    part_number: "IRL540N",
    manufacturer_name: "Infineon Technologies",
    name: "100V 36A Logic-Level N-Channel Power MOSFET",
    category: "MOSFET",
    package: "TO-220AB",
    description: "100V logic-level N-channel MOSFET, pin-compatible TO-220 GDS with higher VDS rating and slightly higher RDS(on)=44mOhm.",
    datasheet_url: "https://www.infineon.com/dgdl/irl540npbf.pdf",
    lifecycle_status: "Active",
    specs: { vds_max_v: 100, id_max_a: 36, rds_on_mohm: 44, vgs_th_v: 2.0, qg_nc: 74, pd_w: 140, temp_min_c: -55, temp_max_c: 175 },
    pinout: [
      { pin: 1, name: "G", func: "GATE" }, { pin: 2, name: "D", func: "DRAIN" }, { pin: 3, name: "S", func: "SOURCE" },
    ],
  },
  {
    part_number: "STP55NF06L",
    manufacturer_name: "STMicroelectronics",
    name: "60V 55A Logic-Level N-Channel Power MOSFET",
    category: "MOSFET",
    package: "TO-220",
    description: "60V 55A logic-level N-channel STripFET MOSFET with RDS(on) < 20mOhm and TO-220 GDS pinout.",
    datasheet_url: "https://www.st.com/resource/en/datasheet/stp55nf06l.pdf",
    lifecycle_status: "Active",
    specs: { vds_max_v: 60, id_max_a: 55, rds_on_mohm: 18, vgs_th_v: 1.8, qg_nc: 39, pd_w: 95, temp_min_c: -55, temp_max_c: 175 },
    pinout: [
      { pin: 1, name: "G", func: "GATE" }, { pin: 2, name: "D", func: "DRAIN" }, { pin: 3, name: "S", func: "SOURCE" },
    ],
  },
  {
    part_number: "STM32F103C8T6",
    manufacturer_name: "STMicroelectronics",
    name: "ARM Cortex-M3 72MHz 64KB Flash MCU",
    category: "Microcontroller",
    package: "LQFP48",
    description: "Mainstream Performance line ARM Cortex-M3 MCU with 64KB Flash, 20KB SRAM, USB, CAN, 2xI2C, 2xSPI, 3xUSART.",
    datasheet_url: "https://www.st.com/resource/en/datasheet/stm32f103c8.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.0, vin_max_v: 3.6, clock_mhz: 72, flash_kb: 64, sram_kb: 20, temp_min_c: -40, temp_max_c: 85, interfaces: ["USART", "SPI", "I2C", "USB", "CAN", "ADC", "PWM"] },
    pinout: [
      { pin: 1, name: "VBAT", func: "POWER_VBAT" }, { pin: 7, name: "NRST", func: "RESET" },
      { pin: 30, name: "PA9", func: "USART1_TX" }, { pin: 31, name: "PA10", func: "USART1_RX" },
      { pin: 34, name: "PA13", func: "SWDIO" }, { pin: 37, name: "PA14", func: "SWCLK" },
    ],
  },
  {
    part_number: "GD32F103C8T6",
    manufacturer_name: "GigaDevice",
    name: "ARM Cortex-M3 108MHz 64KB Flash MCU",
    category: "Microcontroller",
    package: "LQFP48",
    description: "Pin-compatible LQFP48 Cortex-M3 MCU running up to 108MHz (note flash wait states & ADC timing differences vs STM32F103C8T6).",
    datasheet_url: "https://www.gigadevice.com/datasheet/gd32f103xx-datasheet/",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.6, vin_max_v: 3.6, clock_mhz: 108, flash_kb: 64, sram_kb: 20, temp_min_c: -40, temp_max_c: 85, interfaces: ["USART", "SPI", "I2C", "USB", "CAN", "ADC", "PWM"] },
    pinout: [
      { pin: 1, name: "VBAT", func: "POWER_VBAT" }, { pin: 7, name: "NRST", func: "RESET" },
      { pin: 30, name: "PA9", func: "USART1_TX" }, { pin: 31, name: "PA10", func: "USART1_RX" },
      { pin: 34, name: "PA13", func: "SWDIO" }, { pin: 37, name: "PA14", func: "SWCLK" },
    ],
  },
  {
    part_number: "TP4056",
    manufacturer_name: "NanJing Top Power ASIC",
    name: "1A Standalone Linear Li-Ion Battery Charger",
    category: "Battery Management",
    package: "SOP-8-EP",
    description: "Constant-current/constant-voltage linear charger for single-cell Li-Ion batteries with thermal feedback.",
    datasheet_url: "https://dlnmh9ip6v2uc.cloudfront.net/datasheets/Prototyping/TP4056.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.0, vin_max_v: 8.0, vout_v: 4.2, max_current_ma: 1000, temp_min_c: -40, temp_max_c: 85 },
    pinout: [
      { pin: 1, name: "TEMP", func: "NTC_TEMP" }, { pin: 2, name: "PROG", func: "CHARGE_CURRENT_PROG" },
      { pin: 3, name: "GND", func: "GND" }, { pin: 4, name: "VCC", func: "VIN" },
      { pin: 5, name: "BAT", func: "VBAT" }, { pin: 6, name: "STDBY", func: "STAT_DONE" },
      { pin: 7, name: "CHRG", func: "STAT_CHRG" }, { pin: 8, name: "CE", func: "CHIP_ENABLE" },
    ],
  },
  {
    part_number: "MCP2551-I/SN",
    manufacturer_name: "Microchip Technology",
    name: "High-Speed CAN Transceiver (Legacy)",
    category: "Interface IC",
    package: "SOIC-8",
    description: "Legacy 5V CAN transceiver; NRND for new designs, superseded by MCP2561/MCP2562 or TJA1051.",
    datasheet_url: "https://ww1.microchip.com/downloads/en/DeviceDoc/20001667G.pdf",
    lifecycle_status: "NRND",
    specs: { vin_min_v: 4.5, vin_max_v: 5.5, temp_min_c: -40, temp_max_c: 85, interfaces: ["CAN"] },
    pinout: [
      { pin: 1, name: "TXD", func: "CAN_TXD" }, { pin: 2, name: "VSS", func: "GND" },
      { pin: 3, name: "VDD", func: "VCC" }, { pin: 4, name: "RXD", func: "CAN_RXD" },
      { pin: 5, name: "VREF", func: "VREF" }, { pin: 6, name: "CANL", func: "CANL" },
      { pin: 7, name: "CANH", func: "CANH" }, { pin: 8, name: "RS", func: "SLOPE_CTRL" },
    ],
  },
  {
    part_number: "MCP2561-E/SN",
    manufacturer_name: "Microchip Technology",
    name: "High-Speed CAN Transceiver with Standby",
    category: "Interface IC",
    package: "SOIC-8",
    description: "Modern drop-in upgrade for MCP2551 with lower standby current (note Pin 5 is SPLIT instead of VREF, Pin 8 is STBY).",
    datasheet_url: "https://ww1.microchip.com/downloads/en/DeviceDoc/20005167C.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.5, vin_max_v: 5.5, temp_min_c: -40, temp_max_c: 125, interfaces: ["CAN"] },
    pinout: [
      { pin: 1, name: "TXD", func: "CAN_TXD" }, { pin: 2, name: "VSS", func: "GND" },
      { pin: 3, name: "VDD", func: "VCC" }, { pin: 4, name: "RXD", func: "CAN_RXD" },
      { pin: 5, name: "SPLIT", func: "COMMON_MODE_SPLIT" }, { pin: 6, name: "CANL", func: "CANL" },
      { pin: 7, name: "CANH", func: "CANH" }, { pin: 8, name: "STBY", func: "STANDBY" },
    ],
  },
  {
    part_number: "DS1307ZN+",
    manufacturer_name: "Analog Devices / Maxim",
    name: "64 x 8 Serial I2C Real-Time Clock",
    category: "Clock & Timing",
    package: "SOIC-8",
    description: "5V I2C RTC requiring external 32.768kHz crystal; NRND/not recommended vs temperature-compensated DS3231.",
    datasheet_url: "https://www.analog.com/media/en/technical-documentation/data-sheets/DS1307.pdf",
    lifecycle_status: "NRND",
    specs: { vin_min_v: 4.5, vin_max_v: 5.5, temp_min_c: -40, temp_max_c: 85, interfaces: ["I2C"] },
    pinout: [
      { pin: 1, name: "X1", func: "XTAL1" }, { pin: 2, name: "X2", func: "XTAL2" },
      { pin: 3, name: "VBAT", func: "VBAT" }, { pin: 4, name: "GND", func: "GND" },
      { pin: 5, name: "SDA", func: "I2C_SDA" }, { pin: 6, name: "SCL", func: "I2C_SCL" },
      { pin: 7, name: "SQW/OUT", func: "SQW" }, { pin: 8, name: "VCC", func: "VCC" },
    ],
  },
  {
    part_number: "DS3231SN#",
    manufacturer_name: "Analog Devices / Maxim",
    name: "Extremely Accurate I2C RTC with Integrated TCXO",
    category: "Clock & Timing",
    package: "SOIC-16",
    description: "2.3V-5.5V I2C RTC with integrated 32.768kHz TCXO (+/-2ppm); active replacement for DS1307 requiring PCB layout update.",
    datasheet_url: "https://www.analog.com/media/en/technical-documentation/data-sheets/DS3231.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.3, vin_max_v: 5.5, temp_min_c: -40, temp_max_c: 85, interfaces: ["I2C"] },
    pinout: [],
  },
  {
    part_number: "LM358P",
    manufacturer_name: "Texas Instruments",
    name: "Dual Operational Amplifier",
    category: "Analog / Op-Amp",
    package: "PDIP-8",
    description: "Industry-standard dual low-power operational amplifier, 3V-32V single supply.",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/lm358.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 3.0, vin_max_v: 32.0, temp_min_c: 0, temp_max_c: 70 },
    pinout: [
      { pin: 1, name: "1OUT", func: "OUT1" }, { pin: 2, name: "1IN-", func: "IN1_NEG" },
      { pin: 3, name: "1IN+", func: "IN1_POS" }, { pin: 4, name: "GND", func: "GND" },
      { pin: 5, name: "2IN+", func: "IN2_POS" }, { pin: 6, name: "2IN-", func: "IN2_NEG" },
      { pin: 7, name: "2OUT", func: "OUT2" }, { pin: 8, name: "VCC", func: "VCC" },
    ],
  },
  {
    part_number: "MC34063ADR",
    manufacturer_name: "Texas Instruments",
    name: "1.5A Peak Boost/Buck/Inverting Switching Regulator",
    category: "Voltage Regulator",
    package: "SOIC-8",
    description: "Legacy bipolar 40V switching regulator; older architecture with lower efficiency compared to modern synchronous bucks.",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/mc34063a.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 3.0, vin_max_v: 40.0, max_current_ma: 1500, temp_min_c: 0, temp_max_c: 70 },
    pinout: [],
  },
  {
    part_number: "MAX232N",
    manufacturer_name: "Texas Instruments",
    name: "Dual EIA-232 Driver/Receiver (5V)",
    category: "Interface IC",
    package: "PDIP-16",
    description: "5V RS-232 transceiver; requires 1uF external charge-pump capacitors.",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/max232.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 4.5, vin_max_v: 5.5, temp_min_c: 0, temp_max_c: 70, interfaces: ["RS-232", "UART"] },
    pinout: [],
  },
  {
    part_number: "L298N",
    manufacturer_name: "STMicroelectronics",
    name: "Dual Full-Bridge Motor Driver (Legacy Obsolete/NRND in several packages)",
    category: "Motor Driver",
    package: "Multiwatt-15",
    description: "Legacy bipolar H-bridge driver with high VCE(sat) drop (~2-3V); modern MOSFET drivers like TB6612FNG or DRV8833 recommended.",
    datasheet_url: "https://www.st.com/resource/en/datasheet/l298.pdf",
    lifecycle_status: "NRND",
    specs: { vin_min_v: 4.5, vin_max_v: 46.0, max_current_ma: 2000, temp_min_c: -25, temp_max_c: 130 },
    pinout: [],
  },
  {
    part_number: "SN74HC595N",
    manufacturer_name: "Texas Instruments",
    name: "8-Bit Shift Register with Output Latches",
    category: "Logic IC",
    package: "PDIP-16",
    description: "2V-6V 8-bit serial-in parallel-out shift register.",
    datasheet_url: "https://www.ti.com/lit/ds/symlink/sn74hc595.pdf",
    lifecycle_status: "Active",
    specs: { vin_min_v: 2.0, vin_max_v: 6.0, temp_min_c: -40, temp_max_c: 85, interfaces: ["SPI"] },
    pinout: [],
  },
  {
    part_number: "SPX1117M3-L-3-3",
    manufacturer_name: "MaxLinear / Exar",
    name: "800mA Low Dropout 3.3V Regulator (Obsolete/EOL)",
    category: "Voltage Regulator",
    package: "SOT-223",
    description: "800mA 3.3V SOT-223 LDO; marked Obsolete/EOL — replace with AMS1117-3.3, LM1117IMPX-3.3, or NCP1117ST33T3G.",
    datasheet_url: "https://www.maxlinear.com/ds/spx1117.pdf",
    lifecycle_status: "Obsolete",
    specs: { vin_min_v: 4.7, vin_max_v: 15.0, vout_v: 3.3, max_current_ma: 800, dropout_v: 1.1, temp_min_c: -40, temp_max_c: 125 },
    pinout: [
      { pin: 1, name: "ADJ/GND", func: "GND" }, { pin: 2, name: "VOUT", func: "VOUT" },
      { pin: 3, name: "VIN", func: "VIN" }, { pin: 4, name: "TAB", func: "VOUT" },
    ],
  },
];

export async function seedComponentsCatalog(): Promise<void> {
  const now = new Date().toISOString();
  for (const item of VERIFIED_CATALOG) {
    const mfgName = item.manufacturer_name;
    let mfg = await queryOne<{ id: number }>("SELECT id FROM manufacturers WHERE name = ?", [mfgName]);
    let mfgId: number;
    if (!mfg) {
      mfgId = await insert("INSERT INTO manufacturers (name, created_at) VALUES (?, ?)", [mfgName, now]);
    } else {
      mfgId = mfg.id;
    }

    const existing = await queryOne<{ id: number }>("SELECT id FROM components WHERE part_number = ?", [item.part_number]);
    if (!existing) {
      await insert(
        `INSERT INTO components (part_number, manufacturer_id, manufacturer_name, name, category, package, description, datasheet_url, lifecycle_status, is_verified_catalog, specs, pinout, source_name, last_verified_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
        [
          item.part_number,
          mfgId,
          mfgName,
          item.name,
          item.category,
          item.package,
          item.description,
          item.datasheet_url,
          item.lifecycle_status,
          JSON.stringify(item.specs),
          JSON.stringify(item.pinout),
          "Manufacturer Datasheet Reference Catalog",
          now,
          now,
        ]
      );
      await insert(
        `INSERT INTO lifecycle_records (part_number, manufacturer, lifecycle_status, source_name, source_url, verified_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          item.part_number,
          mfgName,
          item.lifecycle_status,
          "Manufacturer Datasheet Reference Catalog",
          item.datasheet_url,
          now,
        ]
      );
    }
  }
}

export async function queryMouserApi(
  partNumber: string,
  apiKey: string
): Promise<Array<Record<string, any>>> {
  if (!apiKey) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const url = `https://api.mouser.com/api/v1/search/partnumber?apiKey=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        SearchByPartRequest: { mouserPartNumber: partNumber, partSearchOptions: "string" },
      }),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as any;
    const parts = data?.SearchResults?.Parts || [];
    return parts.slice(0, 3).map((p: any) => {
      const availStr = String(p.Availability || "");
      const digits = availStr.replace(/\D/g, "");
      const qty = digits ? Number(digits) : null;
      const status = qty && qty > 0 ? "In stock" : availStr.toLowerCase().includes("none") || qty === 0 ? "Out of stock" : "Unknown availability";
      let price: number | null = null;
      let currency = "INR";
      const pb = p.PriceBreaks || [];
      if (pb.length) {
        const rawPrice = String(pb[0].Price || "").replace(/[,₹$]/g, "").trim();
        const parsed = Number(rawPrice);
        price = Number.isFinite(parsed) ? parsed : null;
        currency = pb[0].Currency || "USD";
      }
      return {
        supplier_name: "Mouser India (Verified API)",
        region: "IN",
        stock_status: status,
        quantity_available: qty,
        unit_price: price,
        currency,
        product_url: p.ProductDetailUrl || `https://www.mouser.in/c/?q=${encodeURIComponent(partNumber)}`,
        is_verified_api: true,
        source_note: `Mouser API: ${availStr || "No stock string"}`,
        last_checked_at: new Date().toISOString(),
        datasheet_url: p.DataSheetUrl || "",
        lifecycle_status: p.LifecycleStatus || "",
        manufacturer: p.Manufacturer || "",
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function queryDigikeyApi(
  partNumber: string,
  clientId: string,
  clientSecret: string
): Promise<Array<Record<string, any>>> {
  if (!clientId || !clientSecret) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const tokResp = await fetch("https://api.digikey.com/v1/oauth2/token", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
      }),
    });
    if (!tokResp.ok) return [];
    const tokData = (await tokResp.json()) as any;
    const token = tokData?.access_token;
    if (!token) return [];

    const searchResp = await fetch("https://api.digikey.com/products/v4/search/keyword", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "X-DIGIKEY-Client-Id": clientId,
        "X-DIGIKEY-Locale-Site": "IN",
        "X-DIGIKEY-Locale-Currency": "INR",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ Keywords: partNumber, Limit: 3 }),
    });
    if (!searchResp.ok) return [];
    const searchData = (await searchResp.json()) as any;
    const products = searchData?.Products || [];
    return products.slice(0, 3).map((p: any) => {
      const qty = typeof p.QuantityAvailable === "number" ? p.QuantityAvailable : null;
      const status = qty !== null && qty > 0 ? "In stock" : qty === 0 ? "Out of stock" : "Unknown availability";
      return {
        supplier_name: "DigiKey India (Verified API)",
        region: "IN",
        stock_status: status,
        quantity_available: qty,
        unit_price: p.UnitPrice ?? null,
        currency: "INR",
        product_url: p.ProductUrl || `https://www.digikey.in/en/products/result?keywords=${encodeURIComponent(partNumber)}`,
        is_verified_api: true,
        source_note: "DigiKey Product Search v4 API",
        last_checked_at: new Date().toISOString(),
        datasheet_url: p.DatasheetUrl || "",
        lifecycle_status: p.ProductStatus?.Status || "",
        manufacturer: p.Manufacturer?.Name || "",
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function getIndiaSupplierListings(
  partNumber: string,
  mouserKey = "",
  digikeyId = "",
  digikeySecret = ""
): Promise<Array<Record<string, any>>> {
  const cfg = getConfig();
  const mKey = mouserKey || cfg.mouserApiKey;
  const dkId = digikeyId || cfg.digikeyClientId;
  const dkSec = digikeySecret || cfg.digikeyClientSecret;
  const nowIso = new Date().toISOString();

  const [mouserHits, digikeyHits] = await Promise.all([
    queryMouserApi(partNumber, mKey),
    queryDigikeyApi(partNumber, dkId, dkSec),
  ]);
  const listings: Array<Record<string, any>> = [...mouserHits, ...digikeyHits];

  const covered = new Set(
    listings.map((l) =>
      String(l.supplier_name).includes("Mouser")
        ? "Mouser India"
        : String(l.supplier_name).includes("DigiKey")
        ? "DigiKey India"
        : l.supplier_name
    )
  );

  for (const [name, region, urlBuilder] of INDIAN_SUPPLIERS) {
    if (covered.has(name)) continue;
    const reason =
      name === "Mouser India" || name === "DigiKey India" || name === "element14 India"
        ? "External supplier API key not configured — verify live stock at distributor link"
        : "No public inventory API provided — verify stock directly on Indian distributor storefront";
    listings.push({
      supplier_name: name,
      region,
      stock_status: "Unknown availability",
      quantity_available: null,
      unit_price: null,
      currency: "INR",
      product_url: urlBuilder(partNumber),
      is_verified_api: false,
      source_note: reason,
      last_checked_at: nowIso,
    });
  }
  return listings;
}
