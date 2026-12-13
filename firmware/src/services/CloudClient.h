// Talks to Sentra Cloud over the active transport: register, ingest, config.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include "../net/Transport.h"
#include "ConfigStore.h"
#include "DeviceIdentity.h"

struct IngestResult {
  bool delivered = false;    // stored by the cloud (2xx or 409 duplicate)
  bool unauthorized = false; // token rejected -> register again
  int status = -1;
  uint32_t serverTime = 0;
  uint32_t cfgv = 0;
  String commandsJson;       // JSON array text, may be empty
};

enum class RegisterState : uint8_t { Approved, Pending, Rejected, Error };

class CloudClient {
 public:
  CloudClient(ConfigStore& cfg, DeviceIdentity& id) : cfg_(cfg), id_(id) {}
  RegisterState registerDevice(ITransport& t, const char* fw, const char* hw, uint32_t* retryS);
  /** uptimeS: session uptime (continues across deep sleep), sent so the cloud can date t = 0 records. */
  IngestResult ingest(ITransport& t, const String& batchJson, uint32_t uptimeS);
  /** Downloads and applies the config. Returns true if it changed. */
  bool fetchConfig(ITransport& t);
 private:
  String url(const char* path) const;
  ConfigStore& cfg_;
  DeviceIdentity& id_;
};
