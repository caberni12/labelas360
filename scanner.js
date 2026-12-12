'use strict';

const cameraScanner = (() => {
  let active;
  let decoderPromise;

  function loadDecoder() {
    if (!decoderPromise) {
      decoderPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './zxing.js?v=11010';
        script.onload = () => {
          if (window.ZXing?.MultiFormatReader) resolve(window.ZXing);
          else reject(new Error('No se pudo iniciar el lector de códigos.'));
        };
        script.onerror = () => {
          script.remove();
          reject(new Error('No se pudo cargar el lector de códigos.'));
        };
        document.head.append(script);
      }).catch(error => {
        decoderPromise = undefined;
        throw error;
      });
    }
    return decoderPromise;
  }

  function stopTracks(stream) {
    stream?.getTracks().forEach(track => track.stop());
  }

  function stop() {
    const scan = active;
    if (!scan) return;
    active = undefined;
    clearTimeout(scan.timer);
    stopTracks(scan.stream);
    scan.video.pause();
    scan.video.srcObject = null;
    scan.video.hidden = true;
    scan.button.textContent = scan.label;
    scan.button.setAttribute('aria-expanded', 'false');
  }

  function scanFrames(scan, decoder, onCode, onError) {
    const {BarcodeFormat, DecodeHintType, MultiFormatReader} = decoder;
    const reader = new MultiFormatReader();
    reader.setHints(new Map([
      [DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
        BarcodeFormat.CODE_93, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.ITF,
        BarcodeFormat.DATA_MATRIX
      ]],
      [DecodeHintType.TRY_HARDER, true]
    ]));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', {willReadFrequently: true});
    const {video} = scan;

    function readFrame() {
      if (active !== scan) return;
      if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        const ratio = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.round(video.videoWidth * ratio));
        const height = Math.max(1, Math.round(video.videoHeight * ratio));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        try {
          context.drawImage(video, 0, 0, width, height);
          const pixels = new decoder.HTMLCanvasElementLuminanceSource(canvas);
          const bitmap = new decoder.BinaryBitmap(new decoder.HybridBinarizer(pixels));
          const result = reader.decodeWithState(bitmap);
          const text = result.getText();
          const format = BarcodeFormat[result.getBarcodeFormat()];
          if (text) {
            const now = Date.now();
            if (!scan.options.continuous?.()) {
              stop(); onCode(text, format); return;
            }
            if (text !== scan.lastCode || now - scan.lastSeen > 1800) {
              onCode(text, format);
            }
            scan.lastCode = text; scan.lastSeen = now;
          }
        } catch (error) {
          if (!(error instanceof decoder.NotFoundException ||
                error instanceof decoder.ChecksumException ||
                error instanceof decoder.FormatException)) {
            stop();
            onError(error);
            return;
          }
        }
      }
      scan.timer = setTimeout(readFrame, 230);
    }

    readFrame();
  }

  async function toggle(button, video, onCode, onError, options = {}) {
    if (active?.button === button) {
      stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('La cámara requiere HTTPS o localhost. También puedes usar un lector en modo teclado.');
    }
    stop();
    const scan = {button, video, label: button.textContent, options};
    active = scan;
    button.textContent = 'Cancelar cámara';
    try {
      const decoder = await loadDecoder();
      if (active !== scan) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {...(options.deviceId ? {deviceId: {exact: options.deviceId}} : {facingMode: {ideal: 'environment'}}), width: {ideal: 1280}},
        audio: false
      });
      if (active !== scan) {
        stopTracks(stream);
        return;
      }
      scan.stream = stream;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (active !== scan) return;
        stop();
        onError(new Error('La cámara se desconectó.'));
      }));
      video.srcObject = stream;
      video.hidden = false;
      button.textContent = 'Detener cámara';
      button.setAttribute('aria-expanded', 'true');
      options.onReady?.();
      await video.play();
      if (active === scan) scanFrames(scan, decoder, onCode, onError);
    } catch (error) {
      if (active !== scan) return;
      stop();
      if (error.name === 'NotAllowedError') throw new Error('Permite el acceso a la cámara para escanear.');
      if (error.name === 'NotFoundError') throw new Error('No se encontró una cámara. Puedes usar un lector en modo teclado.');
      if (error.name === 'NotReadableError') throw new Error('No se pudo abrir la cámara. Revisa si está en uso.');
      throw error;
    }
  }

  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  return {toggle, stop};
})();
