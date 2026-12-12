#include "FuelSource.h"
#include "driver/twai.h"
#include "../util/Log.h"

// ---------------------------------------------------------------- ADC
bool AdcFuelSource::begin() {
  analogSetPinAttenuation(pin_, ADC_11db);
  if (ra_ >= 0) { pinMode(ra_, OUTPUT); digitalWrite(ra_, LOW); }
  if (rb_ >= 0) { pinMode(rb_, OUTPUT); digitalWrite(rb_, LOW); }
  return true;
}

float AdcFuelSource::read() {
  // 5 fast reads, middle value: removes single-sample spikes.
  int v[5];
  for (int i = 0; i < 5; i++) v[i] = analogReadMilliVolts(pin_);
  for (int i = 1; i < 5; i++) { int k = v[i], j = i - 1; while (j >= 0 && v[j] > k) { v[j + 1] = v[j]; j--; } v[j + 1] = k; }
  return (float)v[2];
}

const char* AdcFuelSource::status(float mv, float noise) const {
  if (isnan(mv)) return "open";
  if (mv < 50) return "open";
  if (mv > 3000) return "over";
  if (noise > 80) return "noisy";
  return "ok";
}

void AdcFuelSource::setRange(uint8_t range) {
  if (ra_ >= 0) digitalWrite(ra_, (range & 1) ? HIGH : LOW);
  if (rb_ >= 0) digitalWrite(rb_, (range & 2) ? HIGH : LOW);
}

// ---------------------------------------------------------------- OBD-II (CAN, 500 kbit/s, 11-bit IDs)
bool ObdFuelSource::begin() {
  if (started_) return true;
  twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT((gpio_num_t)tx_, (gpio_num_t)rx_, TWAI_MODE_NORMAL);
  twai_timing_config_t t = TWAI_TIMING_CONFIG_500KBITS();
  twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&g, &t, &f) != ESP_OK || twai_start() != ESP_OK) {
    LOGE("OBD", "CAN start failed");
    return false;
  }
  started_ = true;
  LOGI("OBD", "CAN started 500k");
  return true;
}

float ObdFuelSource::read() {
  if (!started_ && !begin()) return NAN;
  twai_message_t req = {};
  req.identifier = 0x7DF;               // functional request to all ECUs
  req.data_length_code = 8;
  const uint8_t d[8] = {0x02, 0x01, 0x2F, 0x55, 0x55, 0x55, 0x55, 0x55};  // mode 01, PID 2F fuel level
  memcpy(req.data, d, 8);
  if (twai_transmit(&req, pdMS_TO_TICKS(50)) != ESP_OK) return NAN;
  uint32_t t0 = millis();
  while (millis() - t0 < 150) {
    twai_message_t rx;
    if (twai_receive(&rx, pdMS_TO_TICKS(20)) != ESP_OK) continue;
    if (rx.identifier >= 0x7E8 && rx.identifier <= 0x7EF && rx.data[1] == 0x41 && rx.data[2] == 0x2F) {
      lastOkMs_ = millis();
      return rx.data[3] * 1000.0f / 255.0f;   // per-mille of tank
    }
  }
  return NAN;
}

const char* ObdFuelSource::status(float permille, float) const {
  if (!started_ || millis() - lastOkMs_ > 30000) return "obd_none";
  if (isnan(permille)) return "obd_none";
  return "ok";
}
