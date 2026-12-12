#include "DeviceIdentity.h"
#include <Preferences.h>
#include "../util/Log.h"

static const char* NS = "sentra_id";

void DeviceIdentity::begin(uint32_t keepBoot) {
  uint64_t mac = ESP.getEfuseMac();  // byte 0 of the MAC is the lowest byte
  char buf[20];
  snprintf(buf, sizeof(buf), "sb-%02x%02x%02x%02x%02x%02x",
           (uint8_t)(mac), (uint8_t)(mac >> 8), (uint8_t)(mac >> 16),
           (uint8_t)(mac >> 24), (uint8_t)(mac >> 32), (uint8_t)(mac >> 40));
  id_ = buf;
  Preferences p;
  p.begin(NS, false);
  token_ = p.getString("token", "");
  if (keepBoot) {
    boot_ = keepBoot;                     // parked watch wakes every minute: never write flash per wake
  } else {
    boot_ = p.getUInt("boot", 0) + 1;     // real start (power, reset, crash)
    p.putUInt("boot", boot_);
  }
  p.end();
  LOGI("ID", "%s boot=%lu token=%s", id_.c_str(), (unsigned long)boot_, hasToken() ? "yes" : "no");
}

void DeviceIdentity::setToken(const String& t) {
  token_ = t;
  Preferences p;
  p.begin(NS, false);
  p.putString("token", t);
  p.end();
}

void DeviceIdentity::clearToken() { setToken(""); }
