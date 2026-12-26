(() => {
  const STORE_KEY = 'brendo_refrigeracao_v1';
  const GASTOS_KEY = 'br_gastos_frota_v1';

  const defaultData = {
    clients: [],
    orders: [],
    agenda: [],
    finance: [],
    stock: []
  };

  let db = loadDB();
  let currentPage = 'dashboard';
  let searchTerm = '';

  // Estado da Agenda estilo Google Agenda
  let calView = 'day'; // 'day' | 'week'
  let calAnchor = todayISO();

  const titles = {
    dashboard: 'Painel',
    clients: 'Clientes',
    orders: 'Ordens de serviço',
    agenda: 'Agenda',
    finance: 'Financeiro',
    stock: 'Estoque',
    assistant: 'Assistente IA'
  };

  const LABELS_CAT = {
    gasolina: 'Gasolina',
    pecas: 'Peças',
    alimentacao: 'Alimentação',
    reparo_frota: 'Reparos em veículo de frota'
  };

  function cloneDefaultData() {
    return {
      clients: [],
      orders: [],
      agenda: [],
      finance: [],
      stock: []
    };
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysISO(iso, delta) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function startOfWeekISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dow = dt.getDay(); // 0 = dom
    return addDaysISO(iso, -dow);
  }

  function parseDateLocal(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  // Utils
  function loadDB() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return cloneDefaultData();
      const parsed = JSON.parse(raw);
      return {
        ...cloneDefaultData(),
        ...(parsed && typeof parsed === 'object' ? parsed : {})
      };
    } catch {
      return cloneDefaultData();
    }
  }

  function saveDB() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(db));
    } catch {
      toast('Memória cheia! Remova fotos antigas ou faça backup.');
    }
  }

  function loadGastos() {
    try {
      const raw = localStorage.getItem(GASTOS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveGastos(list) {
    try {
      localStorage.setItem(GASTOS_KEY, JSON.stringify(list));
    } catch {
      toast('Não foi possível salvar os gastos da frota.');
    }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function brl(v) {
    return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function fmtDate(d) {
    if (!d) return '-';
    const [y, m, day] = d.split('-');
    return day ? `${day}/${m}/${y}` : d;
  }

  function nowLabel() {
    return new Date().toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function mapsUrl(addr) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
  }

  function whatsappUrl(phone, text = '') {
    const digits = String(phone || '').replace(/\D/g, '');
    const fone = digits ? (digits.startsWith('55') ? digits : '55' + digits) : '';
    const query = text ? `?text=${encodeURIComponent(text)}` : '';
    return fone ? `https://wa.me/${fone}${query}` : `https://wa.me/${query}`;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  function safeImageSrc(src) {
    if (typeof src !== 'string') return '';
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(src) ? src : '';
  }

  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function statusBadge(st) {
    const map = {
      'Orçamento': 'b-orcamento',
      'Em andamento': 'b-andamento',
      'Aguardando peça': 'b-peca',
      'Concluído': 'b-concluido',
      'Cancelado': 'b-cancelado'
    };
    return `<span class="badge ${map[st] || 'b-orcamento'}">${esc(st)}</span>`;
  }

  function statusEventClass(st) {
    if (st === 'Em andamento') return 'st-andamento';
    if (st === 'Aguardando peça') return 'st-peca';
    if (st === 'Concluído') return 'st-concluido';
    return '';
  }

  function compressImage(file, maxW = 900, quality = 0.65) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Modal principal
  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modalTitle');
  const modalForm = document.getElementById('modalForm');
  let onModalSubmit = null;

  function openModal(title, html, submitFn, submitLabel = 'Salvar') {
    if (!modal || !modalTitle || !modalForm) return;
    modalTitle.textContent = title;
    modalForm.innerHTML = html + `
      <div class="form-actions">
        <button type="button" class="secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="primary">${esc(submitLabel)}</button>
      </div>`;
    onModalSubmit = submitFn;
    modal.classList.remove('hidden');
    const cancelBtn = document.getElementById('cancelModalBtn');
    if (cancelBtn) cancelBtn.onclick = closeModal;
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.add('hidden');
    onModalSubmit = null;
  }

  const closeModalBtn = document.getElementById('closeModal');
  if (closeModalBtn) closeModalBtn.onclick = closeModal;
  modal?.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });
  modalForm?.addEventListener('submit', e => {
    e.preventDefault();
    if (onModalSubmit) {
      const fd = new FormData(modalForm);
      onModalSubmit(Object.fromEntries(fd.entries()));
    }
    closeModal();
  });

  // Modal rápido de gastos (somente Financeiro)
  const gastoModal = document.getElementById('modal-gasto-rapido');
  const gastoForm = document.getElementById('form-gasto-rapido');

  function openGastoModal(categoria = 'gasolina') {
    if (!gastoModal) return;
    document.getElementById('gasto-origem').value = 'finance';
    document.getElementById('gasto-categoria').value = categoria;
    document.getElementById('gasto-data').value = todayISO();
    document.getElementById('gasto-valor').value = '';
    document.getElementById('gasto-km').value = '';
    document.getElementById('gasto-modal-titulo').textContent = 'Novo gasto · Financeiro';
    gastoModal.classList.remove('oculto');
  }

  function closeGastoModal() {
    if (gastoModal) gastoModal.classList.add('oculto');
  }

  document.getElementById('gasto-fechar-x')?.addEventListener('click', closeGastoModal);
  document.getElementById('gasto-cancelar')?.addEventListener('click', closeGastoModal);
  gastoModal?.addEventListener('click', e => {
    if (e.target === gastoModal) closeGastoModal();
  });

  gastoForm?.addEventListener('submit', e => {
    e.preventDefault();
    const valor = Number(document.getElementById('gasto-valor').value) || 0;
    const categoria = document.getElementById('gasto-categoria').value;
    const data = document.getElementById('gasto-data').value || todayISO();
    const kmRaw = document.getElementById('gasto-km').value;
    const kmAtual = kmRaw ? Number(kmRaw) : null;

    const list = loadGastos();
    list.push({ id: uid(), origem: 'finance', categoria, valor, data, kmAtual, status: 'pago' });
    saveGastos(list);

    // Também registra como Saída no financeiro principal para manter o saldo sincronizado
    db.finance.unshift({
      id: uid(),
      type: 'Saída',
      desc: `${LABELS_CAT[categoria] || categoria}${kmAtual ? ` · KM ${kmAtual}` : ''}`,
      value: valor,
      date: data
    });
    saveDB();
    closeGastoModal();
    toast('Gasto salvo no Financeiro!');
    render();
  });

  // Navigation
  const sidebar = document.querySelector('.sidebar');
  const menuBtn = document.getElementById('menu');
  if (menuBtn && sidebar) menuBtn.onclick = () => sidebar.classList.toggle('open');
  const quickOrderBtn = document.getElementById('quickOrder');
  if (quickOrderBtn) quickOrderBtn.onclick = () => openOrderModal();

  function goToPage(page) {
    currentPage = page;
    searchTerm = '';
    document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    const pageTitle = document.getElementById('pageTitle');
    if (pageTitle) pageTitle.textContent = titles[currentPage] || 'Painel';
    sidebar?.classList.remove('open');
    render();
  }

  document.getElementById('nav')?.addEventListener('click', e => {
    const btn = e.target.closest('.nav');
    if (!btn) return;
    goToPage(btn.dataset.page);
  });

  const todayEl = document.getElementById('today');
  if (todayEl) {
    todayEl.textContent = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  // Sincroniza agendamento ligado a uma OS
  function upsertOrderSchedule(order, date, time) {
    if (!date) return;
    const cleanTime = time || '09:00';
    const title = `${order.code} · ${order.client} (${order.equipment})`;
    const existing = db.agenda.find(a => a.orderId === order.id);
    if (existing) {
      existing.title = title;
      existing.date = date;
      existing.time = cleanTime;
      existing.location = order.address || existing.location || '';
      existing.done = order.status === 'Concluído';
    } else {
      db.agenda.push({
        id: uid(),
        orderId: order.id,
        title,
        date,
        time: cleanTime,
        location: order.address || '',
        notes: order.problem || '',
        done: order.status === 'Concluído'
      });
    }
    db.agenda.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  }

  // Modals CRUD
  function openClientModal(item = null) {
    openModal(item ? 'Editar cliente' : 'Novo cliente', `
      <div class="field"><label>Nome *</label><input name="name" required value="${esc(item?.name)}"></div>
      <div class="form-row">
        <div class="field"><label>WhatsApp / Telefone</label><input name="phone" id="clientPhone" placeholder="(47) 99999-9999" value="${esc(item?.phone)}"></div>
        <div class="field"><label>Cidade / Bairro</label><input name="city" value="${esc(item?.city)}"></div>
      </div>
      <div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#f0fdf4;border:1px solid #bbf7d0;padding:8px 10px;border-radius:9px">
        <span id="clientWppInfo" style="font-size:12px;color:#166534">WhatsApp do cliente</span>
        <a id="clientWppLink" class="btn-wpp" target="_blank" rel="noopener noreferrer">💬 Abrir WhatsApp</a>
      </div>
      <div class="field">
        <label>Endereço</label>
        <div class="addr-row">
          <input name="address" id="clientAddr" placeholder="Rua, número, bairro" value="${esc(item?.address)}">
          <button type="button" class="btn-sm maps" id="clientMapsBtn">📍 Maps</button>
        </div>
      </div>
      <div class="field"><label>Observações</label><textarea name="notes">${esc(item?.notes)}</textarea></div>
    `, data => {
      if (item) {
        Object.assign(item, data);
      } else {
        db.clients.unshift({ id: uid(), ...data });
      }
      saveDB();
      toast(item ? 'Cliente atualizado!' : 'Cliente cadastrado!');
      render();
    });

    const clientPhoneEl = document.getElementById('clientPhone');
    const clientNameEl = modalForm?.querySelector('input[name="name"]');
    const clientWppLink = document.getElementById('clientWppLink');
    const clientWppInfo = document.getElementById('clientWppInfo');

    function atualizarLinkWppCliente() {
      const fone = clientPhoneEl?.value || '';
      const nome = clientNameEl?.value || '';
      const msg = `Olá ${nome}! Aqui é da Brendo Refrigeração.`;
      if (clientWppLink) clientWppLink.href = whatsappUrl(fone, msg);
      if (clientWppInfo) {
        clientWppInfo.textContent = fone
          ? `WhatsApp: ${fone}`
          : 'Sem telefone salvo (abre WhatsApp com mensagem pronta)';
      }
    }

    atualizarLinkWppCliente();
    clientPhoneEl?.addEventListener('input', atualizarLinkWppCliente);
    clientNameEl?.addEventListener('input', atualizarLinkWppCliente);

    const mapsBtn = document.getElementById('clientMapsBtn');
    if (mapsBtn) {
      mapsBtn.onclick = () => {
        const addr = document.getElementById('clientAddr').value.trim();
        if (!addr) return toast('Digite o endereço primeiro.');
        window.open(mapsUrl(addr), '_blank', 'noopener,noreferrer');
      };
    }
  }

  function openOrderModal(item = null) {
    const clientOpts = db.clients
      .map(c => `<option value="${esc(c.name)}" ${item?.client === c.name ? 'selected' : ''}>${esc(c.name)}</option>`)
      .join('');
    const statuses = ['Orçamento', 'Em andamento', 'Aguardando peça', 'Concluído', 'Cancelado'];
    const linkedAgenda = item ? db.agenda.find(a => a.orderId === item.id) : null;
    const tempHistory = Array.isArray(item?.history) ? [...item.history] : [];
    const tempPhotos = Array.isArray(item?.photos) ? [...item.photos] : [];

    openModal(item ? `Editar ${item.code}` : 'Nova ordem de serviço', `
      <div class="field">
        <label>Cliente *</label>
        <input list="clientsList" name="client" id="osClient" required placeholder="Digite ou selecione" value="${esc(item?.client)}">
        <datalist id="clientsList">${clientOpts}</datalist>
      </div>
      <div class="field" id="osWppBox" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#f0fdf4;border:1px solid #bbf7d0;padding:8px 10px;border-radius:9px">
        <span id="osWppInfo" style="font-size:12px;color:#166534">WhatsApp do cliente</span>
        <a id="osWppLink" class="btn-wpp" target="_blank" rel="noopener noreferrer">💬 Abrir WhatsApp</a>
      </div>
      <div class="field">
        <label>Endereço do serviço (abre no Google Maps)</label>
        <div class="addr-row">
          <input name="address" id="osAddr" placeholder="Rua, número, bairro, cidade" value="${esc(item?.address)}">
          <button type="button" class="btn-sm maps" id="osMapsBtn">📍 Maps</button>
        </div>
      </div>
      <div class="field"><label>Equipamento / Serviço *</label><input name="equipment" required placeholder="Ex.: Split 12.000 BTUs - Higienização" value="${esc(item?.equipment)}"></div>
      <div class="field"><label>Defeito relatado / Descrição</label><textarea name="problem">${esc(item?.problem)}</textarea></div>
      <div class="form-row">
        <div class="field"><label>Valor (R$)</label><input name="value" type="number" step="0.01" min="0" value="${esc(item?.value || '')}"></div>
        <div class="field"><label>Status</label>
          <select name="status">${statuses.map(s => `<option ${item?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </div>
      </div>
      <div class="field"><label>Data prevista</label><input name="date" id="osDate" type="date" value="${esc(item?.date || todayISO())}"></div>

      <div class="sched-box">
        <h4>📅 Agendar visita desta OS (aparece no Google Agenda)</h4>
        <div class="form-row">
          <div class="field" style="margin-bottom:0"><label>Dia da visita</label><input name="schedDate" id="osSchedDate" type="date" value="${esc(linkedAgenda?.date || item?.date || todayISO())}"></div>
          <div class="field" style="margin-bottom:0"><label>Horário</label><input name="schedTime" id="osSchedTime" type="time" value="${esc(linkedAgenda?.time || '09:00')}"></div>
        </div>
        <div class="sched-status">
          <span id="osSchedInfo">${linkedAgenda ? `Agendado para ${fmtDate(linkedAgenda.date)} às ${esc(linkedAgenda.time)}` : 'Ainda não agendado na grade.'}</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-sm ok" id="osSchedNowBtn">📅 Agendar na grade</button>
            ${linkedAgenda ? `<button type="button" class="btn-sm danger" id="osSchedRemoveBtn">Remover</button>` : ''}
          </div>
        </div>
      </div>

      <div class="os-section">
        <h4>📝 Histórico do que foi feito</h4>
        <div class="history-list" id="osHistoryList"></div>
        <div class="history-add">
          <input type="text" id="osHistoryInput" placeholder="Ex.: Troca de capacitor, carga de gás...">
          <button type="button" class="secondary" id="osHistoryAddBtn">＋ Add</button>
        </div>
      </div>

      <div class="os-section">
        <h4>📷 Fotos do serviço</h4>
        <div class="photo-grid" id="osPhotoGrid"></div>
        <label class="photo-upload">
          📷 Tirar / Adicionar foto
          <input type="file" id="osPhotoInput" accept="image/*" multiple style="display:none">
        </label>
      </div>
    `, data => {
      const prevStatus = item?.status;
      const shouldSchedule = data.schedEnabled === '1' || !!linkedAgenda;
      const orderPayload = {
        client: data.client,
        address: data.address,
        equipment: data.equipment,
        problem: data.problem,
        value: Number(data.value) || 0,
        status: data.status,
        date: data.date,
        history: tempHistory,
        photos: tempPhotos
      };

      const existingIdx = item ? db.orders.findIndex(o => o.id === item.id) : -1;
      if (existingIdx >= 0) {
        Object.assign(db.orders[existingIdx], orderPayload);
        item = db.orders[existingIdx];
      } else {
        item = {
          id: item?.id || uid(),
          code: item?.code || ('OS-' + String(db.orders.length + 101)),
          billed: false,
          ...orderPayload
        };
        db.orders.unshift(item);
      }

      if (shouldSchedule && data.schedDate) {
        upsertOrderSchedule(item, data.schedDate, data.schedTime || '09:00');
      }

      if (data.status === 'Concluído' && prevStatus !== 'Concluído' && item.value > 0 && !item.billed) {
        db.finance.unshift({
          id: uid(),
          type: 'Entrada',
          desc: `${item.code} · ${item.client} (${item.equipment})`,
          value: item.value,
          date: todayISO()
        });
        item.billed = true;
        toast('OS concluída e lançada no Financeiro!');
      } else {
        toast(shouldSchedule ? 'OS salva e agendada!' : 'Ordem de serviço salva!');
      }
      saveDB();
      render();
    });

    const osClientInput = document.getElementById('osClient');
    const osWppLink = document.getElementById('osWppLink');
    const osWppInfo = document.getElementById('osWppInfo');

    function atualizarLinkWppOS() {
      const nome = (osClientInput?.value || '').trim().toLowerCase();
      const cli = db.clients.find(c => (c.name || '').trim().toLowerCase() === nome);
      const msg = `Olá ${cli?.name || osClientInput?.value || ''}! Aqui é da Brendo Refrigeração. Já se passaram 12 meses desde o último atendimento — vamos agendar uma revisão preventiva?`;
      if (osWppLink) osWppLink.href = whatsappUrl(cli?.phone, msg);
      if (osWppInfo) {
        osWppInfo.textContent = cli?.phone
          ? `WhatsApp: ${cli.phone}`
          : 'Sem telefone salvo no cadastro (abre WhatsApp com mensagem pronta)';
      }
    }

    atualizarLinkWppOS();
    osClientInput?.addEventListener('input', atualizarLinkWppOS);
    osClientInput?.addEventListener('change', atualizarLinkWppOS);

    const schedFlag = document.createElement('input');
    schedFlag.type = 'hidden';
    schedFlag.name = 'schedEnabled';
    schedFlag.value = linkedAgenda ? '1' : '0';
    modalForm?.appendChild(schedFlag);

    const schedNowBtn = document.getElementById('osSchedNowBtn');
    if (schedNowBtn) {
      schedNowBtn.onclick = () => {
        const d = document.getElementById('osSchedDate').value;
        const t = document.getElementById('osSchedTime').value || '09:00';
        if (!d) return toast('Escolha o dia da visita.');
        schedFlag.value = '1';
        document.getElementById('osSchedInfo').textContent = `Será agendado para ${fmtDate(d)} às ${t} ao salvar.`;
        toast(`Visita marcada para ${fmtDate(d)} às ${t}.`);
      };
    }

    const remBtn = document.getElementById('osSchedRemoveBtn');
    if (remBtn && item) {
      remBtn.onclick = () => {
        db.agenda = db.agenda.filter(a => a.orderId !== item.id);
        schedFlag.value = '0';
        saveDB();
        document.getElementById('osSchedInfo').textContent = 'Agendamento removido.';
        remBtn.remove();
        toast('Agendamento removido da grade.');
      };
    }

    osClientInput?.addEventListener('change', e => {
      const addrInput = document.getElementById('osAddr');
      if (!addrInput || addrInput.value.trim()) return;
      const found = db.clients.find(c => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
      if (found && (found.address || found.city)) {
        addrInput.value = [found.address, found.city].filter(Boolean).join(', ');
      }
    });

    const osMapsBtn = document.getElementById('osMapsBtn');
    if (osMapsBtn) {
      osMapsBtn.onclick = () => {
        const addr = document.getElementById('osAddr').value.trim();
        if (!addr) return toast('Digite o endereço primeiro.');
        window.open(mapsUrl(addr), '_blank', 'noopener,noreferrer');
      };
    }

    const histListEl = document.getElementById('osHistoryList');
    function drawHistory() {
      if (!histListEl) return;
      if (!tempHistory.length) {
        histListEl.innerHTML = `<div style="font-size:12px;color:var(--muted)">Nenhum registro ainda.</div>`;
        return;
      }
      histListEl.innerHTML = tempHistory.map((h, i) => `
        <div class="history-item">
          <div><small>${esc(h.date)}</small>${esc(h.text)}</div>
          <button type="button" class="btn-sm danger" data-hdel="${i}">×</button>
        </div>`).join('');
      histListEl.querySelectorAll('[data-hdel]').forEach(btn => {
        btn.onclick = () => {
          tempHistory.splice(Number(btn.dataset.hdel), 1);
          drawHistory();
        };
      });
    }
    drawHistory();

    const histAddBtn = document.getElementById('osHistoryAddBtn');
    if (histAddBtn) {
      histAddBtn.onclick = () => {
        const inp = document.getElementById('osHistoryInput');
        const text = inp?.value.trim();
        if (!text) return;
        tempHistory.unshift({ date: nowLabel(), text });
        inp.value = '';
        drawHistory();
      };
    }

    const photoGridEl = document.getElementById('osPhotoGrid');
    function drawPhotos() {
      if (!photoGridEl) return;
      photoGridEl.innerHTML = tempPhotos.map((src, i) => {
        const safeSrc = safeImageSrc(src);
        if (!safeSrc) return '';
        return `
          <div class="photo-box">
            <img src="${safeSrc}" alt="Foto OS ${i + 1}" data-view="${i}">
            <button type="button" class="photo-del" data-pdel="${i}">×</button>
          </div>`;
      }).join('');
      photoGridEl.querySelectorAll('[data-pdel]').forEach(btn => {
        btn.onclick = () => {
          tempPhotos.splice(Number(btn.dataset.pdel), 1);
          drawPhotos();
        };
      });
      photoGridEl.querySelectorAll('[data-view]').forEach(img => {
        img.onclick = () => {
          const w = window.open('', '_blank', 'noopener,noreferrer');
          if (!w) return;
          const fullImg = w.document.createElement('img');
          fullImg.src = img.src;
          fullImg.style.maxWidth = '100%';
          fullImg.style.height = 'auto';
          w.document.body.style.margin = '0';
          w.document.body.appendChild(fullImg);
        };
      });
    }
    drawPhotos();

    const osPhotoInput = document.getElementById('osPhotoInput');
    if (osPhotoInput) {
      osPhotoInput.onchange = async e => {
        const files = Array.from(e.target.files || []);
        for (const f of files) {
          try {
            const dataUrl = await compressImage(f);
            tempPhotos.push(dataUrl);
          } catch {
            toast('Não foi possível ler uma das fotos.');
          }
        }
        e.target.value = '';
        drawPhotos();
      };
    }
  }

  function openAgendaModal(item = null, presetDate = null, presetTime = null, presetClient = null) {
    const locDefault = presetClient ? [presetClient.address, presetClient.city].filter(Boolean).join(', ') : '';
    const titleDefault = presetClient ? `Visita · ${presetClient.name}` : '';
    openModal(item ? 'Editar agendamento' : 'Novo agendamento', `
      <div class="field"><label>Título / Visita *</label><input name="title" required placeholder="Ex.: Visita técnica - João" value="${esc(item?.title || titleDefault)}"></div>
      <div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#f0fdf4;border:1px solid #bbf7d0;padding:8px 10px;border-radius:9px">
        <span id="agWppInfo" style="font-size:12px;color:#166534">WhatsApp do cliente</span>
        <a id="agWppLink" class="btn-wpp" target="_blank" rel="noopener noreferrer">💬 Abrir WhatsApp</a>
      </div>
      <div class="form-row">
        <div class="field"><label>Data *</label><input name="date" type="date" required value="${esc(item?.date || presetDate || calAnchor)}"></div>
        <div class="field"><label>Horário</label><input name="time" type="time" value="${esc(item?.time || presetTime || '09:00')}"></div>
      </div>
      <div class="field">
        <label>Local / Endereço</label>
        <div class="addr-row">
          <input name="location" id="agAddr" value="${esc(item?.location || locDefault)}">
          <button type="button" class="btn-sm maps" id="agMapsBtn">📍 Maps</button>
        </div>
      </div>
      <div class="field"><label>Observações</label><textarea name="notes">${esc(item?.notes || presetClient?.notes || '')}</textarea></div>
    `, data => {
      if (item) Object.assign(item, data);
      else db.agenda.push({ id: uid(), done: false, ...data });
      db.agenda.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
      saveDB();
      toast('Agendamento salvo!');
      render();
    });

    const agWppLink = document.getElementById('agWppLink');
    const agWppInfo = document.getElementById('agWppInfo');
    const titleInput = modalForm?.querySelector('input[name="title"]');

    function atualizarLinkWppAgenda() {
      const textoTitulo = (titleInput?.value || '').toLowerCase();
      const cli = presetClient || db.clients.find(c => c.name && textoTitulo.includes(c.name.trim().toLowerCase()));
      const msg = `Olá ${cli?.name || ''}! Aqui é da Brendo Refrigeração. Confirmando nossa visita agendada.`;
      if (agWppLink) agWppLink.href = whatsappUrl(cli?.phone, msg);
      if (agWppInfo) {
        agWppInfo.textContent = cli?.phone
          ? `WhatsApp: ${cli.phone}`
          : 'Sem telefone vinculado (abre WhatsApp com mensagem pronta)';
      }
    }

    atualizarLinkWppAgenda();
    titleInput?.addEventListener('input', atualizarLinkWppAgenda);

    const agMapsBtn = document.getElementById('agMapsBtn');
    if (agMapsBtn) {
      agMapsBtn.onclick = () => {
        const addr = document.getElementById('agAddr').value.trim();
        if (!addr) return toast('Digite o endereço primeiro.');
        window.open(mapsUrl(addr), '_blank', 'noopener,noreferrer');
      };
    }
  }

  function openFinanceModal(type = 'Entrada') {
    openModal(`Novo lançamento (${type})`, `
      <div class="field"><label>Tipo</label>
        <select name="type">
          <option ${type === 'Entrada' ? 'selected' : ''}>Entrada</option>
          <option ${type === 'Saída' ? 'selected' : ''}>Saída</option>
        </select>
      </div>
      <div class="field"><label>Descrição *</label><input name="desc" required placeholder="Ex.: Compra de gás R410A / Pagamento OS"></div>
      <div class="form-row">
        <div class="field"><label>Valor (R$) *</label><input name="value" type="number" step="0.01" min="0" required></div>
        <div class="field"><label>Data</label><input name="date" type="date" value="${todayISO()}"></div>
      </div>
    `, data => {
      db.finance.unshift({ id: uid(), ...data, value: Number(data.value) || 0 });
      saveDB();
      toast('Lançamento salvo!');
      render();
    });
  }

  function openStockModal(item = null) {
    openModal(item ? 'Editar item' : 'Novo item no estoque', `
      <div class="field"><label>Peça / Material *</label><input name="name" required placeholder="Ex.: Capacitor 45uF, Gás R32" value="${esc(item?.name)}"></div>
      <div class="form-row">
        <div class="field"><label>Quantidade *</label><input name="qty" type="number" min="0" required value="${esc(item?.qty ?? 1)}"></div>
        <div class="field"><label>Mínimo alerta</label><input name="min" type="number" min="0" value="${esc(item?.min ?? 2)}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>Unidade</label><input name="unit" placeholder="un, kg, m" value="${esc(item?.unit || 'un')}"></div>
        <div class="field"><label>Custo unit. (R$)</label><input name="cost" type="number" step="0.01" min="0" value="${esc(item?.cost || '')}"></div>
      </div>
    `, data => {
      const clean = {
        ...data,
        qty: Number(data.qty) || 0,
        min: Number(data.min) || 0,
        cost: Number(data.cost) || 0
      };
      if (item) Object.assign(item, clean);
      else db.stock.unshift({ id: uid(), ...clean });
      saveDB();
      toast('Estoque atualizado!');
      render();
    });
  }

  // Renderers
  const app = document.getElementById('app');

  function calcFinance() {
    let inSum = 0, outSum = 0;
    db.finance.forEach(f => {
      if (f.type === 'Entrada') inSum += Number(f.value) || 0;
      else outSum += Number(f.value) || 0;
    });
    return { inSum, outSum, balance: inSum - outSum };
  }

  function renderDashboard() {
    if (!app) return;
    const fin = calcFinance();
    const openOrders = db.orders.filter(o => !['Concluído', 'Cancelado'].includes(o.status));
    const lowStock = db.stock.filter(s => s.qty <= s.min);
    const todayItems = db.agenda.filter(a => a.date === todayISO());

    app.innerHTML = `
      <div class="stats">
        <div class="stat"><div>OS abertas</div><strong>${openOrders.length}</strong></div>
        <div class="stat"><div>Saldo</div><strong>${brl(fin.balance)}</strong></div>
        <div class="stat"><div>Visitas hoje</div><strong>${todayItems.length}</strong></div>
        <div class="stat"><div>Estoque baixo</div><strong>${lowStock.length}</strong></div>
      </div>
    `;
  }

  function render() {
    if (currentPage === 'dashboard') renderDashboard();
  }

  render();
})();
