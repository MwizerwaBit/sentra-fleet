#include "GpsModule.h"

void GpsModule::begin(int rxPin, int txPin, uint32_t baud) {
  serial_.begin(baud, SERIAL_8N1, rxPin, txPin);
}

void GpsModule::loop() {
  while (serial_.available()) {
    gps_.encode(serial_.read());
    lastCharMs_ = millis();
  }
}

bool GpsModule::hasFix() const {
  TinyGPSPlus& g = const_cast<TinyGPSPlus&>(gps_);
  return g.location.isValid() && g.location.age() < 5000 && g.satellites.value() >= 3;
}

uint32_t GpsModule::fixAgeS() {
  return gps_.location.isValid() ? gps_.location.age() / 1000 : 9999;
}

// Days from civil date (Howard Hinnant). Valid for the proleptic Gregorian calendar.
static long daysFromCivil(int y, unsigned m, unsigned d) {
  y -= m <= 2;
  const long era = (y >= 0 ? y : y - 399) / 400;
  const unsigned yoe = (unsigned)(y - era * 400);
  const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return era * 146097 + (long)doe - 719468;
}

uint32_t GpsModule::epoch() {
  if (!gps_.date.isValid() || !gps_.time.isValid() || gps_.date.year() < 2024) return 0;
  if (gps_.time.age() > 3000) return 0;
  long days = daysFromCivil(gps_.date.year(), gps_.date.month(), gps_.date.day());
  return (uint32_t)(days * 86400L + gps_.time.hour() * 3600L + gps_.time.minute() * 60L + gps_.time.second());
}
