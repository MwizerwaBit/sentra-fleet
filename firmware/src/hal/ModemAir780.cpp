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

/** Answers "AT" within ~6 s. A module that is still starting needs a few seconds: pressing the power key
 *  during that time would switch it OFF again. */
bool ModemAir780::alive() {
  for (int i = 0; i < 6; i++) {
    if (at("AT", "OK", 1000)) return true;
  }
  return false;
}

bool ModemAir780::powerOn() {
  if (alive()) return true;
  LOGI("MODEM", "silent -> power key");
  pressPowerKey(1200);
  uint32_t t0 = millis();
  while (millis() - t0 < 15000) {   // start-up takes up to ~10 s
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
  for (int i = 0; i < 8 && !simOk_; i++) {   // the SIM needs a few seconds after the modem powers on
    simOk_ = at("AT+CPIN?", "READY", 2000);
    if (!simOk_) { uint32_t t0 = millis(); while (millis() - t0 < 1500) { if (pump_) pump_(); delay(5); } }
  }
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
  apn_ = apn;
  openScene();
  LOGI("MODEM", "data %s csq=%d ip=%s", connected_ ? "UP" : "FAIL", csq_, connected_ ? ipAddr_.c_str() : "-");
  return connected_;
}

int ModemAir780::waitAny(std::initializer_list<const char*> okTokens, uint32_t timeoutMs, String* out) {
  String buf;
  uint32_t t0 = millis();
  while (millis() - t0 < timeoutMs) {
    while (serial_.available()) {
      buf += (char)serial_.read();
      int i = 0;
      for (const char* t : okTokens) {
        if (buf.indexOf(t) >= 0) { if (out) *out = buf; return i; }
        i++;
      }
      if (buf.indexOf("ERROR") >= 0 || buf.indexOf("FAIL") >= 0 || buf.indexOf("CLOSED") >= 0) { if (out) *out = buf; return -1; }
    }
    if (pump_) pump_();
    delay(1);
  }
  if (out) *out = buf;
  return -1;
}

/** TCP/IP scene: single link, fast send (DATA ACCEPT), manual receive (CIPRXGET). Sets connected_. */
bool ModemAir780::openScene() {
  at("AT+CIPSHUT", "SHUT OK", 15000);
  at("AT+CIPMUX=0");
  at("AT+CIPQSEND=1");
  at("AT+CIPRXGET=1");
  at(apn_.length() ? String("AT+CSTT=\"") + apn_ + "\"" : String("AT+CSTT"));
  at("AT+CIICR", "OK", 60000);            // ERROR when the context is already active: fine
  String ip;
  at("AT+CIFSR", ".", 5000, &ip);
  String tail;
  waitFor("\n", 1000, &tail);
  ip += tail;
  ip.trim();
  connected_ = ip.indexOf('.') > 0;
  tcpOpen_ = false;
  if (!connected_) failures_++;
  ipAddr_ = connected_ ? ip : String();
  return connected_;
}

// ============================================================================ TCP socket
// SENTRA_MODEM_TRACE (bench "tls" test): log every send and read. Without it, only failures are logged.
#ifdef SENTRA_MODEM_TRACE
#define TRACE(...) LOGI("TCP", __VA_ARGS__)
#else
#define TRACE(...) do {} while (0)
#endif

static String printable(const String& s, size_t max = 60) {
  String o;
  for (size_t i = 0; i < s.length() && o.length() < max; i++) {
    char c = s[i];
    if (c == '\r') o += "\\r"; else if (c == '\n') o += "\\n"; else if (c >= 32 && c < 127) o += c; else o += '.';
  }
  return o;
}

bool ModemAir780::tcpOpen(const char* host, uint16_t port, uint32_t timeoutMs) {
  if (!connected_) return false;
  // A link the server closed stays in "TCP CLOSED" and refuses CIPSTART: close it first (ERROR if none: fine).
  at("AT+CIPCLOSE=1", "OK", 2000);
  tcpOpen_ = false;
  for (int attempt = 0; attempt < 2 && !tcpOpen_; attempt++) {
    if (attempt == 1) {
      LOGI("MODEM", "re-opening the data scene and trying again");
      if (!openScene()) return false;
    }
    String r;
    uint32_t t0 = millis();
    if (!at(String("AT+CIPSTART=\"TCP\",\"") + host + "\"," + port, "OK", 5000, &r)) {
      LOGW("MODEM", "CIPSTART refused: %s", printable(r).c_str());
      continue;
    }
    int k = waitAny({"CONNECT OK", "ALREADY CONNECT"}, timeoutMs, &r);
    tcpOpen_ = k >= 0;
    if (!tcpOpen_) LOGW("MODEM", "tcp %s:%u failed: %s", host, port, r.length() ? printable(r).c_str() : "timeout");
    else LOGI("MODEM", "tcp %s:%u open in %lu ms", host, port, (unsigned long)(millis() - t0));
  }
  return tcpOpen_;
}

bool ModemAir780::tcpSend(const uint8_t* buf, size_t len) {
  while (len > 0 && tcpOpen_) {
    size_t n = len > 1460 ? 1460 : len;
    String r;
    if (!at(String("AT+CIPSEND=") + n, ">", 5000, &r)) {
      LOGW("MODEM", "tcp send %u: no prompt: %s", (unsigned)n, printable(r).c_str());
      tcpOpen_ = false;
      return false;
    }
    serial_.write(buf, n);
    int sent = waitAny({"DATA ACCEPT", "SEND OK"}, 15000, &r);
    waitFor("\n", 200, nullptr);   // rest of the line (":<length>")
    if (sent < 0) {
      LOGW("MODEM", "tcp send %u failed: %s", (unsigned)n, r.length() ? printable(r).c_str() : "timeout");
      tcpOpen_ = false;
      return false;
    }
    TRACE("sent %u", (unsigned)n);
    buf += n;
    len -= n;
  }
  return tcpOpen_;
}

int ModemAir780::tcpRead(uint8_t* buf, size_t max) {
  if (!tcpOpen_) return -1;
  if (max > 1460) max = 1460;
  String pending;   // expected: only "+CIPRXGET: 1" (data waiting) or "CLOSED"
  while (serial_.available()) pending += (char)serial_.read();
  if (pending.length()) {
    String shown = pending;
    shown.trim();
    if (shown.length()) TRACE("urc: %s", printable(shown).c_str());
    if (pending.indexOf("+IPD") >= 0) LOGW("MODEM", "data pushed instead of held (CIPRXGET=1 not active): %s", printable(pending).c_str());
  }
  serial_.print(String("AT+CIPRXGET=2,") + max + "\r\n");
  // "+CIPRXGET: 2,<read>,<left>\r\n<read bytes>\r\nOK"
  String head;
  if (waitAny({"CIPRXGET: 2,"}, 3000, &head) < 0) {
    // Some firmware answers ERROR when nothing is waiting: only a closed socket counts as closed.
    String st, tail;
    at("AT+CIPSTATUS", "STATE:", 2000, &st);
    waitFor("\n", 500, &tail);
    st += tail;
    if (st.indexOf("CONNECT OK") >= 0) { TRACE("read: %s (still open)", printable(head).c_str()); return 0; }
    LOGW("MODEM", "tcp closed: read %s, %s", printable(head, 40).c_str(), printable(st, 60).c_str());
    tcpOpen_ = false;
    return -1;
  }
  String nums;
  if (!waitFor("\n", 1000, &nums)) return 0;
  int n = nums.toInt();
  if (n <= 0) { waitFor("OK", 500, nullptr); return 0; }
  if ((size_t)n > max) n = max;
  int got = 0;
  uint32_t t0 = millis();
  while (got < n && millis() - t0 < 3000) {
    while (serial_.available() && got < n) buf[got++] = (uint8_t)serial_.read();
    if (got < n) delay(1);
  }
  waitFor("OK", 500, nullptr);
  TRACE("read %d of %d", got, n);
  return got;
}

void ModemAir780::tcpClose() {
  if (tcpOpen_) at("AT+CIPCLOSE=1", "CLOSE OK", 3000);
  tcpOpen_ = false;
}
