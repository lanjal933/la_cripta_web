/**
 * Admin Access System
 * El acceso admin lo decide el backend: el usuario tiene que haber iniciado
 * sesión con Discord y tener rol ADMIN. Ninguna contraseña vive en el cliente.
 *
 * Nota: esto solo oculta la interfaz. La protección real está en la API,
 * que valida el rol en cada endpoint sensible.
 */

const ADMIN_API_BASE = window.API_BASE_URL || (
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000/api'
        : 'https://your-backend-url.onrender.com/api'
);

// Devuelve true si el usuario logueado tiene rol ADMIN según el backend.
async function isAdminAuthenticated() {
    const token = localStorage.getItem('token');
    if (!token) return false;
    try {
        const res = await fetch(`${ADMIN_API_BASE}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return false;
        const user = await res.json();
        return user.role === 'ADMIN';
    } catch (e) {
        console.error('No se pudo verificar el acceso admin:', e);
        return false;
    }
}

// Abrir panel admin
async function openAdminPanel() {
    if (!localStorage.getItem('token')) {
        if (confirm('Necesitás iniciar sesión con Discord para entrar al panel. ¿Ir ahora?')) {
            window.location.href = `${ADMIN_API_BASE}/auth/discord`;
        }
        return;
    }
    if (await isAdminAuthenticated()) {
        window.location.href = 'admin-new.html';
    } else {
        alert('Tu cuenta no tiene permisos de administración.');
    }
}

// Cerrar sesión
function adminLogout() {
    localStorage.removeItem('token');
    alert('Sesión cerrada');
    window.location.href = 'index.html';
}

// Listener global para Ctrl+Alt+P
document.addEventListener('keydown', function(e) {
    if (e.ctrlKey && e.altKey && e.key === 'p') {
        e.preventDefault();
        openAdminPanel();
    }
});

window.openAdminPanel = openAdminPanel;
window.adminLogout = adminLogout;
window.isAdminAuthenticated = isAdminAuthenticated;
