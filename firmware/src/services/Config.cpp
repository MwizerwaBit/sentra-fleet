#include "Config.h"

template <typename T>
static void take(JsonVariantConst j, const char* key, T& out) {
  if (!j[key].isNull()) out = j[key].as<T>();
}

void Config::applyJson(JsonVariantConst j) {
  take(j, "cfgv", cfgv);

  JsonVariantConst n = j["net"];
  if (!n.isNull()) {
    take(n, "prefer", net.prefer);
    take(n, "apn", net.apn);
    take(n, "setup_ssid", net.setupSsid);
    take(n, "setup_pass", net.setupPass);
    take(n, "setup_window_s", net.setupWindowS);
    JsonArrayConst k = n["known"];
    if (!k.isNull()) {
      net.knownCount = 0;
      for (JsonVariantConst w : k) {
        if (net.knownCount >= 5) break;
        net.known[net.knownCount].ssid = w["ssid"] | "";
        net.known[net.knownCount].pass = w["pass"] | "";
        net.knownCount++;
      }
    }
  }

  JsonVariantConst r = j["rate"];
  if (!r.isNull()) {
    take(r, "drive_s", rate.driveS);
    take(r, "fast_s", rate.fastS);
    take(r, "stop_s", rate.stopS);
    take(r, "batch_s", rate.batchS);
    take(r, "batch_stop_s", rate.batchStopS);
    take(r, "turn_deg", rate.turnDeg);
    take(r, "sleep_after_s", rate.sleepAfterS);
  }

  JsonVariantConst f = j["fuel"];
  if (!f.isNull()) {
    take(f, "src", fuel.src);
    take(f, "r1", fuel.r1);
    take(f, "r2", fuel.r2);
    take(f, "range", fuel.range);
    take(f, "stop_win_s", fuel.stopWinS);
    take(f, "drive_tau_s", fuel.driveTauS);
    take(f, "jump_mv", fuel.jumpMv);
  }

  JsonVariantConst k = j["park"];
  if (!k.isNull()) {
    take(k, "sample_s", park.sampleS);
    take(k, "slow_s", park.slowS);
    take(k, "upload_s", park.uploadS);
    take(k, "gps_s", park.gpsS);
    take(k, "move_m", park.moveM);
    take(k, "low_v", park.lowV);
  }

  JsonVariantConst l = j["led"];
  if (!l.isNull()) take(l, "on_min", led.onMin);

  JsonVariantConst s = j["server"];
  if (!s.isNull()) take(s, "url", serverUrl);
}

void Config::toJson(JsonObject j) const {
  j["cfgv"] = cfgv;
  JsonObject n = j["net"].to<JsonObject>();
  n["prefer"] = net.prefer;
  n["apn"] = net.apn;
  n["setup_ssid"] = net.setupSsid;
  n["setup_pass"] = net.setupPass;
  n["setup_window_s"] = net.setupWindowS;
  JsonArray k = n["known"].to<JsonArray>();
  for (uint8_t i = 0; i < net.knownCount; i++) {
    JsonObject w = k.add<JsonObject>();
    w["ssid"] = net.known[i].ssid;
    w["pass"] = net.known[i].pass;
  }
  JsonObject r = j["rate"].to<JsonObject>();
  r["drive_s"] = rate.driveS;
  r["fast_s"] = rate.fastS;
  r["stop_s"] = rate.stopS;
  r["batch_s"] = rate.batchS;
  r["batch_stop_s"] = rate.batchStopS;
  r["turn_deg"] = rate.turnDeg;
  r["sleep_after_s"] = rate.sleepAfterS;
  JsonObject f = j["fuel"].to<JsonObject>();
  f["src"] = fuel.src;
  f["r1"] = fuel.r1;
  f["r2"] = fuel.r2;
  f["range"] = fuel.range;
  f["stop_win_s"] = fuel.stopWinS;
  f["drive_tau_s"] = fuel.driveTauS;
  f["jump_mv"] = fuel.jumpMv;
  JsonObject pk = j["park"].to<JsonObject>();
  pk["sample_s"] = park.sampleS;
  pk["slow_s"] = park.slowS;
  pk["upload_s"] = park.uploadS;
  pk["gps_s"] = park.gpsS;
  pk["move_m"] = park.moveM;
  pk["low_v"] = park.lowV;
  j["led"]["on_min"] = led.onMin;
  if (serverUrl.length()) j["server"]["url"] = serverUrl;
}
