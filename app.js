(() => {
  const STORE_KEY = 'brendo_refrigeracao_v1';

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

  const titles = {
    dashboard: 'Painel',
    clients: 'Clientes',
    orders: 'Ordens de serviço',
    agenda: 'Agenda',
    finance: 'Financeiro',
    stock: 'Estoque',
    assistant: 'Assistente IA'
  };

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

  // Comprime imagem antes de salvar no localStorage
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

  // Modal
  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modalTitle');
  const modalForm = document.getElementById('modalForm');
  let onModalSubmit = null;

  function openModal(title, html, submitFn) {
    modalTitle.textContent = title;
    modalForm.innerHTML = html + `
      <div class="form-actions">
        <button type="button" class="secondary" id="cancelModalBtn">Cancelar</button>
        <button type="submit" class="primary">Salvar</button>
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

  // Navigation
  const sidebar = document.querySelector('.sidebar');
  document.getElementById('menu').onclick = () => sidebar.classList.toggle('open');
  document.getElementById('quickOrder').onclick = () => openOrderModal();

  document.getElementById('nav').addEventListener('click', e => {
    const btn = e.target.closest('.nav');
    if (!btn) return;
    currentPage = btn.dataset.page;
    searchTerm = '';
    document.querySelectorAll('.nav').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('pageTitle').textContent = titles[currentPage] || 'Painel';
    sidebar.classList.remove('open');
    render();
  });

  // Header date
  document.getElementById('today').textContent = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
  });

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
      if (item) Object.assign(item, data);
      else db.clients.unshift({ id: uid(), ...data });
      saveDB(); toast(item ? 'Cliente atualizado!' : 'Cliente cadastrado!'); render();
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

    // Cópias temporárias de histórico e fotos enquanto o modal está aberto
    const tempHistory = Array.isArray(item?.history) ? [...item.history] : [];
    const tempPhotos = Array.isArray(item?.photos) ? [...item.photos] : [];

    openModal(item ? `Editar ${item.code}` : 'Nova ordem de serviço', `
      <div class="field">
        <label>Cliente *</label>
        <input list="clientsList" name="client" id="osClient" required placeholder="Digite ou selecione" value="${esc(item?.client)}">
        <datalist id="clientsList">${clientOpts}</datalist>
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
      <div class="field"><label>Data prevista</label><input name="date" type="date" value="${esc(item?.date || new Date().toISOString().slice(0,10))}"></div>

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
      if (item) {
        Object.assign(item, { ...data, value: Number(data.value) || 0, history: tempHistory, photos: tempPhotos });
      } else {
        item = {
          id: uid(),
          code: 'OS-' + String(db.orders.length + 101),
          ...data,
          value: Number(data.value) || 0,
          history: tempHistory,
          photos: tempPhotos
        };
        db.orders.unshift(item);
      }
      if (data.status === 'Concluído' && prevStatus !== 'Concluído' && item.value > 0 && !item.billed) {
        db.finance.unshift({
          id: uid(), type: 'Entrada',
          desc: `${item.code} · ${item.client} (${item.equipment})`,
          value: item.value, date: new Date().toISOString().slice(0,10)
        });
        item.billed = true;
        toast('OS concluída e lançada no Financeiro!');
      } else {
        toast('Ordem de serviço salva!');
      }
      saveDB(); render();
    });

    // Preencher endereço automaticamente ao selecionar cliente cadastrado
    document.getElementById('osClient').addEventListener('change', e => {
      const addrInput = document.getElementById('osAddr');
      if (addrInput.value.trim()) return;
      const found = db.clients.find(c => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
      if (found && (found.address || found.city)) {
        addrInput.value = [found.address, found.city].filter(Boolean).join(', ');
      }
    });

    // Abrir endereço no Google Maps
    document.getElementById('osMapsBtn').onclick = () => {
      const addr = document.getElementById('osAddr').value.trim();
      if (!addr) return toast('Digite o endereço primeiro.');
      window.open(mapsUrl(addr), '_blank');
    };

    // Renderizar histórico dentro do modal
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

    // Renderizar fotos dentro do modal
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

  function openAgendaModal(item = null) {
    openModal(item ? 'Editar agendamento' : 'Novo agendamento', `
      <div class="field"><label>Título / Visita *</label><input name="title" required placeholder="Ex.: Visita técnica - João" value="${esc(item?.title)}"></div>
      <div class="form-row">
        <div class="field"><label>Data *</label><input name="date" type="date" required value="${esc(item?.date || new Date().toISOString().slice(0,10))}"></div>
        <div class="field"><label>Horário</label><input name="time" type="time" value="${esc(item?.time || '09:00')}"></div>
      </div>
      <div class="field">
        <label>Local / Endereço</label>
        <div class="addr-row">
          <input name="location" id="agAddr" value="${esc(item?.location)}">
          <button type="button" class="btn-sm maps" id="agMapsBtn">📍 Maps</button>
        </div>
      </div>
      <div class="field"><label>Observações</label><textarea name="notes">${esc(item?.notes)}</textarea></div>
    `, data => {
      if (item) Object.assign(item, data);
      else db.agenda.push({ id: uid(), done: false, ...data });
      db.agenda.sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));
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
        <div class="field"><label>Data</label><input name="date" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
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

    app.innerHTML = `
      <div class="stats">
        <div class="stat green"><small>Saldo em caixa</small><b>${brl(fin.balance)}</b></div>
        <div class="stat blue"><small>OS em aberto</small><b>${openOrders.length}</b></div>
        <div class="stat"><small>Clientes cadastrados</small><b>${db.clients.length}</b></div>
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
        <div class="card-head"><h3>Próximos agendamentos</h3><button class="secondary" id="goAgenda">Abrir agenda</button></div>
        ${db.agenda.filter(a => !a.done).slice(0,4).map(a => `
          <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
            <div><b>${esc(a.title)}</b><br><small style="color:var(--muted)">${esc(a.location || 'Sem local')}</small></div>
            <div style="text-align:right;font-size:13px"><b>${fmtDate(a.date)}</b><br>${esc(a.time)}</div>
          </div>`).join('') || `<div class="empty">Nenhum compromisso pendente.</div>`}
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
    document.getElementById('goOrders').onclick = () => document.querySelector('[data-page="orders"]').click();
    document.getElementById('goAgenda').onclick = () => document.querySelector('[data-page="agenda"]').click();
    document.getElementById('exportBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `backup-brendo-${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      toast('Backup baixado!');
    };
    document.getElementById('importBtn').onclick = () => document.getElementById('importFile').click();
    document.getElementById('importFile').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try { db = { ...defaultData, ...JSON.parse(r.result) }; saveDB(); render(); toast('Backup restaurado!'); }
        catch { toast('Arquivo inválido.'); }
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
            ${c.address ? `<a class="btn-sm maps" href="${mapsUrl([c.address, c.city].filter(Boolean).join(', '))}" target="_blank">📍 Maps</a> ` : ''}
            <button class="btn-sm" data-edit="${c.id}">Editar</button>
            <button class="btn-sm danger" data-del="${c.id}">Excluir</button>
          </td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty">Nenhum cliente encontrado.</div>`}
    </div>`;
    bindSearch();
    document.getElementById('addBtn').onclick = () => openClientModal();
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
          return `<tr>
            <td><b>${esc(o.code)}</b><br><small style="color:var(--muted)">${fmtDate(o.date)}</small></td>
            <td>
              <b>${esc(o.client)}</b>
              ${o.address ? `<br><a href="${mapsUrl(o.address)}" target="_blank" style="font-size:12px;color:var(--primary-dark);text-decoration:none">📍 ${esc(o.address)}</a>` : ''}
            </td>
            <td>
              ${esc(o.equipment)}
              <br><small style="color:var(--muted)">📝 ${histCount} reg. · 📷 ${photoCount} foto(s)</small>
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
      if (confirm('Excluir esta OS?')) { db.orders = db.orders.filter(x => x.id !== b.dataset.del); saveDB(); render(); toast('OS excluída.'); }
    });
  }

  function renderAgenda() {
    app.innerHTML = `<div class="card">
      <div class="card-head"><h3>Agenda de visitas (${db.agenda.length})</h3>
        <button class="primary" id="addBtn">＋ Agendar</button>
      </div>
      ${db.agenda.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Data / Hora</th><th>Visita</th><th>Local</th><th>Status</th><th>Ações</th></tr></thead>
        <tbody>${db.agenda.map(a => `<tr style="${a.done ? 'opacity:.55;text-decoration:line-through' : ''}">
          <td><b>${fmtDate(a.date)}</b><br><small>${esc(a.time)}</small></td>
          <td>${esc(a.title)}</td>
          <td>${a.location ? `<a href="${mapsUrl(a.location)}" target="_blank" style="color:var(--primary-dark);text-decoration:none">📍 ${esc(a.location)}</a>` : '-'}</td>
          <td><button class="btn-sm ok" data-toggle="${a.id}">${a.done ? 'Feito ✓' : 'Concluir'}</button></td>
          <td><button class="btn-sm" data-edit="${a.id}">Editar</button> <button class="btn-sm danger" data-del="${a.id}">Excluir</button></td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty">Nenhum compromisso agendado.</div>`}
    </div>`;
    document.getElementById('addBtn').onclick = () => openAgendaModal();
    app.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
      const it = db.agenda.find(x => x.id === b.dataset.toggle); it.done = !it.done; saveDB(); render();
    });
    app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openAgendaModal(db.agenda.find(x => x.id === b.dataset.edit)));
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Excluir agendamento?')) { db.agenda = db.agenda.filter(x => x.id !== b.dataset.del); saveDB(); render(); }
    });
  }

  function renderFinance() {
    const fin = calcFinance();
    app.innerHTML = `
      <div class="stats">
        <div class="stat green"><small>Entradas</small><b>${brl(fin.inSum)}</b></div>
        <div class="stat amber"><small>Saídas</small><b>${brl(fin.outSum)}</b></div>
        <div class="stat blue"><small>Saldo</small><b>${brl(fin.balance)}</b></div>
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
  }

  render();
})();
