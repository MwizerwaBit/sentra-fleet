// Persists Config in NVS (survives power loss). Separate from DeviceIdentity,
// so a settings reset never removes the device token.
#pragma once
#include "Config.h"

class ConfigStore {
 public:
  /** Loads saved settings, or firmware defaults on first boot. */
  void begin();
  Config& get() { return cfg_; }
  const Config& get() const { return cfg_; }
  /** Merge cloud JSON, save, and return true if something changed. */
  bool applyRemote(JsonVariantConst json);
  void save();
  /** Factory settings (button hold 10 s). Identity, token and SD data are kept. */
  void resetToDefaults();
  /** Bumped on every change; other modules compare it to react to changes. */
  uint32_t revision() const { return revision_; }

 private:
  static Config defaults();
  Config cfg_;
  uint32_t revision_ = 0;
};
