#include "Transport.h"
#include <SSLClient.h>
#include "ModemTcpClient.h"
#include "../util/HttpWire.h"
#include "../util/Log.h"

int CellTransport::request(const char* method, const String& url, const String& body,
                           const HttpHeader* headers, size_t n, String* response) {
  if (!up()) return -1;
  http::Url u;
  if (!http::parseUrl(url.c_str(), &u)) return -1;

  ModemTcpClient tcp(modem_);
  SSLClient tls(&tcp);
  // TODO(security): pin the Cloudflare root certificates, as for WiFi (see docs/specs/security.md).
  tls.setInsecure();
  tls.setHandshakeTimeout(40);   // seconds; 4G round trips are slow
  tls.setTimeout(20000);
  Client& c = u.tls ? static_cast<Client&>(tls) : static_cast<Client&>(tcp);

  uint32_t t0 = millis();
  if (!c.connect(u.host.c_str(), u.port)) {
    char err[100] = "";
    if (u.tls) tls.lastError(err, sizeof err);
    LOGW("CELL", "%s %s:%u failed after %lu ms %s", u.tls ? "TLS" : "TCP", u.host.c_str(), u.port, (unsigned long)(millis() - t0), err);
    c.stop();
    modem_.tcpClose();
    return -1;
  }

  LOGI("CELL", "%s up in %lu ms", u.tls ? "TLS" : "TCP", (unsigned long)(millis() - t0));
  std::vector<std::pair<std::string, std::string>> hs;
  for (size_t i = 0; i < n; i++) hs.emplace_back(headers[i].name, headers[i].value.c_str());
  std::string req = http::buildRequest(method, u, hs, body.c_str());
  if (c.write((const uint8_t*)req.data(), req.size()) != req.size()) {
    LOGW("CELL", "send failed");
    c.stop();
    modem_.tcpClose();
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
  c.stop();
  modem_.tcpClose();
  if (!res.done()) {
    LOGW("CELL", "no complete answer: %u bytes in %lu ms, status %d, socket %s", (unsigned)got,
         (unsigned long)(millis() - t0), res.status(), modem_.tcpIsOpen() ? "open" : "closed");
    return -1;
  }
  if (response) *response = res.body().c_str();
  return res.status();
}
