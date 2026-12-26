  // --- Barra de notificações: retorno 12 meses -> OS -> WhatsApp ---
  function diasDesdeISO(isoDate) {
    if (!isoDate) return null;
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    const dt = new Date(y, m - 1, d);
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return Math.floor((hoje - dt) / 86400000);
  }

  function listarRetornos12Meses() {
    const porCliente = new Map();

    (db.orders || []).forEach(o => {
      if (!o.client || !o.date) return;
      const chave = o.client.trim().toLowerCase();
      const atual = porCliente.get(chave);
      if (!atual || o.date > atual.date) {
        porCliente.set(chave, { name: o.client.trim(), date: o.date, order: o });
      }
    });

    const pendentes = [];
    porCliente.forEach(item => {
      const dias = diasDesdeISO(item.date);
      if (dias !== null && dias >= 365) {
        pendentes.push({ ...item, dias });
      }
    });

    return pendentes.sort((a, b) => b.dias - a.dias);
  }

  function abrirOSDoRetorno(item) {
    goToPage('orders');
    const orderExistente = item.order || db.orders.find(o => (o.client || '').trim().toLowerCase() === item.name.toLowerCase());
    if (orderExistente) {
      openOrderModal(orderExistente);
      return;
    }
    const cli = db.clients.find(c => (c.name || '').trim().toLowerCase() === item.name.toLowerCase());
    openOrderModal({
      id: uid(),
      code: 'OS-' + String(db.orders.length + 101),
      client: item.name,
      address: cli ? [cli.address, cli.city].filter(Boolean).join(', ') : '',
      equipment: 'Revisão preventiva 12 meses',
      problem: 'Retorno automático após 12 meses do último atendimento.',
      value: 0,
      status: 'Orçamento',
      date: todayISO(),
      history: [],
      photos: []
    });
  }

  function renderNotifBar() {
    const bar = document.getElementById('notif-bar');
    if (!bar) return;

    const pendentes = listarRetornos12Meses();
    if (!pendentes.length) {
      bar.classList.add('oculto');
      bar.innerHTML = '';
      return;
    }

    const primeiro = pendentes[0];
    const extra = pendentes.length > 1 ? ` (+${pendentes.length - 1} cliente(s))` : '';

    bar.classList.remove('oculto');
    bar.innerHTML = `
      <div>
        🔔 <b>Retorno de 12 meses:</b> ${esc(primeiro.name)} (${primeiro.dias} dias desde ${fmtDate(primeiro.date)})${extra}
      </div>
      <div class="notif-bar-actions">
        <button type="button" class="btn-sm ok" id="btnNotifAbrirOS">Abrir OS</button>
        <button type="button" class="btn-sm" id="btnNotifFechar">✕</button>
      </div>
    `;

    document.getElementById('btnNotifAbrirOS').onclick = () => abrirOSDoRetorno(primeiro);
    document.getElementById('btnNotifFechar').onclick = () => bar.classList.add('oculto');
  }

  const _renderComNotif = render;
  render = function () {
    _renderComNotif();
    renderNotifBar();
  };

  renderNotifBar();
