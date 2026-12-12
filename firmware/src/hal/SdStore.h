// microSD: offline queue (one file per unsent batch, oldest first) and a daily log.
// If the card fails, a small RAM queue keeps the newest batches.
#pragma once
#include <Arduino.h>
#include <deque>

class SdStore {
 public:
  bool begin(int csPin);
  bool ok() const { return ok_; }
  uint32_t freeMb();

  /** Save an unsent batch. */
  void enqueue(const String& batchJson);
  /** Oldest unsent batch, or "" if none. Call pop() after it was delivered. */
  String peek();
  void pop();
  uint32_t depth() const { return depth_ + ram_.size(); }

  /** Append a line to /log/<day>.jsonl (day = Unix time / 86400). */
  void log(uint32_t epoch, const String& line);

 private:
  String oldestPath();
  bool ok_ = false;
  uint32_t depth_ = 0, nextIndex_ = 0;
  std::deque<String> ram_;
  static constexpr size_t RAM_MAX = 20;
};
