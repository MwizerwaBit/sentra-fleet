#include "ConnectivityManager.h"
#include <WiFi.h>
#include "../util/Log.h"

static constexpr uint8_t CELL_FAILS_BEFORE_FALLBACK = 3;
static constexpr uint8_t UPLOAD_FAILS_BEFORE_RECONNECT = 3;
static constexpr uint32_t FALLBACK_CELL_RETRY_MS = 10UL * 60UL * 1000UL;

void ConnectivityManager::begin(bool setupWindow) {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  state_ = NetState::Offline;   // so the first enter() always logs a change
  enter(setupWindow ? NetState::SetupWindow : NetState::Cell);
}

const char* ConnectivityManager::stateName() const {
  switch (state_) {
    case NetState::SetupWindow: return "setup";
    case NetState::WifiSession: return "wifi";
    case NetState::Cell: return "cell";
    case NetState::WifiFallback: return "wifi_fb";
    case NetState::Offline: return "offline";
  }
  return "?";
}

void ConnectivityManager::enter(NetState s) {
  if (s != state_) changed_ = true;
  LOGI("NET", "%s -> %s", stateName(), [s] {
    switch (s) { case NetState::SetupWindow: return "setup"; case NetState::WifiSession: return "wifi";
                 case NetState::Cell: return "cell"; case NetState::WifiFallback: return "wifi_fb"; default: return "offline"; }
  }());
  if (s != NetState::Cell) cell_.drop();   // a kept 4G connection is useless on another path
  state_ = s;
  enteredMs_ = millis();
  wifiStarted_ = false;
  uploadFails_ = 0;
  if (s == NetState::SetupWindow) {
    const Config& c = cfg_.get();
    WiFi.disconnect(true);
    delay(100);
    WiFi.mode(WIFI_STA);
    WiFi.begin(c.net.setupSsid.c_str(), c.net.setupPass.c_str());
    LOGI("NET", "looking for setup hotspot '%s' for %us, then 4G", c.net.setupSsid.c_str(), (unsigned)c.net.setupWindowS);
    wifiStarted_ = true;
  }
  if (s == NetState::Cell) {
    WiFi.disconnect(true);
    nextTryMs_ = millis();
  }
  if (s == NetState::WifiSession) cfgRevAtSession_ = cfg_.revision();
}

void ConnectivityManager::openSetupWindow() { enter(NetState::SetupWindow); }

ITransport* ConnectivityManager::transport() {
  switch (state_) {
    case NetState::WifiSession:
    case NetState::WifiFallback: return wifi_.up() ? &wifi_ : nullptr;
    case NetState::Cell: return cell_.up() ? &cell_ : nullptr;
    default: return nullptr;
  }
}

void ConnectivityManager::reportResult(bool ok) {
  if (ok) { uploadFails_ = 0; cellFails_ = 0; return; }
  if (++uploadFails_ >= UPLOAD_FAILS_BEFORE_RECONNECT) {
    uploadFails_ = 0;
    if (state_ == NetState::Cell) { cell_.drop(); modem_.markDown(); cellFails_++; }
    else if (onWifi()) enter(NetState::Cell);
  }
}

bool ConnectivityManager::tryKnownWifi() {
  const Config& c = cfg_.get();
  for (uint8_t i = 0; i < c.net.knownCount; i++) {
    LOGI("NET", "trying known WiFi '%s'", c.net.known[i].ssid.c_str());
    WiFi.disconnect(true);
    delay(100);
    WiFi.mode(WIFI_STA);
    WiFi.begin(c.net.known[i].ssid.c_str(), c.net.known[i].pass.c_str());
    uint32_t t0 = millis();
    while (millis() - t0 < 15000) {
      if (WiFi.status() == WL_CONNECTED) return true;
      delay(100);
    }
  }
  WiFi.disconnect(true);
  return false;
}

void ConnectivityManager::loop() {
  const Config& c = cfg_.get();
  uint32_t now = millis();
  switch (state_) {
    case NetState::SetupWindow:
      if (WiFi.status() == WL_CONNECTED) { LOGI("NET", "setup hotspot connected"); enter(NetState::WifiSession); }
      else if (now - enteredMs_ > c.net.setupWindowS * 1000UL) enter(NetState::Cell);
      break;

    case NetState::WifiSession:
      // Leave WiFi as soon as it drops or settings change, even if the admin forgot to switch back.
      if (WiFi.status() != WL_CONNECTED && now - enteredMs_ > 10000) enter(NetState::Cell);
      else if (cfg_.revision() != cfgRevAtSession_) { LOGI("NET", "settings changed -> 4G"); enter(NetState::Cell); }
      break;

    case NetState::Cell:
      if (!modem_.isConnected() && (int32_t)(now - nextTryMs_) >= 0) {
        if (modem_.connect(c.net.apn)) { cellFails_ = 0; changed_ = true; }
        else {
          cellFails_++;
          nextTryMs_ = millis() + 20000;
          if (cellFails_ >= CELL_FAILS_BEFORE_FALLBACK) enter(NetState::WifiFallback);
        }
      }
      break;

    case NetState::WifiFallback:
      if (!wifiStarted_) {
        wifiStarted_ = true;
        if (!tryKnownWifi()) { enter(NetState::Offline); break; }
        changed_ = true;
      }
      if (WiFi.status() != WL_CONNECTED) { enter(NetState::Cell); cellFails_ = 0; break; }
      if (now - enteredMs_ > FALLBACK_CELL_RETRY_MS) {
        // Periodically check whether 4G is back (it is the default path).
        if (modem_.connect(c.net.apn)) { enter(NetState::Cell); cellFails_ = 0; }
        else enteredMs_ = millis();
      }
      break;

    case NetState::Offline:
      if (now - enteredMs_ > offlineDelayMs_) {
        offlineDelayMs_ = min<uint32_t>(offlineDelayMs_ * 2, 30UL * 60UL * 1000UL);
        cellFails_ = 0;
        enter(NetState::Cell);
      }
      break;
  }
  if (state_ == NetState::Cell && modem_.isConnected()) offlineDelayMs_ = 60000;
}

void ConnectivityManager::shutdown() {
  cell_.drop();
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  modem_.powerOff();
}
