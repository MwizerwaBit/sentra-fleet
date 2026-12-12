// NEO-6M on UART1. Call loop() often; it never blocks.
#pragma once
#include <Arduino.h>
#include <TinyGPSPlus.h>

class GpsModule {
 public:
  void begin(int rxPin, int txPin, uint32_t baud);
  void loop();

  bool hasFix() const;
  double lat() { return gps_.location.lat(); }
  double lon() { return gps_.location.lng(); }
  float speedKmh() { return gps_.speed.isValid() ? (float)gps_.speed.kmph() : 0.0f; }
  float heading() { return gps_.course.isValid() ? (float)gps_.course.deg() : 0.0f; }
  uint8_t sats() { return gps_.satellites.isValid() ? (uint8_t)gps_.satellites.value() : 0; }
  float hdop() { return gps_.hdop.isValid() ? (float)gps_.hdop.hdop() : 99.9f; }
  /** UTC Unix time from GPS, 0 if not known yet. */
  uint32_t epoch();

  // Health
  bool dataFlowing() const { return millis() - lastCharMs_ < 3000; }
  uint32_t chars() { return gps_.charsProcessed(); }
  uint32_t fixAgeS();

 private:
  HardwareSerial serial_{1};
  TinyGPSPlus gps_;
  uint32_t lastCharMs_ = 0;
};
