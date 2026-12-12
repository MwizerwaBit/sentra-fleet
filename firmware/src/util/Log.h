// Minimal tagged logger on the USB serial port.
#pragma once
#include <Arduino.h>
#define LOGI(tag, fmt, ...) Serial.printf("[%8lu] I %-6s " fmt "\n", (unsigned long)millis(), tag, ##__VA_ARGS__)
#define LOGW(tag, fmt, ...) Serial.printf("[%8lu] W %-6s " fmt "\n", (unsigned long)millis(), tag, ##__VA_ARGS__)
#define LOGE(tag, fmt, ...) Serial.printf("[%8lu] E %-6s " fmt "\n", (unsigned long)millis(), tag, ##__VA_ARGS__)
