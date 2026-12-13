// Arduino Client over the Air780 TCP socket, so the ESP32's TLS (SSLClient / mbedTLS) can run on top of 4G.
// Reads are buffered (one AT round trip fetches up to 1460 bytes) and polled at most every 30 ms.
#pragma once
#include <Arduino.h>
#include <Client.h>
#include "../hal/ModemAir780.h"

class ModemTcpClient : public Client {
 public:
  explicit ModemTcpClient(ModemAir780& m) : modem_(m) {}

  int connect(IPAddress ip, uint16_t port) override { return connect(ip.toString().c_str(), port); }
  int connect(const char* host, uint16_t port) override {
    pos_ = len_ = 0;
    return modem_.tcpOpen(host, port) ? 1 : 0;
  }
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t* buf, size_t n) override { return modem_.tcpSend(buf, n) ? n : 0; }
  int available() override { fill(); return len_ - pos_; }
  int read() override { uint8_t b; return read(&b, 1) == 1 ? b : -1; }
  int read(uint8_t* buf, size_t n) override {
    fill();
    if (pos_ == len_) return modem_.tcpIsOpen() ? 0 : -1;
    size_t k = min(n, (size_t)(len_ - pos_));
    memcpy(buf, rx_ + pos_, k);
    pos_ += k;
    return (int)k;
  }
  int peek() override { fill(); return pos_ < len_ ? rx_[pos_] : -1; }
  void flush() override {}
  void stop() override { modem_.tcpClose(); pos_ = len_ = 0; }
  uint8_t connected() override { return modem_.tcpIsOpen() || pos_ < len_; }
  operator bool() override { return connected(); }

 private:
  void fill() {
    if (pos_ < len_ || !modem_.tcpIsOpen() || millis() - lastPollMs_ < 30) return;
    lastPollMs_ = millis();
    int n = modem_.tcpRead(rx_, sizeof rx_);
    if (n > 0) { pos_ = 0; len_ = n; }
  }

  ModemAir780& modem_;
  uint8_t rx_[1460];
  int pos_ = 0, len_ = 0;
  uint32_t lastPollMs_ = 0;
};
