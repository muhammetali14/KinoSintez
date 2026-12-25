/**
 * Профиль пользователя (вариант «обложка сверху»): обложка, фото, имя, «о себе»,
 * любимые жанры и вкладки «Отзывы / Избранное / Просмотренные».
 * Цвета страницы берутся из палитры, которую выбрал владелец профиля.
 */

import { api, mediaUrl } from '../api.js';
import { openMovieModal } from '../components/modal.js';
import { createMovieCard } from '../components/movieCard.js';
import { openProfileEditor } from '../components/profileEditor.js';
import { avatar, displayName, formatDate, starsView } from '../components/reviews.js';
import { el, formatRating } from '../dom.js';
import { applyPalette } from '../palette.js';

// «с декабря 2026» — месяц в родительном падеже
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа',
    'сентября', 'октября', 'ноября', 'декабря'];
const since = (value) => {
    const date = new Date(value);
    return `На КиноСинтезе с ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

async function openMovie(movieId) {
    try {
        openMovieModal(await api.getMovie(movieId));
    } catch (error) {
        alert(error.message);
    }
}

function reviewItem(review) {
    const item = el('article', 'profile-review');
    const poster = el('button', 'profile-review-poster');
    poster.type = 'button';
    poster.dataset.movieId = review.movie.id;
    poster.setAttribute('aria-label', `Открыть «${review.movie.title}»`);
    const src = mediaUrl(review.movie.poster_url);
    if (src) {
        const img = el('img');
        img.src = src;
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', () => img.remove());
        poster.append(img);
    }
    const body = el('div', 'profile-review-body');
    const title = el('button', 'profile-review-title', `${review.movie.title} (${review.movie.release_year})`);
    title.type = 'button';
    title.dataset.movieId = review.movie.id;
    body.append(title, starsView(review.rating));
    if (review.text) body.append(el('p', 'review-text', review.text));
    body.append(el('span', 'review-date', formatDate(review.created_at) + (review.updated_at ? ' · изменён' : '')));
    item.append(poster, body);
    return item;
}

function fillPanel(panel, items, render, emptyText) {
    if (items === null) {
        // Раздел скрыт владельцем — сервер его не прислал
        panel.classList.add('is-hidden');
        panel.replaceChildren(el('p', 'profile-hidden', '🔒 Пользователь скрыл этот раздел'));
        return;
    }
    panel.classList.remove('is-hidden');
    panel.replaceChildren(...(items.length ? items.map(render) : [el('p', 'reviews-empty', emptyText)]));
}

/** Шапка профиля: обложка, фото, имя, подпись, «о себе», жанры. */
function renderHead(root, profile) {
    applyPalette(root.querySelector('[data-profile]') || root, profile.accent_color);

    const coverImg = root.querySelector('[data-cover-img]');
    const coverSrc = mediaUrl(profile.cover_url);
    coverImg.hidden = !coverSrc;
    if (coverSrc) coverImg.src = coverSrc;
    root.querySelector('[data-cover]').classList.toggle('is-empty', !coverSrc);

    root.querySelector('[data-avatar]').replaceChildren(avatar(profile, 'avatar-profile'));
    root.querySelector('[data-name]').textContent = displayName(profile);
    root.querySelector('[data-nick]').textContent = `@${profile.username}`;
    root.querySelector('[data-tagline]').textContent = profile.tagline ? ` · ${profile.tagline}` : '';
    const bio = root.querySelector('[data-bio]');
    bio.textContent = profile.bio || '';
    bio.hidden = !profile.bio;
    root.querySelector('[data-genres]').replaceChildren(
        ...profile.favorite_genres.map((genre) => el('span', 'profile-chip', genre)),
    );
    root.querySelector('[data-private-badge]').hidden = profile.is_public;
}

export async function initProfile(root, username) {
    const status = root.querySelector('[data-status]');
    let profile;
    try {
        profile = await api.getProfile(username);
    } catch (error) {
        status.textContent = error.status === 404 ? 'Такого пользователя нет' : error.message;
        status.classList.add('error');
        return;
    }
    status.hidden = true;
    root.querySelector('[data-content]').hidden = false;

    renderHead(root, profile);
    root.querySelector('[data-reviews-count]').textContent = profile.reviews_count;
    root.querySelector('[data-average]').textContent =
        profile.average_rating === null ? '—' : formatRating(profile.average_rating);
    root.querySelector('[data-since]').textContent = since(profile.created_at);
    if (profile.favorites) {
        root.querySelector('[data-favorites-stat]').hidden = false;
        root.querySelector('[data-favorites-count]').textContent = profile.favorites.length;
    }

    if (profile.is_owner) {
        const edit = root.querySelector('[data-edit]');
        edit.hidden = false;
        // onclick, а не addEventListener: после сохранения страница перерисовывается заново
        edit.onclick = async () => {
            const me = await api.me();
            openProfileEditor(me, () => {
                window.dispatchEvent(new CustomEvent('profile:updated'));
                initProfile(root, username); // перерисовать страницу с новыми данными
            });
        };
    }

    if (!profile.is_public && !profile.is_owner) {
        root.querySelector('[data-closed]').hidden = false;
        return;
    }

    const sections = root.querySelector('[data-sections]');
    sections.hidden = false;
    const panel = (name) => root.querySelector(`[data-panel="${name}"]`);
    fillPanel(panel('reviews'), profile.reviews, reviewItem, 'Отзывов пока нет');
    const movieCard = (movie) => createMovieCard(movie, { actions: false });
    fillPanel(panel('favorites'), profile.favorites, movieCard, 'Список пуст');
    fillPanel(panel('watched'), profile.watched, movieCard, 'Список пуст');

    if (sections.dataset.ready) return; // обработчики вешаем один раз
    sections.dataset.ready = 'true';
    sections.querySelector('[role="tablist"]').addEventListener('click', (event) => {
        const tab = event.target.closest('[data-tab]');
        if (!tab) return;
        sections.querySelectorAll('[data-tab]').forEach((button) => {
            const active = button === tab;
            button.classList.toggle('active', active);
            button.setAttribute('aria-selected', String(active));
        });
        sections.querySelectorAll('[data-panel]').forEach((p) => {
            p.hidden = p.dataset.panel !== tab.dataset.tab;
        });
    });
    sections.addEventListener('click', (event) => {
        const target = event.target.closest('[data-movie-id]');
        if (target) openMovie(Number(target.dataset.movieId));
    });
}
