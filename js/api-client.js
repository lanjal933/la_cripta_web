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
    }
  }

  loginWithDiscord() {
    window.location.href = `${this.baseURL}/auth/discord`;
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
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

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Request failed');
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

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
  async registerEmail(email, password, username) {
    const response = await this.post('/auth/register-email', { email, password, username });
    if (response.token) {
      this.setToken(response.token);
    }
    return response;
  }

  async loginEmail(email, password) {
    const response = await this.post('/auth/login-email', { email, password });
    if (response.token) {
      this.setToken(response.token);
    }
    return response;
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
