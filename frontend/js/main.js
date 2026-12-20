/** Точка входа: связывает модули и переключает экраны входа и приложения. */

import { initAuth, showAuthMessage } from './auth.js';
import { initModal } from './components/modal.js';
import { initBurger } from './nav.js';
import { startRouter } from './router.js';
import { clearSession, hasValidSession } from './session.js';

const authScreen = document.getElementById('auth-screen');
const app = document.getElementById('main-content');

function showApp() {
    authScreen.hidden = true;
    app.hidden = false;
    startRouter();
}

function showAuth() {
    app.hidden = true;
    authScreen.hidden = false;
}

if (location.protocol !== 'file:') {
    initModal();
    initBurger();
    initAuth({ onSuccess: showApp });

    document.getElementById('logout-btn').addEventListener('click', () => {
        clearSession();
        showAuth();
    });

    window.addEventListener('auth:expired', () => {
        showAuth();
        showAuthMessage('Сессия истекла. Войдите заново.');
    });

    if (hasValidSession()) showApp();
    else showAuth();
}
