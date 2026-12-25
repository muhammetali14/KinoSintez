/**
 * Палитра профиля: пользователь выбирает один «неоновый» цвет,
 * остальное (второй акцент, свечение, фон страницы, цвет текста на кнопке) выводится из него.
 */

export const PALETTE_PRESETS = [
    ['ZXC Кровь', '#ef232b'],
    ['Алый', '#ff5a5f'],
    ['Монохром', '#e8e8e8'],
    ['Кибер-циан', '#18e0ff'],
    ['Неон-роза', '#ff4fa3'],
    ['Кислотный лайм', '#b6ff3b'],
    ['Лазерный оранж', '#ff7a1a'],
    ['Мятный', '#3ddc97'],
    ['Ультрафиолет', '#a78bfa'],
    ['Золото', '#ffc940'],
    ['Бирюза', '#2dd4bf'],
    ['Сакура', '#ffb3c7'],
];

export const DEFAULT_ACCENT = '#ef232b';

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** CSS-переменные профиля для выбранного цвета. */
export function paletteVars(hex = DEFAULT_ACCENT) {
    let neon = toRgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : DEFAULT_ACCENT);
    // Слишком тёмный цвет подсвечиваем, иначе он не виден на тёмном фоне
    if (luminance(neon) < 0.12) neon = mix(neon, [255, 255, 255], 0.35);
    const second = mix(mix(neon, [255, 255, 255], 0.18), [128, 128, 128], 0.15);
    return {
        // --p-*: «сырые» цвета; CSS сам выбирает, какой из них станет --neon в текущей теме
        '--p-neon': toHex(neon),
        '--p-neon-2': toHex(second),
        '--neon-rgb': neon.map(Math.round).join(', '),
        '--on-neon': luminance(neon) > 0.6 ? '#0a0a0a' : '#ffffff',
        // Для текста на светлом фоне светлые цвета (лайм, золото) затемняем
        '--p-ink': toHex(luminance(neon) > 0.45 ? mix(neon, [0, 0, 0], 0.45) : neon),
        // Тёмный фон страницы с оттенком цвета (в светлой теме не используется)
        '--profile-dark-bg': toHex(mix([5, 5, 7], neon, 0.05)),
        '--profile-dark-surface': toHex(mix([12, 12, 14], neon, 0.07)),
    };
}

export function applyPalette(element, hex) {
    Object.entries(paletteVars(hex)).forEach(([name, value]) => element.style.setProperty(name, value));
}
