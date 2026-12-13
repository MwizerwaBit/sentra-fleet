module.exports = {
  meta: {
    id: "SF-QG-01", title: "User Guide", short: "USER GUIDE",
    subtitle: "For drivers, fleet staff and everyday users",
    coverBlocks: [
      ["table", null, [
        ["Vehicle", ""], ["Plate number", ""], ["Device ID (sb-…)", ""], ["Installed on", ""], ["Installer", ""],
      ], [42, 58]],
    ],
  },
  content: [
    ["band", "What the box does"],
    ["p", "The Sentra Box is a small monitor installed in your vehicle. It works **by itself**. You do not need to switch it on or off."],
    ["bullets", [
      "Measures the **fuel** in the tank.",
      "Records **where** the vehicle is and **how fast** it goes.",
      "Records when the **ignition** is on or off.",
      "Sends everything to the **Sentra dashboard** over 4G.",
      "Keeps data safely on its **memory card** when there is no network, and sends it later.",
    ]],

    ["band", "Safety"],
    ["warn", "The box must be installed by a trained technician. Wrong wiring can damage the vehicle."],
    ["bullets", [
      "Do **not** open the box. There are no parts you can repair inside.",
      "Do **not** remove or change the fuses.",
      "Do **not** cover the antennas with metal or cables.",
      "Keep the box **dry**. Do not wash it with water or a pressure washer.",
      "If the box smells hot, smokes or is damaged: remove its fuse and call support.",
      "If a backup battery is fitted: use **LiFePO4** cells only. Never use another battery type.",
    ]],

    ["band", "Know your box"],
    ["table", ["Part", "What it is"], [
      ["● Red LED", "Power and system"],
      ["● Blue LED", "Network (4G / WiFi)"],
      ["● Green LED", "GPS (position)"],
      ["WIFI button", "Opens WiFi setup for 2 minutes"],
      ["RESET button", "Hold 5 s: lights on. Hold 10 s: reset settings"],
      ["Card slot", "microSD memory card — keep it in"],
      ["Antennas", "4G and GPS — need a clear view"],
    ], [34, 66]],
    ["p", "The lights are **off** most of the time. This is normal: it saves your battery and keeps the box hidden."],

    ["band", "Every day"],
    ["h", "Nothing to do"],
    ["steps", [
      "**Start the vehicle.** The box wakes up by itself within 2 seconds.",
      "**Drive as normal.** The box records every 5–15 seconds (faster at higher speed) and sends data every 30 seconds. Charts update within a minute.",
      "**Park and switch off.** After 10 minutes the box goes to sleep to protect the battery.",
      "**While parked**, it still checks the fuel every minute and the position every 5 minutes, and sends at once if fuel is taken or the car moves. The event shows the time to the minute.",
    ]],
    ["tip", "Refuelling? Just refuel. The box notices the fuel going up and records it."],

    ["band", "Is it working?"],
    ["h", "On the dashboard (easiest)"],
    ["bullets", [
      "Open the dashboard and find your vehicle.",
      "**Green dot** = sending now. **Amber dot** = last data within 1 hour. **Red dot** = no data for more than 1 hour.",
      "A parked vehicle that is sleeping is normal.",
    ]],
    ["h", "On the box"],
    ["steps", [
      "Hold **RESET** for **5 seconds**, then **let go**. Do not hold longer.",
      "The lights turn on for 5 minutes.",
      "Compare with the table below.",
    ]],
    ["leds", [
      ["Red", "Steady", "Running normally"],
      ["Blue", "Slow blink", "Connected to 4G"],
      ["Green", "Steady", "GPS position found"],
    ]],
    ["p", "Anything different? See the **Troubleshooting Guide**."],

    ["band", "Using the dashboard"],
    ["steps", [
      "Open the dashboard address given by your fleet manager.",
      "Sign in with your email and password.",
      "Click a vehicle in the list or on the map.",
      "See its **fuel**, **speed**, **battery**, **box health** and **events** below.",
    ]],
    ["table", ["You see", "It means"], [
      ["Grey band on a chart", "The box was not recording (no power or switched off)"],
      ["Amber line", "Data saved on the card during a network gap and sent later — nothing is missing"],
      ["Offline periods", "When the vehicle was offline and the likely reason"],
      ["\"No contact\"", "No data for a long time — see Troubleshooting"],
    ], [38, 62]],

    ["band", "Buttons — quick reference"],
    ["table", ["Do this", "Result"], [
      ["Press **WIFI** once", "WiFi setup for 2 minutes (blue LED fast)"],
      ["Hold **RESET** 5 s", "Lights on for 5 minutes"],
      ["Hold **RESET** 8 s", "All lights flash fast: **let go now** to cancel"],
      ["Hold **RESET** 10 s", "Settings go back to factory values. Data and approval are kept"],
    ], [38, 62]],
    ["warn", "Every button press is recorded with time and place and is visible to the fleet manager."],

    ["band", "Care"],
    ["bullets", [
      "**Monthly:** check the vehicle shows a green dot after a drive.",
      "**SIM card:** keep a data bundle on it. No data = no live updates (data is stored and sent later).",
      "**Memory card:** leave it in. Replace only with a good microSD card (8–32 GB).",
      "**Vehicle battery disconnected?** The box restarts by itself when power returns.",
      "**Selling or moving the box** to another vehicle: ask your fleet manager first.",
    ]],

    ["band", "Your data"],
    ["p", "This vehicle is tracked. Location, fuel and ignition data are seen by your fleet's authorised staff only, and detailed records are kept for 30 days. Ask your fleet manager for the privacy notice."],

    ["band", "Specifications"],
    ["table", null, [
      ["Supply", "12 V vehicles (24 V with power module B)"],
      ["Current", "≈ 0.2 A driving · < 25 mA parked"],
      ["Network", "4G LTE Cat.1 · WiFi 2.4 GHz"],
      ["Position", "GPS"],
      ["Fuel input", "Fuel sender wire or OBD-II"],
      ["Storage", "microSD (weeks of data)"],
      ["Backup", "Optional LiFePO4 battery module"],
    ], [32, 68]],

    ["band", "Support"],
    ["fill", "Fleet manager: "],
    ["fill", "Phone: "],
    ["fill", "Dashboard address: "],
    ["space", 160],
    ["p", "When you call, give the **plate number**, the **device ID** (front page) and the **lights you see**."],
  ],
};
