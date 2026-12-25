/**
 * Блок «Что я слушаю»: большой плеер «Сейчас играет» и список треков.
 *
 * Звук и обложки не хранятся на сайте: для каждого трека браузер находит
 * в iTunes Search API официальный 30-секундный отрывок и обложку.
 * Если отрывка нет, у трека остаётся ссылка «Слушать в Яндекс Музыке».
 */

import { el } from '../dom.js';
import { ICONS } from '../icons.js';

/** Мои треки — в порядке показа. */
export const TRACKS = [
    { title: 'my dear', artist: 'southiyd' },
    { title: 'Daylight', artist: 'David Kushner' },
    { title: 'Be Alright', artist: 'Dean Lewis' },
    { title: 'Way Too Self Aware', artist: 'Ian Asher' },
    { title: 'Godzilla', artist: 'Eminem, Juice WRLD' },
    { title: 'Low', artist: 'Flo Rida, T-Pain' },
];

const ITUNES_URL = 'https://itunes.apple.com/search';

const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '0:00';
    const s = Math.floor(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** JSONP — запасной путь, если браузер не пустил обычный запрос к iTunes. */
function jsonp(url) {
    return new Promise((resolve, reject) => {
        const name = `ksItunes${Math.random().toString(36).slice(2)}`;
        const script = document.createElement('script');
        const cleanup = () => {
            delete window[name];
            script.remove();
        };
        window[name] = (data) => {
            cleanup();
            resolve(data);
        };
        script.onerror = () => {
            cleanup();
            reject(new Error('iTunes недоступен'));
        };
        script.src = `${url}&callback=${name}`;
        document.head.append(script);
    });
}

async function searchItunes(track) {
    const params = new URLSearchParams({
        term: `${track.artist} ${track.title}`,
        media: 'music',
        entity: 'song',
        limit: '10',
    });
    const url = `${ITUNES_URL}?${params}`;
    let data;
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(String(response.status));
        data = await response.json();
    } catch {
        data = await jsonp(url);
    }
    const results = data?.results ?? [];
    const title = normalize(track.title);
    const artist = normalize(track.artist.split(',')[0]);
    // Сначала точное совпадение названия и исполнителя, затем любое с этим названием.
    return (
        results.find(
            (r) => normalize(r.trackName ?? '').startsWith(title) && normalize(r.artistName ?? '').includes(artist),
        ) ??
        results.find((r) => normalize(r.trackName ?? '').startsWith(title)) ??
        null
    );
}

const yandexSearch = (track) =>
    `https://music.yandex.ru/search?text=${encodeURIComponent(`${track.artist} ${track.title}`)}`;

export function initMusicPlayer(root) {
    const list = root.querySelector('[data-music-list]');
    const card = root.querySelector('[data-music-card]');
    const ui = {
        blur: card.querySelector('[data-music-blur]'),
        cover: card.querySelector('[data-music-cover]'),
        label: card.querySelector('[data-music-label]'),
        title: card.querySelector('[data-music-title]'),
        artist: card.querySelector('[data-music-artist]'),
        current: card.querySelector('[data-music-current]'),
        duration: card.querySelector('[data-music-duration]'),
        bar: card.querySelector('[data-music-bar]'),
        play: card.querySelector('[data-music-play]'),
        prev: card.querySelector('[data-music-prev]'),
        next: card.querySelector('[data-music-next]'),
        link: card.querySelector('[data-music-link]'),
    };

    ui.prev.innerHTML = ICONS.prev;
    ui.next.innerHTML = ICONS.next;

    const audio = new Audio();
    audio.preload = 'none';
    const state = { index: 0, tracks: TRACKS.map((t) => ({ ...t, preview: null, cover: null, url: null })) };

    // --- Список ----------------------------------------------------------
    const rows = state.tracks.map((track, index) => {
        const row = el('button', 'music-row');
        row.type = 'button';
        row.dataset.index = index;
        row.setAttribute('aria-label', `${track.title} — ${track.artist}`);
        const cover = el('span', 'music-thumb');
        const text = el('span', 'music-text');
        text.append(el('b', '', track.title), el('small', '', track.artist));
        row.append(el('span', 'music-num', String(index + 1)), cover, text);
        return row;
    });
    list.replaceChildren(...rows);

    function setThumb(index) {
        const track = state.tracks[index];
        const thumb = rows[index].querySelector('.music-thumb');
        if (track.cover) {
            const img = el('img');
            img.src = track.cover;
            img.alt = '';
            thumb.replaceChildren(img);
        }
        if (!track.preview) {
            rows[index].classList.add('no-preview');
            rows[index].title = 'Отрывка нет — откроется Яндекс Музыка';
        }
    }

    // --- Карточка «Сейчас играет» ---------------------------------------
    function renderCard() {
        const track = state.tracks[state.index];
        const playing = !audio.paused;
        ui.title.textContent = track.title;
        ui.artist.textContent = track.artist;
        ui.label.textContent = playing ? 'Сейчас играет' : 'Нажмите ▶, чтобы послушать';
        if (track.cover) {
            ui.cover.src = track.cover;
            ui.cover.hidden = false;
            ui.blur.style.backgroundImage = `url("${track.cover}")`;
        }
        ui.link.href = track.url || yandexSearch(track);
        ui.link.textContent = track.url ? 'Слушать полностью в Apple Music' : 'Слушать в Яндекс Музыке';
        ui.play.innerHTML = playing ? ICONS.pause : ICONS.play;
        ui.play.setAttribute('aria-label', playing ? 'Пауза' : 'Играть');
        card.classList.toggle('is-playing', playing);
        rows.forEach((row, i) => {
            const active = i === state.index;
            row.classList.toggle('is-active', active);
            row.classList.toggle('is-playing', active && playing);
            row.setAttribute('aria-current', active ? 'true' : 'false');
        });
    }

    function renderProgress() {
        const { currentTime, duration } = audio;
        const percent = duration ? (currentTime / duration) * 100 : 0;
        ui.bar.style.setProperty('--progress', `${percent}%`);
        ui.bar.setAttribute('aria-valuenow', String(Math.round(percent)));
        ui.current.textContent = formatTime(currentTime);
        ui.duration.textContent = formatTime(duration || 30);
    }

    // --- Управление ------------------------------------------------------
    function select(index, autoplay) {
        const track = state.tracks[index];
        if (!track.preview) {
            // Отрывка нет — открываем трек на Яндекс Музыке
            window.open(yandexSearch(track), '_blank', 'noopener');
            return;
        }
        if (index !== state.index || !audio.src) {
            state.index = index;
            audio.src = track.preview;
            renderProgress();
        }
        if (autoplay) audio.play().catch(() => renderCard());
        renderCard();
    }

    function toggle() {
        if (!audio.src) return select(state.index, true);
        if (audio.paused) audio.play().catch(() => renderCard());
        else audio.pause();
    }

    /** Ближайший трек с отрывком в направлении step (+1 / -1). */
    function step(direction) {
        const total = state.tracks.length;
        for (let k = 1; k <= total; k += 1) {
            const index = (state.index + direction * k + total) % total;
            if (state.tracks[index].preview) return select(index, true);
        }
    }

    list.addEventListener('click', (event) => {
        const row = event.target.closest('.music-row');
        if (!row) return;
        const index = Number(row.dataset.index);
        if (index === state.index && audio.src) toggle();
        else select(index, true);
    });
    ui.play.addEventListener('click', toggle);
    ui.prev.addEventListener('click', () => step(-1));
    ui.next.addEventListener('click', () => step(1));

    // Перемотка кликом и стрелками
    ui.bar.addEventListener('click', (event) => {
        if (!audio.duration) return;
        const rect = ui.bar.getBoundingClientRect();
        audio.currentTime = ((event.clientX - rect.left) / rect.width) * audio.duration;
    });
    ui.bar.addEventListener('keydown', (event) => {
        if (!audio.duration) return;
        if (event.key === 'ArrowRight') audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
        if (event.key === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
    });

    audio.addEventListener('play', renderCard);
    audio.addEventListener('pause', renderCard);
    audio.addEventListener('timeupdate', renderProgress);
    audio.addEventListener('loadedmetadata', renderProgress);
    audio.addEventListener('ended', () => step(1));

    // Ушли со страницы «Обо мне» — музыка останавливается
    window.addEventListener(
        'hashchange',
        () => {
            audio.pause();
            audio.removeAttribute('src');
        },
        { once: true },
    );

    renderCard();
    renderProgress();

    // --- Отрывки и обложки из iTunes ------------------------------------
    const lookups = state.tracks.map(async (track, index) => {
        try {
            const found = await searchItunes(track);
            if (found) {
                track.preview = found.previewUrl || null;
                track.cover = found.artworkUrl100?.replace('100x100', '600x600') || null;
                track.url = found.trackViewUrl || null;
            }
        } catch {
            /* iTunes недоступен — трек останется со ссылкой на Яндекс Музыку */
        }
        setThumb(index);
        if (index === state.index) renderCard();
    });

    // Когда всё загрузилось: если у первого трека нет отрывка, в карточку ставим первый с отрывком
    Promise.allSettled(lookups).then(() => {
        if (audio.src || state.tracks[state.index].preview) return;
        const first = state.tracks.findIndex((t) => t.preview);
        if (first !== -1) {
            state.index = first;
            renderCard();
        }
    });
}
