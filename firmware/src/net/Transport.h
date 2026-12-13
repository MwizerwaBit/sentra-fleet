// A network path that can carry one HTTP request. Implemented by 4G (modem) and WiFi.
#pragma once
#include <Arduino.h>
#include "../hal/ModemAir780.h"

struct HttpHeader {
  const char* name;
  String value;
};

class ITransport {
 public:
  virtual ~ITransport() = default;
  virtual const char* name() const = 0;   // "cell" | "wifi"
  virtual bool up() = 0;
  /** Returns HTTP status (or -1). */
  virtual int request(const char* method, const String& url, const String& body,
                      const HttpHeader* headers, size_t n, String* response) = 0;
};

/** 4G: HTTPS made on the ESP32 (mbedTLS, with SNI) over the modem's TCP socket. */
class CellTransport : public ITransport {
 public:
  explicit CellTransport(ModemAir780& m) : modem_(m) {}
  const char* name() const override { return "cell"; }
  bool up() override { return modem_.isConnected(); }
  int request(const char* method, const String& url, const String& body,
              const HttpHeader* headers, size_t n, String* response) override;
 private:
  ModemAir780& modem_;
};

class WifiTransport : public ITransport {
 public:
  const char* name() const override { return "wifi"; }
  bool up() override;
  int request(const char* method, const String& url, const String& body,
              const HttpHeader* headers, size_t n, String* response) override;
};
