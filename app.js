/**
 * EcoSort AI — Main Application Controller
 * Handles Image Upload, Live Webcam Capture, AI Waste Classification,
 * Automated 3-Bin Hardware Dispatch, Animations, and History.
 */

(() => {
  const CATEGORY_META = {
    bio: {
      title: "Biodegradable Waste",
      badge: "GREEN BIN • BIO",
      binName: "Biodegradable Bin"
    },
    nonbio: {
      title: "Non-Biodegradable Waste",
      badge: "AMBER BIN • NON-BIO",
      binName: "Non-Biodegradable Bin"
    },
    metal: {
      title: "Metal Waste",
      badge: "CYAN BIN • METAL",
      binName: "Metal Bin"
    }
  };

  const ARDUINO_SKETCH = `/*
 * EcoSort AI — Automated 3-Bin Smart Dustbin Controller
 * Receives "BIO", "NONBIO", or "METAL" over USB Serial (9600 bps)
 */
#include <Servo.h>

Servo chuteServo;
Servo trapdoorServo;

const int CHUTE_PIN = 9;
const int TRAPDOOR_PIN = 10;
const int LED_BIO = 4, LED_NONBIO = 5, LED_METAL = 6;

const int ANGLE_HOME = 90;
const int ANGLE_BIO = 25;
const int ANGLE_NONBIO = 90;
const int ANGLE_METAL = 155;

String inputBuffer = "";

void setup() {
  Serial.begin(9600);
  chuteServo.attach(CHUTE_PIN);
  trapdoorServo.attach(TRAPDOOR_PIN);
  pinMode(LED_BIO, OUTPUT);
  pinMode(LED_NONBIO, OUTPUT);
  pinMode(LED_METAL, OUTPUT);
  chuteServo.write(ANGLE_HOME);
  trapdoorServo.write(0);
  Serial.println("READY:ECOSORT_3BIN_HARDWARE");
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\\n' || c == '\\r') {
      inputBuffer.trim();
      if (inputBuffer.length() > 0) {
        handleCommand(inputBuffer);
        inputBuffer = "";
      }
    } else {
      inputBuffer += c;
    }
  }
}

void handleCommand(String cmd) {
  cmd.toUpperCase();
  if (cmd == "BIO") routeWaste(ANGLE_BIO, LED_BIO, "BIO");
  else if (cmd == "NONBIO") routeWaste(ANGLE_NONBIO, LED_NONBIO, "NONBIO");
  else if (cmd == "METAL") routeWaste(ANGLE_METAL, LED_METAL, "METAL");
  else Serial.println("ERR:UNKNOWN_CMD:" + cmd);
}

void routeWaste(int angle, int led, String label) {
  digitalWrite(LED_BIO, LOW);
  digitalWrite(LED_NONBIO, LOW);
  digitalWrite(LED_METAL, LOW);
  digitalWrite(led, HIGH);
  chuteServo.write(angle);
  delay(650);
  trapdoorServo.write(95);
  delay(1100);
  trapdoorServo.write(0);
  delay(450);
  chuteServo.write(ANGLE_HOME);
  digitalWrite(led, LOW);
  Serial.println("ACK:" + label + ":SORTED");
}`;

  // DOM References
  const el = {
    aiStatusPill: document.getElementById("aiStatusPill"),
    aiStatusText: document.getElementById("aiStatusText"),
    hwStatusPill: document.getElementById("hwStatusPill"),
    hwStatusText: document.getElementById("hwStatusText"),

    tabUpload: document.getElementById("tabUpload"),
    tabCamera: document.getElementById("tabCamera"),
    dropzone: document.getElementById("dropzone"),
    fileInput: document.getElementById("fileInput"),
    dropzonePlaceholder: document.getElementById("dropzonePlaceholder"),
    browseBtn: document.getElementById("browseBtn"),
    previewImage: document.getElementById("previewImage"),
    cameraBox: document.getElementById("cameraBox"),
    webcamVideo: document.getElementById("webcamVideo"),
    captureCanvas: document.getElementById("captureCanvas"),
    cameraPlaceholder: document.getElementById("cameraPlaceholder"),
    scanLine: document.getElementById("scanLine"),

    uploadActions: document.getElementById("uploadActions"),
    identifyBtn: document.getElementById("identifyBtn"),
    clearImageBtn: document.getElementById("clearImageBtn"),
    cameraActions: document.getElementById("cameraActions"),
    startCameraBtn: document.getElementById("startCameraBtn"),
    captureIdentifyBtn: document.getElementById("captureIdentifyBtn"),
    autoScanToggleWrap: document.getElementById("autoScanToggleWrap"),
    autoScanCheckbox: document.getElementById("autoScanCheckbox"),
    stopCameraBtn: document.getElementById("stopCameraBtn"),
    autoDispatchCheckbox: document.getElementById("autoDispatchCheckbox"),

    resultCard: document.getElementById("resultCard"),
    resultCategory: document.getElementById("resultCategory"),
    resultDetected: document.getElementById("resultDetected"),
    resultBadge: document.getElementById("resultBadge"),
    barBio: document.getElementById("barBio"),
    pctBio: document.getElementById("pctBio"),
    barNonBio: document.getElementById("barNonBio"),
    pctNonBio: document.getElementById("pctNonBio"),
    barMetal: document.getElementById("barMetal"),
    pctMetal: document.getElementById("pctMetal"),
    dispatchNote: document.getElementById("dispatchNote"),
    manualDispatchBtn: document.getElementById("manualDispatchBtn"),

    connectSerialBtn: document.getElementById("connectSerialBtn"),
    connectWifiBtn: document.getElementById("connectWifiBtn"),
    disconnectHwBtn: document.getElementById("disconnectHwBtn"),
    chuteState: document.getElementById("chuteState"),
    lastCmd: document.getElementById("lastCmd"),
    resetBinsBtn: document.getElementById("resetBinsBtn"),
    clearLogBtn: document.getElementById("clearLogBtn"),
    consoleOutput: document.getElementById("consoleOutput"),

    clearHistoryBtn: document.getElementById("clearHistoryBtn"),
    historyList: document.getElementById("historyList"),

    openSettingsBtn: document.getElementById("openSettingsBtn"),
    openCodeBtn: document.getElementById("openCodeBtn"),
    settingsModal: document.getElementById("settingsModal"),
    codeModal: document.getElementById("codeModal"),
    baudRateSelect: document.getElementById("baudRateSelect"),
    wifiEndpointInput: document.getElementById("wifiEndpointInput"),
    cmdBioInput: document.getElementById("cmdBioInput"),
    cmdNonBioInput: document.getElementById("cmdNonBioInput"),
    cmdMetalInput: document.getElementById("cmdMetalInput"),
    tmModelUrlInput: document.getElementById("tmModelUrlInput"),
    loadTmModelBtn: document.getElementById("loadTmModelBtn"),
    saveSettingsBtn: document.getElementById("saveSettingsBtn"),
    arduinoCodePreview: document.getElementById("arduinoCodePreview"),
    copyCodeBtn: document.getElementById("copyCodeBtn")
  };

  // App State
  let mobileNetModel = null;
  let customTmModel = null;
  let aiMode = "loading"; // "mobilenet" | "teachable" | "heuristic" | "loading"
  let modelLoadPromise = null;
  let activeInputMode = "upload"; // "upload" | "camera"
  let cameraStream = null;
  let autoScanTimer = null;
  let isScanning = false;
  let lastResult = null;
  let activeBinTimer = null;

  let binState = {
    bio: { count: 0, level: 15 },
    nonbio: { count: 0, level: 20 },
    metal: { count: 0, level: 10 }
  };

  let historyItems = [];

  // Initialize App
  document.addEventListener("DOMContentLoaded", () => {
    loadSavedState();
    initHardware();
    bindEvents();
    loadVisionModel();
    el.arduinoCodePreview.textContent = ARDUINO_SKETCH;
    renderBins();
    renderHistory();
  });

  function loadSavedState() {
    try {
      const savedBins = localStorage.getItem("ecosort_bins");
      if (savedBins) binState = JSON.parse(savedBins);

      const savedHistory = localStorage.getItem("ecosort_history");
      if (savedHistory) historyItems = JSON.parse(savedHistory);
    } catch (_) {}
  }

  function saveBinState() {
    localStorage.setItem("ecosort_bins", JSON.stringify(binState));
  }

  function saveHistory() {
    localStorage.setItem("ecosort_history", JSON.stringify(historyItems.slice(0, 12)));
  }

  function initHardware() {
    window.HardwareBridge.init({
      onLog: appendConsoleLog,
      onStatusChange: ({ mode, connected }) => {
        const dot = el.hwStatusPill.querySelector(".dot");
        dot.className = "dot " + (connected ? "dot-connected" : "dot-sim");

        if (mode === "serial") el.hwStatusText.textContent = "Hardware: USB Serial";
        else if (mode === "wifi-ws") el.hwStatusText.textContent = "Hardware: Wi-Fi WS";
        else if (mode === "wifi-http") el.hwStatusText.textContent = "Hardware: Wi-Fi HTTP";
        else el.hwStatusText.textContent = "Hardware: Simulator";

        el.disconnectHwBtn.classList.toggle("hidden", !connected);
      },
      onSensorTelemetry: ({ type, bin, level }) => {
        if (type === "fill" && binState[bin]) {
          binState[bin].level = level;
          saveBinState();
          renderBins();
        }
      }
    });

    const cfg = window.HardwareBridge.getConfig();
    el.baudRateSelect.value = String(cfg.baudRate);
    el.wifiEndpointInput.value = cfg.wifiUrl;
    el.cmdBioInput.value = cfg.commands.bio;
    el.cmdNonBioInput.value = cfg.commands.nonbio;
    el.cmdMetalInput.value = cfg.commands.metal;
  }

  function loadVisionModel() {
    setAiStatus("loading", "Loading AI Vision...");
    modelLoadPromise = (async () => {
      try {
        if (typeof window.mobilenet !== "undefined") {
          mobileNetModel = await window.mobilenet.load({ version: 2, alpha: 1.0 });
          aiMode = "mobilenet";
          setAiStatus("ready", "AI Ready (MobileNet v2)");
          appendConsoleLog("info", "Vision AI loaded: MobileNet v2 ready for waste classification.");
        } else {
          throw new Error("MobileNet script unavailable");
        }
      } catch (err) {
        aiMode = "heuristic";
        setAiStatus("fallback", "Offline Heuristic Mode");
        appendConsoleLog("warn", "Could not load online MobileNet CDN; using Offline Visual Heuristic fallback.");
      }
    })();
    return modelLoadPromise;
  }

  function setAiStatus(state, text) {
    const dot = el.aiStatusPill.querySelector(".dot");
    dot.className = "dot " + (state === "ready" ? "dot-ready" : state === "fallback" ? "dot-fallback" : "dot-loading");
    el.aiStatusText.textContent = text;
  }

  function bindEvents() {
    // Mode switching
    el.tabUpload.addEventListener("click", () => switchInputMode("upload"));
    el.tabCamera.addEventListener("click", () => switchInputMode("camera"));

    // File upload & Drag/Drop
    el.browseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      el.fileInput.click();
    });

    el.dropzone.addEventListener("click", () => {
      if (el.previewImage.classList.contains("hidden")) {
        el.fileInput.click();
      }
    });

    el.fileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleImageFile(file);
    });

    el.dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.dropzone.classList.add("dragover");
    });

    el.dropzone.addEventListener("dragleave", () => {
      el.dropzone.classList.remove("dragover");
    });

    el.dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        handleImageFile(file);
      }
    });

    el.identifyBtn.addEventListener("click", () => identifyImageElement(el.previewImage));
    el.clearImageBtn.addEventListener("click", clearUploadedImage);

    // Camera controls
    el.startCameraBtn.addEventListener("click", startCamera);
    el.stopCameraBtn.addEventListener("click", stopCamera);
    el.captureIdentifyBtn.addEventListener("click", captureFromCameraAndIdentify);
    el.autoScanCheckbox.addEventListener("change", toggleAutoScan);

    // Manual dispatch from result card
    el.manualDispatchBtn.addEventListener("click", () => {
      if (lastResult) {
        dispatchToHardware(lastResult.category);
      }
    });

    // Hardware connection controls
    el.connectSerialBtn.addEventListener("click", () => window.HardwareBridge.connectSerial());
    el.connectWifiBtn.addEventListener("click", () => window.HardwareBridge.connectWifi());
    el.disconnectHwBtn.addEventListener("click", () => window.HardwareBridge.disconnect());

    // Manual bin test triggers
    document.querySelectorAll(".bin-trigger-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        dispatchToHardware(btn.dataset.trigger);
      });
    });

    el.resetBinsBtn.addEventListener("click", () => {
      binState = {
        bio: { count: 0, level: 0 },
        nonbio: { count: 0, level: 0 },
        metal: { count: 0, level: 0 }
      };
      saveBinState();
      renderBins();
      appendConsoleLog("info", "All 3 bins emptied and counters reset to 0%.");
    });

    el.clearLogBtn.addEventListener("click", () => {
      el.consoleOutput.innerHTML = "";
    });

    el.clearHistoryBtn.addEventListener("click", () => {
      historyItems = [];
      saveHistory();
      renderHistory();
    });

    // Modals
    el.openSettingsBtn.addEventListener("click", () => el.settingsModal.classList.remove("hidden"));
    el.openCodeBtn.addEventListener("click", () => el.codeModal.classList.remove("hidden"));

    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.close)?.classList.add("hidden");
      });
    });

    el.saveSettingsBtn.addEventListener("click", () => {
      window.HardwareBridge.updateConfig({
        baudRate: Number(el.baudRateSelect.value),
        wifiUrl: el.wifiEndpointInput.value.trim(),
        commands: {
          bio: el.cmdBioInput.value.trim() || "BIO",
          nonbio: el.cmdNonBioInput.value.trim() || "NONBIO",
          metal: el.cmdMetalInput.value.trim() || "METAL"
        }
      });
      el.settingsModal.classList.add("hidden");
    });

    el.loadTmModelBtn.addEventListener("click", loadCustomTeachableMachine);

    el.copyCodeBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(ARDUINO_SKETCH);
        el.copyCodeBtn.textContent = "Copied!";
        setTimeout(() => {
          el.copyCodeBtn.textContent = "Copy Code";
        }, 1800);
      } catch (_) {}
    });
  }

  function switchInputMode(mode) {
    activeInputMode = mode;
    const isUpload = mode === "upload";

    el.tabUpload.classList.toggle("active", isUpload);
    el.tabCamera.classList.toggle("active", !isUpload);
    el.tabUpload.setAttribute("aria-selected", String(isUpload));
    el.tabCamera.setAttribute("aria-selected", String(!isUpload));

    el.dropzone.classList.toggle("hidden", !isUpload);
    el.uploadActions.classList.toggle("hidden", !isUpload);

    el.cameraBox.classList.toggle("hidden", isUpload);
    el.cameraActions.classList.toggle("hidden", isUpload);

    if (isUpload && cameraStream) {
      stopCamera();
    }
  }

  function handleImageFile(file) {
    const reader = new FileReader();
    reader.onload = (evt) => {
      el.previewImage.onload = () => {
        el.dropzonePlaceholder.classList.add("hidden");
        el.previewImage.classList.remove("hidden");
        el.identifyBtn.disabled = false;
        el.clearImageBtn.disabled = false;
        identifyImageElement(el.previewImage);
      };
      el.previewImage.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  }

  function clearUploadedImage() {
    el.fileInput.value = "";
    el.previewImage.src = "";
    el.previewImage.classList.add("hidden");
    el.dropzonePlaceholder.classList.remove("hidden");
    el.identifyBtn.disabled = true;
    el.clearImageBtn.disabled = true;
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      appendConsoleLog("err", "Camera API unavailable in this browser context.");
      return;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false
      });
      el.webcamVideo.srcObject = cameraStream;
      el.cameraPlaceholder.classList.add("hidden");
      el.startCameraBtn.classList.add("hidden");
      el.captureIdentifyBtn.classList.remove("hidden");
      el.autoScanToggleWrap.classList.remove("hidden");
      el.stopCameraBtn.classList.remove("hidden");
      appendConsoleLog("info", "Live camera started. Place waste inside the reticle to scan.");
    } catch (err) {
      appendConsoleLog("err", `Camera access denied or unavailable: ${err.message}`);
    }
  }

  function stopCamera() {
    el.autoScanCheckbox.checked = false;
    toggleAutoScan();
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    el.webcamVideo.srcObject = null;
    el.cameraPlaceholder.classList.remove("hidden");
    el.startCameraBtn.classList.remove("hidden");
    el.captureIdentifyBtn.classList.add("hidden");
    el.autoScanToggleWrap.classList.add("hidden");
    el.stopCameraBtn.classList.add("hidden");
  }

  function toggleAutoScan() {
    if (autoScanTimer) {
      clearInterval(autoScanTimer);
      autoScanTimer = null;
    }
    if (el.autoScanCheckbox.checked && cameraStream) {
      appendConsoleLog("info", "Auto-Scan enabled (scanning every 3 seconds).");
      autoScanTimer = setInterval(() => {
        if (!isScanning && cameraStream) {
          captureFromCameraAndIdentify();
        }
      }, 3000);
    }
  }

  async function captureFromCameraAndIdentify() {
    if (!cameraStream || !el.webcamVideo.videoWidth) return;
    const canvas = el.captureCanvas;
    canvas.width = el.webcamVideo.videoWidth;
    canvas.height = el.webcamVideo.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(el.webcamVideo, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    await identifyImageElement(canvas, dataUrl);
  }

  async function identifyImageElement(imageOrCanvas, thumbDataUrl = null) {
    if (isScanning) return;
    isScanning = true;
    el.scanLine.classList.remove("hidden");
    el.identifyBtn.disabled = true;

    try {
      // Wait for MobileNet initialization if an image was uploaded right after page load
      if (aiMode === "loading" && modelLoadPromise) {
        el.resultCategory.textContent = "Loading AI Vision Model...";
        el.resultDetected.textContent = "Please wait a moment while the classifier initializes.";
        await Promise.race([
          modelLoadPromise,
          new Promise((resolve) => setTimeout(resolve, 6000))
        ]);
      }

      if (imageOrCanvas instanceof HTMLImageElement && typeof imageOrCanvas.decode === "function") {
        await imageOrCanvas.decode().catch(() => {});
      }

      let result;
      if (aiMode === "teachable" && customTmModel) {
        const preds = await customTmModel.predict(imageOrCanvas);
        result = window.WasteClassifier.aggregateTeachableMachinePredictions(preds);
      } else if (aiMode === "mobilenet" && mobileNetModel) {
        const preds = await mobileNetModel.classify(imageOrCanvas, 5);
        result = window.WasteClassifier.aggregateMobileNetPredictions(preds, imageOrCanvas);
        if (result.debugMatches?.length) {
          appendConsoleLog("info", `AI top matches: ${result.debugMatches.join(", ")}`);
        }
      } else {
        result = window.WasteClassifier.analyzeImageHeuristic(imageOrCanvas);
      }

      lastResult = result;
      const thumb = thumbDataUrl || createThumbDataUrl(imageOrCanvas);
      updateResultUI(result);
      addHistoryRecord(result, thumb);

      if (el.autoDispatchCheckbox.checked) {
        await dispatchToHardware(result.category);
      } else {
        el.manualDispatchBtn.classList.remove("hidden");
        el.dispatchNote.textContent = "Auto-Sort is off. Click 'Send to Bin Now' to route waste.";
      }
    } catch (err) {
      appendConsoleLog("err", `Identification failed: ${err.message}`);
    } finally {
      isScanning = false;
      el.scanLine.classList.add("hidden");
      if (activeInputMode === "upload" && !el.previewImage.classList.contains("hidden")) {
        el.identifyBtn.disabled = false;
      }
    }
  }

  function createThumbDataUrl(source) {
    try {
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext("2d");
      ctx.drawImage(source, 0, 0, 96, 96);
      return c.toDataURL("image/jpeg", 0.7);
    } catch (_) {
      return "";
    }
  }

  function updateResultUI(result) {
    const meta = CATEGORY_META[result.category];

    el.resultCard.classList.remove("idle", "cat-bio", "cat-nonbio", "cat-metal");
    el.resultCard.classList.add(`cat-${result.category}`);

    el.resultCategory.textContent = meta.title;
    el.resultDetected.textContent = `Detected: ${result.detectedLabel} • Engine: ${result.source}`;
    el.resultBadge.textContent = meta.badge;

    el.barBio.style.width = `${result.scores.bio}%`;
    el.pctBio.textContent = `${result.scores.bio}%`;

    el.barNonBio.style.width = `${result.scores.nonbio}%`;
    el.pctNonBio.textContent = `${result.scores.nonbio}%`;

    el.barMetal.style.width = `${result.scores.metal}%`;
    el.pctMetal.textContent = `${result.scores.metal}%`;

    el.manualDispatchBtn.classList.remove("hidden");
  }

  async function dispatchToHardware(category) {
    const meta = CATEGORY_META[category];
    if (!meta) return;

    // Update UI chute & animate the target bin
    el.chuteState.textContent = `ROUTING -> ${meta.binName}`;
    const res = await window.HardwareBridge.sendSortCommand(category);
    el.lastCmd.textContent = res.command;
    el.dispatchNote.textContent = `Sent "${res.command}" via ${res.transport} to ${meta.binName}.`;

    animateBinDrop(category);

    // Update count and fill level
    binState[category].count += 1;
    binState[category].level = Math.min(100, binState[category].level + 6);
    saveBinState();
    renderBins();
  }

  function animateBinDrop(category) {
    const binIds = { bio: "binBio", nonbio: "binNonBio", metal: "binMetal" };
    Object.values(binIds).forEach((id) => document.getElementById(id).classList.remove("active"));

    const activeEl = document.getElementById(binIds[category]);
    if (!activeEl) return;

    activeEl.classList.add("active");

    if (activeBinTimer) clearTimeout(activeBinTimer);
    activeBinTimer = setTimeout(() => {
      activeEl.classList.remove("active");
      el.chuteState.textContent = "IDLE (Center)";
    }, 1800);
  }

  function renderBins() {
    document.getElementById("countBio").textContent = `${binState.bio.count} items`;
    document.getElementById("levelBio").textContent = `${binState.bio.level}%`;
    document.getElementById("fillBio").style.height = `${binState.bio.level}%`;

    document.getElementById("countNonBio").textContent = `${binState.nonbio.count} items`;
    document.getElementById("levelNonBio").textContent = `${binState.nonbio.level}%`;
    document.getElementById("fillNonBio").style.height = `${binState.nonbio.level}%`;

    document.getElementById("countMetal").textContent = `${binState.metal.count} items`;
    document.getElementById("levelMetal").textContent = `${binState.metal.level}%`;
    document.getElementById("fillMetal").style.height = `${binState.metal.level}%`;
  }

  function addHistoryRecord(result, thumb) {
    const entry = {
      id: Date.now(),
      category: result.category,
      label: result.detectedLabel,
      thumb,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    };
    historyItems.unshift(entry);
    historyItems = historyItems.slice(0, 12);
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    if (historyItems.length === 0) {
      el.historyList.innerHTML = `<p class="empty-history">No waste items scanned yet.</p>`;
      return;
    }

    el.historyList.innerHTML = historyItems
      .map((item) => {
        const meta = CATEGORY_META[item.category] || CATEGORY_META.nonbio;
        return `
          <div class="history-card">
            ${item.thumb ? `<img class="history-thumb" src="${item.thumb}" alt="${escapeHtml(item.label)}" />` : `<div class="history-thumb"></div>`}
            <div class="history-meta">
              <div class="history-cat ${item.category}">${meta.title}</div>
              <div class="history-item-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</div>
              <div class="history-time">${item.time}</div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function appendConsoleLog(level, message) {
    const line = document.createElement("div");
    const ts = new Date().toLocaleTimeString([], { hour12: false });
    line.className = `log-line log-${level}`;
    line.textContent = `[${ts}] ${message}`;
    el.consoleOutput.appendChild(line);
    el.consoleOutput.scrollTop = el.consoleOutput.scrollHeight;
  }

  async function loadCustomTeachableMachine() {
    let url = el.tmModelUrlInput.value.trim();
    if (!url) {
      appendConsoleLog("err", "Please enter a Teachable Machine model URL.");
      return;
    }
    if (!url.endsWith("/")) url += "/";

    if (typeof window.tmImage === "undefined") {
      appendConsoleLog("err", "Teachable Machine library not loaded (requires internet access).");
      return;
    }

    try {
      setAiStatus("loading", "Loading Custom Model...");
      customTmModel = await window.tmImage.load(`${url}model.json`, `${url}metadata.json`);
      aiMode = "teachable";
      setAiStatus("ready", "AI Ready (Custom TM Model)");
      appendConsoleLog("info", `Loaded custom Teachable Machine model from ${url}`);
    } catch (err) {
      appendConsoleLog("err", `Failed to load Teachable Machine model: ${err.message}`);
      setAiStatus(mobileNetModel ? "ready" : "fallback", mobileNetModel ? "AI Ready (MobileNet v2)" : "Offline Heuristic Mode");
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
