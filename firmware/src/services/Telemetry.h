// Collects records and events and serializes upload batches (protocol v1).
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>
#include <functional>

struct Record {
  uint32_t t = 0, q = 0, u = 0;   // u = seconds since boot
  bool fix = false;
  double la = 0, lo = 0;
  float sp = 0, hd = 0, hp = 99.9f, fr = NAN, ff = NAN, vb = 0;
  uint8_t sa = 0, ig = 0;
  const char* m = "stp";
};

struct Event {
  uint32_t t = 0, u = 0;
  const char* k = "";
  String d;   // optional JSON object text, e.g. {"mv":-312}
};

class Telemetry {
 public:
  static constexpr size_t MAX_RECORDS = 120;
  static constexpr size_t MAX_EVENTS = 30;

  uint32_t nextSeq() { return seq_++; }
  uint32_t seq() const { return seq_; }
  void setSeq(uint32_t s) { seq_ = s; }
  /** Session uptime = base + millis()/1000; the base carries the time spent in deep sleep. */
  void setUptimeBase(uint32_t base) { uptimeBase_ = base; }
  uint32_t uptimeS() const { return uptimeBase_ + millis() / 1000; }
  void addRecord(const Record& r);
  void addEvent(uint32_t t, const char* kind, const String& detailJson = "", uint32_t uptime = UINT32_MAX);
  bool hasUrgent() const { return urgent_; }
  /** Send at the next chance even without an event (vehicle started or stopped moving). */
  void markUrgent() { urgent_ = true; }
  size_t pendingRecords() const { return recs_.size(); }
  size_t pendingEvents() const { return evs_.size(); }
  bool empty() const { return recs_.empty() && evs_.empty(); }

  /** Build the batch JSON and clear the buffers. `health` fills the "h" object. */
  String takeBatch(const String& dev, const char* fw, uint32_t cfgv, uint32_t boot, const char* net,
                   const std::function<void(JsonObject)>& health);

 private:
  std::vector<Record> recs_;
  std::vector<Event> evs_;
  uint32_t seq_ = 0;
  uint32_t uptimeBase_ = 0;
  bool urgent_ = false;
};
