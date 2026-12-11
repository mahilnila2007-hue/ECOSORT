/**
 * Hardware Controller Module
 * Supports:
 *   1. Web Serial API (USB cable to Arduino / ESP32 / STM32)
 *   2. Wi-Fi Bridge (HTTP GET/POST or WebSocket to ESP32 / NodeMCU)
 *   3. Built-in Hardware Simulator (works without physical hardware attached)
 */

window.HardwareBridge = (() => {
  let mode = "sim"; // "sim" | "serial" | "wifi-http" | "wifi-ws"
  let serialPort = null;
  let serialWriter = null;
  let serialReader = null;
  let readingLoopActive = false;
  let wsConnection = null;

  let config = {
    baudRate: 9600,
    wifiUrl: "http://192.168.4.1/sort",
    commands: {
      bio: "BIO",
      nonbio: "NONBIO",
      metal: "METAL"
    }
  };

  let onLog = () => {};
  let onStatusChange = () => {};
  let onSensorTelemetry = () => {};

  function init(callbacks = {}) {
    if (callbacks.onLog) onLog = callbacks.onLog;
    if (callbacks.onStatusChange) onStatusChange = callbacks.onStatusChange;
    if (callbacks.onSensorTelemetry) onSensorTelemetry = callbacks.onSensorTelemetry;

    const saved = localStorage.getItem("ecosort_hw_config");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        config = {
          ...config,
          ...parsed,
          commands: { ...config.commands, ...(parsed.commands || {}) }
        };
      } catch (_) {}
    }

    onLog("info", "Hardware module ready (Simulator active until USB Serial or Wi-Fi is connected).");
    emitStatus();
  }

  function getConfig() {
    return JSON.parse(JSON.stringify(config));
  }

  function updateConfig(newConfig) {
    config = {
      ...config,
      ...newConfig,
      commands: { ...config.commands, ...(newConfig.commands || {}) }
    };
    localStorage.setItem("ecosort_hw_config", JSON.stringify(config));
    onLog("info", `Saved hardware settings (Baud: ${config.baudRate}, Commands: BIO=${config.commands.bio}, NONBIO=${config.commands.nonbio}, METAL=${config.commands.metal}).`);
  }

  function emitStatus() {
    onStatusChange({
      mode,
      connected: mode !== "sim"
    });
  }

  async function connectSerial() {
    if (!("serial" in navigator)) {
      onLog("err", "Web Serial API is not supported in this browser. Use Google Chrome or Microsoft Edge over HTTPS/localhost.");
      return false;
    }

    try {
      await disconnect();
      onLog("info", "Requesting USB Serial port...");
      serialPort = await navigator.serial.requestPort();
      await serialPort.open({ baudRate: Number(config.baudRate) || 9600 });

      const textEncoder = new TextEncoderStream();
      textEncoder.readable.pipeTo(serialPort.writable);
      serialWriter = textEncoder.writable.getWriter();

      mode = "serial";
      emitStatus();
      onLog("info", `USB Serial connected at ${config.baudRate} bps.`);
      startSerialReader();
      return true;
    } catch (err) {
      onLog("err", `Serial connection cancelled or failed: ${err.message}`);
      mode = "sim";
      emitStatus();
      return false;
    }
  }

  async function startSerialReader() {
    if (!serialPort || !serialPort.readable) return;
    readingLoopActive = true;
    const textDecoder = new TextDecoderStream();
    const readableStreamClosed = serialPort.readable.pipeTo(textDecoder.writable);
    serialReader = textDecoder.readable.getReader();

    let buffer = "";
    try {
      while (readingLoopActive) {
        const { value, done } = await serialReader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop();
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) {
              onLog("rx", `RX <- ${trimmed}`);
              parseIncomingTelemetry(trimmed);
            }
          }
        }
      }
    } catch (err) {
      if (readingLoopActive) {
        onLog("warn", `Serial read ended: ${err.message}`);
      }
    } finally {
      try {
        serialReader.releaseLock();
      } catch (_) {}
      await readableStreamClosed.catch(() => {});
    }
  }

  function parseIncomingTelemetry(message) {
    // Optional firmware telemetry: e.g., "FILL:BIO=42" or "BIN:METAL"
    const fillMatch = /^FILL:(BIO|NONBIO|METAL)=(\d{1,3})$/i.exec(message);
    if (fillMatch) {
      const key = fillMatch[1].toLowerCase();
      const val = Math.min(100, Math.max(0, Number(fillMatch[2])));
      onSensorTelemetry({ type: "fill", bin: key, level: val });
    }
  }

  async function connectWifi(urlOverride) {
    const targetUrl = (urlOverride || config.wifiUrl || "").trim();
    if (!targetUrl) {
      onLog("err", "Please configure a Wi-Fi / ESP32 URL in Settings first.");
      return false;
    }

    await disconnect();
    config.wifiUrl = targetUrl;

    if (targetUrl.startsWith("ws://") || targetUrl.startsWith("wss://")) {
      return new Promise((resolve) => {
        try {
          onLog("info", `Connecting WebSocket to ${targetUrl}...`);
          wsConnection = new WebSocket(targetUrl);
          wsConnection.onopen = () => {
            mode = "wifi-ws";
            emitStatus();
            onLog("info", `WebSocket connected to ${targetUrl}.`);
            resolve(true);
          };
          wsConnection.onmessage = (evt) => {
            onLog("rx", `RX <- ${evt.data}`);
            parseIncomingTelemetry(String(evt.data).trim());
          };
          wsConnection.onerror = () => {
            onLog("err", `WebSocket failed to connect to ${targetUrl}.`);
            mode = "sim";
            emitStatus();
            resolve(false);
          };
          wsConnection.onclose = () => {
            if (mode === "wifi-ws") {
              onLog("warn", "WebSocket disconnected.");
              mode = "sim";
              emitStatus();
            }
          };
        } catch (err) {
          onLog("err", `WebSocket error: ${err.message}`);
          resolve(false);
        }
      });
    } else {
      mode = "wifi-http";
      emitStatus();
      onLog("info", `Wi-Fi HTTP bridge active -> ${targetUrl}`);
      return true;
    }
  }

  async function disconnect() {
    readingLoopActive = false;

    if (serialReader) {
      try {
        await serialReader.cancel();
      } catch (_) {}
      serialReader = null;
    }

    if (serialWriter) {
      try {
        await serialWriter.close();
      } catch (_) {}
      serialWriter = null;
    }

    if (serialPort) {
      try {
        await serialPort.close();
      } catch (_) {}
      serialPort = null;
    }

    if (wsConnection) {
      try {
        wsConnection.close();
      } catch (_) {}
      wsConnection = null;
    }

    if (mode !== "sim") {
      onLog("info", "Disconnected hardware. Switched to Simulator mode.");
    }
    mode = "sim";
    emitStatus();
  }

  /**
   * Dispatch a sorting command to the hardware collector.
   * @param {"bio"|"nonbio"|"metal"} category
   */
  async function sendSortCommand(category) {
    const cmd = config.commands[category] || category.toUpperCase();

    if (mode === "serial" && serialWriter) {
      try {
        await serialWriter.write(`${cmd}\n`);
        onLog("tx", `TX [USB Serial] -> ${cmd}`);
        return { ok: true, command: cmd, transport: "USB Serial" };
      } catch (err) {
        onLog("err", `Serial write error: ${err.message}`);
        return { ok: false, command: cmd, transport: "USB Serial" };
      }
    }

    if (mode === "wifi-ws" && wsConnection && wsConnection.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify({ bin: cmd, category });
      wsConnection.send(payload);
      onLog("tx", `TX [WebSocket] -> ${payload}`);
      return { ok: true, command: cmd, transport: "WebSocket" };
    }

    if (mode === "wifi-http") {
      const sep = config.wifiUrl.includes("?") ? "&" : "?";
      const endpoint = `${config.wifiUrl}${sep}bin=${encodeURIComponent(cmd)}`;
      onLog("tx", `TX [Wi-Fi HTTP] -> GET ${endpoint}`);
      try {
        const res = await fetch(endpoint, { method: "GET", mode: "no-cors" });
        onLog("rx", `RX [Wi-Fi HTTP] <- Request dispatched (status: ${res.type === "opaque" ? "sent/opaque" : res.status})`);
        return { ok: true, command: cmd, transport: "Wi-Fi HTTP" };
      } catch (err) {
        onLog("err", `Wi-Fi HTTP failed: ${err.message}`);
        return { ok: false, command: cmd, transport: "Wi-Fi HTTP" };
      }
    }

    // Simulator mode
    onLog("tx", `TX [Simulator] -> ${cmd} (Moving chute -> Opening ${category.toUpperCase()} lid)`);
    setTimeout(() => {
      onLog("rx", `RX [Simulator] <- ACK:${cmd}:SORTED`);
    }, 550);

    return { ok: true, command: cmd, transport: "Simulator" };
  }

  return {
    init,
    getConfig,
    updateConfig,
    connectSerial,
    connectWifi,
    disconnect,
    sendSortCommand,
    getMode: () => mode
  };
})();
