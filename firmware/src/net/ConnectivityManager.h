// Chooses the network path.
//
//   BOOT ─▶ SETUP_WINDOW (look for the setup hotspot, default 120 s, LEDs on)
//              │ found                         │ timeout
//              ▼                               ▼
//          WIFI_SESSION ──disconnect / new settings──▶ CELL (default)
//                                                   │ 3 failures
//                                                   ▼
//                                            WIFI_FALLBACK (known networks)
//                                                   │ none found
//                                                   ▼
//                                            OFFLINE (back-off 1→30 min, then CELL)
//
// The WiFi button or the "wifi_window" command re-opens SETUP_WINDOW at any time.
#pragma once
#include <Arduino.h>
#include "Transport.h"
#include "../services/ConfigStore.h"
#include "../hal/ModemAir780.h"

enum class NetState : uint8_t { SetupWindow, WifiSession, Cell, WifiFallback, Offline };

class ConnectivityManager {
 public:
  ConnectivityManager(ConfigStore& cfg, ModemAir780& modem) : cfg_(cfg), modem_(modem), cell_(modem) {}
  /** setupWindow = true: look for the setup hotspot first (power-on / WiFi button). */
  void begin(bool setupWindow);
  void loop();
  /** Active transport, or nullptr when offline. */
  ITransport* transport();
  void openSetupWindow();
  /** Tell the manager that an upload failed / succeeded on the active transport. */
  void reportResult(bool ok);
  NetState state() const { return state_; }
  const char* stateName() const;
  bool onWifi() const { return state_ == NetState::WifiSession || state_ == NetState::WifiFallback; }
  /** True once after the network path changed (for a net_change event). */
  bool takeChanged() { bool c = changed_; changed_ = false; return c; }
  void shutdown();

 private:
  void enter(NetState s);
  bool tryKnownWifi();
  ConfigStore& cfg_;
  ModemAir780& modem_;
  CellTransport cell_;
  WifiTransport wifi_;
  NetState state_ = NetState::SetupWindow;
  uint32_t enteredMs_ = 0, nextTryMs_ = 0, offlineDelayMs_ = 60000;
  uint32_t cfgRevAtSession_ = 0;
  uint8_t cellFails_ = 0, uploadFails_ = 0;
  bool changed_ = false, wifiStarted_ = false;
};
