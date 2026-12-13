#include "SentraApp.h"
#include <WiFi.h>
#include "driver/rtc_io.h"
#include "esp_sleep.h"
#include "version.h"
#include "sentra_protocol.h"
#include "../util/Log.h"

// Values kept during deep sleep (RTC memory). A wake from deep sleep continues the same session:
// same boot number, record sequence, uptime and clock — so parked records every minute need no flash writes.
RTC_DATA_ATTR static uint32_t rtcBoot = 0, rtcSeq = 0, rtcUptimeBase = 0;
RTC_DATA_ATTR static int64_t rtcTimeOffset = 0;      // epoch - session uptime
RTC_DATA_ATTR static bool rtcHaveClock = false;
RTC_DATA_ATTR static ParkState rtcPark;              // parked watch: settings snapshot, references, records
RTC_DATA_ATTR static LinkOutage rtcOutage;           // an outage can span deep sleep

static const char* resetReasonName();

SentraApp::SentraApp()
    : adc_(board::FUEL_ADC, board::FUEL_RANGE_A, board::FUEL_RANGE_B),
      obd_(board::CAN_TX, board::CAN_RX),
      net_(cfg_, modem_),
      cloud_(cfg_, id_),
      link_(rtcOutage) {}

// =====================================================================================
void SentraApp::begin() {
  Serial.begin(115200);
  delay(200);
  LOGI("APP", "Sentra Box %s (%s)", SENTRA_FW_VERSION, board::HW_NAME);

  esp_sleep_wakeup_cause_t cause = esp_sleep_get_wakeup_cause();
  bool fromSleep = cause == ESP_SLEEP_WAKEUP_TIMER || cause == ESP_SLEEP_WAKEUP_EXT0 || cause == ESP_SLEEP_WAKEUP_EXT1;
  if (!fromSleep) { rtcBoot = 0; rtcSeq = 0; rtcUptimeBase = 0; rtcHaveClock = false; rtcPark = ParkState(); }

  cfg_.begin();
  id_.begin(rtcBoot);
  rtcBoot = id_.bootCount();
  tel_.setSeq(rtcSeq);
  tel_.setUptimeBase(rtcUptimeBase);
  timeOffset_ = rtcTimeOffset;
  haveClock_ = rtcHaveClock;
  leds_.begin(board::LED_RED, board::LED_BLUE, board::LED_GREEN);
  btnWifi_.begin(board::BTN_WIFI, true);
  btnReset_.begin(board::BTN_RESET, board::BTN_RESET_ACTIVE_LOW);
  ign_.begin(board::IGN_IN);
  pwr_.begin(board::VBAT_ADC, board::VBAT_R1, board::VBAT_R2, board::V5_ADC, board::V5_RATIO, board::BATT_ADC);
  bool parkedWakeNow = cause == ESP_SLEEP_WAKEUP_TIMER && rtcPark.active;
  setGpsPower(!parkedWakeNow);   // a parked wake powers the GPS only when a position check is due
  gps_.begin(board::GPS_RX, board::GPS_TX, board::GPS_BAUD);
  modem_.begin(board::MODEM_RX, board::MODEM_TX, board::MODEM_PWRKEY, board::MODEM_BAUD, [this] { pump(); });
  if (!sd_.begin(board::SD_CS)) event(proto::EV_SD_FAIL);
  applyConfig();
  cfgRevSeen_ = cfg_.revision();

  if (parkedWakeNow && !ign_.on()) {
    if (!parkedWake()) deepSleep(nextSleepS_);   // nothing unusual: back to sleep
    lastBatchMs_ = millis();   // alarm: stay awake, network already up
    return;
  }
  takeParkRecords();           // ignition on or a button: parked records not yet sent go with the next upload
  rtcPark.active = false;

  // Setup window only on power-on or when the WiFi button woke the unit.
  bool setupWindow = !fromSleep || cause == ESP_SLEEP_WAKEUP_EXT1;
  net_.begin(setupWindow);
  if (setupWindow) leds_.enableFor(max<uint32_t>(2, cfg_.get().net.setupWindowS / 60 + 1));

  event(proto::EV_BOOT, String("{\"rr\":\"") + resetReasonName() + "\",\"wake\":" + (int)cause + "}");
  lastBatchMs_ = millis();
}

// =====================================================================================
void SentraApp::loop() {
  pump();
  net_.loop();
  if (net_.takeChanged()) event(proto::EV_NET_CHANGE, String("{\"to\":\"") + net_.stateName() + "\"}");

  if (powerTick_.due(millis())) {
    pwr_.update();
    float v = pwr_.vehicleV();
    bool low = v > 6.0f && v < cfg_.get().park.lowV;
    if (!low) lowVoltSinceMs_ = 0;
    else if (!lowVoltSinceMs_) lowVoltSinceMs_ = millis();
    else if (millis() - lowVoltSinceMs_ > 60000 && millis() - lowVoltSentMs_ > 3600000UL) {
      lowVoltSentMs_ = millis();
      event(proto::EV_LOW_VOLT, String("{\"v\":") + String(v, 2) + "}");
    }
  }

  if (cfg_.revision() != cfgRevSeen_) { cfgRevSeen_ = cfg_.revision(); applyConfig(); }
  if (wifiWindowPending_) { wifiWindowPending_ = false; net_.openSetupWindow(); leds_.enableFor(3); }

  checkMoveWithoutIgnition();
  updateLeds();
  scheduleRecords();
  maybeRegister();
  scheduleUploads();
  flushQueue();

  if (factoryResetPending_) {
    factoryResetPending_ = false;
    cfg_.resetToDefaults();
    scheduleUploads();   // try to report btn_reset before restarting
    delay(500);
    ESP.restart();
  }
  if (otaUrl_.length()) {
    String err = ota_.update(otaUrl_, net_.onWifi());
    otaUrl_ = "";
    event(err.length() ? proto::EV_OTA_FAIL : proto::EV_OTA_OK, err.length() ? String("{\"e\":\"") + err + "\"}" : "");
    scheduleUploads();
    if (!err.length()) rebootPending_ = true;
  }
  if (rebootPending_ && tel_.empty()) { delay(300); ESP.restart(); }

  maybeSleep();
}

// ===================================================================================== fast path
void SentraApp::pump() {
  if (inPump_) return;   // modem waits call pump(); never recurse
  inPump_ = true;
  gps_.loop();
  btnWifi_.update();
  btnReset_.update();
  handleButtons();
  sampleInputs();
  leds_.update();
  inPump_ = false;
}

void SentraApp::handleButtons() {
  // WiFi button: short press opens the setup window.
  uint32_t w = btnWifi_.takeRelease();
  if (w > 50 && w < 3000) { event(proto::EV_BTN_WIFI); wifiWindowPending_ = true; }

  // Reset button: 5 s = LEDs on, 8 s = warning flash, 10 s = settings reset.
  uint32_t held = btnReset_.heldMs();
  if (btnReset_.pressed()) {
    if (held >= 5000 && !ledHoldDone_) { ledHoldDone_ = true; leds_.enableFor(cfg_.get().led.onMin); event(proto::EV_BTN_LED); }
    leds_.warning(held >= 8000);
    if (held >= 10000 && !resetArmed_) { resetArmed_ = true; event(proto::EV_BTN_RESET); factoryResetPending_ = true; }
  } else {
    leds_.warning(false);
    ledHoldDone_ = false;
    resetArmed_ = false;
    btnReset_.takeRelease();
  }
}

void SentraApp::sampleInputs() {
  int edge = ign_.update();
  if (edge > 0) { event(proto::EV_IGN_ON); forceRecord_ = true; }
  if (edge < 0) { event(proto::EV_IGN_OFF); forceRecord_ = true; }

  if (fuelTick_.due(millis()) && fuel_) {
    float v = fuel_->read();
    bool moving = ign_.on() && gps_.hasFix() && gps_.speedKmh() > 3.0f;
    filter_.add(v, moving);
    float d;
    if (filter_.takeJump(&d)) event(proto::EV_FUEL_JUMP, String("{\"d\":") + (int)d + ",\"src\":\"" + fuel_->name() + "\"}");
  }
}

void SentraApp::updateLeds() {
  leds_.setGps(!gps_.dataFlowing() ? LedPattern::Off : gps_.hasFix() ? LedPattern::Steady : LedPattern::Slow);
  switch (net_.state()) {
    case NetState::Cell: leds_.setNetwork(modem_.isConnected() ? LedPattern::Slow : LedPattern::Fast); break;
    case NetState::WifiSession:
    case NetState::WifiFallback: leds_.setNetwork(LedPattern::Double); break;
    case NetState::SetupWindow: leds_.setNetwork(LedPattern::Fast); break;
    case NetState::Offline: leds_.setNetwork(LedPattern::Off); break;
  }
  if (!sd_.ok()) leds_.setSystem(LedPattern::TwoBlinks);
  else if (lowVoltSinceMs_) leds_.setSystem(LedPattern::Fast);
  else leds_.setSystem(LedPattern::Steady);
}

// ===================================================================================== records & uploads
uint32_t SentraApp::now() {
  uint32_t g = gps_.epoch();
  if (g) {   // keep the clock running when GPS time drops (tunnels, garages, deep sleep)
    timeOffset_ = (int64_t)g - (int64_t)uptimeS();
    haveClock_ = true;
    return g;
  }
  if (haveClock_) return (uint32_t)(timeOffset_ + uptimeS());
  return 0;
}

const char* SentraApp::mode() {
  if (!ign_.on()) return proto::MODE_KEY_OFF;   // awake with ignition off (parked records use MODE_PARKED)
  return (gps_.hasFix() && gps_.speedKmh() > 3.0f) ? proto::MODE_DRIVING : proto::MODE_STOPPED;
}

void SentraApp::event(const char* kind, const String& detail) {
  LOGI("EVT", "%s %s", kind, detail.c_str());
  tel_.addEvent(now(), kind, detail);
}

void SentraApp::scheduleRecords() {
  const Config& c = cfg_.get();
  TrackConfig tc;
  tc.driveS = c.rate.driveS; tc.fastS = c.rate.fastS; tc.stopS = c.rate.stopS;
  tc.batchS = c.rate.batchS; tc.batchStopS = c.rate.batchStopS; tc.turnDeg = c.rate.turnDeg;
  if (millis() < alarmUntilMs_) { tc.stopS = tc.driveS; tc.batchStopS = 60; }   // alarm: record like driving, send every minute
  TrackSample x{millis(), ign_.on(), gps_.hasFix(), gps_.speedKmh(), gps_.heading()};
  TrackDecision d = track::step(track_, x, tc);
  uploadPeriodS_ = d.uploadPeriodS;
  if (d.motionChanged) tel_.markUrgent();   // started or stopped moving: send now
  if (!d.record && !forceRecord_) return;
  forceRecord_ = false;
  track::recorded(track_, x);
  Record r;
  r.t = now();
  r.q = tel_.nextSeq();
  r.u = uptimeS();
  r.fix = gps_.hasFix();
  if (r.fix) { r.la = gps_.lat(); r.lo = gps_.lon(); r.sp = gps_.speedKmh(); r.hd = gps_.heading(); r.hp = gps_.hdop(); }
  r.sa = gps_.sats();
  r.fr = filter_.raw();
  r.ff = filter_.filtered();
  r.ig = ign_.on() ? 1 : 0;
  r.vb = pwr_.vehicleV();
  r.m = mode();
  tel_.addRecord(r);
}

static const char* resetReasonName() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "poweron";     // box had no power (wire, fuse, battery)
    case ESP_RST_BROWNOUT: return "brownout";   // supply dipped (cranking, weak converter)
    case ESP_RST_PANIC: return "panic";         // firmware crash
    case ESP_RST_INT_WDT: case ESP_RST_TASK_WDT: case ESP_RST_WDT: return "watchdog";
    case ESP_RST_SW: return "software";         // planned restart (command, OTA)
    case ESP_RST_DEEPSLEEP: return "deepsleep";
    case ESP_RST_EXT: return "external";
    default: return "other";
  }
}

void SentraApp::fillHealth(JsonObject h) {
  JsonObject g = h["gps"].to<JsonObject>();
  g["ok"] = gps_.dataFlowing() ? 1 : 0; g["ch"] = gps_.chars(); g["fa"] = gps_.fixAgeS(); g["sa"] = gps_.sats();
  JsonObject c = h["cell"].to<JsonObject>();
  c["ok"] = modem_.isConnected() ? 1 : 0; c["sim"] = modem_.simReady() ? 1 : 0; c["reg"] = modem_.registered() ? 1 : 0;
  c["csq"] = modem_.csq(); c["fl"] = modem_.failures();
  JsonObject w = h["wifi"].to<JsonObject>();
  w["on"] = net_.onWifi() ? 1 : 0; w["rssi"] = net_.onWifi() ? WiFi.RSSI() : 0;
  JsonObject s = h["sd"].to<JsonObject>();
  s["ok"] = sd_.ok() ? 1 : 0; s["fmb"] = sd_.freeMb(); s["qd"] = sd_.depth();
  JsonObject f = h["fuel"].to<JsonObject>();
  f["src"] = fuel_ ? fuel_->name() : "adc";
  f["st"] = fuel_ ? fuel_->status(filter_.raw(), filter_.noise()) : "open";
  f["nz"] = (int)roundf(filter_.noise());
  JsonObject p = h["pwr"].to<JsonObject>();
  p["vb"] = roundf(pwr_.vehicleV() * 100) / 100;
  if (board::HAS_V5_SENSE) p["v5"] = roundf(pwr_.rail5V() * 100) / 100;
  JsonObject y = h["sys"].to<JsonObject>();
  y["up"] = uptimeS(); y["hp"] = ESP.getFreeHeap(); y["rr"] = resetReasonName(); y["led"] = leds_.active() ? 1 : 0;
}

void SentraApp::scheduleUploads() {
  const Config& c = cfg_.get();
  bool due = millis() - lastBatchMs_ >= uploadPeriodS_ * 1000UL && tel_.pendingRecords() > 0;
  bool full = tel_.pendingRecords() >= Telemetry::MAX_RECORDS - 5;
  if (!(due || full || tel_.hasUrgent())) return;
  if (!id_.hasToken() && !full) return;   // keep collecting until approved
  lastBatchMs_ = millis();
  String batch = tel_.takeBatch(id_.id(), SENTRA_FW_VERSION, c.cfgv, id_.bootCount(),
                                net_.onWifi() ? "wifi" : "cell", [this](JsonObject h) { fillHealth(h); });
  sd_.log(now(), batch);
  if (!deliver(batch)) sd_.enqueue(batch);
}

bool SentraApp::deliver(const String& batch) {
  if (!id_.hasToken()) return false;          // waiting for approval is not an outage
  ITransport* t = net_.transport();
  if (!t) { linkFailed(nullptr, 0); return false; }
  IngestResult r = cloud_.ingest(*t, batch, uptimeS());
  net_.reportResult(r.delivered);
  if (r.unauthorized) { LOGW("APP", "token rejected -> register again"); id_.clearToken(); return false; }
  if (!r.delivered) { LOGW("APP", "upload failed http %d", r.status); linkFailed(t, r.status); return false; }
  if (r.serverTime && !gps_.epoch()) { timeOffset_ = (int64_t)r.serverTime - (int64_t)uptimeS(); haveClock_ = true; }
  linkRecovered();
  if (!markedHealthy_) { ota_.markHealthy(); markedHealthy_ = true; }
  if (r.cfgv && r.cfgv != cfg_.get().cfgv) {
    if (cloud_.fetchConfig(*t)) event(proto::EV_CFG_APPLIED, String("{\"cfgv\":") + cfg_.get().cfgv + "}");
  }
  if (r.commandsJson.length()) runCommands(r.commandsJson);
  return true;
}

// ------------------------------------------------------------------ outage tracking
void SentraApp::linkFailed(ITransport* t, int http) {
  LinkSnapshot s;
  s.onWifi = net_.onWifi();
  s.haveTransport = t != nullptr;
  s.simReady = modem_.simReady();
  s.registered = modem_.registered();
  s.bearerUp = modem_.isConnected();
  s.csq = modem_.csq();
  s.http = http;
  LinkFail why = classifyFailure(s);
  link_.fail(why, now(), uptimeS(), id_.bootCount(), s.csq, http);
  LOGW("LINK", "upload failed: %s", linkFailName(why));
}

void SentraApp::linkRecovered() {
  char detail[160];
  uint32_t t = 0, u = 0;
  if (link_.finish(now(), uptimeS(), id_.bootCount(), 60, detail, sizeof detail, &t, &u)) {
    LOGI("LINK", "back online %s", detail);
    tel_.addEvent(t, proto::EV_OFFLINE, String(detail), u);
  }
}

void SentraApp::flushQueue() {
  if (!queueTick_.due(millis()) || sd_.depth() == 0) return;
  if (!net_.transport() || !id_.hasToken()) return;
  String b = sd_.peek();
  if (!b.length()) return;
  if (deliver(b)) { sd_.pop(); queueTick_.force(); }   // next one right away
}

void SentraApp::maybeRegister() {
  if (id_.hasToken() || (int32_t)(millis() - regNextMs_) < 0) return;
  ITransport* t = net_.transport();
  if (!t) return;
  uint32_t retry = 300;
  RegisterState s = cloud_.registerDevice(*t, SENTRA_FW_VERSION, board::HW_NAME, &retry);
  regNextMs_ = millis() + (s == RegisterState::Approved ? 0 : retry * 1000UL);
  if (s == RegisterState::Error) regNextMs_ = millis() + 60000;
}

void SentraApp::applyConfig() {
  const Config& c = cfg_.get();
  if (c.fuel.src == "obd" && board::HAS_CAN) fuel_ = &obd_;
  else fuel_ = &adc_;
  fuel_->begin();
  if (board::HAS_FUEL_RANGE) adc_.setRange(c.fuel.range);
  float jump = fuel_ == &obd_ ? 30.0f : c.fuel.jumpMv;   // OBD unit is per-mille: 3 % of tank
  filter_.configure(2.0f, c.fuel.stopWinS, c.fuel.driveTauS, jump);
  LOGI("APP", "fuel source %s, records %u-%us moving / %us stopped, uploads %us moving / %us stopped", fuel_->name(),
       c.rate.fastS, c.rate.driveS, c.rate.stopS, c.rate.batchS, c.rate.batchStopS);
}

void SentraApp::runCommands(const String& json) {
  JsonDocument doc;
  if (deserializeJson(doc, json) != DeserializationError::Ok) return;
  for (JsonObject c : doc.as<JsonArray>()) {
    String k = c["k"] | "";
    String id = c["id"] | "";
    LOGI("CMD", "%s", k.c_str());
    if (k == "leds_on") leds_.enableFor(c["a"]["min"] | cfg_.get().led.onMin);
    else if (k == "leds_off") leds_.disable();
    else if (k == "wifi_window") wifiWindowPending_ = true;
    else if (k == "reboot") rebootPending_ = true;
    else if (k == "flush_queue") queueTick_.force();
    else if (k == "ota") otaUrl_ = c["a"]["url"] | "";
    event(proto::EV_CMD_DONE, String("{\"id\":\"") + id + "\"}");
  }
}

// ===================================================================================== sleep
void SentraApp::maybeSleep() {
  const Config& c = cfg_.get();
  if (ign_.on() || ign_.sinceChangeMs() < c.rate.sleepAfterS * 1000UL) return;
  if (millis() < alarmUntilMs_) return;                                        // parked alarm in progress
  if (lastMovingMs_ && millis() - lastMovingMs_ < c.rate.sleepAfterS * 1000UL) return;   // moving without ignition
  if (leds_.active() || net_.state() == NetState::SetupWindow || net_.state() == NetState::WifiSession) return;
  if (otaUrl_.length() || rebootPending_) return;
  startParking();
}

// ===================================================================================== parked watch
ParkConfig SentraApp::parkConfig() const {
  const Config& c = cfg_.get();
  ParkConfig p;
  p.sampleS = c.park.sampleS; p.slowS = c.park.slowS; p.uploadS = c.park.uploadS;
  p.gpsS = c.park.gpsS; p.moveM = c.park.moveM; p.lowV = c.park.lowV;
  p.jump = c.fuel.src == "obd" ? 30 : c.fuel.jumpMv;                            // OBD: 3 % of tank (per-mille)
  return p;
}

/** Ignition off long enough: last awake record, upload, then sleep and wake every park.sample_s. */
void SentraApp::startParking() {
  Record r;
  r.t = now(); r.q = tel_.nextSeq(); r.u = uptimeS(); r.fix = gps_.hasFix();
  if (r.fix) { r.la = gps_.lat(); r.lo = gps_.lon(); r.hp = gps_.hdop(); }
  r.sa = gps_.sats(); r.fr = filter_.raw(); r.ff = filter_.filtered(); r.ig = 0; r.vb = pwr_.vehicleV();
  r.m = proto::MODE_PARKED;
  tel_.addRecord(r);
  park::start(rtcPark, now(), filter_.filtered(), gps_.hasFix(), gps_.lat(), gps_.lon());
  lastBatchMs_ = 0;
  scheduleUploads();
  LOGI("PARK", "parked watch: record every %us, upload every %us", cfg_.get().park.sampleS, cfg_.get().park.uploadS);
  deepSleep(cfg_.get().park.sampleS);
}

/**
 * One parked wake (a few seconds): measure fuel and battery, check the position every park.gps_s,
 * keep the record in RTC memory, upload every park.upload_s or at once on an alarm.
 * Returns true on an alarm: the box then stays awake, records every rate.drive_s and uploads every minute.
 */
bool SentraApp::parkedWake() {
  const ParkConfig pc = parkConfig();
  uint32_t t0 = millis();
  while (millis() - t0 < 3000UL) { pump(); delay(5); }                        // ~6 fuel samples -> median
  pwr_.update();

  ParkSample x{};
  bool gpsCheck = park::gpsDue(rtcPark, now(), pc);
  if (gpsCheck) {
    setGpsPower(true);
    t0 = millis();
    while (millis() - t0 < 45000UL && !gps_.hasFix()) { pump(); delay(5); }   // warm start: usually < 10 s
    for (int i = 0; i < 4 && gps_.hasFix(); i++) { pump(); delay(250); }      // let speed settle
  }
  x.t = now(); x.u = uptimeS();
  x.fuel = filter_.filtered(); x.fuelRaw = filter_.raw(); x.vb = pwr_.vehicleV();
  x.gpsChecked = gpsCheck; x.hasFix = gpsCheck && gps_.hasFix();
  x.lat = gps_.lat(); x.lon = gps_.lon(); x.speed = gps_.speedKmh(); x.hdop = gps_.hdop();
  ParkDecision d = park::step(rtcPark, x, pc);
  nextSleepS_ = d.sleepS;
  LOGI("PARK", "wake: fuel %.0f, %s, alarm %d, upload %d", x.fuel, gpsCheck ? "gps" : "no gps", (int)d.alarm, d.upload);
  if (d.lowBattery) event(proto::EV_LOW_VOLT, String("{\"v\":") + String(x.vb, 2) + ",\"parked\":1}");

  if (d.alarm == ParkAlarm::Fuel)
    event(proto::EV_FUEL_JUMP, String("{\"d\":") + (int)d.fuelDelta + ",\"src\":\"" + (fuel_ ? fuel_->name() : "adc") + "\",\"parked\":1}");
  if (d.alarm == ParkAlarm::Moved) {
    event(proto::EV_MOVE_NO_IGN, String("{\"m\":") + d.movedM + ",\"sp\":" + (int)x.speed + "}");
    moveReported_ = true;
  }
  if (!d.upload) return false;

  takeParkRecords();
  park::uploaded(rtcPark, now());
  net_.begin(false);
  t0 = millis();
  while (millis() - t0 < 90000UL && !net_.transport()) { pump(); net_.loop(); delay(5); }
  if (!id_.hasToken()) maybeRegister();
  lastBatchMs_ = 0;
  scheduleUploads();
  for (int i = 0; i < 10 && sd_.depth() > 0 && net_.transport(); i++) { queueTick_.force(); flushQueue(); }

  if (d.alarm == ParkAlarm::None) return false;
  // Alarm: stay awake for 10 minutes with GPS on; the normal loop records every rate.drive_s.
  setGpsPower(true);
  alarmUntilMs_ = millis() + 600000UL;
  forceRecord_ = true;
  return true;
}

/** Hand the parked records kept in RTC memory to the normal upload path (sent, or queued on the SD card). */
void SentraApp::takeParkRecords() {
  for (uint8_t i = 0; i < rtcPark.n; i++) {
    const ParkRecord& p = rtcPark.recs[i];
    Record r;
    r.t = p.t; r.u = p.u; r.q = tel_.nextSeq(); r.fix = p.hasFix;
    if (p.hasFix) { r.la = p.la / 1e6; r.lo = p.lo / 1e6; r.sp = p.sp; }
    r.fr = p.fr; r.ff = p.ff; r.vb = p.vbCv / 100.0f; r.ig = 0; r.m = proto::MODE_PARKED;
    tel_.addRecord(r);
  }
  rtcPark.n = 0;
}

/** Awake with ignition off and the vehicle moving: towing, theft or an ignition bypass. Reported once. */
void SentraApp::checkMoveWithoutIgnition() {
  bool moving = gps_.hasFix() && gps_.speedKmh() > 8.0f;
  if (moving) lastMovingMs_ = millis();
  if (ign_.on()) { moveReported_ = false; return; }
  if (moving && !moveReported_) {
    moveReported_ = true;
    alarmUntilMs_ = millis() + 600000UL;
    event(proto::EV_MOVE_NO_IGN, String("{\"m\":0,\"sp\":") + (int)gps_.speedKmh() + "}");
  }
}

void SentraApp::setGpsPower(bool on) {
  if (board::GPS_PWR < 0) return;      // prototype: GPS always powered
  gpio_hold_dis((gpio_num_t)board::GPS_PWR);
  pinMode(board::GPS_PWR, OUTPUT);
  digitalWrite(board::GPS_PWR, on ? LOW : HIGH);
}

[[noreturn]] void SentraApp::deepSleep(uint32_t seconds) {
  LOGI("APP", "deep sleep %lus (wake: timer, ignition, WiFi button)", (unsigned long)seconds);
  net_.shutdown();
  leds_.disable();
  leds_.update();
  Serial.flush();
  // Carry the session across deep sleep (no flash writes).
  rtcSeq = tel_.seq();
  rtcUptimeBase = uptimeS() + seconds;
  rtcTimeOffset = timeOffset_;
  rtcHaveClock = haveClock_;
  if (board::GPS_PWR >= 0) {   // GPS + CAN draw ~55 mA: switch the rail off and hold the pin through sleep
    setGpsPower(false);
    gpio_hold_en((gpio_num_t)board::GPS_PWR);
    gpio_deep_sleep_hold_en();
  }
  rtc_gpio_pullup_en((gpio_num_t)board::IGN_IN);
  rtc_gpio_pulldown_dis((gpio_num_t)board::IGN_IN);
  rtc_gpio_pullup_en((gpio_num_t)board::BTN_WIFI);
  rtc_gpio_pulldown_dis((gpio_num_t)board::BTN_WIFI);
  esp_sleep_enable_ext0_wakeup((gpio_num_t)board::IGN_IN, 0);                       // ignition ON
  esp_sleep_enable_ext1_wakeup(1ULL << board::BTN_WIFI, ESP_EXT1_WAKEUP_ALL_LOW);   // WiFi button
  esp_sleep_enable_timer_wakeup((uint64_t)seconds * 1000000ULL);                    // parked watch
  esp_deep_sleep_start();
}
