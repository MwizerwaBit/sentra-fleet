#pragma once
// Parked watch: while the ignition is off the box keeps recording — one record per park.sample_s (60 s) —
// so nothing can happen to a parked vehicle without a timestamp. Between records the ESP32 is in deep
// sleep; records wait in RTC memory and are uploaded every park.upload_s (10 min) or AT ONCE when:
//   - fuel changes by more than fuel.jump_mv (refuel or siphoning),
//   - the vehicle moves more than park.move_m without ignition (towing, theft, ignition bypass),
//   - the buffer is full.
// Header-only and Arduino-free so the decisions are unit-tested on the PC (test/test_park_watch).
#include <math.h>
#include <stdint.h>

struct ParkRecord {           // 24 bytes; kept in RTC memory during deep sleep
  uint32_t t;                 // Unix time (0 = no clock)
  uint32_t u;                 // session uptime (s): lets the cloud date t = 0 records
  int32_t la, lo;             // 1e-6 degrees, valid when hasFix
  uint16_t fr, ff;            // fuel raw / filtered (mV or per-mille)
  uint16_t vbCv;              // vehicle battery, centivolts
  uint8_t hasFix, sp;         // fix flag, speed km/h
};

struct ParkConfig {
  uint32_t sampleS = 60, slowS = 240, uploadS = 600, gpsS = 300, moveM = 50;
  float lowV = 11.8f, jump = 150;     // jump in the fuel unit (mV, or per-mille for OBD)
};

enum class ParkAlarm : uint8_t { None, Fuel, Moved };

constexpr int PARK_BUF = 40;

struct ParkState {
  bool active = false;
  uint32_t startT = 0, lastUploadT = 0, lastGpsT = 0, elapsedS = 0;
  float refFuel = NAN;
  bool haveRefPos = false;
  bool lowReported = false;   // low-battery alert sent for this parking
  int32_t refLa = 0, refLo = 0;
  uint8_t n = 0;
  ParkRecord recs[PARK_BUF];
};

struct ParkSample {
  uint32_t t;                 // now (Unix s, or 0 when unknown)
  uint32_t u;                 // session uptime (s)
  float fuel;                 // filtered fuel, NAN if no reading
  float fuelRaw;
  float vb;
  bool gpsChecked, hasFix;
  double lat, lon;
  float speed, hdop;
};

struct ParkDecision {
  ParkAlarm alarm = ParkAlarm::None;
  float fuelDelta = 0;
  uint32_t movedM = 0;
  bool lowBattery = false;    // first wake below lowV: send one alert
  bool upload = false;
  uint32_t sleepS = 60;
};

namespace park {

inline uint32_t distanceM(int32_t la1, int32_t lo1, int32_t la2, int32_t lo2) {
  const double k = M_PI / 180.0 / 1e6, R = 6371000.0;
  double p1 = la1 * k, p2 = la2 * k, dp = (la2 - la1) * k, dl = (lo2 - lo1) * k;
  double a = sin(dp / 2) * sin(dp / 2) + cos(p1) * cos(p2) * sin(dl / 2) * sin(dl / 2);
  return (uint32_t)(2 * R * atan2(sqrt(a), sqrt(1 - a)));
}

/** Start watching when the box goes to sleep after the ignition was switched off. */
inline void start(ParkState& s, uint32_t t, float fuel, bool hasFix, double lat, double lon) {
  s = ParkState();
  s.active = true;
  s.startT = s.lastUploadT = s.lastGpsT = t;
  s.refFuel = fuel;
  if (hasFix) { s.haveRefPos = true; s.refLa = (int32_t)lround(lat * 1e6); s.refLo = (int32_t)lround(lon * 1e6); }
}

/** Should this wake power the GPS? (it costs ~45 mA, so only every park.gps_s) */
inline bool gpsDue(const ParkState& s, uint32_t t, const ParkConfig& c) {
  if (!s.haveRefPos) return true;
  if (!t || !s.lastGpsT) return s.elapsedS % c.gpsS < c.sampleS;   // no clock: every gpsS of elapsed time
  return t - s.lastGpsT >= c.gpsS;
}

/** Record this wake, detect alarms and decide upload + next sleep. Pure: no I/O. */
inline ParkDecision step(ParkState& s, const ParkSample& x, const ParkConfig& c) {
  ParkDecision d;
  // fuel: compare with the level when the vehicle was parked (or the last confirmed change)
  if (!isnan(x.fuel) && !isnan(s.refFuel) && fabsf(x.fuel - s.refFuel) > c.jump) {
    d.alarm = ParkAlarm::Fuel;
    d.fuelDelta = x.fuel - s.refFuel;
    s.refFuel = x.fuel;                 // report each change once
  } else if (!isnan(x.fuel) && isnan(s.refFuel)) {
    s.refFuel = x.fuel;
  }
  // movement without ignition
  if (x.gpsChecked) {
    if (x.t) s.lastGpsT = x.t;
    if (x.hasFix && x.hdop < 5) {
      int32_t la = (int32_t)lround(x.lat * 1e6), lo = (int32_t)lround(x.lon * 1e6);
      if (!s.haveRefPos) { s.haveRefPos = true; s.refLa = la; s.refLo = lo; }
      uint32_t m = distanceM(s.refLa, s.refLo, la, lo);
      if (m > c.moveM || x.speed > 8) { d.alarm = ParkAlarm::Moved; d.movedM = m; }
    }
  }
  // record
  if (s.n < PARK_BUF) {
    ParkRecord& r = s.recs[s.n++];
    r.t = x.t; r.u = x.u;
    r.hasFix = x.gpsChecked && x.hasFix;
    r.la = r.hasFix ? (int32_t)lround(x.lat * 1e6) : 0;
    r.lo = r.hasFix ? (int32_t)lround(x.lon * 1e6) : 0;
    r.sp = r.hasFix ? (uint8_t)fminf(255, fmaxf(0, x.speed)) : 0;
    r.fr = isnan(x.fuelRaw) ? 0 : (uint16_t)fmaxf(0, fminf(65535, x.fuelRaw));
    r.ff = isnan(x.fuel) ? 0 : (uint16_t)fmaxf(0, fminf(65535, x.fuel));
    r.vbCv = (uint16_t)fmaxf(0, x.vb * 100);
  }
  if (x.vb > 1 && x.vb < c.lowV && !s.lowReported) { s.lowReported = true; d.lowBattery = true; }
  else if (x.vb > c.lowV + 0.3f) s.lowReported = false;
  bool uploadDue = x.t ? x.t - s.lastUploadT >= c.uploadS : s.elapsedS % c.uploadS < c.sampleS;
  d.upload = d.alarm != ParkAlarm::None || d.lowBattery || uploadDue || s.n >= PARK_BUF - 2;
  d.sleepS = x.vb > 1 && x.vb < c.lowV ? c.slowS : c.sampleS;   // protect a weak battery
  s.elapsedS += d.sleepS;
  return d;
}

inline void uploaded(ParkState& s, uint32_t t) {
  s.n = 0;
  if (t) s.lastUploadT = t;
}

}  // namespace park
