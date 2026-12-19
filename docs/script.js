document.addEventListener('DOMContentLoaded', () => {
    // --- ЭЛЕМЕНТЫ ИНТЕРФЕЙСА ---
    const authScreen = document.getElementById('auth-screen');
    const mainContent = document.getElementById('main-content');
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const formLogin = document.getElementById('form-login');
    const formRegister = document.getElementById('form-register');
    const loginError = document.getElementById('login-error');
    const regError = document.getElementById('reg-error');
    const logoutBtn = document.getElementById('logout-btn');
    const loadBtn = document.getElementById('load-btn');
    const loadFavBtn = document.getElementById('load-fav-btn');
    const container = document.getElementById('movie-container');
    const loadingText = document.getElementById('loading-text');
    const errorText = document.getElementById('error-text');
    const modal = document.getElementById('movie-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const filtersBar = document.getElementById('filters');
    const searchInput = document.getElementById('search-input');
    const genreSelect = document.getElementById('genre-select');
    const yearInput = document.getElementById('year-input');
    const applyFiltersBtn = document.getElementById('apply-filters-btn');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    const typeFiltersBar = document.getElementById('type-filters');
    const typeButtons = document.querySelectorAll('.type-btn');
    let currentType = '';
    const API_URL = 'http://localhost:8000';

    // --- SVG ИКОНКИ ДЛЯ КНОПОК ---
    const iconHeartOutline = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    const iconHeartFilled = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    const iconTrash = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;

    // --- ПРОВЕРКА АВТОРИЗАЦИИ ПРИ ЗАГРУЗКЕ ---
    function checkAuth() {
        const token = localStorage.getItem('access_token');
        const loginTime = localStorage.getItem('login_time');
        
        if (token && loginTime) {
            const threeDays = 3 * 24 * 60 * 60 * 1000;
            const timePassed = Date.now() - parseInt(loginTime);

            if (timePassed < threeDays) {
                authScreen.style.display = 'none';
                mainContent.style.display = 'flex';
                const hashView = location.hash.replace('#', '');
                const allowedViews = ['home', 'about', 'howto'];
                const initialView = allowedViews.includes(hashView) ? hashView : 'home';
                showView(initialView);
                return;
            } else {
                localStorage.removeItem('access_token');
                localStorage.removeItem('login_time');
            }
        }
        
        authScreen.style.display = 'flex';
        mainContent.style.display = 'none';
    }

    // --- ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК ВХОДА / РЕГИСТРАЦИИ ---
    tabLogin.addEventListener('click', () => {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        formLogin.style.display = 'block';
        formRegister.style.display = 'none';
        loginError.textContent = '';
    });

    tabRegister.addEventListener('click', () => {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        formRegister.style.display = 'block';
        formLogin.style.display = 'none';
        regError.textContent = '';
    });

    // --- ГЛАЗИК ДЛЯ ПАРОЛЯ ---
    window.togglePassword = (inputId, btnElement) => {
        const input = document.getElementById(inputId);
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        if (btnElement) {
            const eyeOpen = btnElement.querySelector('.icon-eye-open');
            const eyeClosed = btnElement.querySelector('.icon-eye-closed');
            if (eyeOpen && eyeClosed) {
                eyeOpen.style.display = isPassword ? 'none' : 'block';
                eyeClosed.style.display = isPassword ? 'block' : 'none';
            }
        }
    };

    // --- ОБРАБОТКА ВХОДА ---
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        loginError.textContent = 'Загрузка...';

        const formData = new URLSearchParams();
        formData.append('username', username);
        formData.append('password', password);

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) throw new Error('Неверный логин или пароль');
            
            const data = await response.json();
            localStorage.setItem('access_token', data.access_token);
            localStorage.setItem('login_time', Date.now());
            
            checkAuth();
        } catch (error) {
            loginError.textContent = error.message;
        }
    });

    // --- ОБРАБОТКА РЕГИСТРАЦИИ ---
    formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('reg-email').value;
        const username = document.getElementById('reg-username').value;
        const password = document.getElementById('reg-password').value;
        regError.textContent = 'Загрузка...';

        try {
            const response = await fetch(`${API_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, username, password })
            });

            if (!response.ok) throw new Error('Ошибка. Возможно, логин уже занят.');
            
            const loginFormData = new URLSearchParams();
            loginFormData.append('username', username);
            loginFormData.append('password', password);

            const loginResponse = await fetch(`${API_URL}/login`, {
                method: 'POST',
                body: loginFormData
            });

            if (!loginResponse.ok) throw new Error('Ошибка авто-входа');

            const loginData = await loginResponse.json();
            localStorage.setItem('access_token', loginData.access_token);
            localStorage.setItem('login_time', Date.now());

            checkAuth();
        } catch (error) {
            regError.textContent = error.message;
        }
    });

    // --- ВЫХОД ---
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('login_time');
        checkAuth();
    });

    // --- ПОДСВЕТКА АКТИВНОЙ ВКЛАДКИ ФИЛЬМОВ ---
    function setActiveFilter(activeBtn) {
        if (loadBtn) loadBtn.classList.remove('active');
        if (loadFavBtn) loadFavBtn.classList.remove('active');
        if (activeBtn) activeBtn.classList.add('active');
    }

    // --- ЗАГРУЗКА ВСЕХ ФИЛЬМОВ ---
    async function fetchMovies() {
    setActiveFilter(loadBtn);
    if (filtersBar) filtersBar.style.display = 'flex';
    if (typeFiltersBar) typeFiltersBar.style.display = 'flex';
    loadingText.style.display = 'block';
    errorText.style.display = 'none';
    container.innerHTML = '';
    if (loadBtn) loadBtn.disabled = true;
    if (loadFavBtn) loadFavBtn.disabled = true;

    const token = localStorage.getItem('access_token');
    let favoriteIds = new Set();

    try {
        if (token) {
            const favResponse = await fetch(`${API_URL}/favorites`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (favResponse.ok) {
                const favData = await favResponse.json();
                favData.forEach(fav => favoriteIds.add(fav.movie_id));
            }
        }

        const params = new URLSearchParams();
        if (searchInput && searchInput.value.trim()) params.append('search', searchInput.value.trim());
        if (genreSelect && genreSelect.value) params.append('genre', genreSelect.value);
        if (yearInput && yearInput.value) params.append('year', yearInput.value);
        if (currentType) params.append('type', currentType);

        const moviesUrl = params.toString()
            ? `${API_URL}/movies?${params.toString()}`
            : `${API_URL}/movies`;

        const response = await fetch(moviesUrl);
        if (!response.ok) throw new Error('Ошибка сервера: ' + response.status);
        const data = await response.json();

        if (data.length === 0) {
            container.innerHTML = '<div class="empty-state">Ничего не найдено. Попробуйте изменить фильтры.</div>';
            return;
        }

        data.forEach((movie) => {
            const card = document.createElement('div');
            card.className = 'movie-card';
            card.onclick = () => openModal(movie);

            const year = movie.release_year || '—';
            const rating = movie.rating ? Number(movie.rating).toFixed(1) : '—';
            const isFav = favoriteIds.has(movie.id);

            const btnClass = isFav ? 'btn-fav is-fav' : 'btn-fav';
            const btnContent = isFav
                ? `${iconHeartFilled} <span>В избранном</span>`
                : `${iconHeartOutline} <span>В избранное</span>`;

            card.innerHTML = `
                ${movie.poster_url ? `<img class="movie-poster" src="${movie.poster_url}" alt="${movie.title}" loading="lazy">` : ''}
                <div class="card-top">
                    <span class="movie-year">${year}</span>
                    <span class="movie-rating">★ ${rating}</span>
                </div>
                <h3 class="movie-title">${movie.title}</h3>
                <div class="card-footer">
                    <span class="movie-tag">${movie.type || 'Фильм'}</span>
                    <button type="button" class="${btnClass}" data-fav="${isFav}" onclick="event.stopPropagation(); toggleFavorite(${movie.id}, this)">
                        ${btnContent}
                    </button>
                </div>
            `;
            container.appendChild(card);
        });
    } catch (error) {
        errorText.style.display = 'block';
        errorText.textContent = 'Не удалось загрузить фильмы. Проверьте сервер.';
    } finally {
        loadingText.style.display = 'none';
        if (loadBtn) loadBtn.disabled = false;
        if (loadFavBtn) loadFavBtn.disabled = false;
    }
}
    
    if (loadBtn) loadBtn.addEventListener('click', fetchMovies);

    // --- ДОБАВЛЕНИЕ / УДАЛЕНИЕ ИЗ ИЗБРАННОГО ---
    window.toggleFavorite = async (movieId, btnElement) => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            alert("Вы не авторизованы! Войдите в систему.");
            return;
        }
        const isFav = btnElement.dataset.fav === "true";
        const originalHTML = btnElement.innerHTML;
        btnElement.innerHTML = `<span>...</span>`;
        btnElement.disabled = true;
        
        try {
            if (isFav) {
                const response = await fetch(`${API_URL}/favorites/${movieId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.status === 401) { handleUnauthorized(); return; }
                if (!response.ok) throw new Error('Ошибка при удалении');
                btnElement.dataset.fav = "false";
                btnElement.classList.remove('is-fav');
                btnElement.innerHTML = `${iconHeartOutline} <span>В избранное</span>`;
            } else {
                const response = await fetch(`${API_URL}/favorites`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ movie_id: movieId })
                });
                if (response.status === 401) { handleUnauthorized(); return; }
                if (!response.ok) throw new Error('Ошибка при добавлении');
                btnElement.dataset.fav = "true";
                btnElement.classList.add('is-fav');
                btnElement.innerHTML = `${iconHeartFilled} <span>В избранном</span>`;
            }
        } catch (error) {
            console.error(error);
            alert("Произошла ошибка. Проверьте соединение с сервером.");
            btnElement.innerHTML = originalHTML;
        } finally {
            btnElement.disabled = false;
        }
    };

    // --- ЗАГРУЗКА ИЗБРАННОГО ---
    async function fetchFavorites() {
        setActiveFilter(loadFavBtn);
        if (filtersBar) filtersBar.style.display = 'none';
        if (typeFiltersBar) typeFiltersBar.style.display = 'none';
        loadingText.style.display = 'block';
        errorText.style.display = 'none';
        container.innerHTML = '';
        if (loadBtn) loadBtn.disabled = true;
        if (loadFavBtn) loadFavBtn.disabled = true;
        
        const token = localStorage.getItem('access_token');
        if (!token) {
            alert("Войдите в систему!");
            loadingText.style.display = 'none';
            if (loadBtn) loadBtn.disabled = false;
            if (loadFavBtn) loadFavBtn.disabled = false;
            return;
}
        
        try {
            const response = await fetch(`${API_URL}/favorites`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401) { handleUnauthorized(); return; }
            if (!response.ok) throw new Error('Ошибка сервера');
            const data = await response.json();
            
            if (data.length === 0) {
                container.innerHTML = '<div class="empty-state">У вас пока нет избранных фильмов</div>';
                return;
}
            
            data.forEach((fav) => {
                const movie = fav.movie;
                const card = document.createElement('div');
                card.className = 'movie-card';
                card.onclick = () => openModal(movie);
                
                const year = movie.release_year || '—';
                const rating = movie.rating ? Number(movie.rating).toFixed(1) : '—';
                
                card.innerHTML = `
                    ${movie.poster_url ? `<img class="movie-poster" src="${movie.poster_url}" alt="${movie.title}" loading="lazy">` : ''}
                    <div class="card-top">
                        <span class="movie-year">${year}</span>
                        <span class="movie-rating">★ ${rating}</span>
                    </div>
                    <h3 class="movie-title">${movie.title}</h3>
                    <div class="card-footer">
                        <span class="movie-tag is-fav-tag">В избранном</span>
                        <button type="button" class="btn-fav btn-remove" onclick="event.stopPropagation(); removeFromFavorites(${movie.id}, this)">
                            ${iconTrash} <span>Удалить</span>
                        </button>
                    </div>
                `;
                container.appendChild(card);
            });
        } catch (error) {
            errorText.style.display = 'block';
            errorText.textContent = 'Не удалось загрузить избранное.';
        } finally {
            loadingText.style.display = 'none';
            if (loadBtn) loadBtn.disabled = false;
            if (loadFavBtn) loadFavBtn.disabled = false;
        }
    }
    
    if (loadFavBtn) loadFavBtn.addEventListener('click', fetchFavorites);

    // --- УДАЛЕНИЕ ИЗ ВКЛАДКИ ИЗБРАННОГО ---
    window.removeFromFavorites = async (movieId, btnElement) => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            alert("Вы не авторизованы!");
            return;
        }
        
        btnElement.innerHTML = `<span>...</span>`;
        btnElement.disabled = true;
        
        try {
            const response = await fetch(`${API_URL}/favorites/${movieId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.status === 401) { handleUnauthorized(); return; }
            if (!response.ok) throw new Error('Ошибка при удалении');
            
            btnElement.closest('.movie-card').remove();
            if (container.children.length === 0) {
                container.innerHTML = '<div class="empty-state">У вас пока нет избранных фильмов</div>';
            }
        } catch (error) {
            console.error(error);
            alert("Не удалось удалить фильм. Попробуйте еще раз.");
            btnElement.innerHTML = `${iconTrash} <span>Удалить</span>`;
            btnElement.disabled = false;
        }
    };

    // --- ОТКРЫТИЕ МОДАЛЬНОГО ОКНА ---
    function openModal(movie) {
        document.getElementById('modal-title').textContent = movie.title;
        const posterImg = document.getElementById('modal-poster');
        if (movie.poster_url) {
            posterImg.src = movie.poster_url;
            posterImg.alt = movie.title;
            posterImg.style.display = 'block';
        } else {
            posterImg.style.display = 'none';
        }
        document.getElementById('modal-year').textContent = movie.release_year || 'Год не указан';
        document.getElementById('modal-duration').textContent = movie.duration_minutes ? movie.duration_minutes + ' мин' : '—';
        document.getElementById('modal-genre').textContent = movie.genre || 'Жанр не указан';
        document.getElementById('modal-rating').textContent = movie.rating ? Number(movie.rating).toFixed(1) : '—';
        document.getElementById('modal-imdb').textContent = movie.imdb_rating ? Number(movie.imdb_rating).toFixed(1) : '—';
        document.getElementById('modal-actors').textContent = movie.actors || 'Информация отсутствует';
        document.getElementById('modal-description').textContent = movie.description || 'Описание отсутствует';
        
            // Ссылки на IMDb и Кинопоиск (поиск по названию)
        const query = encodeURIComponent(movie.title);
        const imdbUrl = `https://www.imdb.com/find/?q=${query}`;
        const kpUrl = `https://www.kinopoisk.ru/index.php?kp_query=${query}`;

        const imdbBadge = document.getElementById('modal-imdb-link');
        const kpBadge = document.getElementById('modal-kinopoisk-link');
        const imdbBottom = document.getElementById('modal-imdb-link-bottom');
        const kpBottom = document.getElementById('modal-kp-link-bottom');

        if (imdbBadge) imdbBadge.href = imdbUrl;
        if (kpBadge) kpBadge.href = kpUrl;
        if (imdbBottom) imdbBottom.href = imdbUrl;
        if (kpBottom) kpBottom.href = kpUrl;
        modal.style.display = 'flex';
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });
    }
    
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });
    }
function handleUnauthorized() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('login_time');
    alert('Сессия истекла. Войдите заново.');
    checkAuth();
}
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
            modal.style.display = 'none';
        }
    });

        if (applyFiltersBtn) {
        applyFiltersBtn.addEventListener('click', fetchMovies);
    }

    if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        if (genreSelect) genreSelect.value = '';
        if (yearInput) yearInput.value = '';
        currentType = '';
        typeButtons.forEach(b => b.classList.remove('active'));
        const allBtn = document.querySelector('.type-btn[data-type=""]');
        if (allBtn) allBtn.classList.add('active');
        fetchMovies();
    });
}

    if (searchInput) {
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                fetchMovies();
            }
        });
    }

        typeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            typeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentType = btn.dataset.type;
            fetchMovies();
        });
    });

        // --- ПЕРЕКЛЮЧЕНИЕ РАЗДЕЛОВ (SPA) ---
    const navLinks = document.querySelectorAll('.nav-links a[data-view]');
    const viewSections = document.querySelectorAll('[data-view-section]');

    function showView(viewName) {
        viewSections.forEach(section => {
            if (section.dataset.viewSection === viewName) {
                section.classList.add('is-active');
            } else {
                section.classList.remove('is-active');
            }
        });
        navLinks.forEach(link => {
            if (link.dataset.view === viewName) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
        if (viewName === 'home') {
            fetchMovies();
        }
    }

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const view = link.dataset.view;
            if (location.hash !== '#' + view) {
                location.hash = view;
            } else {
                showView(view);
            }
        });
    });

        window.addEventListener('hashchange', () => {
        const view = location.hash.replace('#', '') || 'home';
        const allowedViews = ['home', 'about', 'howto'];
        showView(allowedViews.includes(view) ? view : 'home');
    });

        // --- БУРГЕР-МЕНЮ ---
    const burgerBtn = document.getElementById('burger-btn');
    const navLinksEl = document.getElementById('nav-links');

    if (burgerBtn && navLinksEl) {
        burgerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            navLinksEl.classList.toggle('open');
        });

        // Закрываем меню при клике по ссылке
        navLinksEl.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinksEl.classList.remove('open');
            });
        });

        // Закрываем меню при клике вне его
        document.addEventListener('click', (e) => {
            if (navLinksEl.classList.contains('open')
                && !navLinksEl.contains(e.target)
                && e.target !== burgerBtn) {
                navLinksEl.classList.remove('open');
            }
        });
    }

    checkAuth();
});

    