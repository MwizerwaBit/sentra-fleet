#include "ConfigStore.h"
#include <Preferences.h>
#include "secrets.h"
#include "../util/Log.h"

static const char* NS = "sentra_cfg";

Config ConfigStore::defaults() {
  Config c;
  c.net.apn = SENTRA_DEFAULT_APN;
  c.net.setupSsid = SENTRA_SETUP_SSID;
  c.net.setupPass = SENTRA_SETUP_PASS;
  c.serverUrl = SENTRA_SERVER_URL;
  return c;
}

void ConfigStore::begin() {
  cfg_ = defaults();
  Preferences p;
  p.begin(NS, true);
  String raw = p.getString("json", "");
  p.end();
  if (raw.length()) {
    JsonDocument doc;
    if (deserializeJson(doc, raw) == DeserializationError::Ok) {
      cfg_.applyJson(doc.as<JsonVariantConst>());
      LOGI("CFG", "loaded cfgv=%lu", (unsigned long)cfg_.cfgv);
    } else {
      LOGW("CFG", "stored settings corrupt, using defaults");
    }
  } else {
    LOGI("CFG", "first boot, defaults");
  }
  if (!cfg_.serverUrl.length()) cfg_.serverUrl = SENTRA_SERVER_URL;
  revision_++;
}

bool ConfigStore::applyRemote(JsonVariantConst json) {
  JsonDocument before;
  cfg_.toJson(before.to<JsonObject>());
  String a; serializeJson(before, a);
  cfg_.applyJson(json);
  JsonDocument after;
  cfg_.toJson(after.to<JsonObject>());
  String b; serializeJson(after, b);
  if (a == b) return false;
  save();
  revision_++;
  LOGI("CFG", "applied cfgv=%lu", (unsigned long)cfg_.cfgv);
  return true;
}

void ConfigStore::save() {
  JsonDocument doc;
  cfg_.toJson(doc.to<JsonObject>());
  String raw;
  serializeJson(doc, raw);
  Preferences p;
  p.begin(NS, false);
  p.putString("json", raw);
  p.end();
}

void ConfigStore::resetToDefaults() {
  Preferences p;
  p.begin(NS, false);
  p.clear();
  p.end();
  cfg_ = defaults();
  revision_++;
  LOGW("CFG", "settings reset to firmware defaults");
}
