/**
 * Окно «Настройка фото»: рамка с уголками (обрезка), перетаскивание, масштаб,
 * поворот на 90° и режим «Вписать целиком» с заливкой пустых мест.
 *
 * Всё рисуется на <canvas> прямо в браузере; на сервер уходит уже обрезанная
 * картинка, а сервер, как и раньше, проверяет её и приводит к нужному размеру.
 *
 * openCropper(file, { kind: 'avatar' | 'cover', accent }) → Promise<File | null>
 */

import { el } from '../dom.js';

const SHAPES = {
    avatar: { ratio: 1, round: true, out: [800, 800], title: 'Настройка фото профиля', what: 'аватарку' },
    cover: { ratio: 16 / 5, round: false, out: [1600, 500], title: 'Настройка обложки', what: 'обложку' },
};
const FILLS = [
    ['blur', 'Размытое фото'],
    ['color', 'Цвет профиля'],
    ['black', 'Чёрный'],
    ['white', 'Белый'],
];
const MIN_FRAME = 60; // px — меньше рамку не сжать
const MARGIN = 20; // отступ рамки от краёв области при сбросе

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => resolve({ img, url });
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Не удалось открыть картинку'));
        };
        img.src = url; // браузер сам учитывает поворот из EXIF (фото с телефона)
    });
}

/** Маленькая копия картинки: растянутая обратно, она выглядит размытой (работает во всех браузерах). */
function blurSource(img) {
    const small = document.createElement('canvas');
    const k = 24 / Math.max(img.naturalWidth, img.naturalHeight);
    small.width = Math.max(1, Math.round(img.naturalWidth * k));
    small.height = Math.max(1, Math.round(img.naturalHeight * k));
    small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
    return small;
}

export function openCropper(file, { kind = 'avatar', accent = '#ef232b' } = {}) {
    return loadImage(file).then(
        ({ img, url }) =>
            new Promise((resolve) => {
                buildDialog(img, kind, accent, (result) => {
                    URL.revokeObjectURL(url);
                    resolve(result);
                });
            }),
    );
}

function buildDialog(img, kind, accent, done) {
    const shape = SHAPES[kind];
    const blurred = blurSource(img);
    const previous = document.activeElement;

    // --- Разметка -------------------------------------------------------
    const overlay = el('div', 'crop-overlay');
    const box = el('div', 'crop-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', shape.title);

    const stage = el('div', 'crop-stage');
    stage.tabIndex = 0;
    stage.setAttribute('aria-label', 'Область фото: стрелки — подвинуть, плюс и минус — масштаб');
    const canvas = el('canvas', 'crop-canvas');
    const frameEl = el('div', `crop-frame${shape.round ? ' round' : ''}`);
    if (!shape.round) frameEl.append(el('span', 'crop-grid'));
    else frameEl.append(el('span', 'crop-square'));
    ['tl', 'tr', 'bl', 'br'].forEach((corner) => {
        const handle = el('span', `crop-handle ${corner}`);
        handle.dataset.corner = corner;
        frameEl.append(handle);
    });
    const hint = el('span', 'crop-hint', '✥ Двигайте фото или рамку, тяните за уголки');
    stage.append(canvas, frameEl, hint);

    const slider = el('input', 'crop-zoom');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.setAttribute('aria-label', 'Масштаб');
    const fit = el('button', 'crop-tool', '⤢ Вписать целиком');
    fit.type = 'button';
    const left = el('button', 'crop-tool icon', '↺');
    left.type = 'button';
    left.title = 'Повернуть влево';
    const right = el('button', 'crop-tool icon', '↻');
    right.type = 'button';
    right.title = 'Повернуть вправо';
    const tools = el('div', 'crop-tools');
    tools.append(el('span', 'crop-label', 'Масштаб'), slider, fit, left, right);

    const fills = el('div', 'crop-fills');
    fills.append(el('span', 'crop-label', 'Пустые места:'));
    FILLS.forEach(([value, label]) => {
        const chip = el('button', 'crop-chip');
        chip.type = 'button';
        chip.dataset.fill = value;
        if (value === 'color') {
            const dot = el('i');
            dot.style.background = accent;
            chip.append(dot);
        }
        chip.append(label);
        fills.append(chip);
    });

    const previewCanvas = el('canvas', `crop-preview${shape.round ? ' round' : ''}`);
    const preview = el('div', 'crop-result');
    preview.append(previewCanvas, el('span', '', `Так будет выглядеть ${shape.what}`));

    const reset = el('button', 'btn-outline', 'Сбросить');
    reset.type = 'button';
    const cancel = el('button', 'btn-outline', 'Отмена');
    cancel.type = 'button';
    const apply = el('button', 'btn-submit crop-apply', 'Применить');
    apply.type = 'button';
    const right2 = el('div', 'crop-actions-right');
    right2.append(cancel, apply);
    const actions = el('div', 'crop-actions');
    actions.append(reset, right2);

    box.append(
        el('h3', '', shape.title),
        el('p', 'crop-sub', 'Перетащите фото, чтобы подвинуть. Тяните рамку за уголки, чтобы обрезать. Масштаб — ползунком или колёсиком мыши.'),
        stage,
        tools,
        fills,
        preview,
        actions,
    );
    overlay.append(box);
    document.body.append(overlay);

    // --- Состояние: всё в координатах области (CSS-пиксели) ----------------
    const state = {
        rotation: 0, // 0, 90, 180, 270
        scale: 1, // во сколько раз картинка больше/меньше своего натурального размера
        cx: 0, // центр картинки
        cy: 0,
        frame: { x: 0, y: 0, w: 0, h: 0 },
        fill: 'blur',
    };
    let stageW = 0;
    let stageH = 0;

    const rotatedSize = () => (state.rotation % 180 === 0
        ? [img.naturalWidth, img.naturalHeight]
        : [img.naturalHeight, img.naturalWidth]);

    /** Наибольшая рамка нужной формы внутри области. */
    function maxFrame(margin = MARGIN) {
        let w = stageW - margin * 2;
        let h = w / shape.ratio;
        if (h > stageH - margin * 2) {
            h = stageH - margin * 2;
            w = h * shape.ratio;
        }
        return { x: (stageW - w) / 2, y: (stageH - h) / 2, w, h };
    }

    // Пределы масштаба: от «вся картинка в половине рамки» до «в 6 раз крупнее, чем закрыть рамку»
    const coverScale = () => {
        const [w, h] = rotatedSize();
        return Math.max(state.frame.w / w, state.frame.h / h);
    };
    const containScale = () => {
        const [w, h] = rotatedSize();
        return Math.min(state.frame.w / w, state.frame.h / h);
    };
    const minScale = () => containScale() * 0.5;
    const maxScale = () => coverScale() * 6;

    function syncSlider() {
        const lo = Math.log(minScale());
        const hi = Math.log(maxScale());
        slider.value = String(Math.round(((Math.log(state.scale) - lo) / (hi - lo)) * 1000));
    }

    /** Масштаб вокруг точки (px, py), чтобы она осталась на месте. */
    function zoomTo(scale, px = state.frame.x + state.frame.w / 2, py = state.frame.y + state.frame.h / 2) {
        const next = Math.min(maxScale(), Math.max(minScale(), scale));
        const k = next / state.scale;
        state.cx = px + (state.cx - px) * k;
        state.cy = py + (state.cy - py) * k;
        state.scale = next;
        syncSlider();
        draw();
    }

    function resetAll() {
        state.rotation = 0;
        state.frame = maxFrame();
        state.scale = coverScale();
        state.cx = state.frame.x + state.frame.w / 2;
        state.cy = state.frame.y + state.frame.h / 2;
        syncSlider();
        draw();
    }

    function fitWhole() {
        state.frame = maxFrame();
        state.scale = containScale();
        state.cx = state.frame.x + state.frame.w / 2;
        state.cy = state.frame.y + state.frame.h / 2;
        syncSlider();
        draw();
    }

    function rotate(delta) {
        // Поворачиваем вокруг центра рамки и снова закрываем рамку картинкой
        state.rotation = (state.rotation + delta + 360) % 360;
        state.scale = coverScale();
        state.cx = state.frame.x + state.frame.w / 2;
        state.cy = state.frame.y + state.frame.h / 2;
        syncSlider();
        draw();
    }

    // --- Рисование (одна функция и для области, и для итоговой картинки) ---
    function paint(ctx, k, offsetX, offsetY) {
        const f = state.frame;
        ctx.save();
        ctx.scale(k, k);
        ctx.translate(-offsetX, -offsetY);

        // 1) заливка пустых мест внутри рамки
        ctx.save();
        ctx.beginPath();
        ctx.rect(f.x, f.y, f.w, f.h);
        ctx.clip();
        if (state.fill === 'blur') {
            const [w, h] = rotatedSize();
            const s = Math.max(f.w / w, f.h / h) * 1.15;
            drawImage(ctx, blurred, f.x + f.w / 2, f.y + f.h / 2, s * (img.naturalWidth / blurred.width));
            ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
            ctx.fillRect(f.x, f.y, f.w, f.h);
        } else {
            ctx.fillStyle = { color: accent, black: '#000000', white: '#ffffff' }[state.fill];
            ctx.fillRect(f.x, f.y, f.w, f.h);
        }
        ctx.restore();

        // 2) сама картинка
        drawImage(ctx, img, state.cx, state.cy, state.scale);
        ctx.restore();
    }

    function drawImage(ctx, source, cx, cy, scale) {
        const w = (source.naturalWidth || source.width) * scale;
        const h = (source.naturalHeight || source.height) * scale;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((state.rotation * Math.PI) / 180);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, -w / 2, -h / 2, w, h);
        ctx.restore();
    }

    let frameRequest = 0;
    function draw() {
        cancelAnimationFrame(frameRequest);
        frameRequest = requestAnimationFrame(() => {
            const dpr = window.devicePixelRatio || 1;
            const ctx = canvas.getContext('2d');
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            paint(ctx, dpr, 0, 0);

            const f = state.frame;
            Object.assign(frameEl.style, { left: `${f.x}px`, top: `${f.y}px`, width: `${f.w}px`, height: `${f.h}px` });

            const p = previewCanvas.getContext('2d');
            const pk = previewCanvas.width / f.w;
            p.setTransform(1, 0, 0, 1, 0, 0);
            p.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            paint(p, pk, f.x, f.y);
        });
    }

    function layout() {
        const rect = stage.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const oldW = stageW;
        stageW = rect.width;
        stageH = rect.height;
        canvas.width = Math.round(stageW * dpr);
        canvas.height = Math.round(stageH * dpr);
        const pw = shape.round ? 64 : 160;
        previewCanvas.width = pw * 2;
        previewCanvas.height = Math.round((pw / shape.ratio) * 2);
        if (!oldW) resetAll();
        else draw();
    }

    // --- Мышь и палец ---------------------------------------------------
    let drag = null;
    stage.addEventListener('pointerdown', (event) => {
        const rect = stage.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const corner = event.target.dataset?.corner;
        const f = state.frame;
        const insideFrame = x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h;
        let mode = 'image';
        if (corner) mode = corner;
        else if (insideFrame && event.target === frameEl && f.w < maxFrame(0).w - 1) mode = 'frame';
        drag = { mode, x, y, start: { ...f }, cx: state.cx, cy: state.cy };
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('dragging');
        hint.hidden = true;
        event.preventDefault();
    });

    stage.addEventListener('pointermove', (event) => {
        if (!drag) return;
        const rect = stage.getBoundingClientRect();
        const dx = event.clientX - rect.left - drag.x;
        const dy = event.clientY - rect.top - drag.y;
        const s = drag.start;
        if (drag.mode === 'image') {
            state.cx = drag.cx + dx;
            state.cy = drag.cy + dy;
        } else if (drag.mode === 'frame') {
            state.frame = {
                ...s,
                x: Math.min(stageW - s.w, Math.max(0, s.x + dx)),
                y: Math.min(stageH - s.h, Math.max(0, s.y + dy)),
            };
        } else {
            // Уголок: противоположный угол стоит на месте, форма рамки сохраняется
            const right = drag.mode.endsWith('r');
            const bottom = drag.mode.startsWith('b');
            const anchorX = right ? s.x : s.x + s.w;
            const anchorY = bottom ? s.y : s.y + s.h;
            const wantW = Math.max(Math.abs(s.w + (right ? dx : -dx)), Math.abs((s.h + (bottom ? dy : -dy)) * shape.ratio));
            const limitW = Math.min(right ? stageW - anchorX : anchorX, (bottom ? stageH - anchorY : anchorY) * shape.ratio);
            const w = Math.max(MIN_FRAME * Math.max(1, shape.ratio), Math.min(wantW, limitW));
            const h = w / shape.ratio;
            state.frame = { x: right ? anchorX : anchorX - w, y: bottom ? anchorY : anchorY - h, w, h };
            syncSlider();
        }
        draw();
    });

    const endDrag = () => {
        drag = null;
        stage.classList.remove('dragging');
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener(
        'wheel',
        (event) => {
            event.preventDefault();
            const rect = stage.getBoundingClientRect();
            zoomTo(state.scale * Math.exp(-event.deltaY * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
        },
        { passive: false },
    );

    stage.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? 20 : 5;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[event.key]) {
            state.cx += moves[event.key][0];
            state.cy += moves[event.key][1];
            draw();
        } else if (event.key === '+' || event.key === '=') zoomTo(state.scale * 1.1);
        else if (event.key === '-') zoomTo(state.scale / 1.1);
        else return;
        event.preventDefault();
    });

    slider.addEventListener('input', () => {
        const lo = Math.log(minScale());
        const hi = Math.log(maxScale());
        zoomTo(Math.exp(lo + (Number(slider.value) / 1000) * (hi - lo)));
    });
    fit.addEventListener('click', fitWhole);
    left.addEventListener('click', () => rotate(-90));
    right.addEventListener('click', () => rotate(90));
    reset.addEventListener('click', resetAll);

    function setFill(value) {
        state.fill = value;
        fills.querySelectorAll('[data-fill]').forEach((chip) => {
            const on = chip.dataset.fill === value;
            chip.classList.toggle('on', on);
            chip.setAttribute('aria-pressed', String(on));
        });
        draw();
    }
    fills.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-fill]');
        if (chip) setFill(chip.dataset.fill);
    });

    // --- Закрытие -------------------------------------------------------
    const observer = new ResizeObserver(layout);
    function close(result) {
        observer.disconnect();
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        previous?.focus?.();
        done(result);
    }
    function onKey(event) {
        if (event.key === 'Escape') {
            event.stopPropagation(); // не закрывать заодно окно редактирования профиля
            close(null);
        }
    }
    document.addEventListener('keydown', onKey, true);
    cancel.addEventListener('click', () => close(null));
    overlay.addEventListener('click', (event) => event.target === overlay && close(null));

    apply.addEventListener('click', () => {
        const [outW, outH] = shape.out;
        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const f = state.frame;
        paint(out.getContext('2d'), outW / f.w, f.x, f.y);
        apply.disabled = true;
        out.toBlob(
            (blob) => close(blob ? new File([blob], `${kind}.jpg`, { type: 'image/jpeg' }) : null),
            'image/jpeg',
            0.92,
        );
    });

    setFill('blur');
    observer.observe(stage);
    stage.focus();
}
