/**
 * Окно «Редактирование профиля»: фото, обложка, имя, подпись, «о себе», жанры,
 * палитра и приватность. Справа — живой предпросмотр; сохраняется всё по кнопке.
 */

import { api, mediaUrl } from '../api.js';
import { PROFILE_GENRES } from '../config.js';
import { el } from '../dom.js';
import { DEFAULT_ACCENT, PALETTE_PRESETS, applyPalette, paletteVars } from '../palette.js';
import { showDialog } from './dialog.js';
import { openCropper } from './imageCropper.js';
import { avatar } from './reviews.js';

const MAX_GENRES = 5;
const LIMITS = { display_name: 50, tagline: 60, bio: 200 };

function field(label, control, hint) {
    // <label> только для полей ввода: внутри него клик по пустому месту «нажал» бы первую кнопку
    const isInput = control.matches('input, textarea');
    const wrap = el(isInput ? 'label' : 'div', 'pe-field');
    wrap.append(el('span', 'pe-label', label), control);
    if (hint) wrap.append(el('small', 'pe-hint', hint));
    return wrap;
}

function textInput(name, value, placeholder) {
    const input = el(name === 'bio' ? 'textarea' : 'input', 'pe-input');
    input.name = name;
    input.value = value || '';
    input.maxLength = LIMITS[name];
    input.placeholder = placeholder;
    if (name === 'bio') input.rows = 3;
    return input;
}

function switchRow(name, title, hint, checked) {
    const row = el('label', 'switch-row');
    const text = el('span');
    text.append(el('b', '', title), el('small', '', hint));
    const input = el('input', 'switch');
    input.type = 'checkbox';
    input.name = name;
    input.checked = checked;
    row.append(text, input);
    return row;
}

/** Блок загрузки картинки: превью + «Загрузить» / «Удалить». */
function imagePicker({ kind, current, onChange, getAccent }) {
    const box = el('div', `pe-image pe-image-${kind}`);
    const preview = el('div', 'pe-image-preview');
    const file = el('input');
    file.type = 'file';
    file.accept = 'image/jpeg,image/png,image/webp';
    file.hidden = true;
    const upload = el('button', 'btn-outline', 'Загрузить');
    upload.type = 'button';
    const remove = el('button', 'btn-outline', 'Удалить');
    remove.type = 'button';
    const buttons = el('div', 'pe-image-buttons');
    buttons.append(upload, remove);
    box.append(preview, buttons, file);

    let state = { src: mediaUrl(current), file: null, removed: false };
    const show = (notify = true) => {
        preview.replaceChildren();
        if (state.src) {
            const img = el('img');
            img.src = state.src;
            img.alt = '';
            preview.append(img);
        }
        remove.disabled = !state.src;
        if (notify) onChange(state);
    };
    upload.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
        const chosen = file.files[0];
        file.value = ''; // чтобы можно было выбрать тот же файл ещё раз
        if (!chosen) return;
        if (!/^image\/(jpeg|png|webp)$/.test(chosen.type)) {
            showDialog('Не тот формат', 'Подходят картинки JPG, PNG и WebP.');
            return;
        }
        if (chosen.size > 20 * 1024 * 1024) {
            showDialog('Файл слишком большой', 'Выберите картинку до 20 МБ.');
            return;
        }
        // Окно настройки: обрезка, масштаб, поворот. На сервер уйдёт уже готовая картинка.
        let cropped;
        try {
            cropped = await openCropper(chosen, { kind, accent: getAccent() });
        } catch (error) {
            showDialog('Не удалось открыть картинку', error.message);
            return;
        }
        if (!cropped) return; // нажали «Отмена»
        state = { src: URL.createObjectURL(cropped), file: cropped, removed: false };
        show();
    });
    remove.addEventListener('click', () => {
        state = { src: null, file: null, removed: true };
        file.value = '';
        show();
    });
    show(false); // при создании не зовём onChange: предпросмотр нарисуется позже
    return { node: box, get: () => state };
}

export function openProfileEditor(me, onSaved) {
    const previous = document.activeElement;
    const overlay = el('div', 'pe-overlay');
    const dialog = el('div', 'pe-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'pe-title');

    const draft = {
        display_name: me.display_name || '',
        tagline: me.tagline || '',
        bio: me.bio || '',
        accent_color: me.accent_color || DEFAULT_ACCENT,
        favorite_genres: [...me.favorite_genres],
    };

    // --- Левая колонка: форма -------------------------------------------
    const form = el('form', 'pe-form');
    const title = el('h2', '', 'Редактирование профиля');
    title.id = 'pe-title';
    form.append(title, el('p', 'pe-sub', 'Изменения видно справа сразу, сохраняются по кнопке.'));

    const preview = el('div', 'pe-preview-card');
    const getAccent = () => draft.accent_color;
    const avatarPicker = imagePicker({ kind: 'avatar', current: me.avatar_url, onChange: () => renderPreview(), getAccent });
    const coverPicker = imagePicker({ kind: 'cover', current: me.cover_url, onChange: () => renderPreview(), getAccent });
    form.append(
        field('Фото профиля', avatarPicker.node, 'JPG, PNG или WebP — после выбора можно обрезать, подвинуть и повернуть'),
        field('Обложка профиля', coverPicker.node, 'Широкая полоса 16 : 5 — нужную часть выберете в окне настройки'),
    );

    const nameInput = textInput('display_name', draft.display_name, me.username);
    const nick = el('input', 'pe-input');
    nick.value = `@${me.username}`;
    nick.disabled = true;
    const row = el('div', 'pe-row');
    row.append(
        field('Имя на сайте', nameInput),
        field('Ник', nick, 'Это логин для входа — его поменять нельзя'),
    );
    const taglineInput = textInput('tagline', draft.tagline, 'Например: b-boy, киноман, студент');
    const bioInput = textInput('bio', draft.bio, 'Пара слов о себе и о том, какое кино любите');
    const bioCounter = el('small', 'pe-hint');
    form.append(row, field('Подпись', taglineInput), field('О себе', bioInput), bioCounter);

    // Любимые жанры — до пяти
    const genres = el('div', 'pe-genres');
    PROFILE_GENRES.forEach((genre) => {
        const chip = el('button', 'pe-genre', genre);
        chip.type = 'button';
        chip.dataset.genre = genre;
        genres.append(chip);
    });
    const genresHint = el('small', 'pe-hint');
    form.append(field('Любимые жанры', genres), genresHint);

    // Палитра: готовые цвета + свой
    const swatches = el('div', 'pe-swatches');
    PALETTE_PRESETS.forEach(([name, color]) => {
        const swatch = el('button', 'pe-swatch');
        swatch.type = 'button';
        swatch.dataset.color = color;
        const vars = paletteVars(color);
        const dots = el('span', 'pe-dots');
        const a = el('i');
        a.style.background = vars['--p-neon'];
        const b = el('i', 'small');
        b.style.background = vars['--p-neon-2'];
        dots.append(a, b);
        swatch.append(dots, el('span', '', name));
        swatches.append(swatch);
    });
    const custom = el('label', 'pe-swatch pe-custom');
    const colorInput = el('input');
    colorInput.type = 'color';
    colorInput.value = draft.accent_color;
    custom.append(el('span', 'pe-dots rainbow'), el('span', '', 'Свой цвет'), colorInput);
    swatches.append(custom);
    form.append(
        field('Палитра профиля', swatches, 'Фон, кнопки и свечение подберутся под цвет сами. Слишком тёмный цвет подсветим, чтобы текст читался.'),
    );

    // Приватность
    const privacy = el('div', 'pe-privacy');
    privacy.append(
        switchRow('is_public', 'Открытый профиль', 'Другие видят «о себе», отзывы и могут открыть эту страницу', me.is_public),
        switchRow('show_favorites', 'Показывать избранное', 'Список «Моё избранное» в профиле', me.show_favorites),
        switchRow('show_watched', 'Показывать просмотренные', 'Список «Просмотренные» в профиле', me.show_watched),
    );
    form.append(field('Приватность', privacy));

    const error = el('p', 'review-error');
    error.hidden = true;
    const actions = el('div', 'pe-actions');
    const cancel = el('button', 'btn-outline', 'Отмена');
    cancel.type = 'button';
    const save = el('button', 'btn-submit pe-save', 'Сохранить');
    save.type = 'submit';
    actions.append(cancel, save);
    form.append(error, actions);

    // --- Правая колонка: предпросмотр -----------------------------------
    const aside = el('aside', 'pe-aside');
    aside.append(el('div', 'pe-preview-label', 'Предпросмотр'), preview);

    function renderPreview() {
        applyPalette(preview, draft.accent_color);
        const cover = el('div', 'pe-prev-cover');
        const coverSrc = coverPicker.get().src;
        if (coverSrc) {
            const img = el('img');
            img.src = coverSrc;
            img.alt = '';
            cover.append(img);
        } else cover.classList.add('is-empty');
        const fake = {
            username: me.username,
            display_name: draft.display_name,
            accent_color: draft.accent_color,
            avatar_url: null,
        };
        const ava = avatar(fake, 'avatar-preview');
        const avatarSrc = avatarPicker.get().src;
        if (avatarSrc) {
            const img = el('img');
            img.src = avatarSrc;
            img.alt = '';
            ava.replaceChildren(img);
        }
        const head = el('div', 'pe-prev-head');
        const names = el('div');
        names.append(
            el('b', 'pe-prev-name', draft.display_name || me.username),
            el('span', 'pe-prev-nick', `@${me.username}${draft.tagline ? ` · ${draft.tagline}` : ''}`),
        );
        head.append(ava, names);
        const body = el('div', 'pe-prev-body');
        if (draft.bio) body.append(el('p', 'pe-prev-bio', draft.bio));
        const chips = el('div', 'profile-genres');
        draft.favorite_genres.forEach((genre) => chips.append(el('span', 'profile-chip', genre)));
        body.append(chips);
        const button = el('span', 'profile-edit-btn', '✎ Редактировать профиль');
        body.append(button);
        preview.replaceChildren(cover, head, body);
    }

    function syncControls() {
        bioCounter.textContent = `${draft.bio.length} / ${LIMITS.bio}`;
        genres.querySelectorAll('.pe-genre').forEach((chip) => {
            const on = draft.favorite_genres.includes(chip.dataset.genre);
            chip.classList.toggle('on', on);
            chip.setAttribute('aria-pressed', String(on));
        });
        genresHint.textContent = `Выбрано ${draft.favorite_genres.length} из ${MAX_GENRES}`;
        let matched = false;
        swatches.querySelectorAll('.pe-swatch[data-color]').forEach((swatch) => {
            const on = swatch.dataset.color === draft.accent_color;
            matched ||= on;
            swatch.classList.toggle('on', on);
        });
        custom.classList.toggle('on', !matched);
        applyPalette(dialog, draft.accent_color);
        renderPreview();
    }

    [nameInput, taglineInput, bioInput].forEach((input) => {
        input.addEventListener('input', () => {
            draft[input.name] = input.value;
            syncControls();
        });
    });
    genres.addEventListener('click', (event) => {
        const chip = event.target.closest('.pe-genre');
        if (!chip) return;
        const genre = chip.dataset.genre;
        if (draft.favorite_genres.includes(genre)) {
            draft.favorite_genres = draft.favorite_genres.filter((g) => g !== genre);
        } else if (draft.favorite_genres.length < MAX_GENRES) {
            draft.favorite_genres.push(genre);
        }
        syncControls();
    });
    swatches.addEventListener('click', (event) => {
        const swatch = event.target.closest('.pe-swatch[data-color]');
        if (!swatch) return;
        draft.accent_color = swatch.dataset.color;
        colorInput.value = draft.accent_color;
        syncControls();
    });
    colorInput.addEventListener('input', () => {
        draft.accent_color = colorInput.value;
        syncControls();
    });

    // --- Закрытие и сохранение ------------------------------------------
    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        document.body.classList.remove('no-scroll');
        previous?.focus?.();
    };
    function onKey(event) {
        if (event.key === 'Escape' && !document.querySelector('.dialog-overlay, .crop-overlay')) {
            event.stopPropagation();
            close();
        }
    }
    cancel.addEventListener('click', close);
    overlay.addEventListener('click', (event) => event.target === overlay && close());
    document.addEventListener('keydown', onKey, true);

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        error.hidden = true;
        save.disabled = true;
        save.textContent = 'Сохраняем...';
        try {
            await api.updateProfile({
                display_name: draft.display_name,
                tagline: draft.tagline,
                bio: draft.bio,
                accent_color: draft.accent_color,
                favorite_genres: draft.favorite_genres,
            });
            const settings = {};
            privacy.querySelectorAll('input').forEach((input) => {
                settings[input.name] = input.checked;
            });
            await api.updatePrivacy(settings);
            for (const [kind, picker] of [['avatar', avatarPicker], ['cover', coverPicker]]) {
                const state = picker.get();
                if (state.file) await api.uploadImage(kind, state.file);
                else if (state.removed) await api.deleteImage(kind);
            }
            close();
            onSaved?.();
        } catch (err) {
            if (err.status === 422 && err.message.includes('недопустимые')) {
                showDialog('Профиль не сохранён', `${err.message}. Исправьте имя, подпись или «о себе».`);
            } else {
                error.textContent = err.message;
                error.hidden = false;
            }
        } finally {
            save.disabled = false;
            save.textContent = 'Сохранить';
        }
    });

    dialog.append(form, aside);
    overlay.append(dialog);
    document.body.append(overlay);
    document.body.classList.add('no-scroll');
    syncControls();
    nameInput.focus();
}
