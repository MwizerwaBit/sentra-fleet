// Arduino Client over the Air780 TCP socket, so the ESP32's TLS (SSLClient / mbedTLS) can run on top of 4G.
//
// available() pulls everything the modem holds into a 16 KB buffer (one TLS record). The TLS library waits
// until available() covers the whole record it wants; a smaller buffer made it sit in its read timeout
// (20 s per certificate piece) and Cloudflare closed the half-finished handshake.
#pragma once
#include <Arduino.h>
#include <Client.h>
#include "../hal/ModemAir780.h"

class ModemTcpClient : public Client {
 public:
  static constexpr int CAP = 16 * 1024 + 512;

  explicit ModemTcpClient(ModemAir780& m) : modem_(m), buf_((uint8_t*)malloc(CAP)) {}
  ~ModemTcpClient() override { free(buf_); }
  ModemTcpClient(const ModemTcpClient&) = delete;
  ModemTcpClient& operator=(const ModemTcpClient&) = delete;

  int connect(IPAddress ip, uint16_t port) override { return connect(ip.toString().c_str(), port); }
  int connect(const char* host, uint16_t port) override {
    pos_ = len_ = 0;
    return buf_ && modem_.tcpOpen(host, port) ? 1 : 0;
  }
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t* buf, size_t n) override { return modem_.tcpSend(buf, n) ? n : 0; }
  int available() override { fill(); return len_ - pos_; }
  int read() override { uint8_t b; return read(&b, 1) == 1 ? b : -1; }
  int read(uint8_t* buf, size_t n) override {
    if (pos_ == len_) fill();
    if (pos_ == len_) return modem_.tcpIsOpen() ? 0 : -1;
    size_t k = min(n, (size_t)(len_ - pos_));
    memcpy(buf, buf_ + pos_, k);
    pos_ += k;
    return (int)k;
  }
  int peek() override { fill(); return pos_ < len_ ? buf_[pos_] : -1; }
  void flush() override {}
  void stop() override { modem_.tcpClose(); pos_ = len_ = 0; }
  uint8_t connected() override { return modem_.tcpIsOpen() || pos_ < len_; }
  operator bool() override { return connected(); }

 private:
  /** Moves what the modem holds into the buffer: back-to-back reads while data comes, else one poll per 30 ms. */
  void fill() {
    if (!buf_ || !modem_.tcpIsOpen() || millis() - lastEmptyMs_ < 30) return;
    if (pos_ > 0) { memmove(buf_, buf_ + pos_, len_ - pos_); len_ -= pos_; pos_ = 0; }
    while (len_ < CAP) {
      int n = modem_.tcpRead(buf_ + len_, min(1460, CAP - len_));
      if (n <= 0) { lastEmptyMs_ = millis(); break; }
      len_ += n;
    }
  }

  ModemAir780& modem_;
  uint8_t* buf_;
  int pos_ = 0, len_ = 0;
  uint32_t lastEmptyMs_ = 0;
};
