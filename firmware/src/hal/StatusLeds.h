// Three status LEDs. OFF by default (saves power, keeps the unit discreet).
// They turn on for a service window: 5 min after a button hold, during the WiFi setup window,
// or on command from the dashboard.
//
//  RED  (system):  steady = OK · 2 blinks = SD fault · fast = low voltage / restart loop
//  BLUE (network): slow = 4G · double = WiFi · fast = searching · off = offline
//  GREEN (GPS):    steady = fix · slow = searching · off = no GPS data
#pragma once
#include <Arduino.h>

enum class LedPattern : uint8_t { Off, Steady, Slow, Fast, Double, TwoBlinks };

class StatusLeds {
 public:
  void begin(int red, int blue, int green);
  void update();
  void setSystem(LedPattern p) { sys_ = p; }
  void setNetwork(LedPattern p) { net_ = p; }
  void setGps(LedPattern p) { gps_ = p; }
  /** Turn on for `minutes`. */
  void enableFor(uint32_t minutes);
  void disable() { untilMs_ = 0; warn_ = false; }
  bool active() const { return warn_ || (int32_t)(untilMs_ - millis()) > 0; }
  /** All three flashing fast: "reset coming" warning while the button is held. */
  void warning(bool on) { warn_ = on; }
 private:
  static bool level(LedPattern p, uint32_t t);
  int r_ = -1, b_ = -1, g_ = -1;
  LedPattern sys_ = LedPattern::Steady, net_ = LedPattern::Fast, gps_ = LedPattern::Slow;
  uint32_t untilMs_ = 0;
  bool warn_ = false;
};
