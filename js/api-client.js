const API_BASE_URL = window.API_BASE_URL || 'http://localhost:3000/api';

class APIClient {
  constructor(baseURL) {
    this.baseURL = baseURL;
    this.token = localStorage.getItem('token');
    this.captureOAuthToken();
  }

  // Tras el login con Discord, el backend redirige con #token=... en el hash
  // (el hash no viaja al servidor ni queda en logs). Lo guardamos y limpiamos la URL.
  captureOAuthToken() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('token');
    if (token) {
      this.setToken(token);
      history.replaceState(null, '', window.location.pathname + window.location.search);
      // Volver a la página desde la que se pidió el login (solo mismo origen).
      const back = sessionStorage.getItem('postLoginReturn');
      sessionStorage.removeItem('postLoginReturn');
      if (back) {
        try {
          const u = new URL(back);
          if (u.origin === window.location.origin && u.href !== window.location.href) window.location.replace(u.href);
        } catch { /* URL inválida: nos quedamos acá */ }
      }
    }
  }

  isLoggedIn() {
    return Boolean(this.token);
  }

  loginWithDiscord() {
    sessionStorage.setItem('postLoginReturn', window.location.href);
    window.location.href = `${this.baseURL}/auth/discord`;
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
      localStorage.removeItem('criptaWorld');
    }
  }

  getHeaders() {
    const headers = {
      'Content-Type': 'application/json'
    };
    
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    
    return headers;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const config = {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...options.headers
      }
    };

    let response;
    try {
      response = await fetch(url, config);
    } catch {
      const err = new Error('No se pudo conectar con el servidor. Revisá tu conexión.');
      err.status = 0;
      throw err;
    }
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // Token vencido o revocado: lo descartamos para pedir login de nuevo.
      if (response.status === 401) this.setToken(null);
      const err = new Error(data.error || 'Error inesperado');
      err.status = response.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async patch(endpoint, data) {
    return this.request(endpoint, { method: 'PATCH', body: JSON.stringify(data) });
  }

  // ─── Personajes ───
  listCharacters(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.get(`/characters${qs ? `?${qs}` : ''}`);
  }
  getCharacter(ref) { return this.get(`/characters/${encodeURIComponent(ref)}`); }
  createCharacter(data) { return this.post('/characters', data); }
  updateCharacter(ref, data) { return this.patch(`/characters/${encodeURIComponent(ref)}`, data); }
  setPreparedSpell(ref, data) { return this.post(`/characters/${encodeURIComponent(ref)}/prepared`, data); }
  characterAction(ref, action, reason) {
    return this.post(`/characters/${encodeURIComponent(ref)}/${action}`, reason ? { reason } : {});
  }
  copyCharacter(ref) { return this.post(`/characters/${encodeURIComponent(ref)}/copy`, {}); }
  characterVersions(ref) { return this.get(`/characters/${encodeURIComponent(ref)}/versions`); }
  pendingCharacters() { return this.get('/characters/review/pending'); }

  // ─── Expediciones (se gestionan en Discord; la web solo hace cierres detallados) ───
  listExpeditions(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.get(`/expeditions${qs ? `?${qs}` : ''}`);
  }
  finishExpedition(id, data) { return this.post(`/expeditions/${encodeURIComponent(id)}/finish`, data); }

  // ─── Admin ───
  // Etapa 6: el servidor verifica en cada ruta que la cuenta sea ADMIN.
  adminQuery(params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    return qs ? `?${qs}` : '';
  }
  adminSummary() { return this.get('/admin/summary'); }
  adminUsers(q = '', role = '') { return this.get(`/admin/users${this.adminQuery({ q, role })}`); }
  adminLogout(id) { return this.post(`/admin/users/${encodeURIComponent(id)}/logout`, {}); }
  adminRoleHistory(id) { return this.get(`/admin/users/${encodeURIComponent(id)}/roles`); }
  adminSetRole(id, role, reason, confirmAdmin = false) {
    return this.put(`/admin/users/${encodeURIComponent(id)}/role`, { role, reason, confirmAdmin });
  }
  adminCampaigns(params = {}) { return this.get(`/admin/campaigns${this.adminQuery(params)}`); }
  adminDeleteCampaign(id, reason) {
    return this.request(`/admin/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ reason }) });
  }
  adminRestoreCampaign(id) { return this.post(`/admin/campaigns/${encodeURIComponent(id)}/restore`, {}); }
  adminCreatures(params = {}) { return this.get(`/admin/creatures${this.adminQuery(params)}`); }
  adminCreature(cref) { return this.get(`/admin/creatures/${encodeURIComponent(cref)}`); }
  adminCreateCreature(data) { return this.post('/admin/creatures', data); }
  adminPromoteCreature(ref, name) { return this.post('/admin/creatures/promote', { ref, name }); }
  adminUpdateCreature(cref, data) { return this.patch(`/admin/creatures/${encodeURIComponent(cref)}`, data); }
  adminDeleteCreature(cref) { return this.delete(`/admin/creatures/${encodeURIComponent(cref)}`); }
  adminAudit(params = {}) { return this.get(`/admin/audit${this.adminQuery(params)}`); }
  // Etapa 7: fuentes y licencias, revisión e historial de criaturas
  adminSources() { return this.get('/admin/sources'); }
  adminCreateSource(data) { return this.post('/admin/sources', data); }
  adminUpdateSource(id, data) { return this.patch(`/admin/sources/${encodeURIComponent(id)}`, data); }
  adminSourceStatus(id, status, reason) { return this.put(`/admin/sources/${encodeURIComponent(id)}/status`, { status, reason }); }
  adminReview(status = 'PENDING') { return this.get(`/admin/review${this.adminQuery({ status })}`); }
  adminReviewCreature(cref, status, note) { return this.post(`/admin/creatures/${encodeURIComponent(cref)}/review`, { status, note }); }
  adminCreatureVersions(cref) { return this.get(`/admin/creatures/${encodeURIComponent(cref)}/versions`); }
  adminRestoreCreatureVersion(cref, v) { return this.post(`/admin/creatures/${encodeURIComponent(cref)}/versions/${encodeURIComponent(v)}/restore`, {}); }
  books() { return this.get('/books'); }
  book(id) { return this.get(`/books/${encodeURIComponent(id)}`); }
  sharedBook(code) { return this.get(`/books/shared/${encodeURIComponent(code)}`); }
  myReview() { return this.get('/users/review'); }
  saveReview(data) { return this.put('/users/review', data); }
  adminReviews() { return this.get('/admin/reviews'); }
  adminBooks() { return this.get('/admin/books'); }
  adminBookStatus(id, status, reason) { return this.put(`/admin/books/${encodeURIComponent(id)}/status`, { status, reason }); }
  contentSources() { return this.get('/public/content-sources'); }

  async get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  }

  async post(endpoint, data) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async put(endpoint, data) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  }

  // Auth methods (Discord: usar loginWithDiscord)
  // ─── Cuenta por correo ───
  // El registro no abre sesión: la cuenta queda pendiente hasta confirmar el correo.
  registerEmail(name, email, password) {
    return this.post('/auth/register-email', { name, email, password });
  }

  async verifyEmail(token) {
    const r = await this.post('/auth/verify-email', { token });
    if (r.token) this.setToken(r.token);
    return r;
  }

  resendVerification(email) { return this.post('/auth/resend-verification', { email }); }
  forgotPassword(email) { return this.post('/auth/forgot-password', { email }); }

  async resetPassword(token, password) {
    const r = await this.post('/auth/reset-password', { token, password });
    if (r.token) this.setToken(r.token);
    return r;
  }

  async loginEmail(email, password) {
    const r = await this.post('/auth/login-email', { email, password });
    if (r.token) this.setToken(r.token);
    return r;
  }

  // Lleva a la página de cuenta y, al entrar, vuelve a donde estaba.
  goToLogin(tab = 'entrar') {
    sessionStorage.setItem('postLoginReturn', window.location.href);
    const inPages = window.location.pathname.includes('/pages/');
    window.location.href = `${inPages ? '' : 'pages/'}cuenta.html#${tab}`;
  }

  async getCurrentUser() {
    return this.get('/auth/me');
  }

  async updateProfile(username, avatar) {
    return this.put('/auth/profile', { username, avatar });
  }

  async updateSettings(settings) {
    return this.put('/auth/settings', settings);
  }

  async logout() {
    const response = await this.post('/auth/logout');
    this.setToken(null);
    return response;
  }

  // Matchmaking methods
  async createSearch(activityType, level, timezone, language) {
    return this.post('/matchmaking/search', { activityType, level, timezone, language });
  }

  async cancelSearch() {
    return this.delete('/matchmaking/search');
  }

  async getMySearch() {
    return this.get('/matchmaking/my-search');
  }

  async getActiveSearches(filters = {}) {
    const params = new URLSearchParams(filters);
    return this.get(`/matchmaking/active?${params}`);
  }

  async checkMatches() {
    return this.post('/matchmaking/check-matches');
  }

  // User methods
  async getNotifications() {
    return this.get('/users/notifications');
  }

  async markNotificationAsRead(id) {
    return this.put(`/users/notifications/${id}/read`);
  }

  async deleteNotification(id) {
    return this.delete(`/users/notifications/${id}`);
  }
}

const apiClient = new APIClient(API_BASE_URL);
