import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_CONFIG } from "./config.js";

export class ConexionSupabase {
  constructor() {
    this.url = "";
    this.key = "";
    this.cliente = null;
    this.desdeLocal = false;
  }

  obtenerConfiguracion() {
    const tieneArchivo =
      SUPABASE_CONFIG.url &&
      SUPABASE_CONFIG.anonKey &&
      !SUPABASE_CONFIG.url.includes("TU-PROYECTO");

    if (tieneArchivo) {
      return { url: SUPABASE_CONFIG.url, key: SUPABASE_CONFIG.anonKey, desdeLocal: false };
    }

    const lsUrl = localStorage.getItem("sb_url") || "";
    const lsKey = localStorage.getItem("sb_key") || "";
    if (lsUrl && lsKey) {
      return { url: lsUrl, key: lsKey, desdeLocal: true };
    }
    return null;
  }

  conectar() {
    const cfg = this.obtenerConfiguracion();
    if (!cfg) return false;

    this.url = cfg.url;
    this.key = cfg.key;
    this.desdeLocal = cfg.desdeLocal;
    this.cliente = createClient(this.url, this.key);
    return true;
  }

  // Cliente secundario que no cierra la sesion actual al registrar usuarios nuevos
  crearClienteTemporal() {
    return createClient(this.url, this.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
