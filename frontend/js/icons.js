/** SVG-иконки интерфейса (статичные строки, пользовательских данных не содержат). */

const svg = (body, fill = 'none', size = 14) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" ` +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const heart =
    '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>';

export const ICONS = {
    share: svg('<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"></path>', 'none', 16),
    link: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"></path><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"></path>', 'none', 18),
    telegram: svg('<path d="m21 4-3 16-6-5-3 3v-5l9-7-11 6-4-2z"></path>', 'none', 18),
    whatsapp: svg('<path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z"></path><path d="M9 8.5c0 3 2.5 5.8 5.5 6.5l1.2-1.4-1.8-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-1.8z"></path>', 'none', 18),
    viewTile: svg('<rect x="3" y="3" width="7.5" height="18" rx="1.5"></rect><rect x="13.5" y="3" width="7.5" height="18" rx="1.5"></rect>', 'none', 18),
    viewCompact: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"></rect><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"></rect><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"></rect><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"></rect>', 'none', 18),
    viewList: svg('<rect x="3" y="4" width="5" height="6" rx="1"></rect><rect x="3" y="14" width="5" height="6" rx="1"></rect><path d="M11 6h10M11 9h6M11 16h10M11 19h6"></path>', 'none', 18),
    viewPosters: svg('<rect x="2.5" y="3" width="5" height="8" rx="1"></rect><rect x="9.5" y="3" width="5" height="8" rx="1"></rect><rect x="16.5" y="3" width="5" height="8" rx="1"></rect><rect x="2.5" y="13" width="5" height="8" rx="1"></rect><rect x="9.5" y="13" width="5" height="8" rx="1"></rect><rect x="16.5" y="13" width="5" height="8" rx="1"></rect>', 'none', 18),
    film: svg('<rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"></path>', 'none', 28),
    tabHome: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"></path>', 'none', 22),
    tabHeart: svg(heart, 'none', 22),
    tabEye: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>', 'none', 22),
    help: svg('<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"></path>', 'none', 20),
    info: svg('<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path>', 'none', 20),
    user: svg('<circle cx="12" cy="8" r="4"></circle><path d="M5 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1"></path>', 'none', 20),
    logout: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"></path>', 'none', 20),
    chevronRight: svg('<polyline points="9 6 15 12 9 18"></polyline>', 'none', 18),

    heartOutline: svg(heart),
    heartFilled: svg(heart, 'currentColor'),
    watched: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>'),
    watchedDone: svg('<polyline points="20 6 9 17 4 12"></polyline>'),
    sun: svg('<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path>', 'none', 18),
    moon: svg('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>', 'none', 18),
    play: svg('<polygon points="7 4 20 12 7 20 7 4"></polygon>', 'currentColor', 20),
    pause: svg('<rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect>', 'currentColor', 20),
    prev: svg('<polygon points="19 20 9 12 19 4 19 20"></polygon><line x1="5" y1="5" x2="5" y2="19"></line>', 'currentColor', 20),
    next: svg('<polygon points="5 4 15 12 5 20 5 4"></polygon><line x1="19" y1="5" x2="19" y2="19"></line>', 'currentColor', 20),
    eyeOpen: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>', 'none', 20),
    eyeClosed: svg(
        '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>',
        'none',
        20,
    ),
};
