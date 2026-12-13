// Application: owns every module and runs the main schedule.
// Modules never call each other directly; SentraApp wires them together.
#pragma once
#include <Arduino.h>
#include "board.h"
#include "../hal/GpsModule.h"
#include "../hal/ModemAir780.h"
#include "../hal/FuelSource.h"
#include "../hal/Inputs.h"
#include "../hal/StatusLeds.h"
#include "../hal/SdStore.h"
#include "../net/ConnectivityManager.h"
#include "../services/ConfigStore.h"
#include "../services/DeviceIdentity.h"
#include "../services/FuelFilter.h"
#include "../services/Telemetry.h"
#include "../services/CloudClient.h"
#include "../services/OtaUpdater.h"
#include "../services/LinkMonitor.h"
#include "../services/ParkWatch.h"
#include "../services/TrackPolicy.h"
#include "../util/Interval.h"

class SentraApp {
 public:
  SentraApp();
  void begin();
  void loop();

 private:
  // --- schedule pieces
  void pump();                 // fast, non-blocking work (also called during modem waits)
  void handleButtons();
  void sampleInputs();
  void updateLeds();
  void scheduleRecords();
  void scheduleUploads();
  void flushQueue();
  void maybeRegister();
  void maybeSleep();
  bool deliver(const String& batch);
  void applyConfig();
  void runCommands(const String& json);
  bool parkedWake();                     // one parked-watch wake; true = alarm, stay awake
  void startParking();
  void takeParkRecords();
  void setGpsPower(bool on);
  void checkMoveWithoutIgnition();
  ParkConfig parkConfig() const;
  uint32_t uptimeS() const { return tel_.uptimeS(); }
  [[noreturn]] void deepSleep(uint32_t seconds);

  uint32_t now();              // Unix time (GPS, else server time, else 0)
  const char* mode();
  void fillHealth(JsonObject h);
  void event(const char* kind, const String& detail = "");
  void linkFailed(ITransport* t, int http);
  void linkRecovered();

  // --- modules
  ConfigStore cfg_;
  DeviceIdentity id_;
  GpsModule gps_;
  ModemAir780 modem_;
  AdcFuelSource adc_;
  ObdFuelSource obd_;
  IFuelSource* fuel_ = nullptr;
  IgnitionInput ign_;
  PowerMonitor pwr_;
  Button btnWifi_, btnReset_;
  StatusLeds leds_;
  SdStore sd_;
  ConnectivityManager net_;
  Telemetry tel_;
  CloudClient cloud_;
  OtaUpdater ota_;
  FuelFilter filter_;
  LinkMonitor link_;

  // --- timers and state
  Interval fuelTick_{500}, powerTick_{1000}, queueTick_{3000};
  TrackState track_;                     // adaptive recording / upload timing while awake
  bool forceRecord_ = false;             // ignition change or alarm: record now
  uint32_t uploadPeriodS_ = 120;
  uint32_t lastBatchMs_ = 0, regNextMs_ = 0, lowVoltSinceMs_ = 0, lowVoltSentMs_ = 0;
  int64_t timeOffset_ = 0;     // epoch - millis()/1000, learned from GPS or the server
  bool haveClock_ = false, markedHealthy_ = false, inPump_ = false;
  bool resetArmed_ = false, ledHoldDone_ = false, rebootPending_ = false, wifiWindowPending_ = false;
  bool factoryResetPending_ = false;
  uint32_t alarmUntilMs_ = 0;
  uint32_t nextSleepS_ = 60;             // parked watch: seconds until the next wake            // stay awake (and record often) after a parked alarm
  uint32_t lastMovingMs_ = 0;            // last time the vehicle moved (GPS > 3 km/h)
  bool moveReported_ = false;            // move_no_ign sent for this ignition-off period
  uint32_t cfgRevSeen_ = 0, serverCfgv_ = 0;
  String otaUrl_;
};
