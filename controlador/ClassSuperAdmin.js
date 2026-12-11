import { InterfazUI as UI } from "../vista/InterfazUI.js";

export class ClassSuperAdmin {
  constructor(conexion) {
    this.conexion = conexion;
    this.db = conexion.cliente;
    this.modalEditar = null;
  }

  async cargarNegocios() {
    const { data, error } = await this.db
      .from("negocios")
      .select("*")
      .order("creado_en", { ascending: false });

    if (error) return UI.mostrarAlerta(error.message, "danger");

    const body = UI.$("sa-negocios-body");
    body.innerHTML = "";

    if (!data || data.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No hay joyerías registradas aún</td></tr>';
      return;
    }

    const hoy = new Date().toISOString().slice(0, 10);
    for (const n of data) {
      const vencida = n.fecha_vencimiento && n.fecha_vencimiento < hoy;
      const bloqueada = n.estado === "suspendida" || vencida;
      const tr = document.createElement("tr");
      tr.className = bloqueada ? "table-danger" : "";
      tr.innerHTML = `
        <td><strong>${n.nombre}</strong></td>
        <td>${n.telefono || "-"}</td>
        <td>${
          n.estado === "activa"
            ? vencida
              ? '<span class="badge text-bg-warning">Vencida</span>'
              : '<span class="badge text-bg-success">Activa</span>'
            : '<span class="badge text-bg-danger">Suspendida</span>'
        }</td>
        <td>${n.fecha_vencimiento || "-"}</td>
        <td class="text-nowrap">
          <button type="button" class="btn btn-sm ${n.estado === "activa" ? "btn-outline-danger" : "btn-outline-success"} btn-toggle">
            ${n.estado === "activa" ? "Bloquear" : "Activar"}
          </button>
          <button type="button" class="btn btn-sm btn-outline-primary btn-plus30">+30 días</button>
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit">Editar</button>
        </td>
      `;

      tr.querySelector(".btn-toggle").addEventListener("click", () => this.cambiarEstado(n));
      tr.querySelector(".btn-plus30").addEventListener("click", () => this.renovar30Dias(n, hoy));
      tr.querySelector(".btn-edit").addEventListener("click", () => this.abrirEditor(n));
      body.appendChild(tr);
    }
  }

  async crearJoyeriaYAdmin(datos) {
    const tempClient = this.conexion.crearClienteTemporal();
    const { data: authData, error: authErr } = await tempClient.auth.signUp({
      email: datos.admEmail,
      password: datos.admPass,
    });

    if (authErr || !authData.user) {
      throw new Error(authErr?.message || "No se pudo crear la cuenta de acceso en Auth.");
    }

    const { data: negocio, error: negErr } = await this.db
      .from("negocios")
      .insert({
        nombre: datos.nombreNeg,
        telefono: datos.telNeg,
        fecha_vencimiento: datos.venceNeg,
        estado: "activa",
      })
      .select()
      .single();

    if (negErr) throw new Error(`Error creando negocio: ${negErr.message}`);

    const { error: perfErr } = await this.db.from("perfiles").insert({
      id: authData.user.id,
      negocio_id: negocio.id,
      nombre: datos.admNombre,
      email: datos.admEmail,
      rol: "admin",
      activo: true,
    });

    if (perfErr) throw new Error(`Error asignando perfil admin: ${perfErr.message}`);
  }

  async cambiarEstado(negocio) {
    const nuevoEstado = negocio.estado === "activa" ? "suspendida" : "activa";
    const { error } = await this.db.from("negocios").update({ estado: nuevoEstado }).eq("id", negocio.id);
    if (error) return UI.mostrarAlerta(error.message, "danger");
    UI.mostrarAlerta(`Joyería "${negocio.nombre}" marcada como ${nuevoEstado}.`, "info");
    this.cargarNegocios();
  }

  async renovar30Dias(negocio, hoy) {
    const base = negocio.fecha_vencimiento && negocio.fecha_vencimiento > hoy
      ? new Date(negocio.fecha_vencimiento)
      : new Date();
    base.setDate(base.getDate() + 30);
    const nuevaFecha = base.toISOString().slice(0, 10);

    const { error } = await this.db
      .from("negocios")
      .update({ estado: "activa", fecha_vencimiento: nuevaFecha })
      .eq("id", negocio.id);

    if (error) return UI.mostrarAlerta(error.message, "danger");
    UI.mostrarAlerta(`Suscripción renovada hasta ${nuevaFecha}.`, "success");
    this.cargarNegocios();
  }

  async abrirEditor(negocio) {
    const { data: adminPerfil, error } = await this.db
      .from("perfiles")
      .select("id, email")
      .eq("negocio_id", negocio.id)
      .eq("rol", "admin")
      .limit(1)
      .maybeSingle();

    if (error) {
      return UI.mostrarAlerta(`No se pudo cargar el administrador: ${error.message}`, "danger");
    }

    UI.$("sa-edit-id").value = negocio.id;
    UI.$("sa-edit-admin-id").value = adminPerfil?.id || "";
    UI.$("sa-edit-name").textContent = negocio.nombre;
    UI.$("sa-edit-tel").value = negocio.telefono || "";
    UI.$("sa-edit-email").value = adminPerfil?.email || "";
    UI.$("sa-edit-pass").value = "";
    UI.$("sa-edit-vence").value = negocio.fecha_vencimiento || "";
    UI.$("sa-edit-msg").value = negocio.mensaje_bloqueo || "";

    const modalEl = UI.$("sa-edit-modal");
    this.modalEditar = bootstrap.Modal.getOrCreateInstance(modalEl);
    this.modalEditar.show();
  }

  async guardarEdicion(datos) {
    const { error } = await this.db.rpc("fn_superadmin_actualizar_negocio", {
      p_negocio_id: datos.negocioId,
      p_admin_id: datos.adminId || null,
      p_telefono: datos.telefono,
      p_fecha_vencimiento: datos.fechaVence || null,
      p_mensaje_bloqueo: datos.mensajeBloqueo,
      p_email: datos.email,
      p_password: datos.password,
    });

    if (error) throw new Error(error.message);

    if (this.modalEditar) {
      this.modalEditar.hide();
    }
  }
}
