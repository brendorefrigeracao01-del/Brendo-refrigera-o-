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
        osWppLink.style.pointerEvents = 'auto';
        osWppLink.style.opacity = '1';
        osWppInfo.textContent = `WhatsApp: ${cli.phone}`;
      } else {
        osWppLink.href = `https://wa.me/?text=${msg}`;
        osWppInfo.textContent = 'Sem telefone salvo no cadastro (abre WhatsApp com mensagem pronta)';
      }
    }
    atualizarLinkWppOS();
    osClientInput.addEventListener('input', atualizarLinkWppOS);
    osClientInput.addEventListener('change', atualizarLinkWppOS);
