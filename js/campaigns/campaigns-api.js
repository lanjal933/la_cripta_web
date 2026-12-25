// Cliente de la API de campañas y mesa + conexión en tiempo real (socket.io servido por el backend).
// Todo permiso lo decide el servidor; acá solo se arman las llamadas.
(function () {
  const enc = encodeURIComponent;
  const base = (c) => `/campaigns/${enc(c)}`;

  // Modo Cripta: el interruptor de la mesa guarda el código de la campaña en esta pestaña
  const post = (url, data) => apiClient.post(url, sessionStorage.getItem('criptaRoll') && url.includes(`/${sessionStorage.getItem('criptaRoll')}/`)
    ? { ...data, cripta: true } : data);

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
    portrait: (c, linkId, image) => post(`${base(c)}/characters/${enc(linkId)}/portrait`, { image }),
    history: (c, linkId) => apiClient.get(`${base(c)}/characters/${enc(linkId)}/history`),
    roll: (c, data) => post(`${base(c)}/rolls`, data),
    joint: (c, data) => post(`${base(c)}/joint`, data),
    say: (c, link, id) => post(`${base(c)}/characters/${enc(link)}/say`, { id }),
    saveActions: (c, link, data) => apiClient.put(`${base(c)}/characters/${enc(link)}/actions`, data),
    combatSave: (c, data) => post(`${base(c)}/combat/save`, data),
    voidRoll: (c, id) => post(`${base(c)}/rolls/${enc(id)}/void`, {}),
    deathSave: (c, linkId) => post(`${base(c)}/characters/${enc(linkId)}/death-save`, {}),
    console: (c, linkId) => apiClient.get(`${base(c)}/characters/${enc(linkId)}/console`),
    act: (c, linkId, data) => post(`${base(c)}/characters/${enc(linkId)}/act`, data),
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

    // Etapa 3 · combate
    combat: (c) => apiClient.get(`${base(c)}/combat`),
    combatCreate: (c, data) => post(`${base(c)}/combat`, data),
    combatAdd: (c, data) => post(`${base(c)}/combat/combatants`, data),
    combatEdit: (c, id, data) => apiClient.patch(`${base(c)}/combat/combatants/${enc(id)}`, data),
    combatRemove: (c, id, saved) => apiClient.delete(`${base(c)}/combat/combatants/${enc(id)}${saved ? `?encounter=${enc(saved)}` : ''}`),
    combatUse: (c, id) => post(`${base(c)}/combat/saved/${enc(id)}/use`, {}),
    combatDiscard: (c, id) => apiClient.delete(`${base(c)}/combat/saved/${enc(id)}`),
    combatInitiative: (c, id) => post(`${base(c)}/combat/combatants/${enc(id)}/initiative`, {}),
    combatStart: (c) => post(`${base(c)}/combat/start`, {}),
    combatOrder: (c, ids) => post(`${base(c)}/combat/order`, { ids }),
    combatTurn: (c, data) => post(`${base(c)}/combat/turn`, data),
    combatTurnUse: (c, id, data) => apiClient.put(`${base(c)}/combat/combatants/${enc(id)}/turn`, data),
    combatHp: (c, id, op, amount) => post(`${base(c)}/combat/combatants/${enc(id)}/hp`, { op, amount }),
    combatConditions: (c, id, conditions) => apiClient.put(`${base(c)}/combat/combatants/${enc(id)}/conditions`, { conditions }),
    combatReview: (c, id, data) => post(`${base(c)}/combat/actions/${enc(id)}/review`, data),
    combatEnd: (c) => post(`${base(c)}/combat/end`, {}),
    // Etapa 4 · Home y diario
    home: (c) => apiClient.get(`${base(c)}/home`),
    diary: (c, filters = {}) => {
      const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
      return apiClient.get(`${base(c)}/diary${q ? `?${q}` : ''}`);
    },
    diaryCreate: (c, data) => apiClient.post(`${base(c)}/diary`, data),
    diaryUpdate: (c, id, data) => apiClient.patch(`${base(c)}/diary/${enc(id)}`, data),
    diaryDelete: (c, id) => apiClient.delete(`${base(c)}/diary/${enc(id)}`),
    // Etapa 5 · herramientas del DM
    creatures: (c, filters = {}) => {
      const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '' && v != null)).toString();
      return apiClient.get(`${base(c)}/creatures${q ? `?${q}` : ''}`);
    },
    creature: (c, ref) => apiClient.get(`${base(c)}/creatures/${enc(ref)}`),
    creatureCreate: (c, data) => apiClient.post(`${base(c)}/creatures`, data),
    creatureDuplicate: (c, ref, name) => apiClient.post(`${base(c)}/creatures/${enc(ref)}/duplicate`, name ? { name } : {}),
    creatureUpdate: (c, ref, data) => apiClient.patch(`${base(c)}/creatures/${enc(ref)}`, data),
    creatureDelete: (c, ref) => apiClient.delete(`${base(c)}/creatures/${enc(ref)}`),
    creatureVersions: (c, ref) => apiClient.get(`${base(c)}/creatures/${enc(ref)}/versions`),
    creatureRestore: (c, ref, v) => apiClient.post(`${base(c)}/creatures/${enc(ref)}/versions/${enc(v)}/restore`, {}),
    combatRoll: (c, id, data) => post(`${base(c)}/combat/combatants/${enc(id)}/roll`, data),
    sessions: (c) => apiClient.get(`${base(c)}/sessions`),
    sessionStart: (c) => apiClient.post(`${base(c)}/sessions/start`, {}),
    sessionEnd: (c, summary) => apiClient.post(`${base(c)}/sessions/end`, { summary }),
    dmNotes: (c) => apiClient.get(`${base(c)}/dm-notes`),
    dmNoteCreate: (c, data) => apiClient.post(`${base(c)}/dm-notes`, data),
    dmNoteUpdate: (c, id, data) => apiClient.patch(`${base(c)}/dm-notes/${enc(id)}`, data),
    dmNoteDelete: (c, id) => apiClient.delete(`${base(c)}/dm-notes/${enc(id)}`),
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
        socket.on('fx', (p) => p.campaign === campaign && handlers.fx?.(p));
        socket.on('combat:update', (p) => p.campaign === campaign && handlers.combat?.(p));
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
