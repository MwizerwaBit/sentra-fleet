// Over-the-air firmware update (WiFi path in v0.1; 4G download is planned).
// The image goes to the second app partition; the bootloader switches only if it is valid.
#pragma once
#include <Arduino.h>

class OtaUpdater {
 public:
  /** Returns "" on success (device must reboot) or an error reason. */
  String update(const String& url, bool onWifi);
  /** Call after the first successful cloud contact on a new image. */
  void markHealthy();
};
