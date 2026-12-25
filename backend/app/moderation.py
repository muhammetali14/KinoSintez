"""Проверка текста отзыва на нецензурную лексику.

Критиковать фильм можно («скучно», «худший фильм года»), материться — нет.
Проверяются целые слова, а не кусочки: иначе «употреблять» или «колебаться»
считались бы ругательствами. Фильтр по списку слов не идеален — его можно
обойти намеренной опечаткой, — но для учебного проекта это разумный уровень.
"""

import re

# Латинские буквы, похожие на русские, — частый способ обойти фильтр.
_LOOKALIKES = str.maketrans("aceopxyk", "асеорхук")
_WORD = re.compile(r"[a-zа-яё0-9]+")

# Корни, которые встречаются только в нецензурных словах (ищем внутри слова).
_ROOTS_ANYWHERE = ("хуй", "хуе", "хуё", "хуя", "хую", "хуи", "пизд", "залуп", "мудак", "мудил")
# Слова, в которых эти корни встречаются законно.
_ALLOWED = ("страху", "застрах", "перестрах")

# Начала нецензурных слов (ищем в начале слова).
_PREFIXES = (
    "еба",
    "ебу",
    "ебл",
    "ебн",
    "ебе",
    "еби",
    "ебо",
    "ёб",
    "заеб",
    "наеб",
    "выеб",
    "отъеб",
    "съеб",
    "проеб",
    "уеб",
    "доеб",
    "поеб",
    "разъеб",
    "долбоеб",
    "долбоёб",
    "бля",
    "пидор",
    "пидар",
    "гандон",
    "шлюх",
    "сучк",
    "сучар",
)
# Короткие слова, которые проверяем целиком (чтобы не задеть «сукно», «бляха»).
_EXACT = {"сука", "суки", "суку", "сукой"}
_PREFIX_EXCEPTIONS = ("бляха",)


def _normalize(text: str) -> list[str]:
    text = text.lower().replace("ё", "е").translate(_LOOKALIKES)
    return _WORD.findall(text)


_PREFIXES_NORM = tuple(p.replace("ё", "е") for p in _PREFIXES)
_ROOTS_NORM = tuple(r.replace("ё", "е") for r in _ROOTS_ANYWHERE)


def _is_bad(word: str) -> bool:
    if word in _EXACT:
        return True
    if any(root in word for root in _ROOTS_NORM) and not word.startswith(_ALLOWED):
        return True
    return word.startswith(_PREFIXES_NORM) and not word.startswith(_PREFIX_EXCEPTIONS)


def has_profanity(text: str | None) -> bool:
    """True, если в тексте есть нецензурное слово."""
    return bool(text) and any(_is_bad(word) for word in _normalize(text))
