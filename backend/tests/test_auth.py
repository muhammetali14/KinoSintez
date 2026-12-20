def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_register_success(client):
    response = client.post(
        "/register",
        json={"username": "new_user", "email": "New@Example.com", "password": "password1"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["username"] == "new_user"
    assert body["email"] == "new@example.com"
    assert "password_hash" not in body


def test_register_duplicate_username(client):
    data = {"username": "dup", "email": "dup1@example.com", "password": "password1"}
    client.post("/register", json=data)
    response = client.post("/register", json={**data, "email": "dup2@example.com"})
    assert response.status_code == 400
    assert response.json()["detail"] == "Пользователь уже существует"


def test_register_duplicate_email(client):
    client.post(
        "/register",
        json={"username": "mail1", "email": "same@example.com", "password": "password1"},
    )
    response = client.post(
        "/register",
        json={"username": "mail2", "email": "same@example.com", "password": "password1"},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Email уже зарегистрирован"


def test_register_validation(client):
    response = client.post(
        "/register", json={"username": "ab", "email": "not-an-email", "password": "123"}
    )
    assert response.status_code == 422


def test_login_wrong_password(client):
    response = client.post("/login", data={"username": "demo", "password": "wrong-pass"})
    assert response.status_code == 401


def test_demo_account_login(client):
    response = client.post("/login", data={"username": "demo", "password": "demo12345"})
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"


def test_me(client, auth):
    response = client.get("/me", headers=auth)
    assert response.status_code == 200
    assert response.json()["username"] == "tester"


def test_me_invalid_token(client):
    response = client.get("/me", headers={"Authorization": "Bearer broken"})
    assert response.status_code == 401
