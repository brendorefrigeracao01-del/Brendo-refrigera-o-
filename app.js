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
      return raw ? { ...defaultData, ...JSON.parse(raw) } : structuredClone(defaultData);
    } catch { return structuredClone(defaultData); }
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
    } catch { return []; }
  }
  function saveGastos(list) {
    localStorage.setItem(GASTOS_KEY, JSON.stringify(list));
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function brl(v) { return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function fmtDate(d) {
    if (!d) return '-';
    const [y, m, day] = d.split('-');
    return day ? `${day}/${m}/${y}` : d;
  }
  function nowLabel() {
    return new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function mapsUrl(addr) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  }
  function toast(msg) {
    const t = document.getElementById('toast');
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
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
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
    modalTitle.textContent = title;
    modalForm.innerHTML = html + `
      <div class="form-actions">
        <button type="button" class="secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="primary">${esc(submitLabel)}</button>
      </div>`;
    onModalSubmit = submitFn;
    modal.classList.remove('hidden');
    document.getElementById('cancelModalBtn').onclick = closeModal;
  }
  function closeModal() { modal.classList.add('hidden'); onModalSubmit = null; }
  document.getElementById('closeModal').onclick = closeModal;
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  modalForm.addEventListener('submit', e => {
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
  gastoModal?.addEventListener('click', e => { if (e.target === gastoModal) closeGastoModal(); });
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
  document.getElementById('menu').onclick = () => sidebar.classList.toggle('open');
  document.getElementById('quickOrder').onclick = () => openOrderModal();

  function goToPage(page) {
    currentPage = page;
    searchTerm = '';
    document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    document.getElementById('pageTitle').textContent = titles[currentPage] || 'Painel';
    sidebar.classList.remove('open');
    render();
  }

  document.getElementById('nav').addEventListener('click', e => {
    const btn = e.target.closest('.nav');
    if (!btn) return;
    goToPage(btn.dataset.page);
  });

  document.getElementById('today').textContent = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
  });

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
    db.agenda.sort((a,b) => (a.date + (a.time||'')).localeCompare(b.date + (b.time||'')));
  }

  // Modals CRUD
  function openClientModal(item = null) {
    openModal(item ? 'Editar cliente' : 'Novo cliente', `
      <div class="field"><label>Nome *</label><input name="name" required value="${esc(item?.name)}"></div>
      <div class="form-row">
        <div class="field"><label>WhatsApp / Telefone</label><input name="phone" placeholder="(47) 99999-9999" value="${esc(item?.phone)}"></div>
        <div class="field"><label>Cidade / Bairro</label><input name="city" value="${esc(item?.city)}"></div>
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
      let clientObj = item;
      if (clientObj) {
        Object.assign(clientObj, data);
      } else {
        clientObj = { id: uid(), ...data };
        db.clients.unshift(clientObj);
      }
      saveDB();
      toast(item ? 'Cliente atualizado!' : 'Cliente cadastrado!');
      render();
    });
    document.getElementById('clientMapsBtn').onclick = () => {
      const addr = document.getElementById('clientAddr').value.trim();
      if (!addr) return toast('Digite o endereço primeiro.');
      window.open(mapsUrl(addr), '_blank');
    };
  }

  function openOrderModal(item = null) {
    const clientOpts = db.clients.map(c =>
      `<option value="${esc(c.name)}" ${item?.client === c.name ? 'selected' : ''}>${esc(c.name)}</option>`
    ).join('');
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
        <a id="osWppLink" class="btn-wpp" target="_blank" rel="noopener">💬 Abrir WhatsApp</a>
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
        item = { id: item?.id || uid(), code: item?.code || ('OS-' + String(db.orders.length + 101)), ...orderPayload };
        db.orders.unshift(item);
      }

      if (shouldSchedule && data.schedDate) {
        upsertOrderSchedule(item, data.schedDate, data.schedTime || '09:00');
      }

      if (data.status === 'Concluído' && prevStatus !== 'Concluído' && item.value > 0 && !item.billed) {
        db.finance.unshift({
          id: uid(), type: 'Entrada',
          desc: `${item.code} · ${item.client} (${item.equipment})`,
          value: item.value, date: todayISO()
        });
        item.billed = true;
        toast('OS concluída e lançada no Financeiro!');
      } else {
        toast(shouldSchedule ? 'OS salva e agendada!' : 'Ordem de serviço salva!');
      }
      saveDB(); render();
    });

    const osClientInput = document.getElementById('osClient');
    const osWppLink = document.getElementById('osWppLink');
    const osWppInfo = document.getElementById('osWppInfo');

    function atualizarLinkWppOS() {
      const nome = (osClientInput.value || '').trim().toLowerCase();
      const cli = db.clients.find(c => (c.name || '').trim().toLowerCase() === nome);
      const digits = (cli?.phone || '').replace(/\D/g, '');
      const fone = digits ? (digits.startsWith('55') ? digits : '55' + digits) : '';
      const msg = encodeURIComponent(
        `Olá ${cli?.name || osClientInput.value || ''}! Aqui é da Brendo Refrigeração. Já se passaram 12 meses desde o último atendimento — vamos agendar uma revisão preventiva?`
      );
      if (fone) {
        osWppLink.href = `https://wa.me/${fone}?text=${msg}`;
        osWppInfo.textContent = `WhatsApp: ${cli.phone}`;
      } else {
        osWppLink.href = `https://wa.me/?text=${msg}`;
        osWppInfo.textContent = 'Sem telefone salvo no cadastro (abre WhatsApp com mensagem pronta)';
      }
    }
    atualizarLinkWppOS();
    osClientInput.addEventListener('input', atualizarLinkWppOS);
    osClientInput.addEventListener('change', atualizarLinkWppOS);

    const schedFlag = document.createElement('input');
    schedFlag.type = 'hidden';
    schedFlag.name = 'schedEnabled';
    schedFlag.value = linkedAgenda ? '1' : '0';
    modalForm.appendChild(schedFlag);

    document.getElementById('osSchedNowBtn').onclick = () => {
      const d = document.getElementById('osSchedDate').value;
      const t = document.getElementById('osSchedTime').value || '09:00';
      if (!d) return toast('Escolha o dia da visita.');
      schedFlag.value = '1';
      document.getElementById('osSchedInfo').textContent = `Será agendado para ${fmtDate(d)} às ${t} ao salvar.`;
      toast(`Visita marcada para ${fmtDate(d)} às ${t}.`);
    };

    const remBtn = document.getElementById('osSchedRemoveBtn');
    if (remBtn) {
      remBtn.onclick = () => {
        db.agenda = db.agenda.filter(a => a.orderId !== item.id);
        schedFlag.value = '0';
        saveDB();
        document.getElementById('osSchedInfo').textContent = 'Agendamento removido.';
        remBtn.remove();
        toast('Agendamento removido da grade.');
      };
    }

    osClientInput.addEventListener('change', e => {
      const addrInput = document.getElementById('osAddr');
      if (addrInput.value.trim()) return;
      const found = db.clients.find(c => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
      if (found && (found.address || found.city)) {
        addrInput.value = [found.address, found.city].filter(Boolean).join(', ');
      }
    });

    document.getElementById('osMapsBtn').onclick = () => {
      const addr = document.getElementById('osAddr').value.trim();
      if (!addr) return toast('Digite o endereço primeiro.');
      window.open(mapsUrl(addr), '_blank');
    };

    const histListEl = document.getElementById('osHistoryList');
    function drawHistory() {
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
        btn.onclick = () => { tempHistory.splice(Number(btn.dataset.hdel), 1); drawHistory(); };
      });
    }
    drawHistory();

    document.getElementById('osHistoryAddBtn').onclick = () => {
      const inp = document.getElementById('osHistoryInput');
      const text = inp.value.trim();
      if (!text) return;
      tempHistory.unshift({ date: nowLabel(), text });
      inp.value = '';
      drawHistory();
    };

    const photoGridEl = document.getElementById('osPhotoGrid');
    function drawPhotos() {
      photoGridEl.innerHTML = tempPhotos.map((src, i) => `
        <div class="photo-box">
          <img src="${src}" alt="Foto OS ${i + 1}" data-view="${i}">
          <button type="button" class="photo-del" data-pdel="${i}">×</button>
        </div>`).join('');
      photoGridEl.querySelectorAll('[data-pdel]').forEach(btn => {
        btn.onclick = () => { tempPhotos.splice(Number(btn.dataset.pdel), 1); drawPhotos(); };
      });
      photoGridEl.querySelectorAll('[data-view]').forEach(img => {
        img.onclick = () => {
          const w = window.open('');
          if (w) w.document.write(`<img src="${img.src}" style="max-width:100%;height:auto">`);
        };
      });
    }
    drawPhotos();

    document.getElementById('osPhotoInput').onchange = async e => {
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

  function openAgendaModal(item = null, presetDate = null, presetTime = null, presetClient = null) {
    const locDefault = presetClient ? [presetClient.address, presetClient.city].filter(Boolean).join(', ') : '';
    const titleDefault = presetClient ? `Visita · ${presetClient.name}` : '';
    openModal(item ? 'Editar agendamento' : 'Novo agendamento', `
      <div class="field"><label>Título / Visita *</label><input name="title" required placeholder="Ex.: Visita técnica - João" value="${esc(item?.title || titleDefault)}"></div>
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
      db.agenda.sort((a,b) => (a.date + (a.time||'')).localeCompare(b.date + (b.time||'')));
      saveDB(); toast('Agendamento salvo!'); render();
    });
    document.getElementById('agMapsBtn').onclick = () => {
      const addr = document.getElementById('agAddr').value.trim();
      if (!addr) return toast('Digite o endereço primeiro.');
      window.open(mapsUrl(addr), '_blank');
    };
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
      saveDB(); toast('Lançamento salvo!'); render();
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
      const clean = { ...data, qty: Number(data.qty)||0, min: Number(data.min)||0, cost: Number(data.cost)||0 };
      if (item) Object.assign(item, clean);
      else db.stock.unshift({ id: uid(), ...clean });
      saveDB(); toast('Estoque atualizado!'); render();
    });
  }

  // Renderers
  const app = document.getElementById('app');

  function calcFinance() {
    let inSum = 0, outSum = 0;
    db.finance.forEach(f => f.type === 'Entrada' ? inSum += Number(f.value)||0 : outSum += Number(f.value)||0);
    return { inSum, outSum, balance: inSum - outSum };
  }

  function renderDashboard() {
    const fin = calcFinance();
    const openOrders = db.orders.filter(o => !['Concluído','Cancelado'].includes(o.status));
    const lowStock = db.stock.filter(s => s.qty <= s.min);
    const todayItems = db.agenda.filter(a => a.date === todayISO());

    app.innerHTML = `
      <div class="stats">
        <div class="stat green"><small>Saldo em caixa</small><b>${brl(fin.balance)}</b></div>
        <div class="stat blue"><small>OS em aberto</small><b>${openOrders.length}</b></div>
        <div class="stat"><small>Visitas hoje</small><b>${todayItems.length}</b></div>
        <div class="stat amber"><small>Itens com estoque baixo</small><b>${lowStock.length}</b></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Últimas Ordens de Serviço</h3><button class="secondary" id="goOrders">Ver todas</button></div>
        ${db.orders.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Código</th><th>Cliente</th><th>Serviço</th><th>Status</th><th>Valor</th></tr></thead>
          <tbody>${db.orders.slice(0,5).map(o => `<tr>
            <td><b>${esc(o.code)}</b></td><td>${esc(o.client)}</td><td>${esc(o.equipment)}</td>
            <td>${statusBadge(o.status)}</td><td>${brl(o.value)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<div class="empty">Nenhuma ordem cadastrada ainda. Toque em <b>＋ Nova ordem</b> lá em cima para começar!</div>`}
      </div>
      <div class="card">
        <div class="card-head"><h3>Agenda de hoje (${fmtDate(todayISO())})</h3><button class="secondary" id="goAgenda">Abrir Google Agenda</button></div>
        ${todayItems.length ? todayItems.map(a => `
          <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
            <div><b>${esc(a.title)}</b><br><small style="color:var(--muted)">${esc(a.location || 'Sem local')}</small></div>
            <div style="text-align:right;font-size:13px"><b>${esc(a.time || '-')}</b></div>
          </div>`).join('') : `<div class="empty">Nenhum compromisso hoje.</div>`}
      </div>
      <div class="card">
        <div class="card-head"><h3>Backup de segurança</h3></div>
        <p style="font-size:13px;color:var(--muted);margin-bottom:10px">Seus dados (incluindo fotos e histórico) ficam salvos neste aparelho. Baixe uma cópia quando quiser.</p>
        <div class="toolbar">
          <button class="secondary" id="exportBtn">⬇ Baixar backup (.json)</button>
          <button class="secondary" id="importBtn">⬆ Restaurar backup</button>
          <input type="file" id="importFile" accept=".json" style="display:none">
        </div>
      </div>`;
    document.getElementById('goOrders').onclick = () => goToPage('orders');
    document.getElementById('goAgenda').onclick = () => goToPage('agenda');
    document.getElementById('exportBtn').onclick = () => {
      const payload = { ...db, gastosRapidos: loadGastos() };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-brendo-${todayISO()}.json`;
      a.click();
      toast('Backup baixado!');
    };
    document.getElementById('importBtn').onclick = () => document.getElementById('importFile').click();
    document.getElementById('importFile').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          db = { ...defaultData, ...parsed };
          if (Array.isArray(parsed.gastosRapidos)) saveGastos(parsed.gastosRapidos);
          saveDB(); render(); toast('Backup restaurado!');
        } catch { toast('Arquivo inválido.'); }
      };
      r.readAsText(f);
    };
  }

  function renderClients() {
    const q = searchTerm.toLowerCase();
    const list = db.clients.filter(c => (c.name + ' ' + (c.phone||'') + ' ' + (c.city||'')).toLowerCase().includes(q));
    app.innerHTML = `<div class="card">
      <div class="card-head"><h3>Clientes (${list.length})</h3>
        <div class="toolbar">
          <input class="search" id="searchBox" placeholder="Buscar cliente..." value="${esc(searchTerm)}">
          <button class="primary" id="addBtn">＋ Novo cliente</button>
        </div>
      </div>
      ${list.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Nome</th><th>Telefone</th><th>Cidade</th><th>Ações</th></tr></thead>
        <tbody>${list.map(c => `<tr>
          <td><b>${esc(c.name)}</b><br><small style="color:var(--muted)">${esc(c.address)}</small></td>
          <td>${esc(c.phone || '-')}</td><td>${esc(c.city || '-')}</td>
          <td style="white-space:nowrap">
            <button class="btn-agendar-cliente" data-sched="${c.id}">📅 Agendar</button>
            ${c.address ? `<a class="btn-sm maps" href="${mapsUrl([c.address, c.city].filter(Boolean).join(', '))}" target="_blank">📍 Maps</a> ` : ''}
            <button class="btn-sm" data-edit="${c.id}">Editar</button>
            <button class="btn-sm danger" data-del="${c.id}">Excluir</button>
          </td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty">Nenhum cliente encontrado.</div>`}
    </div>`;
    bindSearch();
    document.getElementById('addBtn').onclick = () => openClientModal();
    app.querySelectorAll('[data-sched]').forEach(b => b.onclick = () => {
      const cli = db.clients.find(x => x.id === b.dataset.sched);
      if (!cli) return;
      goToPage('agenda');
      openAgendaModal(null, calAnchor, '09:00', cli);
    });
    app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openClientModal(db.clients.find(x => x.id === b.dataset.edit)));
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Excluir este cliente?')) { db.clients = db.clients.filter(x => x.id !== b.dataset.del); saveDB(); render(); toast('Cliente removido.'); }
    });
  }

  function renderOrders() {
    const q = searchTerm.toLowerCase();
    const list = db.orders.filter(o => (o.code + ' ' + o.client + ' ' + o.equipment + ' ' + o.status + ' ' + (o.address||'')).toLowerCase().includes(q));
    app.innerHTML = `<div class="card">
      <div class="card-head"><h3>Ordens de serviço (${list.length})</h3>
        <div class="toolbar">
          <input class="search" id="searchBox" placeholder="Buscar OS, cliente ou endereço..." value="${esc(searchTerm)}">
          <button class="primary" id="addBtn">＋ Nova OS</button>
        </div>
      </div>
      ${list.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Código</th><th>Cliente / Endereço</th><th>Serviço</th><th>Status</th><th>Valor</th><th>Ações</th></tr></thead>
        <tbody>${list.map(o => {
          const histCount = Array.isArray(o.history) ? o.history.length : 0;
          const photoCount = Array.isArray(o.photos) ? o.photos.length : 0;
          const sched = db.agenda.find(a => a.orderId === o.id);
          return `<tr>
            <td><b>${esc(o.code)}</b><br><small style="color:var(--muted)">${fmtDate(o.date)}</small></td>
            <td>
              <b>${esc(o.client)}</b>
              ${o.address ? `<br><a href="${mapsUrl(o.address)}" target="_blank" style="font-size:12px;color:var(--primary-dark);text-decoration:none">📍 ${esc(o.address)}</a>` : ''}
            </td>
            <td>
              ${esc(o.equipment)}
              <br><small style="color:var(--muted)">📝 ${histCount} reg. · 📷 ${photoCount} foto(s)${sched ? ` · 📅 ${fmtDate(sched.date)} ${esc(sched.time)}` : ''}</small>
            </td>
            <td>${statusBadge(o.status)}</td>
            <td>${brl(o.value)}</td>
            <td style="white-space:nowrap">
              <button class="btn-sm" data-edit="${o.id}">Abrir / Editar</button>
              <button class="btn-sm danger" data-del="${o.id}">Excluir</button>
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="empty">Nenhuma ordem de serviço cadastrada.</div>`}
    </div>`;
    bindSearch();
    document.getElementById('addBtn').onclick = () => openOrderModal();
    app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openOrderModal(db.orders.find(x => x.id === b.dataset.edit)));
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Excluir esta OS?')) {
        db.agenda = db.agenda.filter(a => a.orderId !== b.dataset.del);
        db.orders = db.orders.filter(x => x.id !== b.dataset.del);
        saveDB(); render(); toast('OS excluída.');
      }
    });
  }

  function renderAgenda() {
    const startHour = 6;
    const endHour = 21;
    const slotH = 56;
    const totalH = (endHour - startHour + 1) * slotH;
    const today = todayISO();

    const days = calView === 'day'
      ? [calAnchor]
      : Array.from({ length: 7 }, (_, i) => addDaysISO(startOfWeekISO(calAnchor), i));

    const headerLabel = calView === 'day'
      ? parseDateLocal(calAnchor).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
      : `${fmtDate(days[0])} – ${fmtDate(days[6])}`;

    const hoursHtml = Array.from({ length: endHour - startHour + 1 }, (_, i) => {
      const h = startHour + i;
      return `<div class="gcal-time-slot">${String(h).padStart(2, '0')}:00</div>`;
    }).join('');

    const now = new Date();
    const nowMin = (now.getHours() - startHour) * 60 + now.getMinutes();
    const nowTop = (nowMin / 60) * slotH;

    const colsHtml = days.map(dayISO => {
      const isToday = dayISO === today;
      const items = db.agenda.filter(a => a.date === dayISO);
      const eventsHtml = items.map(a => {
        const [hh = 9, mm = 0] = (a.time || '09:00').split(':').map(Number);
        const startMin = (hh - startHour) * 60 + mm;
        const top = Math.max(0, (startMin / 60) * slotH);
        const height = Math.max(34, slotH * 0.9);
        const linkedOrder = a.orderId ? db.orders.find(o => o.id === a.orderId) : null;
        const stClass = a.done ? 'done' : (linkedOrder ? statusEventClass(linkedOrder.status) : '');
        return `
          <button type="button" class="gcal-event ${stClass}" style="top:${top}px;height:${height}px" data-ev="${a.id}">
            <b>${esc(a.time || '')} · ${esc(a.title)}</b>
            ${a.location ? `<small>📍 ${esc(a.location)}</small>` : ''}
          </button>`;
      }).join('');

      const nowLine = (isToday && nowMin >= 0 && nowMin <= (endHour - startHour + 1) * 60)
        ? `<div class="gcal-now" style="top:${nowTop}px"></div>` : '';

      return `<div class="gcal-col ${isToday ? 'today-col' : ''}" style="height:${totalH}px" data-day="${dayISO}">${nowLine}${eventsHtml}</div>`;
    }).join('');

    const headDaysHtml = days.map(dayISO => {
      const dt = parseDateLocal(dayISO);
      const wd = dt.toLocaleDateString('pt-BR', { weekday: 'short' });
      const isToday = dayISO === today;
      return `<div class="gcal-day-col-head ${isToday ? 'today' : ''}">
        <small>${esc(wd)}</small>
        <b>${dt.getDate()}</b>
      </div>`;
    }).join('');

    const gridTemplate = calView === 'day' ? '64px 1fr' : '64px repeat(7, minmax(110px, 1fr))';
    const colsTemplate = calView === 'day' ? '1fr' : 'repeat(7, minmax(110px, 1fr))';

    app.innerHTML = `
      <div class="card">
        <div class="gcal-top">
          <div class="gcal-nav">
            <button class="secondary" id="calToday">Hoje</button>
            <button class="btn-sm" id="calPrev">‹</button>
            <button class="btn-sm" id="calNext">›</button>
            <span class="gcal-title">${esc(headerLabel)}</span>
          </div>
          <div class="toolbar">
            <div class="seg">
              <button type="button" class="${calView === 'day' ? 'active' : ''}" id="viewDay">Dia</button>
              <button type="button" class="${calView === 'week' ? 'active' : ''}" id="viewWeek">Semana</button>
            </div>
            <button class="primary" id="addBtn">＋ Agendar</button>
          </div>
        </div>

        <div class="gcal-wrap">
          <div class="gcal-grid ${calView === 'day' ? 'day-mode' : ''}">
            <div class="gcal-head" style="grid-template-columns:${gridTemplate}">
              <div class="gcal-corner">GMT-3</div>
              ${headDaysHtml}
            </div>
            <div class="gcal-body" style="grid-template-columns:${gridTemplate}">
              <div class="gcal-times">${hoursHtml}</div>
              <div class="gcal-cols" style="grid-template-columns:${colsTemplate}">${colsHtml}</div>
            </div>
          </div>
        </div>
      </div>`;

    const step = calView === 'day' ? 1 : 7;
    document.getElementById('calToday').onclick = () => { calAnchor = todayISO(); renderAgenda(); };
    document.getElementById('calPrev').onclick = () => { calAnchor = addDaysISO(calAnchor, -step); renderAgenda(); };
    document.getElementById('calNext').onclick = () => { calAnchor = addDaysISO(calAnchor, step); renderAgenda(); };
    document.getElementById('viewDay').onclick = () => { calView = 'day'; renderAgenda(); };
    document.getElementById('viewWeek').onclick = () => { calView = 'week'; renderAgenda(); };
    document.getElementById('addBtn').onclick = () => openAgendaModal(null, calAnchor, '09:00');

    app.querySelectorAll('.gcal-event').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const ev = db.agenda.find(a => a.id === btn.dataset.ev);
        if (!ev) return;
        if (ev.orderId) {
          const order = db.orders.find(o => o.id === ev.orderId);
          if (order) return openOrderModal(order);
        }
        openAgendaModal(ev);
      };
    });

    app.querySelectorAll('.gcal-col').forEach(col => {
      col.onclick = e => {
        if (e.target.closest('.gcal-event')) return;
        const rect = col.getBoundingClientRect();
        const offsetY = Math.max(0, e.clientY - rect.top);
        const hour = Math.min(endHour, startHour + Math.floor(offsetY / slotH));
        const timeStr = `${String(hour).padStart(2, '0')}:00`;
        openAgendaModal(null, col.dataset.day, timeStr);
      };
    });
  }

  function renderFinance() {
    const fin = calcFinance();
    const gastos = loadGastos();
    const porCat = { gasolina: 0, pecas: 0, alimentacao: 0, reparo_frota: 0 };
    let totalGastos = 0;
    gastos.forEach(g => {
      const v = Number(g.valor) || 0;
      totalGastos += v;
      if (porCat[g.categoria] !== undefined) porCat[g.categoria] += v;
    });

    app.innerHTML = `
      <div class="gasto-atalhos">
        <button type="button" class="gasto-btn" data-gasto="gasolina">＋ Gasolina</button>
        <button type="button" class="gasto-btn" data-gasto="pecas">＋ Peças</button>
        <button type="button" class="gasto-btn" data-gasto="alimentacao">＋ Alimentação</button>
        <button type="button" class="gasto-btn" data-gasto="reparo_frota">＋ Reparos em veículo de frota</button>
      </div>
      <div class="stats">
        <div class="stat green"><small>Entradas</small><b>${brl(fin.inSum)}</b></div>
        <div class="stat amber"><small>Saídas</small><b>${brl(fin.outSum)}</b></div>
        <div class="stat blue"><small>Saldo</small><b>${brl(fin.balance)}</b></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Onde estou gastando (${brl(totalGastos)})</h3></div>
        <div class="gasto-grid">
          <div><span>Gasolina</span><strong>${brl(porCat.gasolina)}</strong></div>
          <div><span>Peças</span><strong>${brl(porCat.pecas)}</strong></div>
          <div><span>Alimentação</span><strong>${brl(porCat.alimentacao)}</strong></div>
          <div><span>Reparos de frota</span><strong>${brl(porCat.reparo_frota)}</strong></div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Lançamentos</h3>
          <div class="toolbar">
            <button class="primary" id="addIn">＋ Entrada</button>
            <button class="secondary" id="addOut">－ Saída</button>
          </div>
        </div>
        ${db.finance.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Valor</th><th></th></tr></thead>
          <tbody>${db.finance.map(f => `<tr>
            <td>${fmtDate(f.date)}</td><td>${esc(f.desc)}</td>
            <td><span class="badge ${f.type === 'Entrada' ? 'b-entrada' : 'b-saida'}">${esc(f.type)}</span></td>
            <td><b>${brl(f.value)}</b></td>
            <td><button class="btn-sm danger" data-del="${f.id}">Excluir</button></td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<div class="empty">Nenhum lançamento financeiro ainda.</div>`}
      </div>`;

    app.querySelectorAll('[data-gasto]').forEach(btn => {
      btn.onclick = () => openGastoModal(btn.dataset.gasto);
    });
    document.getElementById('addIn').onclick = () => openFinanceModal('Entrada');
    document.getElementById('addOut').onclick = () => openFinanceModal('Saída');
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Excluir lançamento?')) { db.finance = db.finance.filter(x => x.id !== b.dataset.del); saveDB(); render(); }
    });
  }

  function renderStock() {
    app.innerHTML = `<div class="card">
      <div class="card-head"><h3>Estoque de peças e materiais (${db.stock.length})</h3>
        <button class="primary" id="addBtn">＋ Novo item</button>
      </div>
      ${db.stock.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Material</th><th>Qtd.</th><th>Status</th><th>Custo unit.</th><th>Ações</th></tr></thead>
        <tbody>${db.stock.map(s => {
          const low = s.qty <= s.min;
          return `<tr>
            <td><b>${esc(s.name)}</b></td>
            <td><button class="btn-sm" data-dec="${s.id}">-</button> <b>${s.qty}</b> ${esc(s.unit)} <button class="btn-sm" data-inc="${s.id}">+</button></td>
            <td><span class="badge ${low ? 'b-baixo' : 'b-normal'}">${low ? 'Baixo' : 'OK'}</span></td>
            <td>${brl(s.cost)}</td>
            <td><button class="btn-sm" data-edit="${s.id}">Editar</button> <button class="btn-sm danger" data-del="${s.id}">Excluir</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="empty">Nenhum material cadastrado no estoque.</div>`}
    </div>`;
    document.getElementById('addBtn').onclick = () => openStockModal();
    app.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => { const it = db.stock.find(x => x.id === b.dataset.inc); it.qty++; saveDB(); render(); });
    app.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => { const it = db.stock.find(x => x.id === b.dataset.dec); it.qty = Math.max(0, it.qty-1); saveDB(); render(); });
    app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openStockModal(db.stock.find(x => x.id === b.dataset.edit)));
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Excluir item?')) { db.stock = db.stock.filter(x => x.id !== b.dataset.del); saveDB(); render(); }
    });
  }

  function renderAssistant() {
    app.innerHTML = `<div class="card">
      <div class="card-head"><h3>Assistente rápido da Brendo Refrigeração</h3></div>
      <div class="chips">
        <button class="btn-sm" data-q="resumo">Resumo da empresa</button>
        <button class="btn-sm" data-q="estoque">O que está em falta?</button>
        <button class="btn-sm" data-q="os">Ordens em aberto</button>
        <button class="btn-sm" data-q="dica">Dica de cobrança</button>
      </div>
      <div class="chat-box" id="chatBox">
        <div class="msg bot">Olá! Posso resumir seu caixa, listar OS em aberto, avisar peças em falta ou sugerir mensagens para clientes. Toque em um botão acima ou pergunte abaixo.</div>
      </div>
      <form id="chatForm" style="display:flex;gap:8px">
        <input id="chatInput" placeholder="Pergunte sobre caixa, OS, estoque..." style="flex:1;padding:10px 12px;border:1px solid var(--border);border-radius:9px">
        <button class="primary" type="submit">Enviar</button>
      </form>
    </div>`;
    const box = document.getElementById('chatBox');
    function reply(q) {
      const text = q.toLowerCase();
      let ans = 'Posso consultar seu <b>resumo financeiro</b>, <b>OS em aberto</b> ou <b>estoque baixo</b>. Tente perguntar: "como está meu caixa?"';
      const fin = calcFinance();
      const open = db.orders.filter(o => !['Concluído','Cancelado'].includes(o.status));
      const low = db.stock.filter(s => s.qty <= s.min);
      if (text.includes('resumo') || text.includes('caixa') || text.includes('financ')) {
        ans = `📊 <b>Resumo atual:</b><br>• Entradas: ${brl(fin.inSum)}<br>• Saídas: ${brl(fin.outSum)}<br>• Saldo: <b>${brl(fin.balance)}</b><br>• Clientes: ${db.clients.length} | OS abertas: ${open.length}`;
      } else if (text.includes('estoque') || text.includes('falta') || text.includes('peça')) {
        ans = low.length ? `⚠️ <b>Itens em baixa:</b><br>` + low.map(s => `• ${esc(s.name)} (${s.qty} ${esc(s.unit)})`).join('<br>') : '✅ Tudo certo! Nenhum item abaixo do mínimo no estoque.';
      } else if (text.includes('os') || text.includes('ordem') || text.includes('aberto')) {
        ans = open.length ? `🛠️ <b>OS em aberto (${open.length}):</b><br>` + open.slice(0,8).map(o => `• ${esc(o.code)} - ${esc(o.client)} (${esc(o.status)})`).join('<br>') : '✅ Nenhuma ordem de serviço pendente.';
      } else if (text.includes('dica') || text.includes('cobran') || text.includes('whatsapp')) {
        ans = `💬 <b>Modelo de mensagem:</b><br>"Olá! Aqui é da Brendo Refrigeração. O serviço no seu equipamento foi concluído. Qualquer dúvida estou à disposição. Segue o valor combinado para pagamento via Pix."`;
      }
      box.innerHTML += `<div class="msg user">${esc(q)}</div><div class="msg bot">${ans}</div>`;
      box.scrollTop = box.scrollHeight;
    }
    app.querySelectorAll('[data-q]').forEach(b => b.onclick = () => reply(b.textContent));
    document.getElementById('chatForm').onsubmit = e => {
      e.preventDefault();
      const inp = document.getElementById('chatInput');
      if (!inp.value.trim()) return;
      reply(inp.value.trim());
      inp.value = '';
    };
  }

  function bindSearch() {
    const sb = document.getElementById('searchBox');
    if (sb) sb.oninput = e => { searchTerm = e.target.value; render(); const n = document.getElementById('searchBox'); if (n) { n.focus(); n.setSelectionRange(searchTerm.length, searchTerm.length); } };
  }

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

  function render() {
    const views = {
      dashboard: renderDashboard,
      clients: renderClients,
      orders: renderOrders,
      agenda: renderAgenda,
      finance: renderFinance,
      stock: renderStock,
      assistant: renderAssistant
    };
    (views[currentPage] || renderDashboard)();
    renderNotifBar();
  }

  render();
})();
