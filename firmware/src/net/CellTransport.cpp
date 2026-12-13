#include "Transport.h"
#include "../util/HttpWire.h"
#include "../util/Log.h"

// One HTTPS connection is kept open between requests (HTTP keep-alive): the TLS handshake (~3 s, ~6 KB)
// then happens once instead of at every upload. A connection the server or the network dropped is noticed
// when sending or reading; the request is then repeated once on a fresh connection. Repeating is safe:
// the cloud ignores a batch it already has (409) and registration is idempotent.

CellTransport::CellTransport(ModemAir780& m) : modem_(m), tcp_(m), tls_(&tcp_) {
  // TODO(security): pin the Cloudflare root certificates, as for WiFi (see docs/specs/security.md).
  tls_.setInsecure();
  tls_.setHandshakeTimeout(40);   // seconds; 4G round trips are slow
  tls_.setTimeout(20000);
}

void CellTransport::drop() {
  tls_.stop();
  tcp_.stop();
  host_.clear();
}

bool CellTransport::open(const http::Url& u) {
  if (host_ == u.host && port_ == u.port && tls_.connected()) return true;
  drop();
  uint32_t t0 = millis();
  Client& c = u.tls ? static_cast<Client&>(tls_) : static_cast<Client&>(tcp_);
  if (!c.connect(u.host.c_str(), u.port)) {
    char err[100] = "";
    if (u.tls) tls_.lastError(err, sizeof err);
    LOGW("CELL", "%s %s:%u failed after %lu ms %s", u.tls ? "TLS" : "TCP", u.host.c_str(), u.port, (unsigned long)(millis() - t0), err);
    drop();
    return false;
  }
  LOGI("CELL", "%s up in %lu ms", u.tls ? "TLS" : "TCP", (unsigned long)(millis() - t0));
  host_ = u.host;
  port_ = u.port;
  tlsUsed_ = u.tls;
  return true;
}

int CellTransport::request(const char* method, const String& url, const String& body,
                           const HttpHeader* headers, size_t n, String* response) {
  if (!up()) { drop(); return -1; }
  http::Url u;
  if (!http::parseUrl(url.c_str(), &u)) return -1;
  std::vector<std::pair<std::string, std::string>> hs;
  for (size_t i = 0; i < n; i++) hs.emplace_back(headers[i].name, headers[i].value.c_str());
  std::string req = http::buildRequest(method, u, hs, body.c_str(), true);

  for (int attempt = 0; attempt < 2; attempt++) {
    bool reused = host_ == u.host && tls_.connected();
    if (!open(u)) return -1;
    Client& c = tlsUsed_ ? static_cast<Client&>(tls_) : static_cast<Client&>(tcp_);
    uint32_t t0 = millis();
    if (c.write((const uint8_t*)req.data(), req.size()) != req.size()) {
      LOGW("CELL", "send failed%s", reused ? " (old connection, trying a new one)" : "");
      drop();
      if (reused) continue;
      return -1;
    }
    http::Response res;
    size_t got = 0;
    uint8_t buf[512];
    uint32_t last = millis();
    while (!res.done() && !res.bad() && millis() - last < 30000) {
      int k = c.available() > 0 ? c.read(buf, sizeof buf) : 0;
      if (k > 0) { res.feed((const char*)buf, k); got += k; last = millis(); continue; }
      if (!c.connected()) { res.closed(); break; }
      delay(5);
    }
    if (!res.done()) {
      LOGW("CELL", "no complete answer: %u bytes in %lu ms, status %d, socket %s%s", (unsigned)got,
           (unsigned long)(millis() - t0), res.status(), modem_.tcpIsOpen() ? "open" : "closed",
           reused && got == 0 ? " (old connection, trying a new one)" : "");
      drop();
      if (reused && got == 0) continue;
      return -1;
    }
    if (res.closeAfter()) drop();
    if (response) *response = res.body().c_str();
    return res.status();
  }
  return -1;
}
