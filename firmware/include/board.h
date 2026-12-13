// Pin map and fixed hardware values per board revision.
// Select the board in platformio.ini (env:proto_a or env:pcb_a).
#pragma once
#include <stdint.h>

#if !defined(SENTRA_HW_PROTO_A) && !defined(SENTRA_HW_PCB_A)
#define SENTRA_HW_PROTO_A
#endif

namespace board {

#if defined(SENTRA_HW_PROTO_A)
constexpr const char* HW_NAME = "proto-a";
#else
constexpr const char* HW_NAME = "pcb-a";
#endif

// --- GPS (UART1) ---
constexpr int GPS_RX = 25;   // ESP32 receives (GPS TX)
constexpr int GPS_TX = 26;   // ESP32 sends   (GPS RX)
constexpr uint32_t GPS_BAUD = 9600;

// --- 4G modem Air780 (UART2) ---
constexpr int MODEM_RX = 16;   // ESP32 receives (modem TX)
constexpr int MODEM_TX = 17;   // ESP32 sends   (modem RX)
constexpr int MODEM_PWRKEY = 4; // Q2 base. HIGH = press power key
constexpr uint32_t MODEM_BAUD = 115200;

// --- Vehicle inputs ---
constexpr int IGN_IN = 32;      // Q1 collector, LOW = ignition ON (internal pull-up)
constexpr int FUEL_ADC = 34;    // fuel buffer output (ADC1)
constexpr int VBAT_ADC = 35;    // vehicle voltage divider (ADC1); ratio per board below

// --- microSD (VSPI) ---
constexpr int SD_CS = 5;        // SCK 18, MISO 19, MOSI 23 (VSPI defaults)

// --- Status LEDs (active HIGH, 1 kOhm each) ---
constexpr int LED_RED = 27;     // power / system
constexpr int LED_BLUE = 14;    // network
constexpr int LED_GREEN = 13;   // GPS

// --- Service buttons ---
constexpr int BTN_WIFI = 33;    // to GND when pressed, internal pull-up; RTC pin -> wakes from deep sleep

// --- Present only on PCB rev A ---
#if defined(SENTRA_HW_PCB_A)
constexpr bool HAS_V5_SENSE = true;
constexpr int V5_ADC = 36;              // 10k/10k divider on the 5 V rail
constexpr float V5_RATIO = 2.0f;
constexpr bool HAS_FUEL_RANGE = true;
constexpr int FUEL_RANGE_A = 2;         // gate of Q (adds R2b in parallel), pull-down on board
constexpr int FUEL_RANGE_B = 15;        // gate of Q (adds R2c in parallel), pull-down on board
constexpr bool HAS_CAN = true;
constexpr int CAN_TX = 21;              // SN65HVD230 D
constexpr int CAN_RX = 22;              // SN65HVD230 R
constexpr bool HAS_BATTERY = true;
constexpr int BATT_ADC = 39;            // backup cell voltage, 100k/100k divider; ~0 V = no battery module
constexpr float VBAT_R1 = 100000.0f, VBAT_R2 = 10000.0f;   // reads up to 36 V: 12 V and 24 V vehicles
constexpr int GPS_PWR = 0;              // P-MOSFET gate: LOW = GPS on. 10k pull-up = off at boot / in sleep
constexpr int BTN_RESET = 12;           // to 3V3 when pressed, 10 kOhm pull-DOWN on board (GPIO12 must be LOW at boot)
constexpr bool BTN_RESET_ACTIVE_LOW = false;
#else
constexpr bool HAS_V5_SENSE = false;
constexpr int V5_ADC = -1;
constexpr float V5_RATIO = 2.0f;
constexpr bool HAS_FUEL_RANGE = false;
constexpr int FUEL_RANGE_A = -1;
constexpr int FUEL_RANGE_B = -1;
constexpr bool HAS_CAN = false;         // add an SN65HVD230 on GPIO21/22 to enable OBD-II on the test board
constexpr int CAN_TX = 21;
constexpr int CAN_RX = 22;
constexpr bool HAS_BATTERY = false;
constexpr int BATT_ADC = -1;
constexpr float VBAT_R1 = 10000.0f, VBAT_R2 = 2200.0f;     // prototype: reads up to 18 V (12 V vehicles only)
constexpr int GPS_PWR = -1;             // prototype: GPS always powered
constexpr int BTN_RESET = 39;           // to GND when pressed. Input-only pin: EXTERNAL 10 kOhm pull-up to 3V3
constexpr bool BTN_RESET_ACTIVE_LOW = true;
#endif

}  // namespace board
