#include <unity.h>
#include "../../src/services/ParkWatch.h"

void setUp() {}
void tearDown() {}

static ParkSample sample(uint32_t t, float fuel, bool gps = false, double lat = 0, double lon = 0, float speed = 0) {
  ParkSample x{};
  x.t = t; x.fuel = fuel; x.fuelRaw = fuel; x.vb = 12.6f;
  x.gpsChecked = gps; x.hasFix = gps; x.lat = lat; x.lon = lon; x.speed = speed; x.hdop = 1.0f;
  return x;
}

void test_records_every_minute_and_uploads_every_10() {
  ParkState s; ParkConfig c;
  park::start(s, 1000, 1500, true, -1.944, 30.062);
  int uploads = 0;
  for (uint32_t i = 1; i <= 20; i++) {
    ParkDecision d = park::step(s, sample(1000 + i * 60, 1500), c);
    TEST_ASSERT_EQUAL(60, d.sleepS);
    TEST_ASSERT_EQUAL((int)ParkAlarm::None, (int)d.alarm);
    if (d.upload) { uploads++; park::uploaded(s, 1000 + i * 60); }
  }
  TEST_ASSERT_EQUAL(2, uploads);          // minute 10 and minute 20
}

void test_fuel_drop_alarms_at_once() {
  ParkState s; ParkConfig c;
  park::start(s, 1000, 1500, true, -1.944, 30.062);
  park::step(s, sample(1060, 1520), c);   // noise below threshold
  ParkDecision d = park::step(s, sample(1120, 1700), c);
  TEST_ASSERT_EQUAL((int)ParkAlarm::Fuel, (int)d.alarm);
  TEST_ASSERT_TRUE(d.upload);
  TEST_ASSERT_EQUAL_FLOAT(200, d.fuelDelta);
  d = park::step(s, sample(1180, 1700), c);   // same level: reported once only
  TEST_ASSERT_EQUAL((int)ParkAlarm::None, (int)d.alarm);
}

void test_movement_without_ignition() {
  ParkState s; ParkConfig c;
  park::start(s, 1000, 1500, true, -1.944000, 30.062000);
  ParkDecision d = park::step(s, sample(1300, 1500, true, -1.944200, 30.062000), c);   // ~22 m: GPS jitter
  TEST_ASSERT_EQUAL((int)ParkAlarm::None, (int)d.alarm);
  d = park::step(s, sample(1600, 1500, true, -1.946000, 30.062000), c);                // ~220 m
  TEST_ASSERT_EQUAL((int)ParkAlarm::Moved, (int)d.alarm);
  TEST_ASSERT_TRUE(d.movedM > 200 && d.movedM < 240);
  TEST_ASSERT_TRUE(d.upload);
}

void test_gps_only_every_5_minutes() {
  ParkState s; ParkConfig c;
  park::start(s, 1000, 1500, true, -1.944, 30.062);
  TEST_ASSERT_FALSE(park::gpsDue(s, 1060, c));
  TEST_ASSERT_TRUE(park::gpsDue(s, 1300, c));
  park::step(s, sample(1300, 1500, true, -1.944, 30.062), c);
  TEST_ASSERT_FALSE(park::gpsDue(s, 1360, c));
}

void test_weak_battery_slows_down() {
  ParkState s; ParkConfig c;
  park::start(s, 1000, 1500, false, 0, 0);
  ParkSample x = sample(1060, 1500); x.vb = 11.5f;
  ParkDecision d = park::step(s, x, c);
  TEST_ASSERT_EQUAL(240, d.sleepS);
  TEST_ASSERT_TRUE(d.lowBattery);           // alert once, uploaded at once
  TEST_ASSERT_TRUE(d.upload);
  x.t = 1300;
  TEST_ASSERT_FALSE(park::step(s, x, c).lowBattery);
}

void test_buffer_full_forces_upload() {
  ParkState s; ParkConfig c; c.uploadS = 3600;
  park::start(s, 1000, 1500, false, 0, 0);
  bool forced = false;
  for (int i = 1; i < PARK_BUF; i++) if (park::step(s, sample(1000 + i * 60, 1500), c).upload) { forced = true; break; }
  TEST_ASSERT_TRUE(forced);
  TEST_ASSERT_TRUE(s.n <= PARK_BUF);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_records_every_minute_and_uploads_every_10);
  RUN_TEST(test_fuel_drop_alarms_at_once);
  RUN_TEST(test_movement_without_ignition);
  RUN_TEST(test_gps_only_every_5_minutes);
  RUN_TEST(test_weak_battery_slows_down);
  RUN_TEST(test_buffer_full_forces_upload);
  return UNITY_END();
}
