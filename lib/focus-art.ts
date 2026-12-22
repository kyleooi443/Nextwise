const waveGlyphs = " .:-~+*#/%";
export const focusWaves = Array.from({ length: 30 }, (_, row) =>
  Array.from({ length: 76 }, (_, column) => {
    const upper = 8 + Math.sin(column * .14) * 4 + Math.cos(column * .055) * 3;
    const lower = 22 + Math.sin(column * .11 + 1.7) * 5;
    const distance = Math.min(Math.abs(row - upper), Math.abs(row - lower));
    const brightness = Math.max(0, 1 - distance / 5) * (.82 + Math.cos(column * .26 + row * .51) * .18);
    return waveGlyphs[Math.round(brightness * (waveGlyphs.length - 1))];
  }).join(""),
).join("\n");
