import QRCode from 'qrcode';
window.lumenQR = (canvas, text) => QRCode.toCanvas(canvas, text, { width: 220, margin: 1, color: { dark: '#26304f', light: '#ffffff' } });
