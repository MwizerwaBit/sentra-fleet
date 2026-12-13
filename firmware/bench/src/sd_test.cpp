// Bench test B5: microSD module (SPI). Writes and reads back a test file.
// Wiring: CS -> GPIO5, SCK -> GPIO18, MISO -> GPIO19, MOSI -> GPIO23, VCC -> 5V, GND -> GND. Card: FAT32, 32 GB or less.
#include <Arduino.h>
#include <SD.h>
#include <SPI.h>
#include "board.h"

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\nB5 SD CARD TEST");
  if (!SD.begin(board::SD_CS)) { Serial.println("RESULT: FAIL. Card not found. Examine the 6 wires and FAT32 format."); return; }
  Serial.printf("Card size : %llu MB\n", SD.cardSize() / (1024ULL * 1024ULL));
  File f = SD.open("/bench_test.txt", FILE_WRITE);
  if (!f) { Serial.println("RESULT: FAIL. Cannot write."); return; }
  f.println("Randa Car SD test line");
  f.close();
  f = SD.open("/bench_test.txt", FILE_READ);
  if (!f) { Serial.println("RESULT: FAIL. Cannot read."); return; }
  Serial.print("Read back : ");
  while (f.available()) Serial.write(f.read());
  f.close();
  SD.remove("/bench_test.txt");
  Serial.println("RESULT: PASS");
}

void loop() {}
