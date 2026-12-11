export class InterfazUI {
  static $(id) {
    return document.getElementById(id);
  }

  static dinero(cantidad) {
    return `$${Number(cantidad || 0).toFixed(2)}`;
  }

  static fechaLocalHoy(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  static mostrarAlerta(mensaje, tipo = "info") {
    const box = this.$("alert-box");
    if (!box) return;
    box.className = `alert alert-${tipo}`;
    box.textContent = mensaje;
    box.classList.remove("d-none");
    clearTimeout(this._alertTimer);
    this._alertTimer = setTimeout(() => box.classList.add("d-none"), 5000);
  }

  static imprimirTicket(idContenido) {
    const origen = this.$(idContenido);
    if (!origen) return;

    if (!document.getElementById("estilo-impresion-ticket")) {
      const style = document.createElement("style");
      style.id = "estilo-impresion-ticket";
      style.textContent = `
        #print-area { display: none; }
        @media print {
          @page { margin: 10mm; }
          body { background: #fff !important; }
          body > *:not(#print-area) { display: none !important; }
          #print-area {
            display: block !important;
            width: 100%;
            max-width: 340px;
            margin: 0 auto;
            padding: 14px;
            border: 1px solid #dee2e6;
            border-radius: 6px;
            font-size: 13px;
            color: #000;
          }
        }
      `;
      document.head.appendChild(style);
    }

    let area = document.getElementById("print-area");
    if (!area) {
      area = document.createElement("div");
      area.id = "print-area";
      document.body.appendChild(area);
    }

    area.innerHTML = origen.innerHTML;
    window.print();
  }

  static iniciarPWA(swRuta = "./sw.js") {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(swRuta).catch(() => {});
    }

    const btnInstall = this.$("btn-install-pwa");
    if (!btnInstall) return;

    let deferredPrompt = null;
    const estaEnAppInstalada =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    if (estaEnAppInstalada) {
      btnInstall.classList.add("d-none");
      return;
    }

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e;
      btnInstall.classList.remove("d-none");
    });

    btnInstall.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        btnInstall.classList.add("d-none");
      }
      deferredPrompt = null;
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      btnInstall.classList.add("d-none");
    });
  }
}