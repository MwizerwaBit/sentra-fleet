// Remote-controlled settings (protocol: GET /v1/config). Defaults = firmware defaults.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

struct WifiCred {
  String ssid;
  String pass;
};

struct Config {
  uint32_t cfgv = 0;  // version from the cloud; 0 = firmware defaults

  struct Net {
    String prefer = "cell";       // "cell" | "wifi"
    String apn;                   // empty = modem automatic
    String setupSsid;
    String setupPass;
    WifiCred known[5];
    uint8_t knownCount = 0;
    uint16_t setupWindowS = 120;
  } net;

  struct Rate {
    uint16_t driveS = 15;
    uint16_t fastS = 5;
    uint16_t stopS = 60;
    uint16_t batchS = 30;
    uint16_t batchStopS = 120;
    uint8_t turnDeg = 30;
    uint32_t sleepAfterS = 600;
  } rate;

  struct Fuel {
    String src = "adc";           // "adc" | "obd"
    float r1 = 100000.0f;
    float r2 = 22000.0f;
    uint8_t range = 0;            // PCB only: 0 = R2a, 1 = +R2b, 2 = +R2c, 3 = both
    float stopWinS = 5;
    float driveTauS = 90;
    float jumpMv = 150;
  } fuel;

  struct Park {                   // parked watch (ignition off): see services/ParkWatch.h
    uint16_t sampleS = 60;        // one record per minute while parked
    uint16_t slowS = 240;         // while the car battery is below lowV
    uint16_t uploadS = 600;
    uint16_t gpsS = 300;
    uint16_t moveM = 50;
    float lowV = 11.8f;
  } park;

  struct Led {
    uint8_t onMin = 5;
  } led;

  String serverUrl;  // empty = compiled default

  /** Merge a JSON object (protocol DeviceConfig). Missing keys keep their value. */
  void applyJson(JsonVariantConst j);
  void toJson(JsonObject j) const;
};
