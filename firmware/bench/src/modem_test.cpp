// Bench test B4: 4G modem (Air780) on UART2. Automatic checks, then type AT commands.
// Wiring: modem TX -> GPIO16, modem RX -> GPIO17, modem GND -> ESP32 GND, modem 5V -> LM2596 OUT+ (5.0 V).
// Without the Q2 power-key circuit: switch the modem on with its own PWR button (or it starts by itself).
#include <Arduino.h>
#include "board.h"

static HardwareSerial modem(2);

static String sendAT(const char* cmd, uint32_t timeoutMs = 2000) {
  while (modem.available()) modem.read();
  modem.print(cmd);
  modem.print("\r\n");
  String resp;
  uint32_t t0 = millis();
  while (millis() - t0 < timeoutMs) {
    while (modem.available()) resp += (char)modem.read();
    if (resp.indexOf("\r\nOK") >= 0 || resp.indexOf("ERROR") >= 0) break;
  }
  Serial.printf(">> %s\n%s\n", cmd, resp.length() ? resp.c_str() : "(no answer)");
  return resp;
}

static void powerKeyPulse() {   // Q2 on GPIO4 (step D3). Harmless when Q2 is not fitted.
  pinMode(board::MODEM_PWRKEY, OUTPUT);
  digitalWrite(board::MODEM_PWRKEY, HIGH);
  delay(1200);
  digitalWrite(board::MODEM_PWRKEY, LOW);
}

void setup() {
  Serial.begin(115200);
  modem.begin(board::MODEM_BAUD, SERIAL_8N1, board::MODEM_RX, board::MODEM_TX);
  delay(3000);
  Serial.println("\nB4 MODEM TEST");
  bool alive = false;
  for (int i = 0; i < 10 && !alive; i++) {
    alive = sendAT("AT", 1000).indexOf("OK") >= 0;
    if (!alive && i == 2) { Serial.println("No answer: power-key pulse on GPIO4 ..."); powerKeyPulse(); delay(5000); }
    if (!alive) delay(1000);
  }
  if (!alive) { Serial.println("RESULT: NO ANSWER. Examine TX/RX wires, 5 V supply and common GND."); return; }
  sendAT("ATE0");
  sendAT("ATI");
  sendAT("AT+CPIN?");   // +CPIN: READY
  sendAT("AT+CSQ");     // 10..31 good, 99 = no signal
  for (int i = 0; i < 30; i++) {
    String r = sendAT("AT+CEREG?");
    if (r.indexOf(",1") >= 0 || r.indexOf(",5") >= 0) { Serial.println("Registered on the network."); break; }
    delay(2000);
  }
  sendAT("AT+COPS?");
  sendAT("AT+CGATT?");  // +CGATT: 1
  Serial.println("Automatic checks done. Type AT commands below.");
}

void loop() {
  while (Serial.available()) modem.write(Serial.read());
  while (modem.available()) Serial.write(modem.read());
}
