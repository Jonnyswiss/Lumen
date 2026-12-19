import QRCode from 'qrcode';
import jsQR from 'jsqr';
window.lumenQR = (canvas, text) => QRCode.toCanvas(canvas, text, { width: 220, margin: 1, color: { dark: '#26304f', light: '#ffffff' } });
// QR-Werkzeug (1.9x): Codes erstellen (Bild/SVG) und lesen (Kamera, Bild, Zwischenablage)
window.lumenQRCode = QRCode;
window.lumenQRLesen = (data, w, h) => jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
