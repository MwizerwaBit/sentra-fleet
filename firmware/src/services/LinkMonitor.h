#pragma once
// Tracks upload outages: when failures started, how many attempts failed, and the most frequent cause.
// When an upload works again, finish() returns the "offline" event detail for the cloud.
// Header-only, no Arduino dependency, so it is unit-tested on the PC (test/test_link_monitor).
#include <stdint.h>
#include <stdio.h>

enum class LinkFail : uint8_t {
  NoSim, NoCoverage, WeakSignal, NoData, WifiLost, ServerUnreachable, ServerError, Unknown, COUNT
};

inline const char* linkFailName(LinkFail f) {
  static const char* n[] = {"no_sim", "no_coverage", "weak_signal", "no_data", "wifi_lost",
                            "server_unreachable", "server_error", "unknown"};
  return f < LinkFail::COUNT ? n[(int)f] : "unknown";
}

/** Inputs for classify(); filled from the modem and connectivity manager. */
struct LinkSnapshot {
  bool onWifi = false, haveTransport = false;
  bool simReady = true, registered = true, bearerUp = true;
  int csq = 99;          // 0..31, 99 = unknown
  int http = 0;          // last HTTP status, <= 0 = no response (timeout/DNS/TLS)
};

inline LinkFail classifyFailure(const LinkSnapshot& s) {
  if (s.onWifi) return s.haveTransport && s.http != 0 ? (s.http >= 500 ? LinkFail::ServerError : LinkFail::ServerUnreachable)
                                                     : LinkFail::WifiLost;
  if (!s.simReady) return LinkFail::NoSim;
  if (!s.registered) return LinkFail::NoCoverage;
  if (s.csq != 99 && s.csq < 8) return LinkFail::WeakSignal;      // below about -97 dBm
  if (!s.bearerUp || !s.haveTransport) return LinkFail::NoData;   // registered but no internet (APN, credit)
  if (s.http >= 500) return LinkFail::ServerError;
  if (s.http > 0) return LinkFail::ServerError;                   // 4xx other than 401/409 (handled earlier)
  return LinkFail::ServerUnreachable;                             // network fine, server did not answer
}

/** Kept in RTC memory so an outage that spans deep sleep is reported once, correctly. */
struct LinkOutage {
  uint32_t fromEpoch = 0;     // 0 if the box had no clock when it started
  uint32_t fromUptime = 0;    // seconds since boot when it started
  uint32_t boot = 0;          // boot counter when it started
  uint16_t attempts = 0;
  uint16_t counts[(int)LinkFail::COUNT] = {};
  int8_t minCsq = 99;
  int16_t lastHttp = 0;
  bool active = false;
};

class LinkMonitor {
 public:
  explicit LinkMonitor(LinkOutage& state) : s_(state) {}

  void fail(LinkFail why, uint32_t epoch, uint32_t uptime, uint32_t boot, int csq, int http) {
    if (!s_.active) {
      s_ = LinkOutage();
      s_.active = true; s_.fromEpoch = epoch; s_.fromUptime = uptime; s_.boot = boot;
    }
    if (s_.fromEpoch == 0 && epoch != 0 && boot == s_.boot && uptime >= s_.fromUptime)
      s_.fromEpoch = epoch - (uptime - s_.fromUptime);              // clock arrived later: back-date the start
    s_.attempts++;
    s_.counts[(int)why]++;
    if (csq != 99 && csq < s_.minCsq) s_.minCsq = (int8_t)csq;
    s_.lastHttp = (int16_t)http;
  }

  bool active() const { return s_.active; }

  LinkFail mainReason() const {
    int best = (int)LinkFail::Unknown;
    for (int i = 0; i < (int)LinkFail::COUNT; i++) if (s_.counts[i] > s_.counts[best]) best = i;
    return (LinkFail)best;
  }

  /**
   * Upload worked again. Writes the event detail JSON into `out` and returns true if an outage ended.
   * `startEpoch`/`startUptime` receive the event's t and u. Outages shorter than `minS` are ignored.
   */
  bool finish(uint32_t epoch, uint32_t uptime, uint32_t boot, uint32_t minS,
              char* out, size_t outLen, uint32_t* startEpoch, uint32_t* startUptime) {
    if (!s_.active) return false;
    s_.active = false;
    uint32_t from = s_.fromEpoch;
    if (from == 0 && epoch != 0 && boot == s_.boot && uptime >= s_.fromUptime) from = epoch - (uptime - s_.fromUptime);
    uint32_t dur = 0;
    if (from && epoch >= from) dur = epoch - from;
    else if (boot == s_.boot && uptime >= s_.fromUptime) dur = uptime - s_.fromUptime;
    if (dur < minS) return false;
    *startEpoch = from;
    *startUptime = boot == s_.boot ? s_.fromUptime : 0;
    snprintf(out, outLen, "{\"to\":%lu,\"dur\":%lu,\"why\":\"%s\",\"n\":%u,\"csq\":%d,\"http\":%d}",
             (unsigned long)epoch, (unsigned long)dur, linkFailName(mainReason()), s_.attempts, s_.minCsq, s_.lastHttp);
    return true;
  }

 private:
  LinkOutage& s_;
};
