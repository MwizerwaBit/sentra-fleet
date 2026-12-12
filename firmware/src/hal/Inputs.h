// Ignition input, power monitor and service buttons.
#pragma once
#include <Arduino.h>

/** Ignition via Q1 (LOW = ON). OFF must last 5 s so cranking (ACC drop) is ignored. */
class IgnitionInput {
 public:
  void begin(int pin);
  /** Returns +1 on a confirmed ON edge, -1 on a confirmed OFF edge, 0 otherwise. */
  int update();
  bool on() const { return state_; }
  uint32_t sinceChangeMs() const { return millis() - changedMs_; }
 private:
  int pin_ = -1;
  bool state_ = false, raw_ = false;
  uint32_t rawSinceMs_ = 0, changedMs_ = 0;
};

/** Vehicle voltage and (PCB) 5 V rail / backup battery. */
class PowerMonitor {
 public:
  void begin(int vbatPin, float r1, float r2, int v5Pin, float v5Ratio, int battPin);
  void update();
  float vehicleV() const { return vbat_; }
  float rail5V() const { return v5_; }
  float batteryV() const { return batt_; }
 private:
  float readV(int pin, float ratio);
  int vbatPin_ = -1, v5Pin_ = -1, battPin_ = -1;
  float ratio_ = 1, v5Ratio_ = 2;
  float vbat_ = 0, v5_ = 0, batt_ = 0;
};

/** Debounced push button with hold-time tracking. */
class Button {
 public:
  void begin(int pin, bool activeLow);
  void update();
  bool pressed() const { return pressed_; }
  uint32_t heldMs() const { return pressed_ ? millis() - downMs_ : 0; }
  /** Duration of the last completed press (read once, then 0). */
  uint32_t takeRelease() { uint32_t d = releasedMs_; releasedMs_ = 0; return d; }
 private:
  int pin_ = -1;
  bool activeLow_ = true, pressed_ = false, lastRaw_ = false;
  uint32_t changeMs_ = 0, downMs_ = 0, releasedMs_ = 0;
};
