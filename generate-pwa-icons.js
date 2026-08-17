const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// Simple PNG encoder for solid color icons with text
// We'll create a simple blue icon with "AM" text using raw pixel manipulation

const ICON_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const ICON_DIR = path.join(__dirname, "icons");

if (!fs.existsSync(ICON_DIR)) {
    fs.mkdirSync(ICON_DIR, { recursive: true });
}

// CRC32 implementation
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPNG(width, height, pixelFn) {
    // Create raw pixel data
    const raw = Buffer.alloc((width * 4 + 1) * height);
    let offset = 0;
    for (let y = 0; y < height; y++) {
        raw[offset++] = 0; // filter type 0
        for (let x = 0; x < width; x++) {
            const [r, g, b, a] = pixelFn(x, y);
            raw[offset++] = r;
            raw[offset++] = g;
            raw[offset++] = b;
            raw[offset++] = a;
        }
    }

    // Compress
    const compressed = zlib.deflateSync(raw);

    // Build PNG
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // color type RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace

    return Buffer.concat([
        signature,
        chunk("IHDR", ihdr),
        chunk("IDAT", compressed),
        chunk("IEND", Buffer.alloc(0))
    ]);
}

// Draw a rounded rectangle icon with "AM" text
function drawIcon(size) {
    const scale = size / 512;
    const bgColor = [13, 110, 253, 255]; // #635BFF
    const white = [255, 255, 255, 255];
    const accent = [255, 193, 7, 255]; // #F59E0B

    // Simple font: draw "AM" as blocky letters using a 5x7 grid
    const fontA = [
        [0,1,1,1,0],
        [1,0,0,0,1],
        [1,0,0,0,1],
        [1,1,1,1,1],
        [1,0,0,0,1],
        [1,0,0,0,1],
        [1,0,0,0,1]
    ];
    const fontM = [
        [1,0,0,0,1],
        [1,1,0,1,1],
        [1,0,1,0,1],
        [1,0,0,0,1],
        [1,0,0,0,1],
        [1,0,0,0,1],
        [1,0,0,0,1]
    ];

    return createPNG(size, size, (x, y) => {
        // Background with rounded corners
        const radius = size * 0.2;
        const cx = Math.min(Math.max(x, radius), size - radius);
        const cy = Math.min(Math.max(y, radius), size - radius);
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const isCorner = (x < radius || x > size - radius) && (y < radius || y > size - radius);
        const inRoundedRect = !isCorner || dist <= radius;

        if (!inRoundedRect) {
            return [0, 0, 0, 0]; // transparent
        }

        // Background gradient (top to bottom)
        const t = y / size;
        const bgR = Math.round(13 + (11 - 13) * t);
        const bgG = Math.round(110 + (108 - 110) * t);
        const bgB = Math.round(253 + (253 - 253) * t);

        // Draw "AM" text in center
        const textScale = size * 0.045;
        const textWidth = 11 * textScale;
        const textHeight = 7 * textScale;
        const startX = (size - textWidth) / 2;
        const startY = (size - textHeight) / 2;

        let inText = false;
        for (let row = 0; row < 7; row++) {
            for (let col = 0; col < 5; col++) {
                const px = startX + col * textScale;
                const py = startY + row * textScale;
                if (x >= px && x < px + textScale && y >= py && y < py + textScale) {
                    if (fontA[row][col]) inText = true;
                }
            }
        }
        for (let row = 0; row < 7; row++) {
            for (let col = 0; col < 5; col++) {
                const px = startX + (col + 6) * textScale;
                const py = startY + row * textScale;
                if (x >= px && x < px + textScale && y >= py && y < py + textScale) {
                    if (fontM[row][col]) inText = true;
                }
            }
        }

        if (inText) return accent;

        // Add subtle border
        const borderWidth = Math.max(1, size * 0.01);
        if (x < borderWidth || y < borderWidth || x > size - borderWidth || y > size - borderWidth) {
            return [255, 255, 255, 255];
        }

        return [bgR, bgG, bgB, 255];
    });
}

// Generate all icons
for (const size of ICON_SIZES) {
    const png = drawIcon(size);
    const filePath = path.join(ICON_DIR, `icon-${size}x${size}.png`);
    fs.writeFileSync(filePath, png);
    console.log(`Generated ${filePath} (${png.length} bytes)`);
}

// Generate apple-touch-icon (180x180)
const appleIcon = drawIcon(180);
fs.writeFileSync(path.join(ICON_DIR, "apple-touch-icon.png"), appleIcon);
console.log("Generated apple-touch-icon.png");

// Generate favicon (32x32)
const favicon = drawIcon(32);
fs.writeFileSync(path.join(ICON_DIR, "favicon-32x32.png"), favicon);
console.log("Generated favicon-32x32.png");

console.log("All icons generated successfully!");