// Fuel level sources. The firmware sends raw values; litres come from cloud calibration.
//  - AdcFuelSource: analog sender tap -> divider -> MCP6002 buffer -> GPIO34. Unit: mV at the pin.
//  - ObdFuelSource: OBD-II PID 0x2F over CAN (SN65HVD230 on GPIO21/22). Unit: per-mille (0..1000).
#pragma once
#include <Arduino.h>

class IFuelSource {
 public:
  virtual ~IFuelSource() = default;
  virtual bool begin() = 0;
  /** One reading in the source unit, or NAN when not available. */
  virtual float read() = 0;
  virtual const char* name() const = 0;
  /** Health status code (protocol fuel.st) for a given recent value. */
  virtual const char* status(float value, float noise) const = 0;
};

class AdcFuelSource : public IFuelSource {
 public:
  AdcFuelSource(int adcPin, int rangePinA, int rangePinB) : pin_(adcPin), ra_(rangePinA), rb_(rangePinB) {}
  bool begin() override;
  float read() override;
  const char* name() const override { return "adc"; }
  const char* status(float mv, float noise) const override;
  /** PCB only: switch extra R2 resistors in parallel (0..3). */
  void setRange(uint8_t range);
 private:
  int pin_, ra_, rb_;
};

class ObdFuelSource : public IFuelSource {
 public:
  ObdFuelSource(int txPin, int rxPin) : tx_(txPin), rx_(rxPin) {}
  bool begin() override;
  float read() override;
  const char* name() const override { return "obd"; }
  const char* status(float permille, float noise) const override;
 private:
  int tx_, rx_;
  bool started_ = false;
  uint32_t lastOkMs_ = 0;
};
