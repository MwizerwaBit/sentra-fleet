#include <unity.h>
#include <cctype>
#include "../../src/util/HttpWire.h"

void setUp() {}
void tearDown() {}

static void test_url() {
  http::Url u;
  TEST_ASSERT_TRUE(http::parseUrl("https://sentra-api.x.workers.dev/v1/ingest", &u));
  TEST_ASSERT_EQUAL_STRING("sentra-api.x.workers.dev", u.host.c_str());
  TEST_ASSERT_EQUAL(443, u.port);
  TEST_ASSERT_EQUAL_STRING("/v1/ingest", u.path.c_str());
  TEST_ASSERT_TRUE(http::parseUrl("http://10.0.0.2:8787", &u));
  TEST_ASSERT_FALSE(u.tls);
  TEST_ASSERT_EQUAL(8787, u.port);
  TEST_ASSERT_EQUAL_STRING("/", u.path.c_str());
  TEST_ASSERT_FALSE(http::parseUrl("ftp://x", &u));
}

static void test_request() {
  http::Url u;
  http::parseUrl("https://h.dev/v1/register", &u);
  std::string r = http::buildRequest("POST", u, {{"X-Provision-Key", "k"}}, "{\"a\":1}");
  TEST_ASSERT_TRUE(r.rfind("POST /v1/register HTTP/1.1\r\nHost: h.dev\r\n", 0) == 0);
  TEST_ASSERT_TRUE(r.find("X-Provision-Key: k\r\n") != std::string::npos);
  TEST_ASSERT_TRUE(r.find("Content-Length: 7\r\n\r\n{\"a\":1}") != std::string::npos);
  TEST_ASSERT_TRUE(r.find("Connection: close") != std::string::npos);
  TEST_ASSERT_TRUE(http::buildRequest("GET", u, {}, "", true).find("Connection: keep-alive") != std::string::npos);
}

static void test_connection_close_header() {
  http::Response p;
  std::string resp = "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: 2\r\n\r\n{}";
  p.feed(resp.data(), resp.size());
  TEST_ASSERT_TRUE(p.done());
  TEST_ASSERT_TRUE(p.closeAfter());
}

static void test_content_length_in_pieces() {
  http::Response p;
  const char* resp = "HTTP/1.1 202 Accepted\r\ncontent-type: application/json\r\nContent-Length: 31\r\n\r\n{\"state\":\"pending\",\"retry\":300}";
  for (const char* c = resp; *c; c++) p.feed(c, 1);   // byte by byte, as from a slow socket
  TEST_ASSERT_TRUE(p.done());
  TEST_ASSERT_EQUAL(202, p.status());
  TEST_ASSERT_EQUAL_STRING("{\"state\":\"pending\",\"retry\":300}", p.body().c_str());
}

static void test_chunked() {
  http::Response p;
  std::string resp = "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\n{\"ok\"\r\n7\r\n:true}\n\r\n0\r\n\r\n";
  p.feed(resp.data(), resp.size());
  TEST_ASSERT_TRUE(p.done());
  TEST_ASSERT_EQUAL(200, p.status());
  TEST_ASSERT_EQUAL_STRING("{\"ok\":true}\n", p.body().c_str());
}

static void test_no_length_until_close_and_bad() {
  http::Response p;
  std::string resp = "HTTP/1.1 500 Internal Server Error\r\n\r\noops";
  p.feed(resp.data(), resp.size());
  TEST_ASSERT_FALSE(p.done());
  p.closed();
  TEST_ASSERT_TRUE(p.done());
  TEST_ASSERT_EQUAL_STRING("oops", p.body().c_str());
  http::Response b;
  b.feed("garbage\r\n", 9);
  TEST_ASSERT_TRUE(b.bad());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_url);
  RUN_TEST(test_request);
  RUN_TEST(test_content_length_in_pieces);
  RUN_TEST(test_chunked);
  RUN_TEST(test_no_length_until_close_and_bad);
  RUN_TEST(test_connection_close_header);
  return UNITY_END();
}
