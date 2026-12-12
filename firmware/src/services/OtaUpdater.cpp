#include "OtaUpdater.h"
#include <HTTPUpdate.h>
#include <WiFiClientSecure.h>
#include "esp_ota_ops.h"
#include "../util/Log.h"

String OtaUpdater::update(const String& url, bool onWifi) {
  if (!onWifi) return "wifi_only";
  WiFiClientSecure client;
  client.setInsecure();  // TODO(security): verify the image signature (see docs/specs/security.md)
  httpUpdate.rebootOnUpdate(false);
  LOGI("OTA", "downloading %s", url.c_str());
  t_httpUpdate_return r = httpUpdate.update(client, url);
  if (r == HTTP_UPDATE_OK) { LOGI("OTA", "done"); return ""; }
  String err = httpUpdate.getLastErrorString();
  LOGE("OTA", "failed: %s", err.c_str());
  return err.length() ? err : String("failed");
}

void OtaUpdater::markHealthy() {
  esp_ota_mark_app_valid_cancel_rollback();
}
