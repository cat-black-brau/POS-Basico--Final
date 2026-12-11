import { InterfazUI as UI } from "../vista/InterfazUI.js";

export class ClassVenta {
  constructor(conexion, auth, inventario) {
    this.db = conexion.cliente;
    this.auth = auth;
    this.inventario = inventario;
    this.carrito = [];
    this.resumenCorte = {
      fecha: UI.fechaLocalHoy(),
      cantidad: 0,
      efectivo: 0,
      tarjeta: 0,
      transferencia: 0,
      total: 0,
    };
  }

  renderCatalogoPOS() {
    const body = UI.$("pos-products-body");
    if (!body) return;
    const q = (UI.$("pos-search")?.value || "").trim().toLowerCase();
    body.innerHTML = "";

    const filtrados = this.inventario.productos.filter(
      (p) =>
        p.activo !== false &&
        (p.nombre.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.material.toLowerCase().includes(q))
    );

    if (UI.$("pos-count")) UI.$("pos-count").textContent = `${filtrados.length} piezas`;

    if (filtrados.length === 0) {
      body.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Sin resultados</td></tr>';
      return;
    }

    for (const p of filtrados) {
      const sinStock = p.stock <= 0;
      const tr = document.createElement("tr");
      tr.className = sinStock ? "table-danger" : p.stock <= p.stock_minimo ? "table-warning" : "";
      tr.innerHTML = `
        <td><code>${p.sku}</code></td>
        <td>${p.nombre}</td>
        <td>${p.material}</td>
        <td class="text-end">${UI.dinero(p.precio)}</td>
        <td class="text-center">${p.stock}</td>
        <td class="text-end">
          <button type="button" class="btn btn-sm btn-primary" ${sinStock ? "disabled" : ""}>Agregar</button>
        </td>
      `;
      tr.querySelector("button").addEventListener("click", () => this.agregarAlCarrito(p));
      body.appendChild(tr);
    }
  }

  agregarAlCarrito(producto) {
    const existente = this.carrito.find((c) => c.producto_id === producto.id);
    if (existente) {
      if (existente.cantidad >= producto.stock) {
        return UI.mostrarAlerta(`No hay más stock de ${producto.nombre}`, "warning");
      }
      existente.cantidad += 1;
    } else {
      this.carrito.push({
        producto_id: producto.id,
        nombre: producto.nombre,
        precio: Number(producto.precio),
        max_stock: producto.stock,
        cantidad: 1,
      });
    }
    this.renderCarrito();
  }

  renderCarrito() {
    const body = UI.$("cart-body");
    if (!body) return;
    body.innerHTML = "";

    if (this.carrito.length === 0) {
      body.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Carrito vacío</td></tr>';
    } else {
      this.carrito.forEach((item, idx) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${item.nombre}<br><small class="text-muted">${UI.dinero(item.precio)} c/u</small></td>
          <td class="text-center">
            <div class="btn-group btn-group-sm">
              <button type="button" class="btn btn-outline-secondary btn-minus">-</button>
              <span class="btn btn-light disabled">${item.cantidad}</span>
              <button type="button" class="btn btn-outline-secondary btn-plus">+</button>
            </div>
          </td>
          <td class="text-end">${UI.dinero(item.precio * item.cantidad)}</td>
          <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger btn-del">x</button></td>
        `;
        tr.querySelector(".btn-minus").addEventListener("click", () => {
          item.cantidad -= 1;
          if (item.cantidad <= 0) this.carrito.splice(idx, 1);
          this.renderCarrito();
        });
        tr.querySelector(".btn-plus").addEventListener("click", () => {
          if (item.cantidad >= item.max_stock) return UI.mostrarAlerta("Stock máximo alcanzado", "warning");
          item.cantidad += 1;
          this.renderCarrito();
        });
        tr.querySelector(".btn-del").addEventListener("click", () => {
          this.carrito.splice(idx, 1);
          this.renderCarrito();
        });
        body.appendChild(tr);
      });
    }
    this.actualizarTotales();
  }

  actualizarTotales() {
    if (!UI.$("lbl-total")) return;
    const total = this.carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
    const metodo = UI.$("venta-metodo").value;
    UI.$("efectivo-group").classList.toggle("d-none", metodo !== "Efectivo");

    const recibido = Number(UI.$("venta-pago").value || 0);
    const cambio = metodo === "Efectivo" ? Math.max(0, recibido - total) : 0;

    UI.$("lbl-total").textContent = UI.dinero(total);
    UI.$("lbl-cambio").textContent = UI.dinero(cambio);
  }

  async cobrar() {
    if (this.carrito.length === 0) {
      return UI.mostrarAlerta("Agrega al menos una pieza antes de cobrar.", "warning");
    }

    const { data, error } = await this.db.rpc("fn_registrar_venta", {
      p_items: this.carrito.map((c) => ({ producto_id: c.producto_id, cantidad: c.cantidad })),
      p_cliente_nombre: UI.$("venta-cliente").value.trim(),
      p_metodo_pago: UI.$("venta-metodo").value,
      p_pago_recibido: Number(UI.$("venta-pago").value || 0),
    });

    if (error) {
      if (error.message.includes("suspendida")) {
        window.location.replace("./bloqueado.html");
        return;
      }
      throw new Error(error.message);
    }

    const copiaItems = [...this.carrito];
    this.carrito = [];
    UI.$("venta-cliente").value = "";
    UI.$("venta-pago").value = "0";
    this.mostrarTicket(data, copiaItems);
    await this.inventario.cargar();
    this.renderCatalogoPOS();
    this.renderCarrito();
    UI.mostrarAlerta(`Venta ${data.folio} cobrada correctamente.`, "success");
  }

  mostrarTicket(venta, items) {
    if (!UI.$("ticket-card")) return;
    UI.$("ticket-card").classList.remove("d-none");
    const filas = items
      .map((i) => `<tr><td>${i.cantidad}x ${i.nombre}</td><td class="text-end">${UI.dinero(i.precio * i.cantidad)}</td></tr>`)
      .join("");
    UI.$("ticket-content").innerHTML = `
      <p class="mb-1"><strong>${this.auth.negocio.nombre}</strong></p>
      <p class="mb-1"><strong>Folio:</strong> ${venta.folio}</p>
      <p class="mb-1"><strong>Cliente:</strong> ${venta.cliente_nombre || "Público en general"}</p>
      <p class="mb-2"><strong>Pago:</strong> ${venta.metodo_pago}</p>
      <table class="table table-sm mb-2"><tbody>${filas}</tbody></table>
      <div class="d-flex justify-content-between fw-bold"><span>Total:</span><span>${UI.dinero(venta.total)}</span></div>
      <div class="d-flex justify-content-between"><span>Recibido:</span><span>${UI.dinero(venta.pago_recibido)}</span></div>
      <div class="d-flex justify-content-between"><span>Cambio:</span><span>${UI.dinero(venta.cambio)}</span></div>
    `;
  }

  async cargarVentasYCorte() {
    const body = UI.$("ventas-body");
    const foot = UI.$("ventas-foot");
    if (!body) return;

    const fechaFiltro = UI.$("ventas-fecha")?.value || "";
    const filtroMetodo = UI.$("ventas-filtro-metodo")?.value || "todos";
    const filtroUsuario = UI.$("ventas-filtro-cajero")?.value || "todos";
    const esCajero = this.auth.perfil?.rol === "cajero";

    const { data, error } = await this.db
      .from("ventas")
      .select("*")
      .eq("negocio_id", this.auth.perfil.negocio_id)
      .order("creado_en", { ascending: false })
      .limit(500);

    if (error) return UI.mostrarAlerta(error.message, "danger");

    let ventasBase = data || [];
    if (esCajero) {
      const uid = this.auth.perfil.id;
      const nombreCajero = (this.auth.perfil.nombre || "").trim().toLowerCase();
      ventasBase = ventasBase.filter((v) => {
        const idVenta = v.usuario_id || v.cajero_id || v.user_id || "";
        if (idVenta) return idVenta === uid;
        return (v.cajero_nombre || "").trim().toLowerCase() === nombreCajero;
      });
    } else if (filtroUsuario !== "todos") {
      ventasBase = ventasBase.filter((v) => {
        const idVenta = v.usuario_id || v.cajero_id || v.user_id || "";
        return idVenta === filtroUsuario;
      });
    }

    let ventasTabla = [...ventasBase];
    if (fechaFiltro) {
      ventasTabla = ventasTabla.filter(
        (v) => UI.fechaLocalHoy(new Date(v.creado_en)) === fechaFiltro
      );
    }
    if (filtroMetodo !== "todos") {
      ventasTabla = ventasTabla.filter((v) => v.metodo_pago === filtroMetodo);
    }

    body.innerHTML = "";
    let totalTabla = 0;

    for (const v of ventasTabla) {
      const monto = Number(v.total || 0);
      totalTabla += monto;

      const fechaHora = new Date(v.creado_en).toLocaleString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });

      const badgeMetodo =
        v.metodo_pago === "Efectivo"
          ? '<span class="badge text-bg-success">Efectivo</span>'
          : v.metodo_pago === "Tarjeta"
          ? '<span class="badge text-bg-primary">Tarjeta</span>'
          : '<span class="badge text-bg-info text-dark">Transferencia</span>';

      body.insertAdjacentHTML(
        "beforeend",
        `<tr>
          <td><code>${v.folio}</code></td>
          <td class="small">${fechaHora}</td>
          <td>${v.cajero_nombre}</td>
          <td>${v.cliente_nombre || "-"}</td>
          <td>${badgeMetodo}</td>
          <td class="text-end fw-bold">${UI.dinero(monto)}</td>
        </tr>`
      );
    }

    if (ventasTabla.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Sin ventas con los filtros actuales</td></tr>`;
    }

    if (foot) {
      const etiquetaFiltro =
        filtroMetodo === "todos" ? "TOTAL" : `TOTAL (${filtroMetodo.toUpperCase()})`;
      foot.innerHTML = `
        <tr class="table-dark fw-bold">
          <td colspan="4">${etiquetaFiltro} (${ventasTabla.length} ${ventasTabla.length === 1 ? "venta" : "ventas"})</td>
          <td class="text-end">Total:</td>
          <td class="text-end fs-6">${UI.dinero(totalTabla)}</td>
        </tr>
      `;
    }

    const fechaCorte = fechaFiltro || UI.fechaLocalHoy();
    const ventasCorte = ventasBase.filter(
      (v) => UI.fechaLocalHoy(new Date(v.creado_en)) === fechaCorte
    );

    let totalDia = 0;
    let totalEfectivo = 0;
    let totalTarjeta = 0;
    let totalTransferencia = 0;

    for (const v of ventasCorte) {
      const monto = Number(v.total || 0);
      totalDia += monto;
      if (v.metodo_pago === "Efectivo") totalEfectivo += monto;
      else if (v.metodo_pago === "Tarjeta") totalTarjeta += monto;
      else if (v.metodo_pago === "Transferencia") totalTransferencia += monto;
    }

    this.resumenCorte = {
      fecha: fechaCorte,
      cantidad: ventasCorte.length,
      efectivo: totalEfectivo,
      tarjeta: totalTarjeta,
      transferencia: totalTransferencia,
      total: totalDia,
    };

    if (UI.$("corte-lbl-fecha")) UI.$("corte-lbl-fecha").textContent = fechaCorte;
    if (UI.$("corte-total-ventas")) UI.$("corte-total-ventas").textContent = UI.dinero(totalDia);
    if (UI.$("corte-cant-ventas")) UI.$("corte-cant-ventas").textContent = `${ventasCorte.length} ventas`;
    if (UI.$("corte-efectivo")) UI.$("corte-efectivo").textContent = UI.dinero(totalEfectivo);
    if (UI.$("corte-tarjeta")) UI.$("corte-tarjeta").textContent = UI.dinero(totalTarjeta);
    if (UI.$("corte-transferencia")) UI.$("corte-transferencia").textContent = UI.dinero(totalTransferencia);

    this.recalcularCorteCaja();
    await this.cargarHistorialCortes(fechaCorte);
  }

  recalcularCorteCaja() {
    if (!UI.$("corte-esperado")) return;
    const fondoInicial = Number(UI.$("corte-fondo")?.value || 0);
    const efectivoVentas = this.resumenCorte.efectivo;
    const esperado = fondoInicial + efectivoVentas;

    UI.$("corte-esperado").textContent = UI.dinero(esperado);

    const inputContado = UI.$("corte-contado");
    const lblDif = UI.$("corte-diferencia");
    const badgeEstado = UI.$("corte-estado-badge");

    if (!inputContado || !lblDif) return;

    const contado = Number(inputContado.value || 0);
    const diferencia = Number((contado - esperado).toFixed(2));

    lblDif.textContent = `${diferencia > 0 ? "+" : ""}${UI.dinero(diferencia)}`;

    if (Math.abs(diferencia) < 0.01) {
      lblDif.className = "fw-bold text-success";
      if (badgeEstado) {
        badgeEstado.className = "badge text-bg-success";
        badgeEstado.textContent = "Caja Cuadrada";
      }
    } else if (diferencia > 0) {
      lblDif.className = "fw-bold text-primary";
      if (badgeEstado) {
        badgeEstado.className = "badge text-bg-primary";
        badgeEstado.textContent = "Sobrante en Caja";
      }
    } else {
      lblDif.className = "fw-bold text-danger";
      if (badgeEstado) {
        badgeEstado.className = "badge text-bg-danger";
        badgeEstado.textContent = "Faltante en Caja";
      }
    }
  }

  async guardarCorteCaja() {
    const fondoInicial = Number(UI.$("corte-fondo")?.value || 0);
    const contado = Number(UI.$("corte-contado")?.value || 0);
    const observaciones = (UI.$("corte-obs")?.value || "").trim();
    const esperado = Number((fondoInicial + this.resumenCorte.efectivo).toFixed(2));
    const diferencia = Number((contado - esperado).toFixed(2));

    const registro = {
      negocio_id: this.auth.perfil.negocio_id,
      usuario_id: this.auth.perfil.id,
      usuario_nombre: this.auth.perfil.nombre,
      rol: this.auth.perfil.rol,
      fecha_corte: this.resumenCorte.fecha,
      cantidad_ventas: this.resumenCorte.cantidad,
      fondo_inicial: fondoInicial,
      ventas_efectivo: this.resumenCorte.efectivo,
      ventas_tarjeta: this.resumenCorte.tarjeta,
      ventas_transferencia: this.resumenCorte.transferencia,
      total_ventas: this.resumenCorte.total,
      efectivo_esperado: esperado,
      efectivo_contado: contado,
      diferencia: diferencia,
      observaciones: observaciones,
    };

    const { error } = await this.db.from("cortes_caja").insert(registro);

    this.mostrarComprobanteCorte(registro);

    if (error) {
      throw new Error(error.message);
    }

    UI.mostrarAlerta("Corte de caja guardado correctamente.", "success");
    await this.cargarHistorialCortes(this.resumenCorte.fecha);
  }

  mostrarComprobanteCorte(c) {
    const card = UI.$("corte-ticket-card");
    const content = UI.$("corte-ticket-content");
    if (!card || !content) return;

    card.classList.remove("d-none");
    const estadoTexto =
      Math.abs(c.diferencia) < 0.01
        ? "CUADRADO"
        : c.diferencia > 0
        ? `SOBRANTE (+${UI.dinero(c.diferencia)})`
        : `FALTANTE (${UI.dinero(c.diferencia)})`;

    content.innerHTML = `
      <p class="mb-1"><strong>${this.auth.negocio.nombre}</strong> — CORTE DE CAJA</p>
      <p class="mb-1"><strong>Fecha del corte:</strong> ${c.fecha_corte}</p>
      <p class="mb-1"><strong>Realizado por:</strong> ${c.usuario_nombre} (${c.rol.toUpperCase()})</p>
      <p class="mb-2"><strong>Ventas del día:</strong> ${c.cantidad_ventas}</p>
      <hr class="my-2" />
      <div class="d-flex justify-content-between"><span>Fondo inicial en caja:</span><span>${UI.dinero(c.fondo_inicial)}</span></div>
      <div class="d-flex justify-content-between"><span>(+) Ventas en Efectivo:</span><span>${UI.dinero(c.ventas_efectivo)}</span></div>
      <div class="d-flex justify-content-between fw-bold"><span>(=) Debe haber en caja:</span><span>${UI.dinero(c.efectivo_esperado)}</span></div>
      <div class="d-flex justify-content-between"><span>Efectivo físico contado:</span><span>${UI.dinero(c.efectivo_contado)}</span></div>
      <div class="d-flex justify-content-between fw-bold"><span>Resultado:</span><span>${estadoTexto}</span></div>
      <hr class="my-2" />
      <div class="d-flex justify-content-between"><span>Ventas con Tarjeta:</span><span>${UI.dinero(c.ventas_tarjeta)}</span></div>
      <div class="d-flex justify-content-between"><span>Ventas por Transferencia:</span><span>${UI.dinero(c.ventas_transferencia)}</span></div>
      <div class="d-flex justify-content-between fw-bold fs-6 mt-1"><span>TOTAL VENDIDO DÍA:</span><span>${UI.dinero(c.total_ventas)}</span></div>
      ${c.observaciones ? `<p class="mt-2 mb-0 text-muted"><strong>Obs:</strong> ${c.observaciones}</p>` : ""}
    `;
  }

  async cargarHistorialCortes(fechaObjetivo) {
    const body = UI.$("cortes-historial-body");
    if (!body) return;

    let query = this.db
      .from("cortes_caja")
      .select("*")
      .eq("negocio_id", this.auth.perfil.negocio_id)
      .order("id", { ascending: false })
      .limit(30);

    if (this.auth.perfil?.rol === "cajero") {
      query = query.eq("usuario_id", this.auth.perfil.id);
    }

    const { data, error } = await query;
    if (error) {
      body.innerHTML = '<tr><td colspan="7" class="text-center text-muted small">Sin historial de cortes</td></tr>';
      return;
    }

    const lista = (data || []).filter((c) => c.fecha_corte === fechaObjetivo);
    body.innerHTML = "";

    if (lista.length === 0) {
      body.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Sin cortes guardados para ${fechaObjetivo}</td></tr>`;
      return;
    }

    for (const c of lista) {
      const hora = new Date(c.creado_en).toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const dif = Number(c.diferencia || 0);
      const badge =
        Math.abs(dif) < 0.01
          ? '<span class="badge text-bg-success">Cuadrado</span>'
          : dif > 0
          ? `<span class="badge text-bg-primary">+${UI.dinero(dif)}</span>`
          : `<span class="badge text-bg-danger">${UI.dinero(dif)}</span>`;

      body.insertAdjacentHTML(
        "beforeend",
        `<tr>
          <td>${hora}</td>
          <td>${c.usuario_nombre} <small class="text-muted">(${c.rol})</small></td>
          <td class="text-end">${UI.dinero(c.total_ventas)}</td>
          <td class="text-end">${UI.dinero(c.efectivo_esperado)}</td>
          <td class="text-end">${UI.dinero(c.efectivo_contado)}</td>
          <td class="text-end">${badge}</td>
          <td class="small text-muted">${c.observaciones || "-"}</td>
        </tr>`
      );
    }
  }

  async cargarFiltroCajeros() {
    const sel = UI.$("ventas-filtro-cajero");
    if (!sel) return;
    const { data } = await this.db
      .from("perfiles")
      .select("id, nombre, rol")
      .eq("negocio_id", this.auth.perfil.negocio_id)
      .order("nombre");

    if (!data) return;
    sel.innerHTML = '<option value="todos">Todos los usuarios</option>';
    for (const u of data) {
      sel.insertAdjacentHTML(
        "beforeend",
        `<option value="${u.id}">${u.nombre} (${u.rol.toUpperCase()})</option>`
      );
    }
  }
}