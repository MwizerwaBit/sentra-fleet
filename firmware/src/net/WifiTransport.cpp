#include "Transport.h"
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

bool WifiTransport::up() { return WiFi.status() == WL_CONNECTED; }

int WifiTransport::request(const char* method, const String& url, const String& body,
                           const HttpHeader* headers, size_t n, String* response) {
  if (!up()) return -1;
  HTTPClient http;
  WiFiClientSecure secure;
  WiFiClient plain;
  bool tls = url.startsWith("https");
  if (tls) {
    // TODO(security): pin the Cloudflare root certificates (see docs/specs/security.md).
    secure.setInsecure();
    if (!http.begin(secure, url)) return -1;
  } else {
    if (!http.begin(plain, url)) return -1;
  }
  http.setTimeout(20000);
  for (size_t i = 0; i < n; i++) http.addHeader(headers[i].name, headers[i].value);
  int status;
  if (strcmp(method, "POST") == 0) {
    http.addHeader("Content-Type", "application/json");
    status = http.POST(body);
  } else {
    status = http.GET();
  }
  if (response && status > 0) *response = http.getString();
  http.end();
  return status;
}
