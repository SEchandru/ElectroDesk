import { insert, parseJsonField, queryOne } from "../db/database.js";

interface PeriphSpec {
  type: string;
  instance: string;
  signal: string;
  af: string;
  restrictions: string;
}

interface PinSpec {
  pin_number: number;
  pin_name: string;
  gpio_name: string;
  port: string;
  default_function: string;
  direction_capabilities: string[];
  voltage_tolerance: string;
  max_current_ma: number;
  is_strapping: boolean;
  is_reserved: boolean;
  reserved_reason: string;
  notes: string;
  peripherals: PeriphSpec[];
}

function esp32Pins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "ESP32",
    name: "ESP32-WROOM-32 (ESP32-D0WDQ6)",
    family: "ESP32",
    manufacturer: "Espressif Systems",
    architecture: "Xtensa Dual-Core LX6 32-bit @ 240 MHz",
    package: "Module 38-Pin (SMD)",
    pin_count: 38,
    flash_kb: 4096,
    sram_kb: 520,
    core_voltage: "3.3V",
    io_voltage: "3.3V (NOT 5V tolerant)",
    reference_manual_url: "https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf",
    notes: "GPIO34-39 are input-only without internal pull-ups/pull-downs. GPIO6-11 connect to internal SPI flash. ADC2 channels cannot be used while Wi-Fi is active.",
  };

  const raw: Array<[number, string, string, string, string, string[], string, number, boolean, boolean, string, string?]> = [
    [1, "GND", "", "POWER", "Ground", [], "0V", 0, false, true, "Power ground"],
    [2, "3V3", "", "POWER", "3.3V Supply", [], "3.3V", 0, false, true, "3.3V power rail"],
    [3, "EN", "", "CTRL", "Chip Enable (Active High)", ["INPUT"], "3.3V", 0, false, true, "Reset/Enable pin (requires RC delay)"],
    [4, "SENSOR_VP", "GPIO36", "GPIO", "ADC1_CH0 / Input Only", ["INPUT"], "3.3V", 0, false, false, "", "Input-only, no internal pull-up/down"],
    [5, "SENSOR_VN", "GPIO39", "GPIO", "ADC1_CH3 / Input Only", ["INPUT"], "3.3V", 0, false, false, "", "Input-only, no internal pull-up/down"],
    [6, "IO34", "GPIO34", "GPIO", "ADC1_CH6 / Input Only", ["INPUT"], "3.3V", 0, false, false, "", "Input-only, no internal pull-up/down"],
    [7, "IO35", "GPIO35", "GPIO", "ADC1_CH7 / Input Only", ["INPUT"], "3.3V", 0, false, false, "", "Input-only, no internal pull-up/down"],
    [8, "IO32", "GPIO32", "GPIO", "GPIO / ADC1_CH4 / Touch9", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [9, "IO33", "GPIO33", "GPIO", "GPIO / ADC1_CH5 / Touch8", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [10, "IO25", "GPIO25", "GPIO", "GPIO / DAC1 / ADC2_CH8", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "ADC2 unavailable when Wi-Fi active"],
    [11, "IO26", "GPIO26", "GPIO", "GPIO / DAC2 / ADC2_CH9", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "ADC2 unavailable when Wi-Fi active"],
    [12, "IO27", "GPIO27", "GPIO", "GPIO / ADC2_CH7 / Touch7", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "ADC2 unavailable when Wi-Fi active"],
    [13, "IO14", "GPIO14", "GPIO", "GPIO / HSPI_CLK / ADC2_CH6", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "Outputs PWM signal at boot; ADC2 Wi-Fi conflict"],
    [14, "IO12", "GPIO12", "GPIO", "GPIO / HSPI_MISO / MTDI", ["INPUT", "OUTPUT"], "3.3V", 40, true, false, "", "Strapping pin: HIGH at boot selects 1.8V flash"],
    [15, "GND_2", "", "POWER", "Ground", [], "0V", 0, false, true, "Power ground"],
    [16, "IO13", "GPIO13", "GPIO", "GPIO / HSPI_MOSI / ADC2_CH4", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "ADC2 unavailable when Wi-Fi active"],
    [17, "SHD/SD2", "GPIO9", "GPIO", "SPI Flash D2", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [18, "SWP/SD3", "GPIO10", "GPIO", "SPI Flash D3", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [19, "SCS/CMD", "GPIO11", "GPIO", "SPI Flash CMD", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [20, "SCK/CLK", "GPIO6", "GPIO", "SPI Flash CLK", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [21, "SDO/SD0", "GPIO7", "GPIO", "SPI Flash D0", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [22, "SDI/SD1", "GPIO8", "GPIO", "SPI Flash D1", ["INPUT", "OUTPUT"], "3.3V", 20, false, true, "Connected to internal SPI Flash"],
    [23, "IO15", "GPIO15", "GPIO", "GPIO / HSPI_CS0 / MTDO", ["INPUT", "OUTPUT"], "3.3V", 40, true, false, "", "Strapping pin: LOW silences boot log; outputs PWM at boot"],
    [24, "IO2", "GPIO2", "GPIO", "GPIO / ADC2_CH2 / Touch2", ["INPUT", "OUTPUT"], "3.3V", 40, true, false, "", "Strapping pin: must be floating/LOW to enter serial bootloader"],
    [25, "IO0", "GPIO0", "GPIO", "GPIO / BOOT / ADC2_CH1", ["INPUT", "OUTPUT"], "3.3V", 40, true, false, "", "Boot strapping pin: LOW enters UART download mode"],
    [26, "IO4", "GPIO4", "GPIO", "GPIO / ADC2_CH0 / Touch0", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "ADC2 unavailable when Wi-Fi active"],
    [27, "IO16", "GPIO16", "GPIO", "GPIO / U2RXD", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "Unavailable on WROVER PSRAM modules"],
    [28, "IO17", "GPIO17", "GPIO", "GPIO / U2TXD", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "Unavailable on WROVER PSRAM modules"],
    [29, "IO5", "GPIO5", "GPIO", "GPIO / VSPI_CS0", ["INPUT", "OUTPUT"], "3.3V", 40, true, false, "", "Strapping pin: controls SDIO timing; outputs PWM at boot"],
    [30, "IO18", "GPIO18", "GPIO", "GPIO / VSPI_CLK", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [31, "IO19", "GPIO19", "GPIO", "GPIO / VSPI_MISO", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [32, "NC", "", "NC", "No Connect", [], "0V", 0, false, true, "Not connected"],
    [33, "IO21", "GPIO21", "GPIO", "GPIO / I2C0_SDA", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [34, "RXD0", "GPIO3", "GPIO", "U0RXD (Programming/Log)", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "Primary UART0 RX programming/console pin"],
    [35, "TXD0", "GPIO1", "GPIO", "U0TXD (Programming/Log)", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, "", "Primary UART0 TX programming/console pin"],
    [36, "IO22", "GPIO22", "GPIO", "GPIO / I2C0_SCL", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [37, "IO23", "GPIO23", "GPIO", "GPIO / VSPI_MOSI", ["INPUT", "OUTPUT"], "3.3V", 40, false, false, ""],
    [38, "GND_3", "", "POWER", "Ground", [], "0V", 0, false, true, "Power ground"],
  ];

  const adc1: Record<string, string> = { GPIO36: "ADC1_CH0", GPIO39: "ADC1_CH3", GPIO34: "ADC1_CH6", GPIO35: "ADC1_CH7", GPIO32: "ADC1_CH4", GPIO33: "ADC1_CH5" };
  const adc2: Record<string, string> = { GPIO4: "ADC2_CH0", GPIO0: "ADC2_CH1", GPIO2: "ADC2_CH2", GPIO15: "ADC2_CH3", GPIO13: "ADC2_CH4", GPIO12: "ADC2_CH5", GPIO14: "ADC2_CH6", GPIO27: "ADC2_CH7", GPIO25: "ADC2_CH8", GPIO26: "ADC2_CH9" };

  const pins: PinSpec[] = raw.map(([pnum, pname, gpio, port, dfunc, dirs, vtol, maxMa, strap, resv, rreason, notes]) => {
    const periphs: PeriphSpec[] = [];
    if (gpio && !resv) {
      periphs.push({ type: "GPIO", instance: "GPIO", signal: gpio, af: "GPIO Matrix", restrictions: dirs.includes("OUTPUT") ? "" : "Input-only" });
      periphs.push({ type: "EXTI", instance: "EXTI", signal: `INT_${gpio}`, af: "GPIO Matrix", restrictions: "" });
      if (dirs.includes("OUTPUT")) {
        for (const u of ["UART0", "UART1", "UART2"]) {
          periphs.push({ type: "UART", instance: u, signal: `${u}_TX`, af: "GPIO Matrix", restrictions: u === "UART0" ? "UART0 shared with USB-UART bridge" : "" });
          periphs.push({ type: "UART", instance: u, signal: `${u}_RX`, af: "GPIO Matrix", restrictions: "" });
        }
        for (const i2c of ["I2C0", "I2C1"]) {
          periphs.push({ type: "I2C", instance: i2c, signal: `${i2c}_SDA`, af: "GPIO Matrix", restrictions: "Requires external pull-up" });
          periphs.push({ type: "I2C", instance: i2c, signal: `${i2c}_SCL`, af: "GPIO Matrix", restrictions: "Requires external pull-up" });
        }
        for (const s of ["VSPI", "HSPI"]) {
          for (const sig of ["MOSI", "MISO", "SCK", "CS"]) {
            periphs.push({ type: "SPI", instance: s, signal: `${s}_${sig}`, af: "GPIO Matrix", restrictions: "" });
          }
        }
        periphs.push({ type: "PWM", instance: "LEDC", signal: "LEDC_PWM", af: "GPIO Matrix", restrictions: "" });
        periphs.push({ type: "TIMER", instance: "MCPWM", signal: "TIMER_CH", af: "GPIO Matrix", restrictions: "" });
        periphs.push({ type: "CAN", instance: "TWAI", signal: "CAN_TX/RX", af: "GPIO Matrix", restrictions: "Requires external CAN transceiver" });
      } else {
        for (const u of ["UART0", "UART1", "UART2"]) {
          periphs.push({ type: "UART", instance: u, signal: `${u}_RX`, af: "GPIO Matrix (Input)", restrictions: "Input-only pin" });
        }
        for (const s of ["VSPI", "HSPI"]) {
          periphs.push({ type: "SPI", instance: s, signal: `${s}_MISO`, af: "GPIO Matrix (Input)", restrictions: "Input-only pin" });
        }
      }
      if (gpio in adc1) periphs.push({ type: "ADC", instance: "ADC1", signal: adc1[gpio], af: "Direct Analog", restrictions: "12-bit SAR ADC1 (Wi-Fi safe)" });
      if (gpio in adc2) periphs.push({ type: "ADC", instance: "ADC2", signal: adc2[gpio], af: "Direct Analog", restrictions: "ADC2 blocked when Wi-Fi is active" });
      if (gpio === "GPIO0" || gpio === "GPIO1" || gpio === "GPIO3") {
        periphs.push({ type: "BOOT", instance: "BOOT", signal: "BOOT/UART0", af: "Bootloader", restrictions: "Boot & programming" });
      }
    }
    return {
      pin_number: pnum, pin_name: pname, gpio_name: gpio, port, default_function: dfunc,
      direction_capabilities: dirs, voltage_tolerance: vtol, max_current_ma: maxMa,
      is_strapping: strap, is_reserved: resv, reserved_reason: rreason, notes: notes || "", peripherals: periphs,
    };
  });
  return [mcu, pins];
}

function esp32S3Pins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "ESP32-S3",
    name: "ESP32-S3-WROOM-1",
    family: "ESP32-S3",
    manufacturer: "Espressif Systems",
    architecture: "Xtensa Dual-Core LX7 32-bit @ 240 MHz",
    package: "Module 41-Pin (SMD)",
    pin_count: 41,
    flash_kb: 8192,
    sram_kb: 512,
    core_voltage: "3.3V",
    io_voltage: "3.3V (NOT 5V tolerant)",
    reference_manual_url: "https://www.espressif.com/sites/default/files/documentation/esp32-s3_technical_reference_manual_en.pdf",
    notes: "Native USB OTG/JTAG on GPIO19/GPIO20. Strapping pins: GPIO0, GPIO3, GPIO45, GPIO46. GPIO35-37 reserved on Octal PSRAM variants.",
  };

  const specs: Array<[number, string, string, boolean, string, boolean, string[]]> = [
    [1, "GND", "", true, "Ground", false, []],
    [2, "3V3", "", true, "3.3V Supply", false, []],
    [3, "EN", "", true, "Chip Enable", false, []],
    [4, "IO4", "GPIO4", false, "", false, ["ADC1_CH3"]],
    [5, "IO5", "GPIO5", false, "", false, ["ADC1_CH4"]],
    [6, "IO6", "GPIO6", false, "", false, ["ADC1_CH5"]],
    [7, "IO7", "GPIO7", false, "", false, ["ADC1_CH6"]],
    [8, "IO15", "GPIO15", false, "", false, ["ADC2_CH4"]],
    [9, "IO16", "GPIO16", false, "", false, ["ADC2_CH5"]],
    [10, "IO17", "GPIO17", false, "", false, ["ADC2_CH6"]],
    [11, "IO18", "GPIO18", false, "", false, ["ADC2_CH7"]],
    [12, "IO8", "GPIO8", false, "", false, ["ADC1_CH7"]],
    [13, "IO19", "GPIO19", false, "", false, ["ADC2_CH8", "USB_D-"]],
    [14, "IO20", "GPIO20", false, "", false, ["ADC2_CH9", "USB_D+"]],
    [15, "IO3", "GPIO3", false, "", true, ["ADC1_CH2"]],
    [16, "IO46", "GPIO46", false, "", true, ["INPUT_ONLY"]],
    [17, "IO9", "GPIO9", false, "", false, ["ADC1_CH8"]],
    [18, "IO10", "GPIO10", false, "", false, ["ADC1_CH9"]],
    [19, "IO11", "GPIO11", false, "", false, ["ADC2_CH0"]],
    [20, "IO12", "GPIO12", false, "", false, ["ADC2_CH1"]],
    [21, "IO13", "GPIO13", false, "", false, ["ADC2_CH2"]],
    [22, "IO14", "GPIO14", false, "", false, ["ADC2_CH3"]],
    [23, "IO21", "GPIO21", false, "", false, []],
    [24, "IO47", "GPIO47", false, "", false, []],
    [25, "IO48", "GPIO48", false, "", false, []],
    [26, "IO45", "GPIO45", false, "", true, []],
    [27, "IO0", "GPIO0", false, "", true, ["BOOT"]],
    [28, "IO35", "GPIO35", true, "Reserved for Octal PSRAM (on R8 variants)", false, []],
    [29, "IO36", "GPIO36", true, "Reserved for Octal PSRAM (on R8 variants)", false, []],
    [30, "IO37", "GPIO37", true, "Reserved for Octal PSRAM (on R8 variants)", false, []],
    [31, "IO38", "GPIO38", false, "", false, []],
    [32, "IO39", "GPIO39", false, "", false, []],
    [33, "IO40", "GPIO40", false, "", false, []],
    [34, "IO41", "GPIO41", false, "", false, []],
    [35, "IO42", "GPIO42", false, "", false, []],
    [36, "RXD0", "GPIO44", false, "", false, ["U0RXD"]],
    [37, "TXD0", "GPIO43", false, "", false, ["U0TXD"]],
    [38, "IO2", "GPIO2", false, "", false, ["ADC1_CH1"]],
    [39, "IO1", "GPIO1", false, "", false, ["ADC1_CH0"]],
    [40, "GND_2", "", true, "Ground", false, []],
    [41, "EPAD", "", true, "Thermal Ground Pad", false, []],
  ];

  const pins: PinSpec[] = specs.map(([pnum, pname, gpio, resv, rreason, strap, tags]) => {
    const inputOnly = tags.includes("INPUT_ONLY");
    const dirs = resv ? [] : inputOnly ? ["INPUT"] : ["INPUT", "OUTPUT"];
    const periphs: PeriphSpec[] = [];
    if (gpio && !resv) {
      periphs.push({ type: "GPIO", instance: "GPIO", signal: gpio, af: "GPIO Matrix", restrictions: inputOnly ? "Input-only" : "" });
      periphs.push({ type: "EXTI", instance: "EXTI", signal: `INT_${gpio}`, af: "GPIO Matrix", restrictions: "" });
      if (!inputOnly) {
        for (const u of ["UART0", "UART1", "UART2"]) {
          periphs.push({ type: "UART", instance: u, signal: `${u}_TX`, af: "GPIO Matrix", restrictions: "" });
          periphs.push({ type: "UART", instance: u, signal: `${u}_RX`, af: "GPIO Matrix", restrictions: "" });
        }
        for (const i2c of ["I2C0", "I2C1"]) {
          periphs.push({ type: "I2C", instance: i2c, signal: `${i2c}_SDA`, af: "GPIO Matrix", restrictions: "" });
          periphs.push({ type: "I2C", instance: i2c, signal: `${i2c}_SCL`, af: "GPIO Matrix", restrictions: "" });
        }
        for (const spi of ["SPI2", "SPI3"]) {
          for (const sig of ["MOSI", "MISO", "SCK", "CS"]) {
            periphs.push({ type: "SPI", instance: spi, signal: `${spi}_${sig}`, af: "GPIO Matrix", restrictions: "" });
          }
        }
        periphs.push({ type: "PWM", instance: "LEDC", signal: "LEDC_PWM", af: "GPIO Matrix", restrictions: "" });
        periphs.push({ type: "CAN", instance: "TWAI", signal: "TWAI_TX/RX", af: "GPIO Matrix", restrictions: "" });
      }
      for (const t of tags) {
        if (t.startsWith("ADC1")) periphs.push({ type: "ADC", instance: "ADC1", signal: t, af: "Direct Analog", restrictions: "Wi-Fi safe" });
        else if (t.startsWith("ADC2")) periphs.push({ type: "ADC", instance: "ADC2", signal: t, af: "Direct Analog", restrictions: "ADC2 unavailable when Wi-Fi active" });
        else if (t.startsWith("USB_")) periphs.push({ type: "USB", instance: "USB_OTG", signal: t, af: "Direct PHY", restrictions: "Native USB OTG / Serial JTAG" });
        else if (["BOOT", "U0RXD", "U0TXD"].includes(t)) periphs.push({ type: "BOOT", instance: "BOOT", signal: t, af: "Bootloader", restrictions: "Boot/programming interface" });
      }
    }
    const notes: string[] = [];
    if (strap) notes.push("Strapping pin — avoid external heavy pull during reset");
    if (tags.includes("USB_D-") || tags.includes("USB_D+")) notes.push("Native USB OTG D-/D+ pin");
    if (tags.some((t) => t.startsWith("ADC2"))) notes.push("ADC2 unavailable during Wi-Fi");

    return {
      pin_number: pnum, pin_name: pname, gpio_name: gpio, port: resv && !gpio ? "POWER" : "GPIO",
      default_function: tags.length ? tags.join(", ") : resv ? "Power/Ctrl" : "GPIO",
      direction_capabilities: dirs, voltage_tolerance: "3.3V", max_current_ma: resv ? 0 : 40,
      is_strapping: strap, is_reserved: resv, reserved_reason: rreason, notes: notes.join("; "), peripherals: periphs,
    };
  });
  return [mcu, pins];
}

function stm32f103Pins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "STM32F103",
    name: "STM32F103C8T6 (LQFP48)",
    family: "STM32F103",
    manufacturer: "STMicroelectronics",
    architecture: "ARM Cortex-M3 @ 72 MHz",
    package: "LQFP48",
    pin_count: 48,
    flash_kb: 64,
    sram_kb: 20,
    core_voltage: "3.3V (2.0V-3.6V)",
    io_voltage: "3.3V (FT pins 5V-tolerant)",
    reference_manual_url: "https://www.st.com/resource/en/datasheet/stm32f103c8.pdf",
    notes: "Fixed peripheral alternate-function mapping (no free crossbar). PC13-PC15 limited to 3mA. PA13/PA14 are SWD debug pins. USB and CAN cannot be used simultaneously.",
  };

  type StmPer = [string, string, string, string];
  const raw: Array<[number, string, string, string, string, number, boolean, boolean, string, StmPer[]]> = [
    [1, "VBAT", "", "POWER", "3.3V", 0, false, true, "Backup battery supply", []],
    [2, "PC13", "PC13", "PC", "3.3V", 3, false, false, "", [["GPIO", "GPIO", "PC13", "Max 3mA sink/source"]]],
    [3, "PC14", "PC14", "PC", "3.3V", 3, false, false, "", [["GPIO", "GPIO", "PC14", "OSC32_IN; max 3mA"]]],
    [4, "PC15", "PC15", "PC", "3.3V", 3, false, false, "", [["GPIO", "GPIO", "PC15", "OSC32_OUT; max 3mA"]]],
    [5, "PD0", "PD0", "PD", "3.3V", 20, false, true, "HSE OSC_IN (8 MHz crystal)", []],
    [6, "PD1", "PD1", "PD", "3.3V", 20, false, true, "HSE OSC_OUT (8 MHz crystal)", []],
    [7, "NRST", "", "CTRL", "3.3V", 0, false, true, "Hardware Reset", []],
    [8, "VSSA", "", "POWER", "0V", 0, false, true, "Analog Ground", []],
    [9, "VDDA", "", "POWER", "3.3V", 0, false, true, "Analog Supply", []],
    [10, "PA0", "PA0", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA0", ""], ["ADC", "ADC1", "ADC1_IN0", "Not 5V tolerant"], ["UART", "USART2", "USART2_CTS", ""], ["PWM", "TIM2", "TIM2_CH1", ""], ["TIMER", "TIM2", "TIM2_CH1", ""]]],
    [11, "PA1", "PA1", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA1", ""], ["ADC", "ADC1", "ADC1_IN1", "Not 5V tolerant"], ["UART", "USART2", "USART2_RTS", ""], ["PWM", "TIM2", "TIM2_CH2", ""], ["TIMER", "TIM2", "TIM2_CH2", ""]]],
    [12, "PA2", "PA2", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA2", ""], ["ADC", "ADC1", "ADC1_IN2", "Not 5V tolerant"], ["UART", "USART2", "USART2_TX", ""], ["PWM", "TIM2", "TIM2_CH3", ""], ["TIMER", "TIM2", "TIM2_CH3", ""]]],
    [13, "PA3", "PA3", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA3", ""], ["ADC", "ADC1", "ADC1_IN3", "Not 5V tolerant"], ["UART", "USART2", "USART2_RX", ""], ["PWM", "TIM2", "TIM2_CH4", ""], ["TIMER", "TIM2", "TIM2_CH4", ""]]],
    [14, "PA4", "PA4", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA4", ""], ["ADC", "ADC1", "ADC1_IN4", "Not 5V tolerant"], ["SPI", "SPI1", "SPI1_NSS", ""]]],
    [15, "PA5", "PA5", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA5", ""], ["ADC", "ADC1", "ADC1_IN5", "Not 5V tolerant"], ["SPI", "SPI1", "SPI1_SCK", ""]]],
    [16, "PA6", "PA6", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA6", ""], ["ADC", "ADC1", "ADC1_IN6", "Not 5V tolerant"], ["SPI", "SPI1", "SPI1_MISO", ""], ["PWM", "TIM3", "TIM3_CH1", ""], ["TIMER", "TIM3", "TIM3_CH1", ""]]],
    [17, "PA7", "PA7", "PA", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PA7", ""], ["ADC", "ADC1", "ADC1_IN7", "Not 5V tolerant"], ["SPI", "SPI1", "SPI1_MOSI", ""], ["PWM", "TIM3", "TIM3_CH2", ""], ["TIMER", "TIM3", "TIM3_CH2", ""]]],
    [18, "PB0", "PB0", "PB", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PB0", ""], ["ADC", "ADC1", "ADC1_IN8", "Not 5V tolerant"], ["PWM", "TIM3", "TIM3_CH3", ""], ["TIMER", "TIM3", "TIM3_CH3", ""]]],
    [19, "PB1", "PB1", "PB", "3.3V", 20, false, false, "", [["GPIO", "GPIO", "PB1", ""], ["ADC", "ADC1", "ADC1_IN9", "Not 5V tolerant"], ["PWM", "TIM3", "TIM3_CH4", ""], ["TIMER", "TIM3", "TIM3_CH4", ""]]],
    [20, "PB2", "PB2", "PB", "5V (FT)", 20, true, false, "", [["GPIO", "GPIO", "PB2", "BOOT1 pin"], ["BOOT", "BOOT", "BOOT1", "Boot mode selection"]]],
    [21, "PB10", "PB10", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB10", ""], ["I2C", "I2C2", "I2C2_SCL", "Needs external pull-up"], ["UART", "USART3", "USART3_TX", ""]]],
    [22, "PB11", "PB11", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB11", ""], ["I2C", "I2C2", "I2C2_SDA", "Needs external pull-up"], ["UART", "USART3", "USART3_RX", ""]]],
    [23, "VSS_1", "", "POWER", "0V", 0, false, true, "Digital Ground", []],
    [24, "VDD_1", "", "POWER", "3.3V", 0, false, true, "Digital Supply", []],
    [25, "PB12", "PB12", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB12", ""], ["SPI", "SPI2", "SPI2_NSS", ""], ["I2C", "I2C2", "I2C2_SMBA", ""]]],
    [26, "PB13", "PB13", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB13", ""], ["SPI", "SPI2", "SPI2_SCK", ""]]],
    [27, "PB14", "PB14", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB14", ""], ["SPI", "SPI2", "SPI2_MISO", ""]]],
    [28, "PB15", "PB15", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB15", ""], ["SPI", "SPI2", "SPI2_MOSI", ""]]],
    [29, "PA8", "PA8", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA8", ""], ["PWM", "TIM1", "TIM1_CH1", ""], ["TIMER", "TIM1", "TIM1_CH1", ""]]],
    [30, "PA9", "PA9", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA9", ""], ["UART", "USART1", "USART1_TX", ""], ["PWM", "TIM1", "TIM1_CH2", ""], ["TIMER", "TIM1", "TIM1_CH2", ""]]],
    [31, "PA10", "PA10", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA10", ""], ["UART", "USART1", "USART1_RX", ""], ["PWM", "TIM1", "TIM1_CH3", ""], ["TIMER", "TIM1", "TIM1_CH3", ""]]],
    [32, "PA11", "PA11", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA11", ""], ["USB", "USB", "USB_DM", "USB & CAN share SRAM"], ["CAN", "CAN1", "CAN_RX", "Conflicts with USB"], ["PWM", "TIM1", "TIM1_CH4", ""]]],
    [33, "PA12", "PA12", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA12", ""], ["USB", "USB", "USB_DP", "USB & CAN share SRAM"], ["CAN", "CAN1", "CAN_TX", "Conflicts with USB"]]],
    [34, "PA13", "PA13", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA13", "Disables SWDIO debug!"], ["BOOT", "SWD", "SWDIO", "Default ST-Link Debug"]]],
    [35, "VSS_2", "", "POWER", "0V", 0, false, true, "Digital Ground", []],
    [36, "VDD_2", "", "POWER", "3.3V", 0, false, true, "Digital Supply", []],
    [37, "PA14", "PA14", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA14", "Disables SWCLK debug!"], ["BOOT", "SWD", "SWCLK", "Default ST-Link Debug"]]],
    [38, "PA15", "PA15", "PA", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PA15", ""], ["SPI", "SPI1", "SPI1_NSS_REMAP", "JTAG JTDI default"]]],
    [39, "PB3", "PB3", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB3", ""], ["SPI", "SPI1", "SPI1_SCK_REMAP", "JTDO default"]]],
    [40, "PB4", "PB4", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB4", ""], ["SPI", "SPI1", "SPI1_MISO_REMAP", "NJTRST default"]]],
    [41, "PB5", "PB5", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB5", ""], ["SPI", "SPI1", "SPI1_MOSI_REMAP", ""], ["I2C", "I2C1", "I2C1_SMBA", ""]]],
    [42, "PB6", "PB6", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB6", ""], ["I2C", "I2C1", "I2C1_SCL", ""], ["UART", "USART1", "USART1_TX_REMAP", ""], ["PWM", "TIM4", "TIM4_CH1", ""], ["TIMER", "TIM4", "TIM4_CH1", ""]]],
    [43, "PB7", "PB7", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB7", ""], ["I2C", "I2C1", "I2C1_SDA", ""], ["UART", "USART1", "USART1_RX_REMAP", ""], ["PWM", "TIM4", "TIM4_CH2", ""], ["TIMER", "TIM4", "TIM4_CH2", ""]]],
    [44, "BOOT0", "", "CTRL", "3.3V", 0, true, true, "BOOT0 dedicated strapping pin", []],
    [45, "PB8", "PB8", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB8", ""], ["I2C", "I2C1", "I2C1_SCL_REMAP", ""], ["CAN", "CAN1", "CAN_RX_REMAP", ""], ["PWM", "TIM4", "TIM4_CH3", ""]]],
    [46, "PB9", "PB9", "PB", "5V (FT)", 20, false, false, "", [["GPIO", "GPIO", "PB9", ""], ["I2C", "I2C1", "I2C1_SDA_REMAP", ""], ["CAN", "CAN1", "CAN_TX_REMAP", ""], ["PWM", "TIM4", "TIM4_CH4", ""]]],
    [47, "VSS_3", "", "POWER", "0V", 0, false, true, "Digital Ground", []],
    [48, "VDD_3", "", "POWER", "3.3V", 0, false, true, "Digital Supply", []],
  ];

  const pins: PinSpec[] = raw.map(([pnum, pname, gpio, port, vtol, maxMa, strap, resv, rreason, perList]) => {
    const periphs: PeriphSpec[] = perList.map(([type, instance, signal, restrictions]) => ({
      type, instance, signal, af: "AF0/Remap", restrictions,
    }));
    if (gpio && !resv) {
      periphs.push({ type: "EXTI", instance: "EXTI", signal: `EXTI_${gpio}`, af: "AFIO", restrictions: "Only one port per EXTI line number" });
    }
    return {
      pin_number: pnum, pin_name: pname, gpio_name: gpio, port,
      default_function: periphs[0]?.signal || rreason,
      direction_capabilities: resv ? [] : ["INPUT", "OUTPUT"],
      voltage_tolerance: vtol, max_current_ma: maxMa, is_strapping: strap, is_reserved: resv,
      reserved_reason: rreason, notes: `${vtol.includes("FT") ? "5V tolerant (FT)" : "3.3V max ONLY"}; max ${maxMa}mA`,
      peripherals: periphs,
    };
  });
  return [mcu, pins];
}

function stm32f4Pins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "STM32F4",
    name: "STM32F401CCU6 (UFQFPN48)",
    family: "STM32F4",
    manufacturer: "STMicroelectronics",
    architecture: "ARM Cortex-M4F @ 84 MHz",
    package: "UFQFPN48",
    pin_count: 48,
    flash_kb: 256,
    sram_kb: 64,
    core_voltage: "3.3V (1.7V-3.6V)",
    io_voltage: "3.3V (FT pins 5V-tolerant)",
    reference_manual_url: "https://www.st.com/resource/en/datasheet/stm32f401cc.pdf",
    notes: "Cortex-M4 with FPU and AF0-AF15 multiplexer. USB OTG FS on PA11/PA12. SWD debug on PA13/PA14.",
  };
  const [, basePins] = stm32f103Pins();
  for (const p of basePins) {
    if (p.gpio_name === "PA11") {
      p.peripherals = [
        { type: "GPIO", instance: "GPIO", signal: "PA11", af: "GPIO", restrictions: "" },
        { type: "USB", instance: "USB_OTG_FS", signal: "OTG_FS_DM", af: "AF10", restrictions: "Native USB FS" },
        { type: "UART", instance: "USART6", signal: "USART6_TX", af: "AF08", restrictions: "" },
        { type: "PWM", instance: "TIM1", signal: "TIM1_CH4", af: "AF01", restrictions: "" },
      ];
    } else if (p.gpio_name === "PA12") {
      p.peripherals = [
        { type: "GPIO", instance: "GPIO", signal: "PA12", af: "GPIO", restrictions: "" },
        { type: "USB", instance: "USB_OTG_FS", signal: "OTG_FS_DP", af: "AF10", restrictions: "Native USB FS" },
        { type: "UART", instance: "USART6", signal: "USART6_RX", af: "AF08", restrictions: "" },
      ];
    } else if (p.gpio_name === "PA8") {
      p.peripherals.push({ type: "I2C", instance: "I2C3", signal: "I2C3_SCL", af: "AF04", restrictions: "" });
    } else if (p.gpio_name === "PB4") {
      p.peripherals.push({ type: "I2C", instance: "I2C3", signal: "I2C3_SDA", af: "AF09", restrictions: "" });
    } else if (p.gpio_name === "PB3") {
      p.peripherals.push({ type: "SPI", instance: "SPI3", signal: "SPI3_SCK", af: "AF06", restrictions: "" });
    }
  }
  return [mcu, basePins];
}

function atmega328pPins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "ATMEGA328P",
    name: "ATmega328P-AU (TQFP32)",
    family: "ATmega328P",
    manufacturer: "Microchip Technology",
    architecture: "8-bit AVR RISC @ 16/20 MHz",
    package: "TQFP32",
    pin_count: 32,
    flash_kb: 32,
    sram_kb: 2,
    core_voltage: "5.0V (1.8V-5.5V)",
    io_voltage: "5.0V",
    reference_manual_url: "https://ww1.microchip.com/downloads/en/DeviceDoc/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf",
    notes: "ADC6 and ADC7 on TQFP32 are analog-input ONLY (no digital GPIO). PC4/PC5 are hardware I2C (TWI). PB2-PB5 are hardware SPI.",
  };
  type AvrPer = [string, string, string, string];
  const raw: Array<[number, string, string, string, boolean, string, string[], AvrPer[]]> = [
    [1, "PD3", "PD3", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD3", ""], ["PWM", "TIMER2", "OC2B", ""], ["EXTI", "EXTI", "INT1", ""]]],
    [2, "PD4", "PD4", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD4", ""]]],
    [3, "GND_1", "", "POWER", true, "Ground", [], []],
    [4, "VCC_1", "", "POWER", true, "VCC Supply", [], []],
    [5, "GND_2", "", "POWER", true, "Ground", [], []],
    [6, "VCC_2", "", "POWER", true, "VCC Supply", [], []],
    [7, "PB6", "PB6", "PB", true, "XTAL1 (16 MHz crystal)", ["INPUT", "OUTPUT"], []],
    [8, "PB7", "PB7", "PB", true, "XTAL2 (16 MHz crystal)", ["INPUT", "OUTPUT"], []],
    [9, "PD5", "PD5", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD5", ""], ["PWM", "TIMER0", "OC0B", ""]]],
    [10, "PD6", "PD6", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD6", ""], ["PWM", "TIMER0", "OC0A", ""]]],
    [11, "PD7", "PD7", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD7", ""]]],
    [12, "PB0", "PB0", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB0", ""], ["TIMER", "TIMER1", "ICP1", ""]]],
    [13, "PB1", "PB1", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB1", ""], ["PWM", "TIMER1", "OC1A", ""], ["TIMER", "TIMER1", "OC1A", ""]]],
    [14, "PB2", "PB2", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB2", ""], ["SPI", "SPI0", "SS", ""], ["PWM", "TIMER1", "OC1B", ""]]],
    [15, "PB3", "PB3", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB3", ""], ["SPI", "SPI0", "MOSI", ""], ["PWM", "TIMER2", "OC2A", ""]]],
    [16, "PB4", "PB4", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB4", ""], ["SPI", "SPI0", "MISO", ""]]],
    [17, "PB5", "PB5", "PB", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PB5", ""], ["SPI", "SPI0", "SCK", ""]]],
    [18, "AVCC", "", "POWER", true, "Analog VCC", [], []],
    [19, "ADC6", "ADC6", "ADC", false, "", ["INPUT"], [["ADC", "ADC0", "ADC6", "Analog input ONLY (no digital GPIO)"]]],
    [20, "AREF", "", "POWER", true, "ADC Reference", [], []],
    [21, "GND_3", "", "POWER", true, "Analog Ground", [], []],
    [22, "ADC7", "ADC7", "ADC", false, "", ["INPUT"], [["ADC", "ADC0", "ADC7", "Analog input ONLY (no digital GPIO)"]]],
    [23, "PC0", "PC0", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC0", ""], ["ADC", "ADC0", "ADC0", ""]]],
    [24, "PC1", "PC1", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC1", ""], ["ADC", "ADC0", "ADC1", ""]]],
    [25, "PC2", "PC2", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC2", ""], ["ADC", "ADC0", "ADC2", ""]]],
    [26, "PC3", "PC3", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC3", ""], ["ADC", "ADC0", "ADC3", ""]]],
    [27, "PC4", "PC4", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC4", ""], ["ADC", "ADC0", "ADC4", ""], ["I2C", "TWI0", "SDA", ""]]],
    [28, "PC5", "PC5", "PC", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PC5", ""], ["ADC", "ADC0", "ADC5", ""], ["I2C", "TWI0", "SCL", ""]]],
    [29, "PC6", "PC6", "PC", true, "RESET (Active Low; fuse needed to disable)", ["INPUT"], [["BOOT", "RESET", "RESET", "ISP programming reset"]]],
    [30, "PD0", "PD0", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD0", ""], ["UART", "USART0", "RXD", "Shared with USB-Serial bootloader"]]],
    [31, "PD1", "PD1", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD1", ""], ["UART", "USART0", "TXD", "Shared with USB-Serial bootloader"]]],
    [32, "PD2", "PD2", "PD", false, "", ["INPUT", "OUTPUT"], [["GPIO", "GPIO", "PD2", ""], ["EXTI", "EXTI", "INT0", ""]]],
  ];

  const pins: PinSpec[] = raw.map(([pnum, pname, gpio, port, resv, rreason, dirs, perList]) => {
    const periphs: PeriphSpec[] = perList.map(([type, instance, signal, restrictions]) => ({
      type, instance, signal, af: "AVR Mux", restrictions,
    }));
    return {
      pin_number: pnum, pin_name: pname, gpio_name: gpio, port,
      default_function: periphs[0]?.signal || rreason,
      direction_capabilities: dirs, voltage_tolerance: "5.0V", max_current_ma: resv ? 0 : 40,
      is_strapping: false, is_reserved: resv, reserved_reason: rreason,
      notes: pname === "ADC6" || pname === "ADC7" ? "Analog input only" : rreason,
      peripherals: periphs,
    };
  });
  return [mcu, pins];
}

function rp2040Pins(): [Record<string, any>, PinSpec[]] {
  const mcu = {
    code: "RP2040",
    name: "Raspberry Pi RP2040 (Pico GP0-GP29)",
    family: "RP2040",
    manufacturer: "Raspberry Pi Ltd",
    architecture: "Dual ARM Cortex-M0+ @ 133 MHz + 8 PIO State Machines",
    package: "QFN-56 (Pico 40-Pin Header)",
    pin_count: 30,
    flash_kb: 2048,
    sram_kb: 264,
    core_voltage: "1.1V (Core) / 3.3V (IO)",
    io_voltage: "3.3V (NOT 5V tolerant)",
    reference_manual_url: "https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf",
    notes: "Only GP26-GP29 support ADC0-ADC3. Peripherals follow strict 4-pin repeating mux slices (UART0/1, SPI0/1, I2C0/1, PWM0-7 A/B).",
  };
  const uartMap: Record<number, [string, string]> = {
    0: ["UART0", "TX"], 1: ["UART0", "RX"], 4: ["UART1", "TX"], 5: ["UART1", "RX"],
    8: ["UART1", "TX"], 9: ["UART1", "RX"], 12: ["UART0", "TX"], 13: ["UART0", "RX"],
    16: ["UART0", "TX"], 17: ["UART0", "RX"], 20: ["UART1", "TX"], 21: ["UART1", "RX"],
    24: ["UART1", "TX"], 25: ["UART1", "RX"], 28: ["UART0", "TX"], 29: ["UART0", "RX"],
  };
  const spiSigs = ["RX (MISO)", "CSn", "SCK", "TX (MOSI)"];

  const pins: PinSpec[] = [];
  for (let gp = 0; gp < 30; gp++) {
    const pwmSlice = Math.floor(gp / 2) % 8;
    const pwmCh = gp % 2 === 0 ? "A" : "B";
    const i2cInst = gp % 4 === 0 || gp % 4 === 1 ? "I2C0" : "I2C1";
    const i2cSig = gp % 2 === 0 ? "SDA" : "SCL";
    const spiInst = Math.floor(gp / 4) % 2 === 0 ? "SPI0" : "SPI1";
    const spiSig = spiSigs[gp % 4];

    const periphs: PeriphSpec[] = [
      { type: "GPIO", instance: "SIO", signal: `GP${gp}`, af: "F5 (SIO)", restrictions: "" },
      { type: "EXTI", instance: "SIO", signal: `INT_GP${gp}`, af: "F5 (SIO)", restrictions: "" },
      { type: "PWM", instance: `PWM${pwmSlice}`, signal: `PWM${pwmSlice}_${pwmCh}`, af: "F4 (PWM)", restrictions: `Shares PWM slice ${pwmSlice} frequency with GP${gp ^ 1}` },
      { type: "I2C", instance: i2cInst, signal: `${i2cInst}_${i2cSig}`, af: "F3 (I2C)", restrictions: "" },
      { type: "SPI", instance: spiInst, signal: `${spiInst}_${spiSig}`, af: "F1 (SPI)", restrictions: "" },
    ];
    if (gp in uartMap) {
      const [uInst, uDir] = uartMap[gp];
      periphs.push({ type: "UART", instance: uInst, signal: `${uInst}_${uDir}`, af: "F2 (UART)", restrictions: "" });
    }
    if (gp >= 26 && gp <= 29) {
      periphs.push({ type: "ADC", instance: "ADC0", signal: `ADC${gp - 26}`, af: "Analog", restrictions: "12-bit SAR ADC" });
    }
    pins.push({
      pin_number: gp + 1, pin_name: `GP${gp}`, gpio_name: `GP${gp}`, port: "BANK0",
      default_function: `GP${gp} / PWM${pwmSlice}_${pwmCh}`,
      direction_capabilities: ["INPUT", "OUTPUT"], voltage_tolerance: "3.3V", max_current_ma: 12,
      is_strapping: false, is_reserved: false, reserved_reason: "",
      notes: `PWM Slice ${pwmSlice}${pwmCh}; ${i2cInst}_${i2cSig}; ${spiInst}_${spiSig}`,
      peripherals: periphs,
    });
  }
  return [mcu, pins];
}

export async function seedMcuDatabase(): Promise<void> {
  const builders = [esp32Pins, esp32S3Pins, stm32f103Pins, stm32f4Pins, atmega328pPins, rp2040Pins];
  for (const builder of builders) {
    const [mcuData, pinsData] = builder();
    const existing = await queryOne<{ id: number }>("SELECT id FROM mcu_models WHERE code = ?", [mcuData.code]);
    if (existing) continue;
    const mcuId = await insert(
      `INSERT INTO mcu_models (code, name, family, manufacturer, architecture, package, pin_count, flash_kb, sram_kb, core_voltage, io_voltage, reference_manual_url, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        mcuData.code, mcuData.name, mcuData.family, mcuData.manufacturer, mcuData.architecture,
        mcuData.package, mcuData.pin_count, mcuData.flash_kb, mcuData.sram_kb, mcuData.core_voltage,
        mcuData.io_voltage, mcuData.reference_manual_url, mcuData.notes,
      ]
    );
    for (const p of pinsData) {
      const pinId = await insert(
        `INSERT INTO mcu_pins (mcu_id, pin_number, pin_name, gpio_name, port, default_function, direction_capabilities, voltage_tolerance, max_current_ma, is_strapping, is_reserved, reserved_reason, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          mcuId, p.pin_number, p.pin_name, p.gpio_name, p.port, p.default_function,
          JSON.stringify(p.direction_capabilities), p.voltage_tolerance, p.max_current_ma,
          p.is_strapping ? 1 : 0, p.is_reserved ? 1 : 0, p.reserved_reason, p.notes,
        ]
      );
      for (const pm of p.peripherals) {
        await insert(
          `INSERT INTO peripheral_mappings (mcu_id, pin_id, peripheral_type, peripheral_instance, signal_name, alternate_function, restrictions)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [mcuId, pinId, pm.type, pm.instance, pm.signal, pm.af, pm.restrictions]
        );
      }
    }
  }
}

export function validatePinAssignments(
  mcu: Record<string, any>,
  pins: Array<Record<string, any>>,
  mappings: Array<Record<string, any>>,
  requested: Array<Record<string, any>>,
  options: Record<string, any> = {}
): Record<string, any> {
  const wifiEnabled = Boolean(options.wifi_enabled ?? (mcu.family === "ESP32" || mcu.family === "ESP32-S3"));
  const usbEnabled = Boolean(options.usb_enabled ?? false);
  const swdEnabled = Boolean(options.swd_enabled ?? true);

  const pinByNum = new Map<number, Record<string, any>>();
  for (const p of pins) pinByNum.set(Number(p.pin_number), p);

  const mapByPin = new Map<number, Array<Record<string, any>>>();
  for (const m of mappings) {
    const pid = Number(m.pin_id);
    if (!mapByPin.has(pid)) mapByPin.set(pid, []);
    mapByPin.get(pid)!.push(m);
  }

  const pinUsageCount = new Map<number, number>();
  const signalUsage = new Map<string, number[]>();
  const pwmSlicesUsed = new Map<string, number[]>();
  const extiLineUsage = new Map<string, number[]>();
  let canUsed = false;
  let usbUsed = usbEnabled;

  for (const req of requested) {
    const pnum = Number(req.pin_number);
    pinUsageCount.set(pnum, (pinUsageCount.get(pnum) || 0) + 1);
    const sigKey = `${req.peripheral_instance || ""}:${req.signal_name || ""}`;
    if (!signalUsage.has(sigKey)) signalUsage.set(sigKey, []);
    signalUsage.get(sigKey)!.push(pnum);
    if (req.peripheral_type === "CAN") canUsed = true;
    if (req.peripheral_type === "USB") usbUsed = true;
    if (req.peripheral_type === "PWM" && mcu.code === "RP2040") {
      const inst = String(req.peripheral_instance || "");
      if (!pwmSlicesUsed.has(inst)) pwmSlicesUsed.set(inst, []);
      pwmSlicesUsed.get(inst)!.push(pnum);
    }
    if (req.peripheral_type === "EXTI" && (mcu.family === "STM32F103" || mcu.family === "STM32F4")) {
      const pinObj = pinByNum.get(pnum);
      const digits = String(pinObj?.gpio_name || "").replace(/\D/g, "");
      if (digits) {
        if (!extiLineUsage.has(digits)) extiLineUsage.set(digits, []);
        extiLineUsage.get(digits)!.push(pnum);
      }
    }
  }

  const results: Array<Record<string, any>> = [];
  const counts = { green: 0, yellow: 0, red: 0 };

  for (const req of requested) {
    const pnum = Number(req.pin_number);
    const ptype = String(req.peripheral_type || "GPIO").toUpperCase();
    const pinst = String(req.peripheral_instance || "");
    const psig = String(req.signal_name || "");
    const direction = String(req.direction || "BIDIR").toUpperCase();
    const extV = req.external_voltage_v;

    const pin = pinByNum.get(pnum);
    if (!pin) {
      results.push({ ...req, status: "RED", issues: ["Pin number does not exist on selected MCU"], suggestions: [] });
      counts.red++;
      continue;
    }

    const dirs = parseJsonField<string[]>(pin.direction_capabilities, []);
    const isReserved = Boolean(pin.is_reserved);
    const isStrapping = Boolean(pin.is_strapping);
    const conflicts: string[] = [];
    const warnings: string[] = [];

    if (isReserved) {
      conflicts.push(`Pin ${pin.pin_name} is hardware-reserved (${pin.reserved_reason}).`);
    }
    if ((pinUsageCount.get(pnum) || 0) > 1) {
      conflicts.push(`Multiple peripherals assigned to physical pin ${pin.pin_name} (#${pnum}).`);
    }
    if (direction === "OUTPUT" && !dirs.includes("OUTPUT")) {
      conflicts.push(`${pin.pin_name} (${pin.gpio_name}) is INPUT-ONLY and cannot drive OUTPUT.`);
    }

    const pinMaps = mapByPin.get(Number(pin.id)) || [];
    const allowed = pinMaps.some(
      (pm) => pm.peripheral_type === ptype && (!pinst || pm.peripheral_instance === pinst || pm.signal_name === psig)
    );
    if (!isReserved && !allowed) {
      conflicts.push(`Pin ${pin.pin_name} does not support ${ptype} (${pinst} ${psig}) in hardware mux.`);
    }

    const sigKey = `${pinst}:${psig}`;
    const isFixedTimerCh = (ptype === "PWM" || ptype === "TIMER") && ["STM32F103", "STM32F4", "ATmega328P"].includes(mcu.family);
    if ((!["GPIO", "EXTI", "PWM", "TIMER"].includes(ptype) || isFixedTimerCh) && (signalUsage.get(sigKey)?.length || 0) > 1) {
      conflicts.push(`Peripheral signal ${pinst} ${psig} assigned to multiple pins.`);
    }

    if (ptype === "EXTI" && (mcu.family === "STM32F103" || mcu.family === "STM32F4") && pin.gpio_name) {
      const extiNum = String(pin.gpio_name).replace(/\D/g, "");
      if (extiNum && (extiLineUsage.get(extiNum)?.length || 0) > 1) {
        conflicts.push(`STM32 EXTI line EXTI${extiNum} can only be mapped to one GPIO port at a time.`);
      }
    }

    if (extV !== undefined && extV !== null && Number(extV) > 3.6 && !String(pin.voltage_tolerance).includes("5V")) {
      conflicts.push(`External voltage ${extV}V exceeds ${pin.voltage_tolerance} rating on ${pin.pin_name} (requires level shifter!).`);
    }

    if (isStrapping) {
      warnings.push(`Boot-strapping pin (${pin.notes || "check boot logic level"}).`);
    }

    if (mcu.family === "ESP32" || mcu.family === "ESP32-S3") {
      if (ptype === "ADC" && pinst === "ADC2" && wifiEnabled) {
        conflicts.push("ESP32 ADC2 cannot be used simultaneously with Wi-Fi; use an ADC1 pin.");
      }
      if (["GPIO1", "GPIO3", "GPIO43", "GPIO44"].includes(pin.gpio_name)) {
        warnings.push("Shared with UART0 programming/debug console.");
      }
      if (mcu.code === "ESP32-S3" && ["GPIO19", "GPIO20"].includes(pin.gpio_name) && usbEnabled && ptype !== "USB") {
        conflicts.push("GPIO19/GPIO20 reserved for native USB OTG when USB is enabled.");
      }
    }

    if (mcu.family === "STM32F103" || mcu.family === "STM32F4") {
      if (swdEnabled && ["PA13", "PA14"].includes(pin.gpio_name) && ptype !== "BOOT") {
        warnings.push("Reassigning PA13/PA14 disables SWD ST-Link debugging.");
      }
      if (["PC13", "PC14", "PC15"].includes(pin.gpio_name)) {
        warnings.push("Low-current backup domain pin (3 mA max sink/source).");
      }
      if (mcu.code === "STM32F103" && canUsed && usbUsed) {
        conflicts.push("STM32F103 USB and CAN1 share packet buffer SRAM and PA11/PA12 and cannot operate simultaneously.");
      }
    }

    if (mcu.code === "RP2040" && ptype === "PWM" && (pwmSlicesUsed.get(pinst)?.length || 0) > 1) {
      warnings.push(`RP2040 ${pinst} channels A and B share the same hardware counter frequency.`);
    }

    const suggestions: string[] = [];
    if (conflicts.length) {
      for (const candidatePin of pins) {
        const cNum = Number(candidatePin.pin_number);
        if (pinUsageCount.has(cNum) || Boolean(candidatePin.is_reserved)) continue;
        const cDirs = parseJsonField<string[]>(candidatePin.direction_capabilities, []);
        if (direction === "OUTPUT" && !cDirs.includes("OUTPUT")) continue;
        const cMaps = mapByPin.get(Number(candidatePin.id)) || [];
        const ok = cMaps.some(
          (pm) =>
            pm.peripheral_type === ptype &&
            !((mcu.family === "ESP32" || mcu.family === "ESP32-S3") && ptype === "ADC" && pm.peripheral_instance === "ADC2" && wifiEnabled)
        );
        if (ok) {
          suggestions.push(`Pin ${cNum} (${candidatePin.pin_name})`);
          if (suggestions.length >= 4) break;
        }
      }
    }

    const status = conflicts.length ? "RED" : warnings.length ? "YELLOW" : "GREEN";
    if (status === "RED") counts.red++;
    else if (status === "YELLOW") counts.yellow++;
    else counts.green++;

    results.push({
      pin_number: pnum,
      pin_name: pin.pin_name,
      gpio_name: pin.gpio_name,
      peripheral_type: ptype,
      peripheral_instance: pinst,
      signal_name: psig,
      direction,
      status,
      issues: [...conflicts, ...warnings],
      suggestions,
    });
  }

  return {
    mcu_code: mcu.code,
    mcu_name: mcu.name,
    summary: counts,
    has_conflicts: counts.red > 0,
    assignments: results,
  };
}
