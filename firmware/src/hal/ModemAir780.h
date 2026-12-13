// Air780 (LTE Cat.1) driver over AT commands on UART2.
// All waits call the "pump" callback so GPS, buttons and LEDs keep running.
//
// HTTP uses the SIMCom-compatible command set (AT+SAPBR / AT+HTTP*) of the Luat AT firmware.
// VERIFY on hardware: AT+HTTPSSL for HTTPS and AT+HTTPPARA="USERDATA" for headers.
#pragma once
#include <Arduino.h>
#include <functional>

struct HttpHeader {
  const char* name;
  String value;
};

class ModemAir780 {
 public:
  using Pump = std::function<void()>;

  void begin(int rxPin, int txPin, int pwrKeyPin, uint32_t baud, Pump pump);

  /** True if the modem answers "AT". */
  bool alive();
  /** Press the power key if the modem is silent. */
  bool powerOn();
  void powerOff();

  /** SIM ready, registered, data bearer open. Blocks up to ~90 s (pumping). */
  bool connect(const String& apn);
  bool isConnected() const { return connected_; }
  void markDown() { connected_ = false; }

  /** HTTP(S) request. Returns HTTP status or -1. */
  int http(const char* method, const String& url, const String& body,
           const HttpHeader* headers, size_t headerCount, String* response, uint32_t timeoutMs = 45000);

  // Health
  bool simReady() const { return simOk_; }
  bool registered() const { return regOk_; }
  int csq() const { return csq_; }
  uint16_t failures() const { return failures_; }
  int readCsq();

 private:
  bool at(const String& cmd, const char* expect = "OK", uint32_t timeoutMs = 3000, String* out = nullptr);
  bool waitFor(const char* token, uint32_t timeoutMs, String* out);
  void pressPowerKey(uint32_t ms);

  HardwareSerial serial_{2};
  int pwrKey_ = -1;
  Pump pump_;
  bool connected_ = false, simOk_ = false, regOk_ = false;
  String sslHost_;                       // host the HTTPS settings were made for ("" = not yet)
  void configureSsl(const String& host);
  int csq_ = 99;
  uint16_t failures_ = 0;
};
