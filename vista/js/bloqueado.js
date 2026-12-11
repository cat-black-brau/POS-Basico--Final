import { ConexionSupabase } from "../../modelo/ConexionSupabase.js";
import { InterfazUI as UI } from "../InterfazUI.js";
import { ClassAuth } from "../../controlador/ClassAuth.js";

const conexion = new ConexionSupabase();
let auth;

async function iniciarBloqueado() {
  UI.iniciarPWA("../sw.js");

  if (!conexion.conectar()) {
    window.location.replace("../index.html");
    return;
  }

  auth = new ClassAuth(conexion);
  const permitido = await auth.protegerPagina(["bloqueado"]);
  if (!permitido) return;

  UI.$("blocked-negocio").textContent = auth.negocio.nombre;
  UI.$("blocked-message").textContent = auth.negocio.mensaje_bloqueo;
  UI.$("blocked-estado").textContent = auth.negocio.estado.toUpperCase();
  UI.$("blocked-vence").textContent = auth.negocio.fecha_vencimiento || "Sin fecha";
}

UI.$("btn-logout").addEventListener("click", () => auth.cerrarSesion("../index.html"));
UI.$("btn-blocked-logout").addEventListener("click", () => auth.cerrarSesion("../index.html"));
UI.$("btn-recheck-license").addEventListener("click", () => window.location.reload());

iniciarBloqueado();
