// Board test D7: fuel input, battery voltage, ignition, status LEDs, buttons, modem power key.
// Type p + Enter: 1.2 s modem power-key pulse (GPIO4 -> Q2).
#include <Arduino.h>
#include "board.h"

// Divider values of the perfboard unit (change if you changed R2 in step C3).
static const float FUEL_R1 = 100000.0f, FUEL_R2 = 22000.0f;

static int medianMv(int pin) {
  int v[31];
  for (int& x : v) { x = analogReadMilliVolts(pin); delay(2); }
  for (int i = 1; i < 31; i++) { int k = v[i], j = i - 1; while (j >= 0 && v[j] > k) { v[j + 1] = v[j]; j--; } v[j + 1] = k; }
  return v[15];
}

static const int LEDS[] = {board::LED_RED, board::LED_BLUE, board::LED_GREEN};

void setup() {
  Serial.begin(115200);
  pinMode(board::IGN_IN, INPUT_PULLUP);
  pinMode(board::BTN_WIFI, INPUT_PULLUP);
  pinMode(board::BTN_RESET, INPUT);   // GPIO39: needs the external 10 k pull-up R9
  pinMode(board::MODEM_PWRKEY, OUTPUT);
  digitalWrite(board::MODEM_PWRKEY, LOW);
  analogSetPinAttenuation(board::FUEL_ADC, ADC_11db);
  analogSetPinAttenuation(board::VBAT_ADC, ADC_11db);
  for (int p : LEDS) { pinMode(p, OUTPUT); digitalWrite(p, HIGH); delay(400); digitalWrite(p, LOW); }   // red, blue, green
  Serial.println("\nD7 INPUT TEST  (type p + Enter = modem power-key pulse)");
  Serial.println("LEDs: red = running, blue = WIFI button pressed, green = RESET button pressed");
  Serial.println("pin34 mV | fuel in V | battery V | ignition | WIFI btn | RESET btn");
}

void loop() {
  int fmv = medianMv(board::FUEL_ADC), bmv = medianMv(board::VBAT_ADC);
  float fuelV = fmv / 1000.0f * (FUEL_R1 + FUEL_R2) / FUEL_R2;
  float batV = bmv / 1000.0f * (board::VBAT_R1 + board::VBAT_R2) / board::VBAT_R2;
  bool key = digitalRead(board::IGN_IN) == LOW;
  bool wifi = digitalRead(board::BTN_WIFI) == LOW;
  bool reset = digitalRead(board::BTN_RESET) == LOW;
  digitalWrite(board::LED_RED, HIGH);
  digitalWrite(board::LED_BLUE, wifi);
  digitalWrite(board::LED_GREEN, reset);
  Serial.printf("%7d | %7.2f V | %7.2f V | %-8s | %-8s | %s\n", fmv, fuelV, batV, key ? "KEY ON" : "key off",
                wifi ? "PRESSED" : "-", reset ? "PRESSED" : "-");
  if (fmv > 3000) Serial.println("WARNING: pin 34 above 3.0 V. Increase R1 or decrease R2 (step C3).");
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'p' || c == 'P') {
      Serial.println("Power-key pulse 1.2 s ...");
      digitalWrite(board::MODEM_PWRKEY, HIGH);
      delay(1200);
      digitalWrite(board::MODEM_PWRKEY, LOW);
      Serial.println("Done. The modem LED must change state.");
    }
  }
  delay(500);
}
