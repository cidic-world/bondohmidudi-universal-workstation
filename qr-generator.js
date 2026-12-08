/* QR-only support for Earl's Universal Workstation.
   Kept separate so the main calculator and AI scripts remain untouched. */
(function () {
  "use strict";

  const byId = (id) => document.getElementById(id);

  function escapeWifi(value) {
    return String(value).replace(/[\\;,:"]/g, "\\$&");
  }

  window.buildQRPayload = function () {
    const type = byId("qr-type").value;
    const input = byId("qr-input").value.trim();

    if (type === "wifi") {
      const ssid = byId("qr-wifi-ssid").value.trim();
      const password = byId("qr-wifi-pass").value;
      if (!ssid) throw new Error("Enter the WiFi network name (SSID).");
      if (!password) {
        return "WIFI:T:nopass;S:" + escapeWifi(ssid) + ";;";
      }
      return "WIFI:T:WPA;S:" + escapeWifi(ssid) + ";P:" + escapeWifi(password) + ";;";
    }

    if (!input) throw new Error("Enter some text or a value to encode.");

    switch (type) {
      case "tel":
        return input.startsWith("tel:") ? input : "tel:" + input;
      case "mailto":
        return input.startsWith("mailto:") ? input : "mailto:" + input;
      case "sms":
        return input.startsWith("SMSTO:") ? input : "SMSTO:" + input;
      default:
        return input;
    }
  };

  // Do not display a decorative pattern that could be mistaken for a scannable QR.
  window.drawFallbackQR = function (canvas) {
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  function setStatus(message) {
    const status = byId("qr-status");
    if (status) status.textContent = message;
  }

  function generate() {
    try {
      const payload = window.buildQRPayload();
      if (typeof window.generateRealQR !== "function") {
        throw new Error("The QR rendering function is unavailable. Reload the workstation and try again.");
      }
      window.generateRealQR();
    } catch (error) {
      const canvas = byId("qr-canvas");
      if (canvas) {
        const size = parseInt(byId("qr-size").value, 10) || 256;
        canvas.width = size;
        canvas.height = size;
        window.drawFallbackQR(canvas);
      }
      setStatus("⚠️ " + (error.message || "Unable to generate this QR code."));
    }
  }

  function updateTypeUI() {
    const isWifi = byId("qr-type").value === "wifi";
    byId("qr-wifi-extra").style.display = isWifi ? "block" : "none";
    byId("qr-input").style.display = isWifi ? "none" : "block";
    const placeholders = {
      text: "Enter URL or text...",
      tel: "Enter phone number...",
      mailto: "Enter email address...",
      sms: "Enter phone number..."
    };
    byId("qr-input").placeholder = placeholders[byId("qr-type").value] || "Enter URL or text...";
    setStatus(isWifi ? "Enter the WiFi network name and password, then generate." : "Enter a value to encode, then generate.");
  }

  function downloadPNG() {
    const canvas = byId("qr-canvas");
    if (!canvas || !canvas.width || !canvas.height) {
      setStatus("Generate a QR code before downloading.");
      return;
    }
    const link = document.createElement("a");
    link.download = "earls-workstation-qr.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function copyImage() {
    const canvas = byId("qr-canvas");
    if (!canvas || !canvas.width || !canvas.height) {
      setStatus("Generate a QR code before copying.");
      return;
    }
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
      setStatus("Image copying is not supported by this browser. Use Download PNG instead.");
      return;
    }
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Could not prepare the QR image.");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setStatus("✅ QR image copied to clipboard.");
    } catch (error) {
      setStatus("⚠️ Could not copy the image. Try Download PNG instead.");
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    byId("qr-btn").addEventListener("click", generate);
    byId("qr-type").addEventListener("change", updateTypeUI);
    byId("qr-download").addEventListener("click", downloadPNG);
    byId("qr-copy-img").addEventListener("click", copyImage);
    updateTypeUI();
  });
})();
