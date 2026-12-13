// A network path that can carry one HTTP request. Implemented by 4G (modem) and WiFi.
#pragma once
#include <Arduino.h>
#include <SSLClient.h>
#include <string>
#include "../hal/ModemAir780.h"
#include "ModemTcpClient.h"

namespace http { struct Url; }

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

/** 4G: HTTPS made on the ESP32 (mbedTLS, with SNI) over the modem's TCP socket; the connection is reused. */
class CellTransport : public ITransport {
 public:
  explicit CellTransport(ModemAir780& m);
  const char* name() const override { return "cell"; }
  bool up() override { return modem_.isConnected(); }
  int request(const char* method, const String& url, const String& body,
              const HttpHeader* headers, size_t n, String* response) override;
  /** Close the kept connection (before sleep or when the network changes). */
  void drop();
 private:
  bool open(const http::Url& u);
  ModemAir780& modem_;
  ModemTcpClient tcp_;
  SSLClient tls_;
  std::string host_;
  unsigned port_ = 0;
  bool tlsUsed_ = true;
};

class WifiTransport : public ITransport {
 public:
  const char* name() const override { return "wifi"; }
  bool up() override;
  int request(const char* method, const String& url, const String& body,
              const HttpHeader* headers, size_t n, String* response) override;
};
