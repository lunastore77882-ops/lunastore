// Tailwind rənglərini parametrlərdən gələn CSS dəyişənlərinə bağlayır.
(function () {
  const shade = name => `rgb(var(--${name}) / <alpha-value>)`;
  const accent = {};
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].forEach(step => { accent[step] = shade(`accent-${step}`); });
  window.tailwind.config = {
    theme: {
      extend: {
        colors: {
          rose: accent,
          stone: { 800: shade('primary-800'), 900: shade('primary-900'), 950: shade('primary-950') }
        }
      }
    }
  };
})();
