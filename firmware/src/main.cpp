// Sentra Box firmware entry point. All logic lives in SentraApp and its modules.
#include <Arduino.h>
#include "app/SentraApp.h"

static SentraApp app;

void setup() { app.begin(); }
void loop() { app.loop(); }
