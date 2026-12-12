#include <unity.h>
#include <string.h>
#include "../../src/services/LinkMonitor.h"

void setUp() {}
void tearDown() {}

void test_classify() {
  LinkSnapshot s;
  s.simReady = false;                     TEST_ASSERT_EQUAL((int)LinkFail::NoSim, (int)classifyFailure(s));
  s = {}; s.registered = false;           TEST_ASSERT_EQUAL((int)LinkFail::NoCoverage, (int)classifyFailure(s));
  s = {}; s.csq = 5; s.haveTransport = true; TEST_ASSERT_EQUAL((int)LinkFail::WeakSignal, (int)classifyFailure(s));
  s = {}; s.csq = 20; s.bearerUp = false; TEST_ASSERT_EQUAL((int)LinkFail::NoData, (int)classifyFailure(s));
  s = {}; s.csq = 20; s.haveTransport = true; s.http = -1; TEST_ASSERT_EQUAL((int)LinkFail::ServerUnreachable, (int)classifyFailure(s));
  s = {}; s.csq = 20; s.haveTransport = true; s.http = 502; TEST_ASSERT_EQUAL((int)LinkFail::ServerError, (int)classifyFailure(s));
  s = {}; s.onWifi = true;                TEST_ASSERT_EQUAL((int)LinkFail::WifiLost, (int)classifyFailure(s));
}

void test_outage_report() {
  LinkOutage st;
  LinkMonitor m(st);
  m.fail(LinkFail::ServerUnreachable, 1765000000, 100, 3, 20, -1);
  m.fail(LinkFail::ServerUnreachable, 1765000060, 160, 3, 18, -1);
  m.fail(LinkFail::WeakSignal, 1765000120, 220, 3, 6, 0);
  TEST_ASSERT_TRUE(m.active());
  char out[160]; uint32_t t = 0, u = 0;
  TEST_ASSERT_TRUE(m.finish(1765000900, 1000, 3, 60, out, sizeof out, &t, &u));
  TEST_ASSERT_EQUAL_UINT32(1765000000, t);
  TEST_ASSERT_EQUAL_UINT32(100, u);
  TEST_ASSERT_NOT_NULL(strstr(out, "\"why\":\"server_unreachable\""));
  TEST_ASSERT_NOT_NULL(strstr(out, "\"dur\":900"));
  TEST_ASSERT_NOT_NULL(strstr(out, "\"csq\":6"));
  TEST_ASSERT_FALSE(m.active());
}

void test_no_clock_backdates() {
  LinkOutage st;
  LinkMonitor m(st);
  m.fail(LinkFail::NoCoverage, 0, 50, 1, 99, 0);          // no clock yet
  char out[160]; uint32_t t = 0, u = 0;
  TEST_ASSERT_TRUE(m.finish(1765001000, 650, 1, 60, out, sizeof out, &t, &u));
  TEST_ASSERT_EQUAL_UINT32(1765000400, t);                 // 1765001000 - (650 - 50)
}

void test_short_blip_ignored() {
  LinkOutage st;
  LinkMonitor m(st);
  m.fail(LinkFail::ServerError, 1765000000, 10, 1, 20, 503);
  char out[160]; uint32_t t, u;
  TEST_ASSERT_FALSE(m.finish(1765000020, 30, 1, 60, out, sizeof out, &t, &u));
  TEST_ASSERT_FALSE(m.active());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_classify);
  RUN_TEST(test_outage_report);
  RUN_TEST(test_no_clock_backdates);
  RUN_TEST(test_short_blip_ignored);
  return UNITY_END();
}
