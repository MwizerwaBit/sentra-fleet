// Device ID (from the chip MAC), cloud token and boot counter. Survives settings reset.
#pragma once
#include <Arduino.h>

class DeviceIdentity {
 public:
  /** keepBoot > 0: woke from deep sleep, continue that session (no flash write). */
  void begin(uint32_t keepBoot = 0);
  const String& id() const { return id_; }
  const String& token() const { return token_; }
  bool hasToken() const { return token_.length() > 0; }
  void setToken(const String& t);
  void clearToken();
  uint32_t bootCount() const { return boot_; }

 private:
  String id_, token_;
  uint32_t boot_ = 0;
};
