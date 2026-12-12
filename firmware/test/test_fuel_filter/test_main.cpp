// Host unit tests: pio test -e native
#include <unity.h>
#include "../../src/services/FuelFilter.h"

void setUp() {}
void tearDown() {}

void test_window_median_ignores_spike() {
  SampleWindow<10> w;
  for (float v : {100.f, 101.f, 5000.f, 99.f, 100.f}) w.add(v);
  TEST_ASSERT_FLOAT_WITHIN(1.0f, 100.0f, w.median());
}

void test_stopped_reacts_within_window() {
  FuelFilter f;
  f.configure(2.0f, 5.0f, 90.0f, 150.0f);
  for (int i = 0; i < 20; i++) f.add(1000.f, false);
  for (int i = 0; i < 12; i++) f.add(1400.f, false);       // refuel: 6 s at the new level
  TEST_ASSERT_FLOAT_WITHIN(1.0f, 1400.0f, f.filtered());
  float d = 0;
  TEST_ASSERT_TRUE(f.takeJump(&d));
  TEST_ASSERT_FLOAT_WITHIN(1.0f, 400.0f, d);
  TEST_ASSERT_FALSE(f.takeJump(&d));                         // reported once
}

void test_moving_smooths_slosh() {
  FuelFilter f;
  f.configure(2.0f, 5.0f, 90.0f, 150.0f);
  for (int i = 0; i < 20; i++) f.add(1000.f, true);
  for (int i = 0; i < 120; i++) f.add(i % 2 ? 1300.f : 700.f, true);   // +-300 mV slosh for 60 s
  TEST_ASSERT_FLOAT_WITHIN(60.0f, 1000.0f, f.filtered());
  float d;
  TEST_ASSERT_FALSE(f.takeJump(&d));                         // no jump events while moving
}

void test_small_change_is_not_jump() {
  FuelFilter f;
  f.configure(2.0f, 5.0f, 90.0f, 150.0f);
  for (int i = 0; i < 30; i++) f.add(1000.f, false);
  for (int i = 0; i < 30; i++) f.add(1080.f, false);
  float d;
  TEST_ASSERT_FALSE(f.takeJump(&d));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_window_median_ignores_spike);
  RUN_TEST(test_stopped_reacts_within_window);
  RUN_TEST(test_moving_smooths_slosh);
  RUN_TEST(test_small_change_is_not_jump);
  return UNITY_END();
}
