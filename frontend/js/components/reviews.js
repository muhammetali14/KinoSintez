/**
 * Отзывы в окне фильма: форма «Ваш отзыв» (создать / изменить / удалить)
 * и список отзывов других пользователей со ссылками на их профили.
 */

import { api, mediaUrl } from '../api.js';
import { getCurrentUser, profileHref } from '../currentUser.js';
import { el } from '../dom.js';
import { showDialog } from './dialog.js';

const MAX_TEXT = 1000;
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatDate = (value) => dateFormat.format(new Date(value));

/** «Звёзды» только для показа: ★★★★★★★★☆☆ 8/10 */
export function starsView(rating) {
    const wrap = el('span', 'stars');
    wrap.setAttribute('aria-label', `Оценка ${rating} из 10`);
    for (let i = 1; i <= 10; i += 1) wrap.append(el('span', i <= rating ? 'star on' : 'star', '★'));
    wrap.append(el('b', 'stars-value', `${rating}/10`));
    return wrap;
}

/** Имя на сайте, а если его нет — логин. */
export const displayName = (user) => user.display_name || user.username;

/**
 * Аватарка: фото профиля или буква на цветном круге (цвет зависит от логина).
 * Кольцо вокруг — цвет палитры пользователя.
 * @param {{username: string, display_name?: string, avatar_url?: string, accent_color?: string}} user
 */
export function avatar(user, size = '') {
    const node = el('span', `avatar ${size}`.trim());
    const src = mediaUrl(user.avatar_url);
    if (src) {
        const img = el('img');
        img.src = src;
        img.alt = '';
        img.addEventListener('error', () => img.replaceWith(displayName(user)[0].toUpperCase()));
        node.append(img);
    } else {
        node.textContent = displayName(user)[0].toUpperCase();
    }
    const hue = [...user.username].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
    node.style.setProperty('--avatar-hue', hue);
    if (user.accent_color) {
        node.classList.add('has-ring');
        node.style.setProperty('--ring', user.accent_color);
    }
    node.setAttribute('aria-hidden', 'true');
    return node;
}

/** Имя автора: ссылка на профиль, если профиль открыт. */
export function authorName(author) {
    if (!author.is_public) {
        const name = el('span', 'review-author', displayName(author));
        name.title = 'Пользователь скрыл профиль';
        return name;
    }
    const link = el('a', 'review-author', displayName(author));
    link.href = profileHref(author.username);
    link.title = `@${author.username}`;
    return link;
}

function reviewCard(review, { own = false } = {}) {
    const card = el('article', own ? 'review is-own' : 'review');
    const head = el('div', 'review-head');
    const who = el('div', 'review-who');
    const meta = el('div', 'review-meta');
    meta.append(
        own ? el('span', 'review-author', 'Ваш отзыв') : authorName(review.author),
        el('span', 'review-date', formatDate(review.created_at) + (review.updated_at ? ' · изменён' : '')),
    );
    who.append(avatar(review.author), meta);
    head.append(who, starsView(review.rating));
    card.append(head);
    if (review.text) card.append(el('p', 'review-text', review.text));
    return card;
}

/** Форма с выбором оценки 1–10 и комментарием. */
function reviewForm({ initial, onSubmit, onCancel }) {
    const form = el('form', 'review-form');
    let rating = initial?.rating ?? 0;

    const label = el('div', 'review-form-label');
    const picker = el('div', 'star-picker');
    picker.setAttribute('role', 'radiogroup');
    picker.setAttribute('aria-label', 'Оценка от 1 до 10');
    const buttons = [];
    for (let i = 1; i <= 10; i += 1) {
        const star = el('button', 'star-btn', '★');
        star.type = 'button';
        star.dataset.value = i;
        star.setAttribute('role', 'radio');
        star.setAttribute('aria-label', `${i} из 10`);
        buttons.push(star);
        picker.append(star);
    }
    const paint = (value) => buttons.forEach((b, i) => b.classList.toggle('on', i < value));
    const update = () => {
        paint(rating);
        buttons.forEach((b, i) => b.setAttribute('aria-checked', String(i + 1 === rating)));
        label.textContent = rating ? `Ваша оценка: ${rating} из 10` : 'Поставьте оценку от 1 до 10';
    };
    picker.addEventListener('click', (event) => {
        const star = event.target.closest('.star-btn');
        if (!star) return;
        rating = Number(star.dataset.value);
        update();
    });
    picker.addEventListener('mouseover', (event) => {
        const star = event.target.closest('.star-btn');
        if (star) paint(Number(star.dataset.value));
    });
    picker.addEventListener('mouseleave', () => paint(rating));

    const textarea = el('textarea', 'review-textarea');
    textarea.rows = 3;
    textarea.maxLength = MAX_TEXT;
    textarea.placeholder = 'Комментарий — по желанию. Что понравилось, а что нет?';
    textarea.value = initial?.text ?? '';
    const counter = el('span', 'review-counter');
    const countText = () => {
        counter.textContent = `${textarea.value.length} / ${MAX_TEXT}`;
    };
    textarea.addEventListener('input', countText);

    const error = el('p', 'review-error');
    error.hidden = true;
    const actions = el('div', 'review-actions');
    if (onCancel) {
        const cancel = el('button', 'btn-outline', 'Отмена');
        cancel.type = 'button';
        cancel.addEventListener('click', onCancel);
        actions.append(cancel);
    }
    const submit = el('button', 'btn-submit review-submit', initial ? 'Сохранить' : 'Опубликовать');
    submit.type = 'submit';
    actions.append(submit);

    const footer = el('div', 'review-form-footer');
    footer.append(counter, actions);
    form.append(label, picker, textarea, error, footer);

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!rating) {
            error.textContent = 'Сначала поставьте оценку';
            error.hidden = false;
            return;
        }
        error.hidden = true;
        submit.disabled = true;
        try {
            await onSubmit({ rating, text: textarea.value.trim() || null });
        } catch (err) {
            if (err.status === 422 && err.message.includes('недопустимые слова')) {
                showDialog('Отзыв не отправлен', err.message);
            } else {
                error.textContent = err.message;
                error.hidden = false;
            }
        } finally {
            submit.disabled = false;
        }
    });

    update();
    countText();
    return form;
}

/**
 * Заполняет блок отзывов для фильма.
 * @param {HTMLElement} section — контейнер [data-reviews]
 * @param {object} movie
 * @param {() => void} onChange — вызывается после изменения отзывов (обновить оценку фильма)
 */
export async function renderReviews(section, movie, onChange, { guest = false } = {}) {
    const token = Symbol('render'); // окно могли открыть для другого фильма, пока шёл запрос
    section.dataset.render = String(movie.id);
    section.renderToken = token;

    const count = section.querySelector('[data-reviews-count]');
    const own = section.querySelector('[data-review-own]');
    const list = section.querySelector('[data-reviews-list]');
    own.replaceChildren(el('p', 'reviews-empty', 'Загрузка отзывов...'));
    list.replaceChildren();
    count.textContent = '';

    let me;
    let reviews;
    try {
        [me, reviews] = await Promise.all([guest ? null : getCurrentUser(), api.getReviews(movie.id)]);
    } catch (error) {
        if (section.renderToken === token) own.replaceChildren(el('p', 'reviews-empty', error.message));
        return;
    }
    if (section.renderToken !== token) return;

    const mine = me && reviews.find((review) => review.author.username === me.username);
    const others = reviews.filter((review) => review !== mine);
    count.textContent = reviews.length ? String(reviews.length) : '';

    const reload = () => {
        onChange?.();
        renderReviews(section, movie, onChange, { guest });
    };

    function showOwn() {
        if (guest) {
            const box = el('div', 'reviews-guest');
            const login = el('button', 'btn-outline', 'Войти');
            login.type = 'button';
            login.dataset.guestLogin = '';
            box.append(el('span', '', 'Чтобы оставить отзыв и оценку, войдите на сайт'), login);
            own.replaceChildren(box);
            return;
        }
        if (!mine) {
            own.replaceChildren(
                reviewForm({
                    onSubmit: async (data) => {
                        await api.addReview(movie.id, data);
                        reload();
                    },
                }),
            );
            return;
        }
        const card = reviewCard(mine, { own: true });
        const actions = el('div', 'review-own-actions');
        const edit = el('button', 'btn-outline', 'Изменить');
        edit.type = 'button';
        const remove = el('button', 'btn-outline danger', 'Удалить');
        remove.type = 'button';
        actions.append(edit, remove);
        card.append(actions);
        own.replaceChildren(card);

        edit.addEventListener('click', () => {
            own.replaceChildren(
                reviewForm({
                    initial: mine,
                    onSubmit: async (data) => {
                        await api.updateReview(mine.id, data);
                        reload();
                    },
                    onCancel: showOwn,
                }),
            );
        });
        remove.addEventListener('click', async () => {
            if (!confirm('Удалить ваш отзыв? Оценка тоже будет удалена.')) return;
            remove.disabled = true;
            try {
                await api.deleteReview(mine.id);
                reload();
            } catch (error) {
                remove.disabled = false;
                alert(error.message);
            }
        });
    }

    showOwn();
    list.replaceChildren(
        ...(others.length
            ? others.map((review) => reviewCard(review))
            : [el('p', 'reviews-empty', mine ? 'Других отзывов пока нет' : 'Отзывов пока нет — будьте первым!')]),
    );
}
