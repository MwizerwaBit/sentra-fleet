#include "Telemetry.h"

void Telemetry::addRecord(const Record& r) {
  if (recs_.size() >= MAX_RECORDS) recs_.erase(recs_.begin());   // keep newest
  recs_.push_back(r);
}

void Telemetry::addEvent(uint32_t t, const char* kind, const String& detailJson, uint32_t uptime) {
  if (evs_.size() >= MAX_EVENTS) evs_.erase(evs_.begin());
  Event e;
  e.t = t; e.k = kind; e.d = detailJson;
  e.u = uptime == UINT32_MAX ? millis() / 1000 : uptime;
  evs_.push_back(e);
  urgent_ = true;   // events always go out immediately
}

static float r1(float v) { return roundf(v * 10.0f) / 10.0f; }
static float r2(float v) { return roundf(v * 100.0f) / 100.0f; }

String Telemetry::takeBatch(const String& dev, const char* fw, uint32_t cfgv, uint32_t boot, const char* net,
                            const std::function<void(JsonObject)>& health) {
  JsonDocument doc;
  doc["v"] = 1;
  doc["dev"] = dev;
  doc["fw"] = fw;
  doc["cfgv"] = cfgv;
  doc["boot"] = boot;
  doc["net"] = net;
  JsonArray a = doc["recs"].to<JsonArray>();
  for (const Record& r : recs_) {
    JsonObject o = a.add<JsonObject>();
    o["t"] = r.t;
    o["q"] = r.q;
    o["u"] = r.u;
    if (r.fix) {
      o["la"] = serialized(String(r.la, 6));
      o["lo"] = serialized(String(r.lo, 6));
      o["sp"] = r1(r.sp);
      o["hd"] = (int)r.hd;
      o["hp"] = r1(r.hp);
    }
    o["sa"] = r.sa;
    if (!isnan(r.fr)) o["fr"] = (int)roundf(r.fr);
    if (!isnan(r.ff)) o["ff"] = (int)roundf(r.ff);
    o["ig"] = r.ig;
    o["vb"] = r2(r.vb);
    o["m"] = r.m;
  }
  if (!evs_.empty()) {
    JsonArray e = doc["ev"].to<JsonArray>();
    for (const Event& ev : evs_) {
      JsonObject o = e.add<JsonObject>();
      o["t"] = ev.t;
      o["u"] = ev.u;
      o["k"] = ev.k;
      if (ev.d.length()) {
        JsonDocument d;
        if (deserializeJson(d, ev.d) == DeserializationError::Ok) o["d"] = d.as<JsonObject>();
      }
    }
  }
  if (health) health(doc["h"].to<JsonObject>());
  recs_.clear();
  evs_.clear();
  urgent_ = false;
  String out;
  serializeJson(doc, out);
  return out;
}
