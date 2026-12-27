// Adventure UI - Sistema de Interfaz de Juegos
const ADVENTURES_STORAGE_KEY = 'dd_adventures';

const searchInput = document.getElementById('adventureSearch');
const soloAdventuresGrid = document.getElementById('soloAdventuresGrid');
const groupAdventuresGrid = document.getElementById('groupAdventuresGrid');
const soloEmptyState = document.getElementById('soloEmptyState');
const groupEmptyState = document.getElementById('groupEmptyState');

let allAdventures = [];

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    loadAdventures();
    setupSearch();
    
    // Create adventure button
    const createBtn = document.getElementById('createAdventureBtn');
    if (createBtn) {
        createBtn.addEventListener('click', createNewAdventure);
    }
});

function setupSearch() {
    if (!searchInput) return;
    searchInput.addEventListener('input', () => renderAdventures());
}

// LocalStorage Functions
function getAdventures() {
    const data = localStorage.getItem(ADVENTURES_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
}

function saveAdventures(adventures) {
    localStorage.setItem(ADVENTURES_STORAGE_KEY, JSON.stringify(adventures));
}

// Load Adventures
function loadAdventures() {
    allAdventures = getAdventures();
    renderAdventures();
}

function getAdventureSection(adventure) {
    const type = (adventure.type || '').toLowerCase();
    if (type === 'solo' || type === 'solitario') return 'solo';
    if (type === 'group' || type === 'grupo') return 'group';
    if (Array.isArray(adventure.party) && adventure.party.length > 1) return 'group';
    return 'solo';
}

function matchesSearch(adventure, term) {
    if (!term) return true;
    const haystack = [
        adventure.title,
        adventure.description,
        adventure.category,
        String(adventure.level || ''),
        Array.isArray(adventure.tags) ? adventure.tags.join(' ') : ''
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return haystack.includes(term);
}

function renderAdventures() {
    const term = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();

    if (soloAdventuresGrid) soloAdventuresGrid.innerHTML = '';
    if (groupAdventuresGrid) groupAdventuresGrid.innerHTML = '';

    let soloCount = 0;
    let groupCount = 0;

    const filtered = allAdventures.filter(a => matchesSearch(a, term));

    filtered.forEach(adventure => {
        const section = getAdventureSection(adventure);
        const card = createAdventureCard(adventure, section);
        if (section === 'group') {
            groupCount++;
            if (groupAdventuresGrid) groupAdventuresGrid.appendChild(card);
        } else {
            soloCount++;
            if (soloAdventuresGrid) soloAdventuresGrid.appendChild(card);
        }
    });

    if (soloEmptyState) soloEmptyState.hidden = true;
    if (groupEmptyState) groupEmptyState.hidden = true;
}

// Create Adventure Card
function createAdventureCard(adventure, section) {
    const card = document.createElement('article');
    card.className = 'juego';

    // Lo escribió una persona en el editor: se escapa antes de mostrarlo
    const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const nodeCount = adventure.nodes ? adventure.nodes.length : 0;
    const cover = adventure.coverImage
        ? `<img src="${esc(adventure.coverImage)}" alt="" onerror="this.remove()">`
        : '';

    card.innerHTML = `
        ${cover}
        <div class="juego__cuerpo">
            <h3>${esc(adventure.title || adventure.id || 'Sin nombre')}</h3>
            <p>${esc(adventure.description || '')}</p>
            <ul class="juego__datos">
                <li>${esc(adventure.category || 'Aventura')}</li>
                <li>Nivel ${esc(adventure.level || 1)}</li>
                <li>${nodeCount} escenas</li>
                <li>${formatDate(adventure.createdAt)}</li>
            </ul>
            <div class="juego__botones">
                <button type="button" class="btn-primary play-btn">Jugar</button>
                <button type="button" class="btn-secondary edit-btn">Editar</button>
                <button type="button" class="btn-secondary delete-btn">Borrar</button>
            </div>
        </div>
    `;

    // Add event listeners
    const playBtn = card.querySelector('.play-btn');
    const editBtn = card.querySelector('.edit-btn');
    const deleteBtn = card.querySelector('.delete-btn');
    
    playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playAdventure(adventure.id);
    });
    
    editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        editAdventure(adventure.id);
    });
    
    deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteAdventure(adventure.id);
    });
    
    return card;
}

// Play Adventure
function playAdventure(adventureId) {
    const adventures = getAdventures();
    const adventure = adventures.find(a => a.id === adventureId);
    
    if (adventure) {
        localStorage.setItem('current_adventure', JSON.stringify(adventure));
        window.location.href = 'aventura-play.html';
    }
}

// Edit Adventure
function editAdventure(adventureId) {
    window.location.href = `aventura-editor.html?id=${adventureId}`;
}

// Create New Adventure
function createNewAdventure() {
    const newId = 'adv_' + Date.now().toString(36);
    const newAdventure = {
        id: newId,
        title: 'Nueva Aventura',
        description: 'Descripción de la aventura...',
        category: 'Fantasy',
        level: 1,
        players: 1,
        type: 'solo',
        status: 'draft',
        nodes: [],
        startNodeId: null,
        party: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    const adventures = getAdventures();
    adventures.push(newAdventure);
    saveAdventures(adventures);
    
    // Redirect to editor
    window.location.href = `aventura-editor.html?id=${newId}`;
}

// Delete Adventure
function deleteAdventure(adventureId) {
    if (!confirm('¿Estás seguro de eliminar esta aventura?')) return;
    
    const adventures = getAdventures();
    const filtered = adventures.filter(a => a.id !== adventureId);
    saveAdventures(filtered);
    loadAdventures();
}

// Format Date
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}
