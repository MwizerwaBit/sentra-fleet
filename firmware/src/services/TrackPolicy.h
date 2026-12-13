// When to record and when to upload while the box is awake (ignition on, or just switched off).
// Pure logic, unit-tested on the PC (test/test_track_policy).
//
//   Recording: faster at higher speed (route follows the road), plus an extra record at every turn,
//              big speed change, and when the vehicle starts or stops moving.
//   Uploading: uploadPeriodS = batch_s while moving, batch_stop_s while stopped; motionChanged = send at
//              once (events such as ignition or fuel jumps are sent at once anyway). The app keeps the timer.
#pragma once
#include <cmath>
#include <cstdint>

struct TrackConfig {
  uint16_t driveS = 15;      // record period while moving slowly (< 40 km/h)
  uint16_t fastS = 5;        // record period at >= 80 km/h (between: halfway)
  uint16_t stopS = 60;       // record period while stopped
  uint16_t batchS = 30;      // upload period while moving
  uint16_t batchStopS = 120; // upload period while stopped
  uint8_t turnDeg = 30;      // heading change that adds a record
  uint8_t speedStep = 20;    // speed change (km/h) that adds a record
};

struct TrackSample {
  uint32_t ms;               // millis()
  bool ign, fix;
  float speed;               // km/h (GPS)
  float heading;             // degrees
};

struct TrackState {
  bool moving = false;
  uint32_t lastRecordMs = 0, belowSinceMs = 0;
  uint8_t aboveCount = 0;
  float lastSpeed = 0, lastHeading = -1;
  bool started = false;
};

struct TrackDecision {
  bool record = false;       // add a record now
  bool motionChanged = false;   // started or stopped moving: record and send now
  uint32_t recordPeriodS = 0, uploadPeriodS = 0;
};

namespace track {

inline float headingDiff(float a, float b) {
  float d = std::fabs(a - b);
  return d > 180 ? 360 - d : d;
}

inline uint32_t recordPeriodS(const TrackConfig& c, bool moving, float speed) {
  if (!moving) return c.stopS;
  if (speed >= 80) return c.fastS;
  if (speed >= 40) return (c.fastS + c.driveS) / 2;
  return c.driveS;
}

/** Call often (every loop pass). The caller records when told and then calls recorded(). */
inline TrackDecision step(TrackState& s, const TrackSample& x, const TrackConfig& c) {
  TrackDecision d;
  bool first = !s.started;   // first call: one record at once
  if (first) { s.started = true; s.lastRecordMs = x.ms; }
  // Moving: GPS speed above 5 km/h on 2 samples in a row (ignores GPS jitter); stopped: below 3 km/h for 10 s.
  bool fast = x.ign && x.fix && x.speed > 5;
  bool slow = !x.fix || x.speed < 3 || !x.ign;
  if (!s.moving) {
    s.aboveCount = fast ? s.aboveCount + 1 : 0;
    if (s.aboveCount >= 2) { s.moving = true; d.motionChanged = true; s.belowSinceMs = 0; }
  } else {
    if (slow) { if (!s.belowSinceMs) s.belowSinceMs = x.ms ? x.ms : 1; }
    else s.belowSinceMs = 0;
    if ((s.belowSinceMs && x.ms - s.belowSinceMs >= 10000) || !x.ign) { s.moving = false; d.motionChanged = true; s.aboveCount = 0; }
  }

  d.recordPeriodS = recordPeriodS(c, s.moving, x.speed);
  d.uploadPeriodS = s.moving ? c.batchS : c.batchStopS;

  bool timeUp = x.ms - s.lastRecordMs >= d.recordPeriodS * 1000UL;
  bool sinceShort = x.ms - s.lastRecordMs >= 3000;   // at most one change record per 3 s
  bool turn = s.moving && x.fix && x.speed >= 10 && s.lastHeading >= 0 && headingDiff(x.heading, s.lastHeading) >= c.turnDeg;
  bool speedJump = s.moving && x.fix && std::fabs(x.speed - s.lastSpeed) >= c.speedStep;
  d.record = first || timeUp || d.motionChanged || (sinceShort && (turn || speedJump));
  return d;
}

inline void recorded(TrackState& s, const TrackSample& x) {
  s.lastRecordMs = x.ms;
  if (x.fix) { s.lastSpeed = x.speed; if (x.speed >= 10) s.lastHeading = x.heading; }
}

}  // namespace track
