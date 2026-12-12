#include "SdStore.h"
#include <SD.h>
#include <SPI.h>
#include "../util/Log.h"

bool SdStore::begin(int csPin) {
  ok_ = SD.begin(csPin);
  if (!ok_) { LOGE("SD", "card not found"); return false; }
  if (!SD.exists("/q")) SD.mkdir("/q");
  if (!SD.exists("/log")) SD.mkdir("/log");
  // Count queue files and find the next free index.
  File dir = SD.open("/q");
  for (File f = dir.openNextFile(); f; f = dir.openNextFile()) {
    uint32_t idx = strtoul(f.name(), nullptr, 10);
    if (idx >= nextIndex_) nextIndex_ = idx + 1;
    depth_++;
    f.close();
  }
  dir.close();
  LOGI("SD", "ok, %lu MB free, %lu queued", (unsigned long)freeMb(), (unsigned long)depth_);
  return true;
}

uint32_t SdStore::freeMb() {
  if (!ok_) return 0;
  return (uint32_t)((SD.totalBytes() - SD.usedBytes()) / (1024ULL * 1024ULL));
}

void SdStore::enqueue(const String& batchJson) {
  if (ok_) {
    char path[24];
    snprintf(path, sizeof(path), "/q/%08lu.json", (unsigned long)nextIndex_);
    File f = SD.open(path, FILE_WRITE);
    if (f) {
      f.print(batchJson);
      f.close();
      nextIndex_++;
      depth_++;
      return;
    }
    ok_ = false;
    LOGE("SD", "write failed, RAM queue");
  }
  if (ram_.size() >= RAM_MAX) ram_.pop_front();
  ram_.push_back(batchJson);
}

String SdStore::oldestPath() {
  File dir = SD.open("/q");
  String best;
  uint32_t bestIdx = UINT32_MAX;
  for (File f = dir.openNextFile(); f; f = dir.openNextFile()) {
    uint32_t idx = strtoul(f.name(), nullptr, 10);
    if (idx < bestIdx) { bestIdx = idx; best = String("/q/") + f.name(); }
    f.close();
  }
  dir.close();
  return best;
}

String SdStore::peek() {
  if (ok_ && depth_ > 0) {
    String p = oldestPath();
    if (!p.length()) { depth_ = 0; }
    else {
      File f = SD.open(p, FILE_READ);
      if (f) { String s = f.readString(); f.close(); return s; }
    }
  }
  if (!ram_.empty()) return ram_.front();
  return "";
}

void SdStore::pop() {
  if (ok_ && depth_ > 0) {
    String p = oldestPath();
    if (p.length() && SD.remove(p)) { depth_--; return; }
  }
  if (!ram_.empty()) ram_.pop_front();
}

void SdStore::log(uint32_t epoch, const String& line) {
  if (!ok_ || epoch == 0) return;
  char path[24];
  snprintf(path, sizeof(path), "/log/%05lu.jsonl", (unsigned long)(epoch / 86400UL));
  File f = SD.open(path, FILE_APPEND);
  if (f) { f.println(line); f.close(); }
}
