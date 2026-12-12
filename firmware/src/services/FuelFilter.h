// Speed-adaptive fuel filter (pure C++, unit-tested on the host).
//
//  stopped : median of the last `stopWinS` seconds  -> reacts in seconds (refuel / theft)
//  moving  : exponential average, time constant `driveTauS` -> ignores slosh on hills and braking
//  jump    : while stopped (after the window has filled), a change larger than `jump` from the
//            value at the moment the vehicle stopped -> event + immediate upload
#pragma once
#include <math.h>
#include "../util/SampleWindow.h"

class FuelFilter {
 public:
  static constexpr size_t MAX_SAMPLES = 240;   // 120 s at 2 Hz

  void configure(float sampleHz, float stopWinS, float driveTauS, float jump) {
    hz_ = sampleHz; stopWinS_ = stopWinS; tauS_ = driveTauS; jump_ = jump;
  }

  void add(float v, bool moving) {
    if (isnan(v)) return;
    win_.add(v);
    float dt = 1.0f / hz_;
    if (moving) {
      if (isnan(ema_)) ema_ = raw();
      float a = dt / (tauS_ + dt);
      ema_ += a * (raw() - ema_);
      filtered_ = ema_;
      stoppedS_ = 0;
      baseline_ = filtered_;
    } else {
      stoppedS_ += dt;
      size_t n = (size_t)fmaxf(1.0f, stopWinS_ * hz_);
      filtered_ = win_.median(n);
      ema_ = filtered_;
      if (isnan(baseline_)) baseline_ = filtered_;
      if (stoppedS_ >= stopWinS_ && fabsf(filtered_ - baseline_) > jump_) {
        jumpDelta_ = filtered_ - baseline_;
        jumpPending_ = true;
        baseline_ = filtered_;
      }
    }
  }

  /** Median of the newest 2.5 s (5 samples at 2 Hz). */
  float raw() const { return win_.median(5); }
  float filtered() const { return filtered_; }
  /** Standard deviation of the newest 20 samples (signal noise). */
  float noise() const { return win_.stddev(20); }
  bool takeJump(float* delta) {
    if (!jumpPending_) return false;
    jumpPending_ = false;
    if (delta) *delta = jumpDelta_;
    return true;
  }
  size_t count() const { return win_.count(); }

 private:
  SampleWindow<MAX_SAMPLES> win_;
  float hz_ = 2, stopWinS_ = 5, tauS_ = 90, jump_ = 150;
  float ema_ = NAN, filtered_ = NAN, baseline_ = NAN, jumpDelta_ = 0, stoppedS_ = 0;
  bool jumpPending_ = false;
};
