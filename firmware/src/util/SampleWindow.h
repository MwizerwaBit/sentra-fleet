// Fixed-size ring buffer of samples with median, mean and standard deviation.
// Pure C++ (no Arduino) so it can be unit-tested on the host.
#pragma once
#include <stddef.h>
#include <math.h>
#include <algorithm>

template <size_t N>
class SampleWindow {
 public:
  void add(float v) {
    buf_[head_] = v;
    head_ = (head_ + 1) % N;
    if (count_ < N) count_++;
  }
  size_t count() const { return count_; }
  void clear() { count_ = 0; head_ = 0; }
  /** Median of the newest `n` samples (n = 0 means all). */
  float median(size_t n = 0) const {
    size_t k = (n == 0 || n > count_) ? count_ : n;
    if (k == 0) return NAN;
    float tmp[N];
    for (size_t i = 0; i < k; i++) tmp[i] = at(i);
    std::nth_element(tmp, tmp + k / 2, tmp + k);
    return tmp[k / 2];
  }
  float mean(size_t n = 0) const {
    size_t k = (n == 0 || n > count_) ? count_ : n;
    if (k == 0) return NAN;
    double s = 0;
    for (size_t i = 0; i < k; i++) s += at(i);
    return (float)(s / k);
  }
  float stddev(size_t n = 0) const {
    size_t k = (n == 0 || n > count_) ? count_ : n;
    if (k < 2) return 0;
    float m = mean(k);
    double s = 0;
    for (size_t i = 0; i < k; i++) { double d = at(i) - m; s += d * d; }
    return (float)sqrt(s / (k - 1));
  }
  /** i = 0 is the newest sample. */
  float at(size_t i) const { return buf_[(head_ + N - 1 - i) % N]; }
 private:
  float buf_[N] = {0};
  size_t head_ = 0, count_ = 0;
};
