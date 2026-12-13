#include <unity.h>
#include "../../src/services/TrackPolicy.h"

void setUp() {}
void tearDown() {}

static TrackConfig C;
static TrackSample at(uint32_t s, float sp, float hd = 90, bool ign = true) { return {s * 1000, ign, true, sp, hd}; }

// Runs one second at a time, like the app: records when told, uploads when the upload period is up or on
// a motion change. Counts both.
static uint32_t lastUp = 0;
static void drive(TrackState& st, uint32_t from, uint32_t to, float sp, float hd, int* rec, int* up, bool* changed = nullptr) {
  for (uint32_t t = from; t < to; t++) {
    TrackSample x = at(t, sp, hd);
    TrackDecision d = track::step(st, x, C);
    if (d.record) { (*rec)++; track::recorded(st, x); }
    if (d.motionChanged || x.ms - lastUp >= d.uploadPeriodS * 1000UL) { (*up)++; lastUp = x.ms; }
    if (changed && d.motionChanged) *changed = true;
  }
}

static void test_record_rate_follows_speed() {
  lastUp = 0;
  TEST_ASSERT_EQUAL(60, track::recordPeriodS(C, false, 0));
  TEST_ASSERT_EQUAL(15, track::recordPeriodS(C, true, 30));
  TEST_ASSERT_EQUAL(10, track::recordPeriodS(C, true, 60));
  TEST_ASSERT_EQUAL(5, track::recordPeriodS(C, true, 100));
  TrackState st; int rec = 0, up = 0;
  drive(st, 0, 10, 100, 90, &rec, &up);          // starts moving
  rec = up = 0;
  drive(st, 10, 70, 100, 90, &rec, &up);         // 1 min straight at 100 km/h
  TEST_ASSERT_INT_WITHIN(1, 12, rec);            // every 5 s
  TEST_ASSERT_INT_WITHIN(1, 2, up);              // every 30 s
}

static void test_start_and_stop_are_sent_at_once() {
  lastUp = 0;
  TrackState st; int rec = 0, up = 0; bool changed = false;
  drive(st, 0, 5, 0, 0, &rec, &up);              // stopped, ignition on
  rec = up = 0;
  drive(st, 5, 8, 30, 0, &rec, &up, &changed);   // pulls away
  TEST_ASSERT_TRUE(changed);
  TEST_ASSERT_TRUE(rec >= 1 && up >= 1);
  changed = false; rec = up = 0;
  drive(st, 8, 30, 0, 0, &rec, &up, &changed);   // stops: "stopped" after 10 s below 3 km/h
  TEST_ASSERT_TRUE(changed);
  TEST_ASSERT_TRUE(up >= 1);
  rec = up = 0;
  drive(st, 30, 270, 0, 0, &rec, &up);           // 4 min stopped
  TEST_ASSERT_INT_WITHIN(1, 4, rec);             // every 60 s
  TEST_ASSERT_INT_WITHIN(1, 2, up);              // every 120 s
}

static void test_turns_and_speed_changes_add_records() {
  TrackState st; int rec = 0, up = 0;
  drive(st, 0, 10, 30, 0, &rec, &up);
  rec = 0;
  drive(st, 10, 14, 30, 90, &rec, &up);          // 90° turn
  TEST_ASSERT_EQUAL(1, rec);
  rec = 0;
  drive(st, 14, 18, 60, 90, &rec, &up);          // +30 km/h
  TEST_ASSERT_EQUAL(1, rec);
  rec = 0;
  drive(st, 18, 20, 60, 95, &rec, &up);          // small change: nothing extra
  TEST_ASSERT_EQUAL(0, rec);
}

static void test_gps_jitter_is_not_movement() {
  TrackState st; int rec = 0, up = 0; bool changed = false;
  for (uint32_t t = 0; t < 60; t++) {            // stopped, GPS says 6 km/h every other second
    TrackSample x = at(t, t % 2 ? 6 : 0);
    TrackDecision d = track::step(st, x, C);
    if (d.motionChanged) changed = true;
  }
  TEST_ASSERT_FALSE(changed);
  TEST_ASSERT_FALSE(st.moving);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_record_rate_follows_speed);
  RUN_TEST(test_start_and_stop_are_sent_at_once);
  RUN_TEST(test_turns_and_speed_changes_add_records);
  RUN_TEST(test_gps_jitter_is_not_movement);
  return UNITY_END();
}
