import { ConexionSupabase } from "../../modelo/ConexionSupabase.js";
import { InterfazUI as UI } from "../InterfazUI.js";
import { ClassAuth } from "../../controlador/ClassAuth.js";

const conexion = new ConexionSupabase();
let auth;

async function iniciarLogin() {
  UI.iniciarPWA("./sw.js");

  if (!conexion.conectar()) {
    UI.$("setup-view").classList.remove("d-none");
    UI.$("login-view").classList.add("d-none");
    return;
  }

  UI.$("setup-view").classList.add("d-none");
  UI.$("reset-config-wrap").classList.toggle("d-none", !conexion.desdeLocal);

  auth = new ClassAuth(conexion);

  try {
    const estado = await auth.evaluarEstado(false);
    if (estado.rol) {
      window.location.replace(estado.destino);
      return;
    }
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }

  UI.$("login-view").classList.remove("d-none");
}

UI.$("setup-form").addEventListener("submit", (e) => {
  e.preventDefault();
  localStorage.setItem("sb_url", UI.$("setup-url").value.trim());
  localStorage.setItem("sb_key", UI.$("setup-key").value.trim());
  iniciarLogin();
});

UI.$("btn-reset-config").addEventListener("click", () => {
  localStorage.removeItem("sb_url");
  localStorage.removeItem("sb_key");
  iniciarLogin();
});

UI.$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await auth.iniciarSesion(UI.$("login-email").value, UI.$("login-password").value);
    const estado = await auth.evaluarEstado(false);
    if (estado.rol) {
      window.location.replace(estado.destino);
    }
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

iniciarLogin();
