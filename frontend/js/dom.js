/** Маленькие помощники для работы с DOM. */

/** Создаёт элемент; текст вставляется через textContent (защита от XSS). */
export function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
}

export function formatRating(value) {
    return value === null || value === undefined ? '—' : Number(value).toFixed(1);
}
