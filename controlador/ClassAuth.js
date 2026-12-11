import { InterfazUI as UI } from "../vista/InterfazUI.js";

export class ClassAuth {
  constructor(conexion) {
    this.db = conexion.cliente;
    this.sesion = null;
    this.esSuperAdmin = false;
    this.perfil = null;
    this.negocio = null;
  }

  negocioHabilitado(negocio) {
    if (!negocio || negocio.estado !== "activa") return false;
    if (!negocio.fecha_vencimiento) return true;
    const hoy = new Date().toISOString().slice(0, 10);
    return negocio.fecha_vencimiento >= hoy;
  }

  async iniciarSesion(email, password) {
    const { error } = await this.db.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      if (error.message.includes("Email not confirmed")) {
        throw new Error("El correo aún no está confirmado en Supabase.");
      }
      if (error.message.includes("Invalid login credentials")) {
        throw new Error("Correo o contraseña incorrectos.");
      }
      throw new Error(error.message);
    }
  }

  async cerrarSesion(rutaLogin = "../index.html") {
    await this.db.auth.signOut();
    this.sesion = null;
    this.esSuperAdmin = false;
    this.perfil = null;
    this.negocio = null;
    window.location.replace(rutaLogin);
  }

  /**
   * Evalua la sesion actual y devuelve el estado y ruta destino:
   * - sin_sesion -> ./index.html
   * - superadmin -> ./vista/superadmin.html
   * - bloqueado  -> ./vista/bloqueado.html
   * - admin      -> ./vista/admin.html
   * - gerente    -> ./vista/gerente.html
   * - cajero     -> ./vista/cajero.html
   */
  async evaluarEstado(enSubcarpetaVista = false) {
    const prefijoVista = enSubcarpetaVista ? "./" : "./vista/";
    const rutaLogin = enSubcarpetaVista ? "../index.html" : "./index.html";

    const { data } = await this.db.auth.getSession();
    this.sesion = data.session;

    if (!this.sesion) {
      return { rol: null, destino: rutaLogin };
    }

    const uid = this.sesion.user.id;

    // 1. Verificar si es SuperAdmin
    const { data: sa } = await this.db
      .from("superadmins")
      .select("user_id, email")
      .eq("user_id", uid)
      .maybeSingle();

    if (sa) {
      this.esSuperAdmin = true;
      this.perfil = { nombre: sa.email, email: sa.email, rol: "superadmin" };
      return { rol: "superadmin", destino: `${prefijoVista}superadmin.html` };
    }

    // 2. Verificar perfil de la joyeria
    const { data: perfil, error: pErr } = await this.db
      .from("perfiles")
      .select("id, negocio_id, nombre, email, rol, activo")
      .eq("id", uid)
      .maybeSingle();

    if (pErr || !perfil) {
      await this.db.auth.signOut();
      throw new Error("Este usuario no tiene un perfil de joyería asignado.");
    }

    if (!perfil.activo) {
      await this.db.auth.signOut();
      throw new Error("Tu usuario fue desactivado por el administrador.");
    }

    // 3. Verificar estado de renta de la joyeria
    const { data: negocio, error: nErr } = await this.db
      .from("negocios")
      .select("*")
      .eq("id", perfil.negocio_id)
      .single();

    if (nErr || !negocio) {
      throw new Error("No se encontró la joyería asociada a este usuario.");
    }

    this.perfil = perfil;
    this.negocio = negocio;

    if (!this.negocioHabilitado(negocio)) {
      return { rol: "bloqueado", destino: `${prefijoVista}bloqueado.html` };
    }

    const mapaVistas = {
      admin: `${prefijoVista}admin.html`,
      gerente: `${prefijoVista}gerente.html`,
      cajero: `${prefijoVista}cajero.html`,
    };

    return {
      rol: perfil.rol,
      destino: mapaVistas[perfil.rol] || rutaLogin,
    };
  }

  /**
   * Protege cada pagina dentro de /vista/:
   * Si no hay sesion o el usuario entra a la pantalla de otro rol, lo redirige a la suya.
   */
  async protegerPagina(rolesPermitidos = []) {
    const estado = await this.evaluarEstado(true);

    if (!estado.rol) {
      window.location.replace("../index.html");
      return false;
    }

    if (!rolesPermitidos.includes(estado.rol)) {
      window.location.replace(estado.destino);
      return false;
    }

    // Pintar datos del usuario en la barra superior
    if (UI.$("nav-user-name")) UI.$("nav-user-name").textContent = this.perfil.nombre;
    if (UI.$("nav-user-role")) UI.$("nav-user-role").textContent = this.perfil.rol.toUpperCase();
    if (UI.$("nav-negocio")) {
      UI.$("nav-negocio").textContent =
        estado.rol === "superadmin" ? "· Panel de Rentas" : `· ${this.negocio.nombre}`;
    }
    if (UI.$("lbl-suscripcion") && this.negocio) {
      UI.$("lbl-suscripcion").textContent = this.negocio.fecha_vencimiento
        ? `Activa hasta ${this.negocio.fecha_vencimiento}`
        : "Activa";
    }

    return true;
  }
}
