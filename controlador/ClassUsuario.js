import { InterfazUI as UI } from "../vista/InterfazUI.js";

export class ClassUsuario {
  constructor(conexion, auth) {
    this.conexion = conexion;
    this.db = conexion.cliente;
    this.auth = auth;
  }

  async cargarUsuarios() {
    const body = UI.$("users-body");
    if (!body) return;

    const { data, error } = await this.db
      .from("perfiles")
      .select("*")
      .eq("negocio_id", this.auth.perfil.negocio_id)
      .order("creado_en");

    if (error) return UI.mostrarAlerta(error.message, "danger");

    body.innerHTML = "";

    for (const u of data) {
      const colorRol = u.rol === "admin" ? "danger" : u.rol === "gerente" ? "primary" : "secondary";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${u.nombre}</td>
        <td>${u.email}</td>
        <td><span class="badge text-bg-${colorRol}">${u.rol.toUpperCase()}</span></td>
        <td>${u.activo ? '<span class="badge text-bg-success">Activo</span>' : '<span class="badge text-bg-secondary">Inactivo</span>'}</td>
        <td>
          ${
            u.id === this.auth.perfil.id
              ? '<span class="small text-muted">Tu usuario</span>'
              : `<button type="button" class="btn btn-sm btn-outline-${u.activo ? "danger" : "success"}">${
                  u.activo ? "Desactivar" : "Activar"
                }</button>`
          }
        </td>
      `;

      const btn = tr.querySelector("button");
      if (btn) {
        btn.addEventListener("click", async () => {
          const { error: uErr } = await this.db.from("perfiles").update({ activo: !u.activo }).eq("id", u.id);
          if (uErr) return UI.mostrarAlerta(uErr.message, "danger");
          this.cargarUsuarios();
        });
      }
      body.appendChild(tr);
    }
  }

  async agregar(nombre, email, password, rol) {
    const tempClient = this.conexion.crearClienteTemporal();
    const { data: authData, error: authErr } = await tempClient.auth.signUp({ email, password });

    if (authErr || !authData.user) {
      throw new Error(authErr?.message || "No se pudo registrar el correo en Auth.");
    }

    const { error: perfErr } = await this.db.from("perfiles").insert({
      id: authData.user.id,
      negocio_id: this.auth.perfil.negocio_id,
      nombre,
      email,
      rol,
      activo: true,
    });

    if (perfErr) throw new Error(perfErr.message);
    await this.cargarUsuarios();
  }
}
