// Bench test: HTTPS over 4G exactly as the firmware does it (modem TCP socket + TLS on the ESP32),
// with a trace of every TCP send and read. No 2-minute WiFi window: starts at once.
// Uses SENTRA_SERVER_URL from ../include/secrets.h. Type g + Enter to send again: the second request reuses
// the open connection ("TLS up" is not printed again and it takes well under a second).
#include <Arduino.h>
#include "board.h"
#include "secrets.h"
#include "../../src/hal/ModemAir780.cpp"
#include "../../src/net/CellTransport.cpp"

static ModemAir780 modem;
static CellTransport cell(modem);

static void attempt() {
  if (!modem.isConnected() && !modem.connect(SENTRA_DEFAULT_APN)) { Serial.println("RESULT: no 4G data (see MODEM lines)"); return; }
  String body;
  uint32_t t0 = millis();
  int st = cell.request("GET", String(SENTRA_SERVER_URL) + "/", "", nullptr, 0, &body);
  Serial.printf("RESULT: HTTP %d in %lu ms: %s\n", st, (unsigned long)(millis() - t0), body.c_str());
  Serial.println(st == 200 ? "PASS: HTTPS over 4G works" : "FAIL: send me the lines above");
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.printf("\nTLS OVER 4G TEST -> %s\n", SENTRA_SERVER_URL);
  modem.begin(board::MODEM_RX, board::MODEM_TX, board::MODEM_PWRKEY, board::MODEM_BAUD, nullptr);
  attempt();
}

void loop() {
  if (Serial.available() && (Serial.read() | 0x20) == 'g') attempt();
  delay(20);
}
