/** Бургер-меню для мобильных экранов. */

const burger = document.getElementById('burger-btn');
const menu = document.getElementById('nav-links');

export function closeMenu() {
    menu.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
}

export function initBurger() {
    burger.addEventListener('click', (event) => {
        event.stopPropagation();
        const isOpen = menu.classList.toggle('open');
        burger.setAttribute('aria-expanded', String(isOpen));
    });
    document.addEventListener('click', (event) => {
        if (menu.classList.contains('open') && !menu.contains(event.target)) closeMenu();
    });
}
