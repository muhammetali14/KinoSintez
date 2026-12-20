/** Экран входа и регистрации. */

import { api } from './api.js';
import { DEMO_ACCOUNT } from './config.js';
import { ICONS } from './icons.js';
import { saveSession } from './session.js';

const screen = document.getElementById('auth-screen');
const loginForm = document.getElementById('form-login');
const registerForm = document.getElementById('form-register');

function setError(form, message) {
    form.querySelector('[data-form-error]').textContent = message || '';
}

function switchTab(name) {
    screen.querySelectorAll('[data-auth-tab]').forEach((tab) => {
        tab.classList.toggle('active', tab.dataset.authTab === name);
        tab.setAttribute('aria-selected', String(tab.dataset.authTab === name));
    });
    screen.querySelectorAll('[data-auth-form]').forEach((form) => {
        form.hidden = form.dataset.authForm !== name;
        setError(form, '');
    });
}

async function submit(form, action, onSuccess) {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    setError(form, 'Загрузка...');
    try {
        await action();
        form.reset();
        setError(form, '');
        onSuccess();
    } catch (error) {
        setError(form, error.message);
    } finally {
        button.disabled = false;
    }
}

async function login(username, password) {
    const { access_token: token } = await api.login(username, password);
    saveSession(token);
}

function initPasswordToggles() {
    screen.querySelectorAll('[data-toggle-password]').forEach((button) => {
        const input = document.getElementById(button.dataset.togglePassword);
        button.innerHTML = ICONS.eyeOpen;
        button.addEventListener('click', () => {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.innerHTML = show ? ICONS.eyeClosed : ICONS.eyeOpen;
            button.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
        });
    });
}

export function showAuthMessage(message) {
    switchTab('login');
    setError(loginForm, message);
}

export function initAuth({ onSuccess }) {
    screen.querySelectorAll('[data-auth-tab]').forEach((tab) => {
        tab.addEventListener('click', () => switchTab(tab.dataset.authTab));
    });
    initPasswordToggles();

    loginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const { username, password } = loginForm.elements;
        if (!username.value.trim() || !password.value) {
            setError(loginForm, 'Введите логин и пароль');
            return;
        }
        submit(loginForm, () => login(username.value.trim(), password.value), onSuccess);
    });

    loginForm.querySelector('[data-demo-login]').addEventListener('click', () => {
        submit(loginForm, () => login(DEMO_ACCOUNT.username, DEMO_ACCOUNT.password), onSuccess);
    });

    registerForm.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!registerForm.checkValidity()) {
            setError(registerForm, 'Логин — от 3 символов латиницей, пароль — от 8 символов, корректный email');
            return;
        }
        const { email, username, password } = registerForm.elements;
        const user = { email: email.value.trim(), username: username.value.trim(), password: password.value };
        submit(
            registerForm,
            async () => {
                await api.register(user);
                await login(user.username, user.password); // сразу входим после регистрации
            },
            onSuccess,
        );
    });
}
