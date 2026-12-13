// HTTP/1.1 on the wire, for transports that only give a byte stream (4G: TLS on the ESP32 over a modem socket).
// Pure C++ (no Arduino), unit-tested on the PC: test/test_http_wire.
#pragma once
#include <cstddef>
#include <cctype>
#include <cstdlib>
#include <string>
#include <utility>
#include <vector>

namespace http {

struct Url {
  bool tls = true;
  std::string host;
  unsigned port = 443;
  std::string path = "/";
};

/** Splits "https://host[:port]/path". Returns false if the URL is not http(s). */
inline bool parseUrl(const std::string& url, Url* u) {
  size_t p;
  if (url.rfind("https://", 0) == 0) { u->tls = true; u->port = 443; p = 8; }
  else if (url.rfind("http://", 0) == 0) { u->tls = false; u->port = 80; p = 7; }
  else return false;
  size_t slash = url.find('/', p);
  std::string hostPort = url.substr(p, slash == std::string::npos ? std::string::npos : slash - p);
  u->path = slash == std::string::npos ? "/" : url.substr(slash);
  size_t colon = hostPort.find(':');
  if (colon != std::string::npos) {
    u->port = (unsigned)std::atoi(hostPort.c_str() + colon + 1);
    hostPort.resize(colon);
  }
  u->host = hostPort;
  return !u->host.empty() && u->port > 0;
}

/** Request head + body. keepAlive: the connection stays open for the next request (no new TLS handshake). */
inline std::string buildRequest(const char* method, const Url& u, const std::vector<std::pair<std::string, std::string>>& headers,
                                const std::string& body, bool keepAlive = false) {
  std::string r = std::string(method) + " " + u.path + " HTTP/1.1\r\nHost: " + u.host + "\r\n";
  r += std::string("User-Agent: SentraBox\r\nAccept: application/json\r\nConnection: ") + (keepAlive ? "keep-alive" : "close") + "\r\n";
  for (auto& h : headers) r += h.first + ": " + h.second + "\r\n";
  if (!body.empty() || std::string(method) == "POST") {
    r += "Content-Type: application/json\r\nContent-Length: " + std::to_string(body.size()) + "\r\n";
  }
  return r + "\r\n" + body;
}

/** Incremental response parser: feed bytes as they arrive; done() when the whole body is in. */
class Response {
 public:
  void feed(const char* data, size_t n) {
    for (size_t i = 0; i < n && !done_ && !bad_; i++) step(data[i]);
  }
  /** Call when the connection closed: a body without length ends here. */
  void closed() { if (phase_ == Body && length_ < 0 && !chunked_) done_ = true; }
  bool done() const { return done_; }
  bool bad() const { return bad_; }
  int status() const { return status_; }
  /** The server said "Connection: close": do not reuse the connection. */
  bool closeAfter() const { return close_; }
  const std::string& body() const { return body_; }

 private:
  enum Phase { Status, Headers, Body, ChunkSize, ChunkData, ChunkEnd, Trailer };

  static bool startsWithNoCase(const std::string& s, const char* p) {
    for (size_t i = 0; p[i]; i++) {
      if (i >= s.size() || std::tolower((unsigned char)s[i]) != std::tolower((unsigned char)p[i])) return false;
    }
    return true;
  }

  void line(const std::string& l) {
    switch (phase_) {
      case Status: {
        // "HTTP/1.1 200 OK"
        size_t sp = l.find(' ');
        if (l.rfind("HTTP/", 0) != 0 || sp == std::string::npos) { bad_ = true; return; }
        status_ = std::atoi(l.c_str() + sp + 1);
        phase_ = Headers;
        break;
      }
      case Headers:
        if (l.empty()) {
          if (chunked_) phase_ = ChunkSize;
          else if (length_ == 0 || status_ == 204 || status_ == 304) done_ = true;
          else phase_ = Body;
        } else if (startsWithNoCase(l, "content-length:")) {
          length_ = std::atol(l.c_str() + 15);
        } else if (startsWithNoCase(l, "transfer-encoding:") && l.find("chunked") != std::string::npos) {
          chunked_ = true;
        } else if (startsWithNoCase(l, "connection:") && l.find("close") != std::string::npos) {
          close_ = true;
        }
        break;
      case ChunkSize:
        chunkLeft_ = std::strtol(l.c_str(), nullptr, 16);
        phase_ = chunkLeft_ > 0 ? ChunkData : Trailer;
        break;
      case ChunkEnd:
        phase_ = ChunkSize;
        break;
      case Trailer:
        if (l.empty()) done_ = true;
        break;
      default:
        break;
    }
  }

  void step(char c) {
    if (phase_ == Body) {
      body_ += c;
      if (length_ >= 0 && (long)body_.size() >= length_) done_ = true;
      return;
    }
    if (phase_ == ChunkData) {
      body_ += c;
      if (--chunkLeft_ == 0) phase_ = ChunkEnd;
      return;
    }
    if (c == '\n') {
      if (!cur_.empty() && cur_.back() == '\r') cur_.pop_back();
      std::string l;
      l.swap(cur_);
      line(l);
    } else if (cur_.size() < 2048) {
      cur_ += c;
    } else {
      bad_ = true;
    }
  }

  Phase phase_ = Status;
  std::string cur_, body_;
  int status_ = 0;
  long length_ = -1, chunkLeft_ = 0;
  bool chunked_ = false, done_ = false, bad_ = false, close_ = false;
};

}  // namespace http
