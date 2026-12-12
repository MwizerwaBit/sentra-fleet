// Sentra protocol v1 — key names shared with shared/protocol/src/index.ts. Keep in sync.
#pragma once
namespace proto {
constexpr int VERSION = 1;
// Paths
constexpr const char* PATH_REGISTER = "/v1/register";
constexpr const char* PATH_INGEST   = "/v1/ingest";
constexpr const char* PATH_CONFIG   = "/v1/config";
// Modes
constexpr const char* MODE_DRIVING = "drv";
constexpr const char* MODE_STOPPED = "stp";
constexpr const char* MODE_KEY_OFF = "off";
constexpr const char* MODE_PARKED = "prk";   // parked watch record (asleep, one per park.sample_s)
// Events
constexpr const char* EV_BOOT = "boot";
constexpr const char* EV_IGN_ON = "ign_on";
constexpr const char* EV_IGN_OFF = "ign_off";
constexpr const char* EV_FUEL_JUMP = "fuel_jump";
constexpr const char* EV_BTN_WIFI = "btn_wifi";
constexpr const char* EV_BTN_LED = "btn_led";
constexpr const char* EV_BTN_RESET = "btn_reset";
constexpr const char* EV_CFG_APPLIED = "cfg_applied";
constexpr const char* EV_NET_CHANGE = "net_change";
constexpr const char* EV_SD_FAIL = "sd_fail";
constexpr const char* EV_LOW_VOLT = "low_volt";
constexpr const char* EV_OTA_OK = "ota_ok";
constexpr const char* EV_OTA_FAIL = "ota_fail";
constexpr const char* EV_CMD_DONE = "cmd_done";
constexpr const char* EV_MOVE_NO_IGN = "move_no_ign";   // d: {m (metres moved), sp (km/h)}
constexpr const char* EV_OFFLINE = "offline";   // d: {to, dur, why, n, csq, http}
// HTTP headers sent with every ingest (let the cloud date records that have t = 0)
constexpr const char* HDR_UPTIME = "X-Uptime";
constexpr const char* HDR_BOOT = "X-Boot";
}  // namespace proto
