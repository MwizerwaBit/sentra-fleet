// Non-blocking periodic timer. Safe across millis() overflow.
#pragma once
#include <stdint.h>
class Interval {
 public:
  explicit Interval(uint32_t periodMs = 1000) : period_(periodMs) {}
  void setPeriod(uint32_t ms) { period_ = ms; }
  uint32_t period() const { return period_; }
  /** True once per period. */
  bool due(uint32_t now) {
    if (now - last_ >= period_) { last_ = now; return true; }
    return false;
  }
  void reset(uint32_t now) { last_ = now; }
  void force() { last_ = 0 - period_; }
 private:
  uint32_t period_;
  uint32_t last_ = 0;
};
