import { InterfazUI as UI } from "../vista/InterfazUI.js";

export class ClassInventario {
  constructor(conexion, auth) {
    this.db = conexion.cliente;
    this.auth = auth;
    this.productos = [];
  }

  async cargar() {
    const { data, error } = await this.db
      .from("productos")
      .select("*")
      .eq("negocio_id", this.auth.perfil.negocio_id)
      .order("nombre", { ascending: true });

    if (error) {
      UI.mostrarAlerta(error.message, "danger");
      return;
    }
    this.productos = data || [];
    this.renderTablaInventario();
  }

  renderTablaInventario() {
    const body = UI.$("inv-body");
    if (!body) return;

    const esEditable = Boolean(UI.$("prod-form"));
    body.innerHTML = "";

    if (this.productos.length === 0) {
      body.innerHTML = `<tr><td colspan="${esEditable ? 9 : 8}" class="text-center text-muted">No hay piezas registradas</td></tr>`;
      return;
    }

    for (const p of this.productos) {
      const activo = p.activo !== false;
      const stock = Number(p.stock || 0);
      const minimo = Number(p.stock_minimo || 0);

      let badgeEstado = '<span class="badge text-bg-success">Disponible</span>';
      let claseFila = "";

      if (!activo) {
        badgeEstado = '<span class="badge text-bg-secondary">Baja</span>';
        claseFila = "table-secondary text-muted";
      } else if (stock <= 0) {
        badgeEstado = '<span class="badge text-bg-danger">Sin stock</span>';
        claseFila = "table-danger";
      } else if (stock <= minimo) {
        badgeEstado = '<span class="badge text-bg-warning text-dark">Stock bajo</span>';
        claseFila = "table-warning";
      }

      const tr = document.createElement("tr");
      if (claseFila) tr.className = claseFila;

      tr.innerHTML = `
        <td><code>${p.sku}</code></td>
        <td>${p.nombre}</td>
        <td>${p.categoria || "-"}</td>
        <td>${p.material || "-"}</td>
        <td class="text-end">${Number(p.peso_gramos || 0).toFixed(2)} g</td>
        <td class="text-end">${UI.dinero(p.precio)}</td>
        <td class="text-center fw-bold">${stock}</td>
        <td>${badgeEstado}</td>
        ${
          esEditable
            ? `<td class="text-nowrap">
                <div class="btn-group btn-group-sm">
                  <button type="button" class="btn btn-outline-success btn-sumar" title="Sumar 1 al stock">+1</button>
                  <button type="button" class="btn btn-outline-primary btn-editar">Editar</button>
                  <button type="button" class="btn ${activo ? "btn-outline-danger" : "btn-outline-dark"} btn-estado">
                    ${activo ? "Baja" : "Activar"}
                  </button>
                </div>
              </td>`
            : ""
        }
      `;

      if (esEditable) {
        tr.querySelector(".btn-sumar").addEventListener("click", () => this.ajustarStock(p, 1));
        tr.querySelector(".btn-editar").addEventListener("click", () => this.cargarEnFormulario(p));
        tr.querySelector(".btn-estado").addEventListener("click", () => this.alternarEstado(p));
      }

      body.appendChild(tr);
    }
  }

  cargarEnFormulario(p) {
    if (!UI.$("prod-form")) return;

    const esCajero = this.auth.perfil?.rol === "cajero";

    UI.$("prod-id").value = p.id;
    UI.$("prod-sku").value = p.sku || "";
    UI.$("prod-nombre").value = p.nombre || "";

    // Solo para cajero: bloquear SKU y Nombre al editar una pieza existente
    UI.$("prod-sku").disabled = esCajero;
    UI.$("prod-nombre").disabled = esCajero;
    UI.$("prod-lock-msg")?.classList.toggle("d-none", !esCajero);

    const selCat = UI.$("prod-categoria");
    if (selCat) {
      const existe = Array.from(selCat.options).some((opt) => opt.value === p.categoria);
      if (!existe && p.categoria) {
        selCat.insertAdjacentHTML("beforeend", `<option value="${p.categoria}">${p.categoria}</option>`);
      }
      selCat.value = p.categoria || "Anillos";
    }

    UI.$("prod-material").value = p.material || "";
    UI.$("prod-peso").value = Number(p.peso_gramos || 0);
    UI.$("prod-precio").value = Number(p.precio || 0);
    UI.$("prod-stock").value = Number(p.stock || 0);
    UI.$("prod-minimo").value = Number(p.stock_minimo ?? 2);

    if (UI.$("prod-estado")) {
      UI.$("prod-estado").value = p.activo === false ? "false" : "true";
    }

    if (UI.$("prod-form-title")) UI.$("prod-form-title").textContent = `Editar Pieza (${p.sku})`;
    UI.$("btn-prod-cancel")?.classList.remove("d-none");
    UI.$("prod-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  limpiarFormulario() {
    const form = UI.$("prod-form");
    if (!form) return;
    form.reset();
    UI.$("prod-id").value = "";

    // Volver a habilitar SKU y Nombre para agregar una pieza nueva
    UI.$("prod-sku").disabled = false;
    UI.$("prod-nombre").disabled = false;
    UI.$("prod-lock-msg")?.classList.add("d-none");

    if (UI.$("prod-peso")) UI.$("prod-peso").value = "0";
    if (UI.$("prod-minimo")) UI.$("prod-minimo").value = "2";
    if (UI.$("prod-estado")) UI.$("prod-estado").value = "true";
    if (UI.$("prod-form-title")) UI.$("prod-form-title").textContent = "Nueva Pieza";
    UI.$("btn-prod-cancel")?.classList.add("d-none");
  }

  async guardar(id, datos) {
    const negocioId = this.auth.perfil.negocio_id;
    const esCajero = this.auth.perfil?.rol === "cajero";

    if (id) {
      let datosActualizar = { ...datos };
      // Protección adicional: el cajero nunca modifica SKU ni Nombre al editar
      if (esCajero) {
        delete datosActualizar.sku;
        delete datosActualizar.nombre;
      }

      const { data, error } = await this.db
        .from("productos")
        .update(datosActualizar)
        .eq("id", id)
        .eq("negocio_id", negocioId)
        .select();

      if (error) throw new Error(error.message);
      if (!data || data.length === 0) {
        throw new Error("No se pudo actualizar la pieza. Revisa permisos en la base de datos.");
      }
    } else {
      const { error } = await this.db
        .from("productos")
        .insert({ ...datos, negocio_id: negocioId })
        .select();

      if (error) throw new Error(error.message);
    }

    await this.cargar();
  }

  async ajustarStock(p, delta) {
    try {
      const nuevoStock = Math.max(0, Number(p.stock || 0) + delta);
      await this.guardar(p.id, { stock: nuevoStock });
      UI.mostrarAlerta(`Stock de ${p.nombre} actualizado a ${nuevoStock}.`, "success");
    } catch (err) {
      UI.mostrarAlerta(err.message, "danger");
    }
  }

  async alternarEstado(p) {
    try {
      const nuevoEstado = p.activo === false;
      await this.guardar(p.id, { activo: nuevoEstado });
      UI.mostrarAlerta(
        nuevoEstado ? `${p.nombre} activada (Disponible).` : `${p.nombre} dada de baja.`,
        "info"
      );
    } catch (err) {
      UI.mostrarAlerta(err.message, "danger");
    }
  }
}