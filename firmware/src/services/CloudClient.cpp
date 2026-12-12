#include "CloudClient.h"
#include "sentra_protocol.h"
#include "secrets.h"
#include "../util/Log.h"

String CloudClient::url(const char* path) const {
  String base = cfg_.get().serverUrl.length() ? cfg_.get().serverUrl : String(SENTRA_SERVER_URL);
  if (base.endsWith("/")) base.remove(base.length() - 1);
  return base + path;
}

RegisterState CloudClient::registerDevice(ITransport& t, const char* fw, const char* hw, uint32_t* retryS) {
  JsonDocument req;
  req["v"] = proto::VERSION;
  req["dev"] = id_.id();
  req["fw"] = fw;
  req["hw"] = hw;
  String body; serializeJson(req, body);
  HttpHeader h[] = {{"X-Provision-Key", SENTRA_PROVISION_KEY}};
  String resp;
  int st = t.request("POST", url(proto::PATH_REGISTER), body, h, 1, &resp);
  JsonDocument doc;
  deserializeJson(doc, resp);
  if (retryS) *retryS = doc["retry"] | 300;
  if (st == 200 && doc["token"].is<const char*>()) {
    id_.setToken(doc["token"].as<String>());
    LOGI("CLOUD", "approved, token stored");
    return RegisterState::Approved;
  }
  if (st == 202) { LOGI("CLOUD", "pending approval"); return RegisterState::Pending; }
  if (st == 403) { LOGW("CLOUD", "rejected"); if (retryS) *retryS = 3600; return RegisterState::Rejected; }
  LOGW("CLOUD", "register failed http %d", st);
  return RegisterState::Error;
}

IngestResult CloudClient::ingest(ITransport& t, const String& batchJson, uint32_t uptimeS) {
  IngestResult r;
  // Uptime + boot let the cloud date records that were measured before the box had a clock.
  HttpHeader h[] = {{"Authorization", String("Bearer ") + id_.token()},
                    {proto::HDR_UPTIME, String(uptimeS)},
                    {proto::HDR_BOOT, String(id_.bootCount())}};
  String resp;
  r.status = t.request("POST", url(proto::PATH_INGEST), batchJson, h, 3, &resp);
  if (r.status == 401) { r.unauthorized = true; return r; }
  if (r.status == 409) { r.delivered = true; return r; }
  if (r.status < 200 || r.status >= 300) return r;
  r.delivered = true;
  JsonDocument doc;
  if (deserializeJson(doc, resp) == DeserializationError::Ok) {
    r.serverTime = doc["time"] | 0;
    r.cfgv = doc["cfgv"] | 0;
    if (doc["cmd"].is<JsonArray>()) serializeJson(doc["cmd"], r.commandsJson);
  }
  return r;
}

bool CloudClient::fetchConfig(ITransport& t) {
  HttpHeader h[] = {{"Authorization", String("Bearer ") + id_.token()}};
  String resp;
  int st = t.request("GET", url(proto::PATH_CONFIG), "", h, 1, &resp);
  if (st != 200) { LOGW("CLOUD", "config http %d", st); return false; }
  JsonDocument doc;
  if (deserializeJson(doc, resp) != DeserializationError::Ok) return false;
  return cfg_.applyRemote(doc.as<JsonVariantConst>());
}
