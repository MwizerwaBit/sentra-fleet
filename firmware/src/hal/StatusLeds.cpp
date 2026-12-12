#include "StatusLeds.h"

void StatusLeds::begin(int red, int blue, int green) {
  r_ = red; b_ = blue; g_ = green;
  for (int p : {r_, b_, g_}) { pinMode(p, OUTPUT); digitalWrite(p, LOW); }
}

void StatusLeds::enableFor(uint32_t minutes) { untilMs_ = millis() + minutes * 60000UL; }

bool StatusLeds::level(LedPattern p, uint32_t t) {
  switch (p) {
    case LedPattern::Off: return false;
    case LedPattern::Steady: return true;
    case LedPattern::Slow: return (t % 2000) < 1000;
    case LedPattern::Fast: return (t % 200) < 100;
    case LedPattern::Double: { uint32_t m = t % 1500; return m < 120 || (m >= 300 && m < 420); }
    case LedPattern::TwoBlinks: { uint32_t m = t % 2000; return m < 150 || (m >= 400 && m < 550); }
  }
  return false;
}

void StatusLeds::update() {
  uint32_t t = millis();
  if (warn_) {
    bool on = (t % 160) < 80;
    digitalWrite(r_, on); digitalWrite(b_, on); digitalWrite(g_, on);
    return;
  }
  if (!active()) {
    digitalWrite(r_, LOW); digitalWrite(b_, LOW); digitalWrite(g_, LOW);
    return;
  }
  digitalWrite(r_, level(sys_, t));
  digitalWrite(b_, level(net_, t));
  digitalWrite(g_, level(gps_, t));
}
