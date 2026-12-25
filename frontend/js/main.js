/** Точка входа: связывает модули и переключает экраны входа и приложения. */

import { initAuth, showAuthMessage } from './auth.js';
import { avatar, displayName } from './components/reviews.js';
import { initModal } from './components/modal.js';
import { getCurrentUser, profileHref, resetCurrentUser } from './currentUser.js';
import { el } from './dom.js';
import { initBurger } from './nav.js';
import { startRouter } from './router.js';
import { clearSession, hasValidSession } from './session.js';
import { initThemeToggle } from './theme.js';

const authScreen = document.getElementById('auth-screen');
const app = document.getElementById('main-content');

const profileLink = document.getElementById('profile-link');

/** Ссылка «мой профиль» в шапке: аватарка и имя. */
async function showProfileLink() {
    try {
        const me = await getCurrentUser();
        profileLink.href = profileHref(me.username);
        profileLink.title = 'Мой профиль';
        profileLink.replaceChildren(avatar(me, 'avatar-sm'), el('span', '', displayName(me)));
        profileLink.hidden = false;
        // Дублирующая ссылка в бургер-меню для телефона
        let mobile = document.getElementById('nav-profile-mobile');
        if (!mobile) {
            mobile = el('a', 'nav-profile-mobile');
            mobile.id = 'nav-profile-mobile';
            document.getElementById('nav-links').append(mobile);
        }
        mobile.href = profileLink.href;
        mobile.textContent = 'Мой профиль';
    } catch {
        profileLink.hidden = true;
    }
}

function showApp() {
    authScreen.hidden = true;
    app.hidden = false;
    startRouter();
    showProfileLink();
}

function showAuth() {
    app.hidden = true;
    authScreen.hidden = false;
}

if (location.protocol !== 'file:') {
    initModal();
    initBurger();
    initThemeToggle(document.getElementById('theme-btn'));
    initAuth({ onSuccess: showApp });

    document.getElementById('logout-btn').addEventListener('click', () => {
        clearSession();
        resetCurrentUser();
        profileLink.hidden = true;
        showAuth();
    });

    // Профиль отредактировали — обновляем аватарку и имя в шапке
    window.addEventListener('profile:updated', () => {
        resetCurrentUser();
        showProfileLink();
    });

    window.addEventListener('auth:expired', () => {
        resetCurrentUser();
        showAuth();
        showAuthMessage('Сессия истекла. Войдите заново.');
    });

    if (hasValidSession()) showApp();
    else showAuth();
}
