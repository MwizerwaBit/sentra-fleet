// Air780 (LTE Cat.1) driver over AT commands on UART2.
// All waits call the "pump" callback so GPS, buttons and LEDs keep running.
//
// The modem only carries a raw TCP socket (AT+CIPSTART / CIPSEND / CIPRXGET, single link, manual receive).
// TLS runs on the ESP32 (net/CellTransport): the modem's own HTTPS sends no server name (SNI), and
// Cloudflare refuses such handshakes (+HTTPACTION status 605, tested on AirM2M_780EX_V1179).
#pragma once
#include <Arduino.h>
#include <functional>

class ModemAir780 {
 public:
  using Pump = std::function<void()>;

  void begin(int rxPin, int txPin, int pwrKeyPin, uint32_t baud, Pump pump);

  /** True if the modem answers "AT". */
  bool alive();
  /** Press the power key if the modem is silent. */
  bool powerOn();
  void powerOff();

  /** SIM ready, registered, data bearer open. Blocks up to ~3 min (pumping). */
  bool connect(const String& apn);
  bool isConnected() const { return connected_; }
  void markDown() { connected_ = false; tcpOpen_ = false; }

  // ---- one TCP socket (single link)
  bool tcpOpen(const char* host, uint16_t port, uint32_t timeoutMs = 30000);
  /** Sends all bytes (in 1460-byte pieces). False = socket closed or error. */
  bool tcpSend(const uint8_t* buf, size_t len);
  /** Reads what has arrived, up to max (1460). 0 = nothing yet, -1 = socket closed or error. */
  int tcpRead(uint8_t* buf, size_t max);
  void tcpClose();
  bool tcpIsOpen() const { return tcpOpen_; }

  // Health
  bool simReady() const { return simOk_; }
  bool registered() const { return regOk_; }
  int csq() const { return csq_; }
  uint16_t failures() const { return failures_; }
  int readCsq();

 private:
  bool at(const String& cmd, const char* expect = "OK", uint32_t timeoutMs = 3000, String* out = nullptr);
  bool waitFor(const char* token, uint32_t timeoutMs, String* out);
  /** Waits for one of okTokens; stops early on "ERROR", "FAIL" or "CLOSED". Returns the index found, or -1. */
  int waitAny(std::initializer_list<const char*> okTokens, uint32_t timeoutMs, String* out = nullptr);
  void pressPowerKey(uint32_t ms);

  HardwareSerial serial_{2};
  int pwrKey_ = -1;
  Pump pump_;
  bool connected_ = false, simOk_ = false, regOk_ = false, tcpOpen_ = false;
  String apn_, ipAddr_;
  bool openScene();
  int csq_ = 99;
  uint16_t failures_ = 0;
};
