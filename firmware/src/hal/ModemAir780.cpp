#include "ModemAir780.h"
#include "../util/Log.h"

void ModemAir780::begin(int rxPin, int txPin, int pwrKeyPin, uint32_t baud, Pump pump) {
  pwrKey_ = pwrKeyPin;
  pump_ = pump;
  pinMode(pwrKey_, OUTPUT);
  digitalWrite(pwrKey_, LOW);
  serial_.setRxBufferSize(2048);
  serial_.begin(baud, SERIAL_8N1, rxPin, txPin);
}

bool ModemAir780::waitFor(const char* token, uint32_t timeoutMs, String* out) {
  String buf;
  uint32_t t0 = millis();
  while (millis() - t0 < timeoutMs) {
    while (serial_.available()) {
      buf += (char)serial_.read();
      if (buf.indexOf(token) >= 0) { if (out) *out = buf; return true; }
      if (buf.indexOf("ERROR") >= 0) { if (out) *out = buf; return false; }
    }
    if (pump_) pump_();
    delay(2);
  }
  if (out) *out = buf;
  return false;
}

bool ModemAir780::at(const String& cmd, const char* expect, uint32_t timeoutMs, String* out) {
  while (serial_.available()) serial_.read();
  serial_.print(cmd);
  serial_.print("\r\n");
  String r;
  bool ok = waitFor(expect, timeoutMs, &r);
  if (out) *out = r;
  return ok;
}

void ModemAir780::pressPowerKey(uint32_t ms) {
  digitalWrite(pwrKey_, HIGH);  // Q2 ON -> PWRKEY pulled low
  uint32_t t0 = millis();
  while (millis() - t0 < ms) { if (pump_) pump_(); delay(5); }
  digitalWrite(pwrKey_, LOW);
}

bool ModemAir780::alive() {
  for (int i = 0; i < 3; i++) {
    if (at("AT", "OK", 600)) return true;
  }
  return false;
}

bool ModemAir780::powerOn() {
  if (alive()) return true;
  LOGI("MODEM", "silent -> power key");
  pressPowerKey(1200);
  uint32_t t0 = millis();
  while (millis() - t0 < 8000) {
    if (at("AT", "OK", 500)) { at("ATE0"); return true; }
  }
  LOGE("MODEM", "no answer after power key");
  return false;
}

void ModemAir780::powerOff() {
  connected_ = false;
  if (!at("AT+CPOWD=1", "OK", 5000)) pressPowerKey(1500);
}

int ModemAir780::readCsq() {
  String r;
  if (!at("AT+CSQ", "OK", 2000, &r)) return csq_ = 99;
  int p = r.indexOf("+CSQ:");
  csq_ = p < 0 ? 99 : r.substring(p + 5).toInt();
  return csq_;
}

bool ModemAir780::connect(const String& apn) {
  connected_ = simOk_ = regOk_ = false;
  LOGI("MODEM", "starting (up to 3 min: power, SIM, network, data)");
  if (!powerOn()) { failures_++; return false; }
  at("ATE0");
  simOk_ = at("AT+CPIN?", "READY", 5000);
  if (!simOk_) { LOGE("MODEM", "SIM not ready"); failures_++; return false; }
  LOGI("MODEM", "on, SIM ready, csq=%d, registering ...", readCsq());
  for (int i = 0; i < 30 && !regOk_; i++) {
    String r;
    at("AT+CEREG?", "OK", 2000, &r);
    regOk_ = r.indexOf(",1") >= 0 || r.indexOf(",5") >= 0;
    if (!regOk_ && i % 5 == 4) {   // every ~20 s: show progress (CEREG 0,2 = searching, 0,3 = denied)
      int p = r.indexOf("+CEREG:");
      LOGI("MODEM", "still registering: %s csq=%d", p < 0 ? "no answer" : r.substring(p, p + 12).c_str(), readCsq());
    }
    if (!regOk_) {
      uint32_t t0 = millis();
      while (millis() - t0 < 2000) { if (pump_) pump_(); delay(5); }
    }
  }
  readCsq();
  if (!regOk_) { LOGE("MODEM", "not registered (csq %d)", csq_); failures_++; return false; }
  LOGI("MODEM", "registered, opening data (APN '%s')", apn.c_str());
  at("AT+SAPBR=3,1,\"CONTYPE\",\"GPRS\"");
  if (apn.length()) at(String("AT+SAPBR=3,1,\"APN\",\"") + apn + "\"");
  at("AT+SAPBR=1,1", "OK", 30000);  // ERROR when already open: fine
  String r;
  at("AT+SAPBR=2,1", "OK", 5000, &r);
  connected_ = r.indexOf("+SAPBR: 1,1") >= 0;
  sslHost_ = "";
  if (!connected_) failures_++;
  LOGI("MODEM", "data %s csq=%d", connected_ ? "UP" : "FAIL", csq_);
  return connected_;
}

/**
 * HTTPS settings for the modem's HTTP stack (SSL context 153). Without them the module offers old TLS and no
 * server name, and Cloudflare closes the handshake: +HTTPACTION status 605 "SSL failed to establish channel".
 * TLS 1.2, no certificate check (the module has no clock or CA store; the token authenticates the box),
 * server name = host for SNI.
 */
void ModemAir780::configureSsl(const String& host) {
  if (sslHost_ == host) return;
  const String cmds[] = {
    "AT+SSLCFG=\"sslversion\",153,3",
    "AT+SSLCFG=\"seclevel\",153,0",
    "AT+SSLCFG=\"ciphersuite\",153,0XFFFF",
    "AT+SSLCFG=\"ignorelocaltime\",153,1",
    "AT+SSLCFG=\"negotiatetimeout\",153,60",
    String("AT+SSLCFG=\"hostname\",153,\"") + host + "\"",
  };
  bool allOk = true;
  for (const String& c : cmds) {
    String r;
    if (!at(c, "OK", 2000, &r)) { allOk = false; r.trim(); LOGW("MODEM", "%s -> %s", c.c_str(), r.length() ? r.c_str() : "no answer"); }
  }
  LOGI("MODEM", "HTTPS settings for %s %s", host.c_str(), allOk ? "OK" : "(some refused, see above)");
  sslHost_ = host;
}

int ModemAir780::http(const char* method, const String& url, const String& body,
                      const HttpHeader* headers, size_t headerCount, String* response, uint32_t timeoutMs) {
  if (!connected_) return -1;
  at("AT+HTTPTERM", "OK", 1500);
  if (!at("AT+HTTPINIT")) { failures_++; return -1; }
  at("AT+HTTPPARA=\"CID\",1");
  at(String("AT+HTTPPARA=\"URL\",\"") + url + "\"");
  if (url.startsWith("https")) {
    int h0 = url.indexOf("://") + 3, h1 = url.indexOf('/', h0);
    configureSsl(url.substring(h0, h1 < 0 ? url.length() : h1));
    at("AT+HTTPSSL=1");
  }
  if (headerCount) {
    String ud;
    for (size_t i = 0; i < headerCount; i++) {
      if (i) ud += "\\r\\n";
      ud += headers[i].name; ud += ": "; ud += headers[i].value;
    }
    at(String("AT+HTTPPARA=\"USERDATA\",\"") + ud + "\"");
  }
  bool post = strcmp(method, "POST") == 0;
  if (post) {
    at("AT+HTTPPARA=\"CONTENT\",\"application/json\"");
    if (!at(String("AT+HTTPDATA=") + body.length() + ",10000", "DOWNLOAD", 5000)) { at("AT+HTTPTERM"); failures_++; return -1; }
    serial_.print(body);
    if (!waitFor("OK", 10000, nullptr)) { at("AT+HTTPTERM"); failures_++; return -1; }
  }
  String r;
  int status = -1, len = 0;
  if (at(String("AT+HTTPACTION=") + (post ? "1" : "0"), "OK", 5000) && waitFor("+HTTPACTION:", timeoutMs, &r)) {
    // waitFor stops right after the token: read the rest of the line "<method>,<status>,<length>".
    String tail;
    waitFor("\n", 3000, &tail);
    r += tail;
    int p = r.indexOf("+HTTPACTION:");
    int c1 = r.indexOf(',', p);
    int c2 = r.indexOf(',', c1 + 1);
    status = r.substring(c1 + 1, c2).toInt();
    len = r.substring(c2 + 1).toInt();
  }
  if (response && status > 0 && len > 0 && len < 16384) {
    String rr;
    if (at("AT+HTTPREAD", "OK", 8000, &rr)) {
      int h = rr.indexOf("+HTTPREAD:");
      int nl = rr.indexOf('\n', h);
      int end = rr.lastIndexOf("\r\nOK");
      if (h >= 0 && nl > 0 && end > nl) *response = rr.substring(nl + 1, end);
    }
  }
  at("AT+HTTPTERM");
  if (status <= 0) {
    failures_++;
    r.trim();
    LOGW("MODEM", "http %s failed: %s", method, r.length() ? r.c_str() : "no +HTTPACTION");
  } else failures_ = 0;
  return status;
}
