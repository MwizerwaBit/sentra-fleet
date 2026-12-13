// Bench test B3: GPS module (NEO-6M). Raw NMEA for 10 s, then a summary every 5 s.
// Wiring: GPS TX -> GPIO25, GPS RX -> GPIO26, VCC -> 5V, GND -> GND.
#include <Arduino.h>
#include <TinyGPSPlus.h>
#include "board.h"

static TinyGPSPlus gps;
static HardwareSerial gpsSerial(1);
static uint32_t startMs = 0, lastPrint = 0;

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(board::GPS_BAUD, SERIAL_8N1, board::GPS_RX, board::GPS_TX);
  startMs = millis();
  Serial.println("\nB3 GPS TEST - raw NMEA for 10 s, then a summary every 5 s");
}

void loop() {
  while (gpsSerial.available()) {
    char c = gpsSerial.read();
    gps.encode(c);
    if (millis() - startMs < 10000) Serial.write(c);
  }
  if (millis() - startMs < 10000 || millis() - lastPrint < 5000) return;
  lastPrint = millis();
  Serial.println("------------------------------");
  if (gps.charsProcessed() < 10) {
    Serial.println("NO DATA. Examine: GPS TX -> GPIO25, 5V and GND.");
    return;
  }
  Serial.printf("Satellites : %d\n", gps.satellites.isValid() ? (int)gps.satellites.value() : 0);
  Serial.printf("HDOP       : %.1f\n", gps.hdop.isValid() ? gps.hdop.hdop() : 99.9);
  if (gps.location.isValid()) {
    Serial.printf("Position   : %.6f, %.6f\n", gps.location.lat(), gps.location.lng());
    Serial.printf("Speed      : %.1f km/h\n", gps.speed.kmph());
    Serial.println("RESULT     : PASS (fix OK)");
  } else {
    Serial.println("Position   : no fix yet (wait up to 3 min outdoors)");
  }
  if (gps.date.isValid() && gps.time.isValid())
    Serial.printf("UTC time   : %04d-%02d-%02d %02d:%02d:%02d\n", gps.date.year(), gps.date.month(), gps.date.day(),
                  gps.time.hour(), gps.time.minute(), gps.time.second());
}
