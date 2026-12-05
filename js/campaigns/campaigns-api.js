// Cliente de la API de campañas y mesa + conexión en tiempo real (socket.io servido por el backend).
// Todo permiso lo decide el servidor; acá solo se arman las llamadas.
(function () {
  const enc = encodeURIComponent;
  const base = (c) => `/campaigns/${enc(c)}`;

  const CampaignsApi = {
    list: () => apiClient.get('/campaigns'),
    create: (data) => apiClient.post('/campaigns', data),
    get: (c) => apiClient.get(base(c)),
    update: (c, data) => apiClient.patch(base(c), data),
    invitePreview: (code) => apiClient.get(`/campaigns/invite/${enc(code)}`),
    join: (code) => apiClient.post(`/campaigns/invite/${enc(code)}/join`, {}),
    createInvite: (c, data) => apiClient.post(`${base(c)}/invites`, data),
    revokeInvite: (c, id) => apiClient.delete(`${base(c)}/invites/${enc(id)}`),
    setMember: (c, userId, status) => apiClient.post(`${base(c)}/members/${enc(userId)}`, { status }),
    link: (c, character) => apiClient.post(`${base(c)}/characters`, { character }),
    review: (c, linkId, status) => apiClient.post(`${base(c)}/characters/${enc(linkId)}/review`, { status }),
    unlink: (c, linkId) => apiClient.delete(`${base(c)}/characters/${enc(linkId)}`),
    table: (c) => apiClient.get(`${base(c)}/table`),
    use: (c, linkId) => apiClient.post(`${base(c)}/characters/${enc(linkId)}/use`, {}),
    hp: (c, linkId, op, amount, reason) => apiClient.post(`${base(c)}/characters/${enc(linkId)}/hp`, { op, amount, reason }),
    conditions: (c, linkId, conditions) => apiClient.put(`${base(c)}/characters/${enc(linkId)}/conditions`, { conditions }),
    hands: (c, linkId, main, off) => apiClient.put(`${base(c)}/characters/${enc(linkId)}/hands`, { main, off }),
    history: (c, linkId) => apiClient.get(`${base(c)}/characters/${enc(linkId)}/history`),
    roll: (c, data) => apiClient.post(`${base(c)}/rolls`, data),
    console: (c, linkId) => apiClient.get(`${base(c)}/characters/${enc(linkId)}/console`),
    act: (c, linkId, data) => apiClient.post(`${base(c)}/characters/${enc(linkId)}/act`, data),
    rest: (c, linkId, type) => apiClient.post(`${base(c)}/characters/${enc(linkId)}/rest`, { type }),
    setResource: (c, linkId, data) => apiClient.put(`${base(c)}/characters/${enc(linkId)}/resources`, data),
    content: (c) => apiClient.get(`${base(c)}/content`),
    contentHistory: (c, type, id) => apiClient.get(`${base(c)}/content/${type}/${enc(id)}/history`),
    createTrait: (c, data) => apiClient.post(`${base(c)}/traits`, data),
    updateTrait: (c, id, data) => apiClient.patch(`${base(c)}/traits/${enc(id)}`, data),
    deleteTrait: (c, id) => apiClient.delete(`${base(c)}/traits/${enc(id)}`),
    createItem: (c, data) => apiClient.post(`${base(c)}/items`, data),
    updateItem: (c, id, data) => apiClient.patch(`${base(c)}/items/${enc(id)}`, data),
    deleteItem: (c, id) => apiClient.delete(`${base(c)}/items/${enc(id)}`),
    giveItem: (c, id, linkId, qty) => apiClient.post(`${base(c)}/items/${enc(id)}/give`, { linkId, qty }),
    takeItem: (c, id, entryId) => apiClient.post(`${base(c)}/items/${enc(id)}/take`, { entryId }),
    rolls: (c, before) => apiClient.get(`${base(c)}/rolls${before ? `?before=${enc(before)}` : ''}`),

    /**
     * Conecta el socket de la campaña. Devuelve { connected() } y llama a los handlers con los eventos.
     * Si socket.io no carga (red, bloqueo), la mesa sigue funcionando y refresca por intervalos.
     */
    connect(campaign, handlers) {
      const origin = String(apiClient.baseURL).replace(/\/api\/?$/, '');
      const state = { ok: false };
      const start = () => {
        if (!window.io) return;
        const socket = window.io(origin, { auth: { token: apiClient.token }, transports: ['websocket', 'polling'] });
        socket.on('connect', () => socket.emit('campaign:join', campaign, (r) => { state.ok = !!r?.ok; handlers.status?.(state.ok); }));
        socket.on('disconnect', () => { state.ok = false; handlers.status?.(false); });
        socket.on('roll:new', (p) => p.campaign === campaign && handlers.roll?.(p.roll));
        socket.on('table:update', (p) => p.campaign === campaign && handlers.table?.(p));
      };
      if (window.io) start();
      else {
        const s = document.createElement('script');
        s.src = `${origin}/socket.io/socket.io.js`;
        s.onload = start;
        s.onerror = () => handlers.status?.(false);
        document.head.appendChild(s);
      }
      return { connected: () => state.ok };
    }
  };

  window.CampaignsApi = CampaignsApi;
})();
