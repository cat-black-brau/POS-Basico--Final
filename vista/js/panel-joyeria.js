import { ConexionSupabase } from "../../modelo/ConexionSupabase.js";
import { InterfazUI as UI } from "../InterfazUI.js";
import { ClassAuth } from "../../controlador/ClassAuth.js";
import { ClassInventario } from "../../controlador/ClassInventario.js";
import { ClassVenta } from "../../controlador/ClassVenta.js";
import { ClassUsuario } from "../../controlador/ClassUsuario.js";

const conexion = new ConexionSupabase();
let auth, inventario, venta, usuario;

async function iniciarPanelJoyeria() {
  UI.iniciarPWA("../sw.js");

  if (!conexion.conectar()) {
    window.location.replace("../index.html");
    return;
  }

  const rolPagina = document.body.dataset.rolRequerido;
  auth = new ClassAuth(conexion);
  const permitido = await auth.protegerPagina([rolPagina]);
  if (!permitido) return;

  inventario = new ClassInventario(conexion, auth);
  venta = new ClassVenta(conexion, auth, inventario);
  usuario = new ClassUsuario(conexion, auth);

  if (UI.$("ventas-filtro-cajero")) {
    await venta.cargarFiltroCajeros();
  }

  await inventario.cargar();
  venta.renderCatalogoPOS();
  venta.renderCarrito();
  cambiarPestana("pos");
}

function cambiarPestana(seccion) {
  document.querySelectorAll(".app-section").forEach((el) => el.classList.add("d-none"));
  const panel = UI.$(`section-${seccion}`);
  if (panel) panel.classList.remove("d-none");

  document.querySelectorAll("#main-tabs .nav-link").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.section === seccion);
  });

  if (seccion === "ventas") venta.cargarVentasYCorte();
  else if (seccion === "usuarios" && auth.perfil?.rol === "admin") usuario.cargarUsuarios();
  else if (seccion === "inventario") inventario.renderTablaInventario();
  else if (seccion === "pos") venta.renderCatalogoPOS();
}

UI.$("btn-logout")?.addEventListener("click", () => auth.cerrarSesion("../index.html"));

document.querySelectorAll("#main-tabs .nav-link").forEach((btn) => {
  btn.addEventListener("click", () => cambiarPestana(btn.dataset.section));
});

UI.$("pos-search")?.addEventListener("input", () => venta.renderCatalogoPOS());
UI.$("venta-pago")?.addEventListener("input", () => venta.actualizarTotales());
UI.$("venta-metodo")?.addEventListener("change", () => venta.actualizarTotales());
UI.$("btn-vaciar")?.addEventListener("click", () => {
  venta.carrito = [];
  venta.renderCarrito();
});
UI.$("btn-cobrar")?.addEventListener("click", async () => {
  try {
    await venta.cobrar();
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

// Impresión exclusiva del comprobante (Venta y Corte de Caja)
const btnPrintVenta = document.querySelector("#ticket-card button");
if (btnPrintVenta) {
  btnPrintVenta.removeAttribute("onclick");
  btnPrintVenta.addEventListener("click", () => UI.imprimirTicket("ticket-content"));
}

const btnPrintCorte = document.querySelector("#corte-ticket-card button");
if (btnPrintCorte) {
  btnPrintCorte.removeAttribute("onclick");
  btnPrintCorte.addEventListener("click", () => UI.imprimirTicket("corte-ticket-content"));
}

// Filtros de Ventas y Corte de Caja
UI.$("ventas-fecha")?.addEventListener("change", () => venta.cargarVentasYCorte());
UI.$("ventas-filtro-metodo")?.addEventListener("change", () => venta.cargarVentasYCorte());
UI.$("ventas-filtro-cajero")?.addEventListener("change", () => venta.cargarVentasYCorte());
UI.$("btn-ventas-hoy")?.addEventListener("click", () => {
  if (UI.$("ventas-fecha")) UI.$("ventas-fecha").value = UI.fechaLocalHoy();
  venta.cargarVentasYCorte();
});
UI.$("btn-ventas-todas")?.addEventListener("click", () => {
  if (UI.$("ventas-fecha")) UI.$("ventas-fecha").value = "";
  if (UI.$("ventas-filtro-metodo")) UI.$("ventas-filtro-metodo").value = "todos";
  if (UI.$("ventas-filtro-cajero")) UI.$("ventas-filtro-cajero").value = "todos";
  venta.cargarVentasYCorte();
});
UI.$("btn-ventas-refresh")?.addEventListener("click", () => venta.cargarVentasYCorte());
UI.$("corte-fondo")?.addEventListener("input", () => venta.recalcularCorteCaja());
UI.$("corte-contado")?.addEventListener("input", () => venta.recalcularCorteCaja());
UI.$("corte-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await venta.guardarCorteCaja();
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

// Eventos de Inventario (Admin, Gerente y Cajero)
UI.$("prod-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const id = UI.$("prod-id").value;
    await inventario.guardar(id, {
      sku: UI.$("prod-sku").value.trim().toUpperCase(),
      nombre: UI.$("prod-nombre").value.trim(),
      categoria: UI.$("prod-categoria").value,
      material: UI.$("prod-material").value.trim(),
      peso_gramos: Number(UI.$("prod-peso").value || 0),
      precio: Number(UI.$("prod-precio").value),
      stock: Number(UI.$("prod-stock").value),
      stock_minimo: Number(UI.$("prod-minimo").value),
      activo: UI.$("prod-estado") ? UI.$("prod-estado").value === "true" : true,
    });
    UI.mostrarAlerta(id ? "Pieza actualizada correctamente." : "Pieza registrada.", "success");
    inventario.limpiarFormulario();
    venta.renderCatalogoPOS();
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

UI.$("btn-prod-cancel")?.addEventListener("click", () => inventario.limpiarFormulario());

// Eventos exclusivos de Admin (Usuarios de Sucursal)
UI.$("user-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await usuario.agregar(
      UI.$("user-nombre").value.trim(),
      UI.$("user-email").value.trim(),
      UI.$("user-password").value,
      UI.$("user-rol").value
    );
    UI.$("user-form").reset();
    UI.mostrarAlerta("Usuario creado correctamente.", "success");
    if (UI.$("ventas-filtro-cajero")) {
      await venta.cargarFiltroCajeros();
    }
  } catch (err) {
    UI.mostrarAlerta(err.message, "danger");
  }
});

iniciarPanelJoyeria();