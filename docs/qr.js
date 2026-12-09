(function (root) {
  "use strict";

  // ISO/IEC 18004 Error Correction Level M parameters for Versions 1..8 (Byte mode)
  var VERSIONS = [
    null,
    { ver: 1, size: 21, dataCw: 16, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, align: [] },
    { ver: 2, size: 25, dataCw: 28, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, align: [6, 18] },
    { ver: 3, size: 29, dataCw: 44, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, align: [6, 22] },
    { ver: 4, size: 33, dataCw: 64, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, align: [6, 26] },
    { ver: 5, size: 37, dataCw: 86, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, align: [6, 30] },
    { ver: 6, size: 41, dataCw: 108, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, align: [6, 34] },
    { ver: 7, size: 45, dataCw: 124, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, align: [6, 22, 38] },
    { ver: 8, size: 49, dataCw: 154, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, align: [6, 24, 42] }
  ];

  // GF(256) tables with primitive polynomial 0x11d
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
    GF_LOG[0] = 0;
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      var rootVal = GF_EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], rootVal);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var res = new Array(ecLen);
    for (var i = 0; i < ecLen; i++) res[i] = 0;
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 128) out.push(c);
      else if (c < 2048) {
        out.push((c >> 6) | 192, (c & 63) | 128);
      } else {
        out.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128);
      }
    }
    return out;
  }

  function selectVersion(byteLen) {
    for (var v = 1; v < VERSIONS.length; v++) {
      // 4 bits mode + 8 bits byte count + 8*byteLen + 4 bits terminator fit within dataCw*8
      var maxBytes = VERSIONS[v].dataCw - 2;
      if (byteLen <= maxBytes) return VERSIONS[v];
    }
    throw new Error("Input exceeds QR Version 8-M capacity");
  }

  function buildCodewords(bytes, cfg) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }

    pushBits(0x4, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    var totalDataBits = cfg.dataCw * 8;
    var rem = totalDataBits - bits.length;
    if (rem > 0) pushBits(0, Math.min(4, rem));
    while (bits.length % 8 !== 0) bits.push(0);

    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      data.push(byte);
    }

    var pad = [0xec, 0x11];
    var pIdx = 0;
    while (data.length < cfg.dataCw) {
      data.push(pad[pIdx % 2]);
      pIdx++;
    }

    // Split into RS blocks & interleave
    var blocks = [];
    var ecBlocks = [];
    var offset = 0;
    for (var g1 = 0; g1 < cfg.g1Blocks; g1++) {
      var blk1 = data.slice(offset, offset + cfg.g1Data);
      offset += cfg.g1Data;
      blocks.push(blk1);
      ecBlocks.push(rsComputeRemainder(blk1, cfg.ecPerBlock));
    }
    for (var g2 = 0; g2 < cfg.g2Blocks; g2++) {
      var blk2 = data.slice(offset, offset + cfg.g2Data);
      offset += cfg.g2Data;
      blocks.push(blk2);
      ecBlocks.push(rsComputeRemainder(blk2, cfg.ecPerBlock));
    }

    var out = [];
    var maxDataLen = Math.max(cfg.g1Data, cfg.g2Data);
    for (var d = 0; d < maxDataLen; d++) {
      for (var bi = 0; bi < blocks.length; bi++) {
        if (d < blocks[bi].length) out.push(blocks[bi][d]);
      }
    }
    for (var e = 0; e < cfg.ecPerBlock; e++) {
      for (var ei = 0; ei < ecBlocks.length; ei++) {
        out.push(ecBlocks[ei][e]);
      }
    }
    return out;
  }

  function createMatrix(size) {
    var m = new Array(size);
    var func = new Array(size);
    for (var r = 0; r < size; r++) {
      m[r] = new Array(size).fill(0);
      func[r] = new Array(size).fill(false);
    }
    return { m: m, func: func, size: size };
  }

  function setModule(grid, r, c, val, isFunc) {
    if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) return;
    grid.m[r][c] = val ? 1 : 0;
    if (isFunc) grid.func[r][c] = true;
  }

  function drawFinder(grid, top, left) {
    for (var dr = -1; dr <= 7; dr++) {
      for (var dc = -1; dc <= 7; dc++) {
        var r = top + dr;
        var c = left + dc;
        if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) continue;
        var on =
          (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
          (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        setModule(grid, r, c, on, true);
      }
    }
  }

  function drawAlignment(grid, centerR, centerC) {
    for (var dr = -2; dr <= 2; dr++) {
      for (var dc = -2; dc <= 2; dc++) {
        var dist = Math.max(Math.abs(dr), Math.abs(dc));
        setModule(grid, centerR + dr, centerC + dc, dist !== 1, true);
      }
    }
  }

  function bchFormatBits(maskIdx) {
    // EC Level M = 00 (2 bits) + maskIdx (3 bits) -> 5-bit data
    var data = (0 << 3) | (maskIdx & 7);
    var rem = data;
    for (var i = 0; i < 10; i++) {
      rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
    }
    var bits = ((data << 10) | rem) ^ 0x5412;
    return bits;
  }

  function bchVersionBits(ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) {
      rem = (rem << 1) ^ (((rem >>> 11) & 1) * 0x1f25);
    }
    return (ver << 12) | rem;
  }

  function drawFunctionPatterns(grid, cfg) {
    var sz = cfg.size;
    drawFinder(grid, 0, 0);
    drawFinder(grid, 0, sz - 7);
    drawFinder(grid, sz - 7, 0);

    // Alignment patterns
    var coords = cfg.align;
    for (var i = 0; i < coords.length; i++) {
      for (var j = 0; j < coords.length; j++) {
        var r = coords[i];
        var c = coords[j];
        if ((r === 6 && c === 6) || (r === 6 && c === sz - 7) || (r === sz - 7 && c === 6)) continue;
        drawAlignment(grid, r, c);
      }
    }

    // Timing patterns
    for (var t = 8; t < sz - 8; t++) {
      var dark = t % 2 === 0;
      if (!grid.func[6][t]) setModule(grid, 6, t, dark, true);
      if (!grid.func[t][6]) setModule(grid, t, 6, dark, true);
    }

    // Dark module
    setModule(grid, sz - 8, 8, true, true);

    // Reserve format areas
    for (var f = 0; f < 9; f++) {
      if (f !== 6) {
        grid.func[8][f] = true;
        grid.func[f][8] = true;
      }
    }
    for (var f2 = 0; f2 < 8; f2++) {
      grid.func[8][sz - 1 - f2] = true;
      if (f2 < 7) grid.func[sz - 1 - f2][8] = true;
    }

    // Version info for V7+
    if (cfg.ver >= 7) {
      var vBits = bchVersionBits(cfg.ver);
      for (var vi = 0; vi < 18; vi++) {
        var bit = ((vBits >>> vi) & 1) === 1;
        var vr = Math.floor(vi / 3);
        var vc = sz - 11 + (vi % 3);
        setModule(grid, vr, vc, bit, true);
        setModule(grid, vc, vr, bit, true);
      }
    }
  }

  function drawFormatInfo(grid, maskIdx) {
    var sz = grid.size;
    var bits = bchFormatBits(maskIdx);
    for (var i = 0; i < 15; i++) {
      var mod = ((bits >>> i) & 1) === 1;
      if (i < 6) grid.m[i][8] = mod ? 1 : 0;
      else if (i < 8) grid.m[i + 1][8] = mod ? 1 : 0;
      else grid.m[sz - 15 + i][8] = mod ? 1 : 0;

      if (i < 8) grid.m[8][sz - 1 - i] = mod ? 1 : 0;
      else if (i < 9) grid.m[8][15 - i] = mod ? 1 : 0;
      else grid.m[8][14 - i] = mod ? 1 : 0;
    }
  }

  function placeData(grid, codewords) {
    var sz = grid.size;
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    var upward = true;
    for (var right = sz - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var step = 0; step < sz; step++) {
        var r = upward ? (sz - 1 - step) : step;
        for (var colOff = 0; colOff < 2; colOff++) {
          var c = right - colOff;
          if (!grid.func[r][c]) {
            var val = 0;
            if (bitIdx < totalBits) {
              val = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            grid.m[r][c] = val;
          }
        }
      }
      upward = !upward;
    }
  }

  function maskBit(maskIdx, r, c) {
    switch (maskIdx) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
  }

  function applyMask(grid, maskIdx) {
    var sz = grid.size;
    for (var r = 0; r < sz; r++) {
      for (var c = 0; c < sz; c++) {
        if (!grid.func[r][c] && maskBit(maskIdx, r, c)) {
          grid.m[r][c] ^= 1;
        }
      }
    }
  }

  function penaltyScore(m) {
    var sz = m.length;
    var score = 0;
    // Rule 1: 5+ consecutive same-color modules
    for (var r = 0; r < sz; r++) {
      var runColor = m[r][0], runLen = 1;
      for (var c = 1; c < sz; c++) {
        if (m[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = m[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (var c2 = 0; c2 < sz; c2++) {
      var runColor2 = m[0][c2], runLen2 = 1;
      for (var r2 = 1; r2 < sz; r2++) {
        if (m[r2][c2] === runColor2) {
          runLen2++;
        } else {
          if (runLen2 >= 5) score += 3 + (runLen2 - 5);
          runColor2 = m[r2][c2];
          runLen2 = 1;
        }
      }
      if (runLen2 >= 5) score += 3 + (runLen2 - 5);
    }
    // Rule 2: 2x2 blocks
    for (var r3 = 0; r3 < sz - 1; r3++) {
      for (var c3 = 0; c3 < sz - 1; c3++) {
        var v = m[r3][c3];
        if (v === m[r3][c3 + 1] && v === m[r3 + 1][c3] && v === m[r3 + 1][c3 + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark ratio balance
    var dark = 0;
    for (var r4 = 0; r4 < sz; r4++) {
      for (var c4 = 0; c4 < sz; c4++) {
        if (m[r4][c4]) dark++;
      }
    }
    var pct = (dark * 100) / (sz * sz);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    var bytes = utf8Bytes(String(text || ""));
    var cfg = selectVersion(bytes.length);
    var codewords = buildCodewords(bytes, cfg);

    var bestMask = 0;
    var bestPenalty = Infinity;
    var bestMatrix = null;

    for (var mask = 0; mask < 8; mask++) {
      var grid = createMatrix(cfg.size);
      drawFunctionPatterns(grid, cfg);
      placeData(grid, codewords);
      applyMask(grid, mask);
      drawFormatInfo(grid, mask);
      var pen = penaltyScore(grid.m);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMask = mask;
        bestMatrix = grid.m;
      }
    }

    return {
      version: cfg.ver,
      size: cfg.size,
      mask: bestMask,
      matrix: bestMatrix
    };
  }

  function renderToCanvas(canvas, text, opts) {
    var options = opts || {};
    var qr = encode(text);
    var quiet = options.quiet != null ? options.quiet : 3;
    var fg = options.fg || "#09041d";
    var bg = options.bg || "#ffffff";
    var targetPx = options.sizePx || 240;
    var totalMods = qr.size + quiet * 2;
    var scale = Math.max(2, Math.floor(targetPx / totalMods));
    var pxSize = totalMods * scale;

    canvas.width = pxSize;
    canvas.height = pxSize;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.fillStyle = fg;

    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  var api = {
    encode: encode,
    renderToCanvas: renderToCanvas
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.FlapQR = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
