import { ConexionSupabase } from "../../modelo/ConexionSupabase.js";
import { InterfazUI as UI } from "../InterfazUI.js";
import { ClassAuth } from "../../controlador/ClassAuth.js";
import { ClassSuperAdmin } from "../../controlador/ClassSuperAdmin.js";

const conexion = new ConexionSupabase();
let auth, superAdmin;

async function iniciarSuperAdmin() {
  UI.iniciarPWA("../sw.js");

  if (!conexion.conectar()) {
    window.location.replace("../index.html");
    return;
  }

  auth = new ClassAuth(conexion);
  const permitido = await auth.protegerPagina(["superadmin"]);
  if (!permitido) return;

  superAdmin = new ClassSuperAdmin(conexion);

  const vence = new Date();
  vence.setDate(vence.getDate() + 30);
  UI.$("sa-neg-vence").value = vence.toISOString().slice(0, 10);

  await superAdmin.cargarNegocios();
}

UI.$("btn-logout").addEventListener("click", () => auth.cerrarSesion("../index.html"));

UI.$("sa-negocio-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await superAdmin.crearJoyeriaYAdmin({
      nombreNeg: UI.$("sa-neg-nombre").value.trim(),
      telNeg: UI.$("sa-neg-tel").value.trim(),
      venceNeg: UI.$("sa-neg-vence").value,
      admNombre: UI.$("sa-adm-nombre").value.trim(),
      admEmail: UI.$("sa-adm-email").value.trim(),
      admPass: UI.$("sa-adm-pass").value,
    });
    UI.$("sa-negocio-form").reset();
    const vence = new Date();
    vence.setDate(vence.getDate() + 30);
    UI.$("sa-neg-vence").value = vence.toISOString().slice(0, 10);
    UI.mostrarAlerta("Joyería y su Administrador creados correctamente.", "success");
    await superAdmin.cargarNegocios();
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

UI.$("sa-edit-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await superAdmin.guardarEdicion({
      negocioId: UI.$("sa-edit-id").value,
      adminId: UI.$("sa-edit-admin-id").value,
      telefono: UI.$("sa-edit-tel").value.trim(),
      email: UI.$("sa-edit-email").value.trim(),
      password: UI.$("sa-edit-pass").value,
      fechaVence: UI.$("sa-edit-vence").value,
      mensajeBloqueo: UI.$("sa-edit-msg").value.trim(),
    });
    UI.mostrarAlerta("Datos de la joyería y credenciales actualizados.", "success");
    await superAdmin.cargarNegocios();
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

UI.$("btn-sa-refresh").addEventListener("click", () => superAdmin.cargarNegocios());

iniciarSuperAdmin();
