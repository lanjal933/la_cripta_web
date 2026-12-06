// Panel admin: activar o desactivar libros de contenido (server/lib/sheet/books.js).
// La protección real está en la API (/api/admin/books exige rol ADMIN); esto solo es la interfaz.
(function () {
    const B = window.CriptaBooks;
    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const KIND = { srd: 'SRD', oficial: 'Oficial', terceros: 'Terceros', propio: 'Propio' };

    function setStatus(text, error) {
        const el = $('librosStatus');
        el.textContent = text || '';
        el.classList.toggle('is-error', !!error);
    }

    function list(label, items) {
        if (!items.length) return '';
        return `<details class="book-card__list"><summary>${label} (${items.length})</summary><p>${items.map(esc).join(' · ')}</p></details>`;
    }

    function render(books) {
        $('librosList').innerHTML = books.map((b) => {
            const c = b.contents || { races: [], classes: [], backgrounds: [], subclasses: [] };
            const empty = !c.races.length && !c.classes.length && !c.backgrounds.length && !c.subclasses.length;
            return `
            <article class="book-card ${b.enabled ? '' : 'is-off'}">
                <div class="book-card__head">
                    <div>
                        <h2>${esc(b.name)}</h2>
                        <span class="book-pill ${b.srd ? 'book-pill--srd' : ''}">${KIND[b.kind] || esc(b.kind)}${b.license ? ` · ${esc(b.license)}` : ''}</span>
                    </div>
                    <label class="book-switch">
                        <input type="checkbox" data-book="${esc(b.id)}" ${b.enabled ? 'checked' : ''} aria-label="Activar ${esc(b.name)}">
                        <span>${b.enabled ? 'Activado' : 'Desactivado'}</span>
                    </label>
                </div>
                ${b.note ? `<p class="book-card__note">${esc(b.note)}</p>` : ''}
                ${b.url ? `<p class="book-card__note"><a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">Ver el libro</a></p>` : ''}
                ${empty ? '<p class="book-card__note">Todavía no hay razas, clases, subclases ni trasfondos de este libro en el asistente.</p>' : ''}
                ${list('Razas', c.races)}${list('Clases', c.classes)}${list('Subclases', c.subclasses)}${list('Trasfondos', c.backgrounds)}
            </article>`;
        }).join('');
        $('librosList').querySelectorAll('[data-book]').forEach((input) => input.addEventListener('change', () => toggle(input)));
    }

    async function toggle(input) {
        const id = input.dataset.book;
        const name = B.byId[id]?.name || id;
        input.disabled = true;
        setStatus(`Guardando "${name}"…`);
        try {
            const books = await apiClient.request(`/admin/books/${encodeURIComponent(id)}`, {
                method: 'PUT', body: JSON.stringify({ enabled: input.checked })
            });
            render(books);
            setStatus(`"${name}" quedó ${input.checked ? 'activado' : 'desactivado'}.`);
        } catch (e) {
            input.checked = !input.checked;
            input.disabled = false;
            setStatus(e.status === 403 ? 'Tu cuenta no tiene rol de admin.' : `No se pudo guardar: ${e.message}`, true);
        }
    }

    async function init() {
        if (!localStorage.getItem('token')) {
            setStatus('Iniciá sesión con una cuenta admin para ver esta página.', true);
            return;
        }
        try {
            render(await apiClient.request('/admin/books'));
            setStatus('');
        } catch (e) {
            setStatus(e.status === 403 ? 'Tu cuenta no tiene rol de admin.' : `No se pudieron cargar los libros: ${e.message}`, true);
        }
    }

    document.addEventListener('DOMContentLoaded', init);
})();
