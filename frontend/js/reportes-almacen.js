const API_REPORTES_URL = "http://localhost:8081";
const tokenReporte =
    sessionStorage.getItem("autenticacion")
    || localStorage.getItem("auth_token")
    || sessionStorage.getItem("auth_token");

let productosReporte = [];
let movimientosReporte = [];
let alertasReporte = [];

const controles = {
    productos: document.querySelector("#tablaProductos"),
    movimientos: document.querySelector("#tablaMovimientos"),
    alertas: document.querySelector("#tablaAlertas"),
    estadoProductos: document.querySelector("#estadoProductos"),
    estadoMovimientos: document.querySelector("#estadoMovimientos"),
    estadoAlertas: document.querySelector("#estadoAlertas"),
    estadoSesion: document.querySelector("#estadoSesion"),
    buscarProducto: document.querySelector("#buscarProducto"),
    estadoProducto: document.querySelector("#estadoProducto"),
    tipoMovimiento: document.querySelector("#tipoMovimiento"),
    productoMovimiento: document.querySelector("#productoMovimiento"),
    movimientosDesde: document.querySelector("#movimientosDesde"),
    movimientosHasta: document.querySelector("#movimientosHasta"),
    buscarAlerta: document.querySelector("#buscarAlerta")
};

async function solicitarReporte(ruta) {
    const headers = { Accept: "application/json" };
    if (tokenReporte) {
        headers.Authorization = `Bearer ${tokenReporte}`;
    }

    const respuesta = await fetch(`${API_REPORTES_URL}${ruta}`, { headers });
    if (!respuesta.ok) {
        let mensaje = `No se pudo cargar el reporte (HTTP ${respuesta.status}).`;
        try {
            const detalle = await respuesta.json();
            mensaje = detalle.message || detalle.mensaje || detalle.error || mensaje;
        } catch {
            // Conserva el mensaje HTTP cuando el servidor no devuelve JSON.
        }
        throw new Error(mensaje);
    }

    return respuesta;
}

function establecerEstado(elemento, mensaje, tipo = "") {
    elemento.textContent = mensaje;
    elemento.classList.toggle("reportes-estado-error", tipo === "error");
    elemento.classList.toggle("reportes-estado-exito", tipo === "exito");
}

function celda(texto) {
    const elemento = document.createElement("td");
    elemento.textContent = texto === null || texto === undefined || texto === ""
        ? "—"
        : String(texto);
    return elemento;
}

function mostrarFilaVacia(tabla, columnas, mensaje) {
    const fila = document.createElement("tr");
    const celdaVacia = celda(mensaje);
    celdaVacia.colSpan = columnas;
    celdaVacia.className = "almacen-vacio";
    fila.append(celdaVacia);
    tabla.replaceChildren(fila);
}

function numero(valor) {
    const convertido = Number(valor);
    return Number.isFinite(convertido) ? convertido.toLocaleString("es-PE") : "—";
}

function dinero(valor) {
    const convertido = Number(valor);
    return Number.isFinite(convertido)
        ? convertido.toLocaleString("es-PE", { style: "currency", currency: "PEN" })
        : "—";
}

function fechaLegible(fecha) {
    if (!fecha) return "—";
    const convertida = new Date(fecha);
    return Number.isNaN(convertida.getTime())
        ? String(fecha)
        : convertida.toLocaleString("es-PE");
}

function traducirEstadoProducto(estado) {
    if (estado === true) return "Activo";
    if (estado === false) return "Inactivo";
    return "Sin información";
}

function actualizarResumen() {
    document.querySelector("#totalProductos").textContent =
        productosReporte.length.toLocaleString("es-PE");
    document.querySelector("#productosActivos").textContent =
        productosReporte.filter((producto) => producto.estado === true).length.toLocaleString("es-PE");
    document.querySelector("#totalAlertas").textContent =
        alertasReporte.length.toLocaleString("es-PE");
    document.querySelector("#totalMovimientos").textContent =
        movimientosReporte.length.toLocaleString("es-PE");
}

function actualizarFiltroProductos() {
    const valorSeleccionado = controles.productoMovimiento.value;
    const opciones = [new Option("Todos los productos", "")];
    productosReporte.forEach((producto) => {
        opciones.push(new Option(
            `${producto.codigo ?? ""} - ${producto.nombre ?? ""}`.trim(),
            String(producto.id)
        ));
    });
    controles.productoMovimiento.replaceChildren(...opciones);
    if (productosReporte.some((producto) => String(producto.id) === valorSeleccionado)) {
        controles.productoMovimiento.value = valorSeleccionado;
    }
}

function productosFiltrados() {
    const busqueda = controles.buscarProducto.value.trim().toLocaleLowerCase("es-PE");
    const estado = controles.estadoProducto.value;
    return productosReporte.filter((producto) => {
        const coincideTexto = `${producto.codigo ?? ""} ${producto.nombre ?? ""}`
            .toLocaleLowerCase("es-PE")
            .includes(busqueda);
        const coincideEstado = !estado
            || (estado === "activo" ? producto.estado === true : producto.estado === false);
        return coincideTexto && coincideEstado;
    });
}

function renderizarProductos() {
    const productos = productosFiltrados();
    if (productos.length === 0) {
        mostrarFilaVacia(
            controles.productos,
            7,
            productosReporte.length === 0
                ? "No hay productos registrados."
                : "No hay productos que coincidan con los filtros."
        );
    } else {
        const fragmento = document.createDocumentFragment();
        productos.forEach((producto) => {
            const fila = document.createElement("tr");
            fila.append(
                celda(producto.codigo),
                celda(producto.nombre),
                celda(producto.unidadMedida),
                celda(numero(producto.stockActual)),
                celda(numero(producto.stockMinimo)),
                celda(dinero(producto.precioUnitario)),
                celda(traducirEstadoProducto(producto.estado))
            );
            fragmento.append(fila);
        });
        controles.productos.replaceChildren(fragmento);
    }

    establecerEstado(
        controles.estadoProductos,
        `Mostrando ${productos.length.toLocaleString("es-PE")} de ${productosReporte.length.toLocaleString("es-PE")} producto(s).`
    );
    document.querySelector("#exportarProductos").disabled = productos.length === 0;
}

function movimientosFiltrados() {
    const tipo = controles.tipoMovimiento.value;
    const productoId = controles.productoMovimiento.value;
    const desde = controles.movimientosDesde.value;
    const hasta = controles.movimientosHasta.value;

    return movimientosReporte.filter((movimiento) => {
        const fecha = movimiento.fechaMovimiento
            ? String(movimiento.fechaMovimiento).slice(0, 10)
            : "";
        return (!tipo || movimiento.tipoMovimiento === tipo)
            && (!productoId || String(movimiento.producto?.id) === productoId)
            && (!desde || (fecha && fecha >= desde))
            && (!hasta || (fecha && fecha <= hasta));
    });
}

function renderizarMovimientos() {
    const movimientos = movimientosFiltrados();
    if (movimientos.length === 0) {
        mostrarFilaVacia(
            controles.movimientos,
            8,
            movimientosReporte.length === 0
                ? "Todavía no hay movimientos registrados."
                : "No hay movimientos que coincidan con los filtros."
        );
    } else {
        const fragmento = document.createDocumentFragment();
        movimientos.forEach((movimiento) => {
            const producto = movimiento.producto || {};
            const fila = document.createElement("tr");
            fila.append(
                celda(fechaLegible(movimiento.fechaMovimiento)),
                celda(producto.codigo),
                celda(producto.nombre),
                celda(movimiento.tipoMovimiento === "ENTRADA" ? "Entrada" : "Salida"),
                celda(numero(movimiento.cantidad)),
                celda(movimiento.motivo),
                celda(numero(movimiento.stockAnterior)),
                celda(numero(movimiento.stockResultante))
            );
            fragmento.append(fila);
        });
        controles.movimientos.replaceChildren(fragmento);
    }

    establecerEstado(
        controles.estadoMovimientos,
        `Mostrando ${movimientos.length.toLocaleString("es-PE")} de ${movimientosReporte.length.toLocaleString("es-PE")} movimiento(s).`
    );
    document.querySelector("#exportarMovimientos").disabled = movimientos.length === 0;
}

function alertasFiltradas() {
    const busqueda = controles.buscarAlerta.value.trim().toLocaleLowerCase("es-PE");
    return alertasReporte.filter((alerta) =>
        `${alerta.codigo ?? ""} ${alerta.nombre ?? ""}`
            .toLocaleLowerCase("es-PE")
            .includes(busqueda)
    );
}

function renderizarAlertas() {
    const alertas = alertasFiltradas();
    if (alertas.length === 0) {
        mostrarFilaVacia(
            controles.alertas,
            6,
            alertasReporte.length === 0
                ? "No hay productos con stock bajo."
                : "No hay alertas que coincidan con la búsqueda."
        );
    } else {
        const fragmento = document.createDocumentFragment();
        alertas.forEach((alerta) => {
            const fila = document.createElement("tr");
            fila.append(
                celda(alerta.codigo),
                celda(alerta.nombre),
                celda(numero(alerta.stockActual)),
                celda(numero(alerta.stockMinimo)),
                celda(numero(alerta.cantidadFaltante)),
                celda(dinero(alerta.precioUnitario))
            );
            fragmento.append(fila);
        });
        controles.alertas.replaceChildren(fragmento);
    }

    establecerEstado(
        controles.estadoAlertas,
        `${alertas.length.toLocaleString("es-PE")} de ${alertasReporte.length.toLocaleString("es-PE")} producto(s) con stock bajo.`
    );
    document.querySelector("#exportarAlertas").disabled = alertas.length === 0;
}

async function cargarReporte(nombre, ruta, tabla, estado, columnas, asignarDatos, renderizar) {
    tabla.setAttribute("aria-busy", "true");
    establecerEstado(estado, `Cargando ${nombre}...`);
    try {
        const respuesta = await solicitarReporte(ruta);
        const datos = await respuesta.json();
        if (!Array.isArray(datos)) {
            throw new Error(`La respuesta del reporte de ${nombre} no tiene el formato esperado.`);
        }
        asignarDatos(datos);
        renderizar();
        estado.classList.remove("reportes-estado-error");
        return true;
    } catch (error) {
        console.error(`Error al cargar ${nombre}:`, error);
        asignarDatos([]);
        mostrarFilaVacia(tabla, columnas, error.message || `No se pudo cargar ${nombre}.`);
        establecerEstado(estado, error.message || `No se pudo cargar ${nombre}.`, "error");
        if (nombre === "productos") actualizarFiltroProductos();
        actualizarResumen();
        return false;
    } finally {
        tabla.setAttribute("aria-busy", "false");
    }
}

async function cargarReportes() {
    if (!tokenReporte) {
        const enlaceLogin = document.createElement("a");
        enlaceLogin.href = "login.html";
        enlaceLogin.textContent = "Inicia sesión";
        controles.estadoSesion.replaceChildren(
            document.createTextNode("Necesitas una sesión activa para consultar los reportes. "),
            enlaceLogin,
            document.createTextNode(".")
        );
        establecerEstado(controles.estadoProductos, "Inicia sesión para cargar los datos.");
        establecerEstado(controles.estadoMovimientos, "Inicia sesión para cargar los datos.");
        establecerEstado(controles.estadoAlertas, "Inicia sesión para cargar los datos.");
        mostrarFilaVacia(controles.productos, 7, "Inicia sesión para consultar los productos.");
        mostrarFilaVacia(controles.movimientos, 8, "Inicia sesión para consultar los movimientos.");
        mostrarFilaVacia(controles.alertas, 6, "Inicia sesión para consultar las alertas.");
        controles.productos.setAttribute("aria-busy", "false");
        controles.movimientos.setAttribute("aria-busy", "false");
        controles.alertas.setAttribute("aria-busy", "false");
        return;
    }

    establecerEstado(controles.estadoSesion, "");
    const resultados = await Promise.all([
        cargarReporte(
            "productos",
            "/api/productos",
            controles.productos,
            controles.estadoProductos,
            7,
            (datos) => { productosReporte = datos; },
            () => {
                actualizarFiltroProductos();
                renderizarProductos();
            }
        ),
        cargarReporte(
            "movimientos",
            "/api/movimientos-inventario",
            controles.movimientos,
            controles.estadoMovimientos,
            8,
            (datos) => { movimientosReporte = datos; },
            renderizarMovimientos
        ),
        cargarReporte(
            "alertas",
            "/api/productos/stock-bajo",
            controles.alertas,
            controles.estadoAlertas,
            6,
            (datos) => { alertasReporte = datos; },
            renderizarAlertas
        )
    ]);

    actualizarResumen();
    const fallidos = resultados.filter((correcto) => !correcto).length;
    if (fallidos > 0) {
        establecerEstado(
            controles.estadoSesion,
            `${fallidos} reporte(s) no pudieron cargarse. Puedes intentar nuevamente.`,
            "error"
        );
    } else {
        establecerEstado(
            controles.estadoSesion,
            `Datos actualizados: ${new Date().toLocaleString("es-PE")}.`,
            "exito"
        );
    }
}

function protegerValorCsv(valor) {
    if (valor === null || valor === undefined) return "";
    let texto = String(valor);
    if (/^[\u0000-\u0020]*[=+\-@]/.test(texto)) {
        texto = `'${texto}`;
    }
    return `"${texto.replaceAll('"', '""')}"`;
}

function descargarCsv(nombre, encabezados, filas) {
    const contenido = [
        encabezados.map(protegerValorCsv).join(";"),
        ...filas.map((fila) => fila.map(protegerValorCsv).join(";"))
    ].join("\r\n");
    const archivo = new Blob(["\uFEFF", contenido], {
        type: "text/csv;charset=utf-8"
    });
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `${nombre}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
}

document.querySelector("#exportarProductos").addEventListener("click", () => {
    const filas = productosFiltrados().map((producto) => [
        producto.codigo,
        producto.nombre,
        producto.unidadMedida,
        producto.stockActual,
        producto.stockMinimo,
        producto.precioUnitario,
        traducirEstadoProducto(producto.estado)
    ]);
    descargarCsv(
        "inventario-productos",
        ["Código", "Producto", "Unidad", "Stock actual", "Stock mínimo", "Precio unitario", "Estado"],
        filas
    );
});

document.querySelector("#exportarMovimientos").addEventListener("click", () => {
    const filas = movimientosFiltrados().map((movimiento) => [
        movimiento.fechaMovimiento,
        movimiento.producto?.codigo,
        movimiento.producto?.nombre,
        movimiento.tipoMovimiento,
        movimiento.cantidad,
        movimiento.motivo,
        movimiento.stockAnterior,
        movimiento.stockResultante
    ]);
    descargarCsv(
        "kardex-movimientos",
        ["Fecha", "Código", "Producto", "Tipo", "Cantidad", "Motivo", "Stock anterior", "Stock resultante"],
        filas
    );
});

document.querySelector("#exportarAlertas").addEventListener("click", () => {
    const filas = alertasFiltradas().map((alerta) => [
        alerta.codigo,
        alerta.nombre,
        alerta.stockActual,
        alerta.stockMinimo,
        alerta.cantidadFaltante,
        alerta.precioUnitario
    ]);
    descargarCsv(
        "alertas-stock-bajo",
        ["Código", "Producto", "Stock actual", "Stock mínimo", "Cantidad faltante", "Precio unitario"],
        filas
    );
});

controles.buscarProducto.addEventListener("input", renderizarProductos);
controles.estadoProducto.addEventListener("change", renderizarProductos);
controles.tipoMovimiento.addEventListener("change", aplicarFiltroMovimientos);
controles.productoMovimiento.addEventListener("change", aplicarFiltroMovimientos);
controles.movimientosDesde.addEventListener("change", aplicarFiltroMovimientos);
controles.movimientosHasta.addEventListener("change", aplicarFiltroMovimientos);
controles.buscarAlerta.addEventListener("input", renderizarAlertas);

function validarRangoFechas() {
    const desde = controles.movimientosDesde;
    const hasta = controles.movimientosHasta;
    if (desde.value && hasta.value && hasta.value < desde.value) {
        hasta.setCustomValidity("La fecha final debe ser igual o posterior a la fecha inicial.");
        hasta.reportValidity();
        return false;
    }
    hasta.setCustomValidity("");
    desde.setCustomValidity("");
    return true;
}

function aplicarFiltroMovimientos() {
    if (!validarRangoFechas()) {
        mostrarFilaVacia(controles.movimientos, 8, "Corrige el rango de fechas para mostrar los movimientos.");
        establecerEstado(
            controles.estadoMovimientos,
            "La fecha final debe ser igual o posterior a la fecha inicial.",
            "error"
        );
        document.querySelector("#exportarMovimientos").disabled = true;
        return;
    }
    renderizarMovimientos();
}

document.querySelector("#actualizarReportes").addEventListener("click", () => {
    document.querySelector("#actualizarReportes").disabled = true;
    cargarReportes().finally(() => {
        document.querySelector("#actualizarReportes").disabled = false;
    });
});

cargarReportes();
