// pages/npcs.html: pestañas Buscar / Crear / Mis NPCs (#buscar, #crear, #mios; ?editar=NP-XXXXXX para editar).
(function () {
  const N = window.CriptaNpcs;
  const $ = (id) => document.getElementById(id);
  const mounted = {};
  let lists = {};

  function show(tab) {
    if (!['buscar', 'crear', 'mios'].includes(tab)) tab = 'buscar';
    document.querySelectorAll('[data-tab]').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.tab === tab)));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    if (mounted[tab]) return;
    mounted[tab] = true;
    if (tab === 'buscar') lists.all = N.mountList($('npcSearch'));
    if (tab === 'mios') lists.mine = N.mountList($('npcMine'), { mine: true });
    if (tab === 'crear') {
      N.mountCreator($('npcCreate'), {
        editRef: new URLSearchParams(location.search).get('editar'),
        onSaved: () => { lists.all?.reload(); lists.mine?.reload(); }
      });
    }
  }

  let started = false;
  async function start() {
    if (started) return;
    started = true;
    const me = await window.CriptaUI.getMe();
    if (!me) {
      $('npcLogin').hidden = false;
      document.querySelectorAll('[data-panel], .npc-tabs').forEach((el) => { el.hidden = true; });
      return;
    }
    N.setMe(me.user || me);
    show(location.hash.slice(1));
    window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  }
  document.addEventListener('cripta:gate', (e) => { if (e.detail.unlocked) start(); });
  document.addEventListener('DOMContentLoaded', () => { if (window.CriptaGate?.isUnlocked()) start(); });
})();
