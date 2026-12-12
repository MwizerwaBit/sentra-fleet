#include "Inputs.h"

// ---------------------------------------------------------------- Ignition
void IgnitionInput::begin(int pin) {
  pin_ = pin;
  pinMode(pin_, INPUT_PULLUP);
  raw_ = state_ = digitalRead(pin_) == LOW;
  rawSinceMs_ = changedMs_ = millis();
}

int IgnitionInput::update() {
  bool r = digitalRead(pin_) == LOW;
  uint32_t now = millis();
  if (r != raw_) { raw_ = r; rawSinceMs_ = now; }
  uint32_t need = raw_ ? 500 : 5000;   // ON after 0.5 s, OFF after 5 s (ignore cranking)
  if (raw_ != state_ && now - rawSinceMs_ >= need) {
    state_ = raw_;
    changedMs_ = now;
    return state_ ? +1 : -1;
  }
  return 0;
}

// ---------------------------------------------------------------- Power
void PowerMonitor::begin(int vbatPin, float r1, float r2, int v5Pin, float v5Ratio, int battPin) {
  vbatPin_ = vbatPin; v5Pin_ = v5Pin; battPin_ = battPin;
  ratio_ = (r1 + r2) / r2; v5Ratio_ = v5Ratio;
  for (int p : {vbatPin_, v5Pin_, battPin_}) if (p >= 0) analogSetPinAttenuation(p, ADC_11db);
  update();
}

float PowerMonitor::readV(int pin, float ratio) {
  if (pin < 0) return 0;
  uint32_t s = 0;
  for (int i = 0; i < 8; i++) s += analogReadMilliVolts(pin);
  return s / 8.0f / 1000.0f * ratio;
}

void PowerMonitor::update() {
  // Light smoothing so one bad sample does not trigger alerts.
  float v = readV(vbatPin_, ratio_);
  vbat_ = vbat_ == 0 ? v : vbat_ * 0.7f + v * 0.3f;
  if (v5Pin_ >= 0) v5_ = readV(v5Pin_, v5Ratio_);
  if (battPin_ >= 0) batt_ = readV(battPin_, 2.0f);
}

// ---------------------------------------------------------------- Button
void Button::begin(int pin, bool activeLow) {
  pin_ = pin; activeLow_ = activeLow;
  // GPIO34..39 have no internal pull resistors: external one required.
  if (pin_ < 34) pinMode(pin_, activeLow_ ? INPUT_PULLUP : INPUT_PULLDOWN);
  else pinMode(pin_, INPUT);
}

void Button::update() {
  bool raw = (digitalRead(pin_) == LOW) == activeLow_;
  uint32_t now = millis();
  if (raw != lastRaw_) { lastRaw_ = raw; changeMs_ = now; }
  if (raw != pressed_ && now - changeMs_ > 40) {   // 40 ms debounce
    pressed_ = raw;
    if (pressed_) downMs_ = now;
    else releasedMs_ = now - downMs_;
  }
}
