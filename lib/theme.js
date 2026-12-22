const { DEFAULT_SETTINGS } = require('./settings');

// Müsbət dəyər ağ ilə, mənfi dəyər qara ilə qarışdırır.
const ACCENT_SHADES = {
  50: 0.94, 100: 0.88, 200: 0.76, 300: 0.55, 400: 0.3, 500: 0.12,
  600: 0, 700: -0.17, 800: -0.32, 900: -0.43, 950: -0.68
};
const PRIMARY_SHADES = { 800: 0.08, 900: 0, 950: -0.5 };

function mix(hex, amount) {
  const target = amount > 0 ? 255 : 0;
  const weight = Math.abs(amount);
  return [1, 3, 5]
    .map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - weight) + target * weight))
    .join(' ');
}

const variables = (prefix, hex, shades) =>
  Object.entries(shades).map(([shade, amount]) => `--${prefix}-${shade}: ${mix(hex, amount)};`);

// Defolt rənglərdə boş qalır ki, theme-base.css dəyərləri olduğu kimi işləsin.
function themeCss(settings) {
  const lines = [];
  if (settings.accentColor !== DEFAULT_SETTINGS.accentColor) {
    lines.push(...variables('accent', settings.accentColor, ACCENT_SHADES));
  }
  if (settings.primaryColor !== DEFAULT_SETTINGS.primaryColor) {
    lines.push(...variables('primary', settings.primaryColor, PRIMARY_SHADES));
  }
  return lines.length ? `:root {\n  ${lines.join('\n  ')}\n}\n` : '/* defolt tema */\n';
}

module.exports = { themeCss };
