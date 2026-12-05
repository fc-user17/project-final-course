
/* ==========================================
   MÓDULO: BOLETAS DE PAGO - RRHH
========================================== */

const formBoletaPago = document.querySelector("#formBoletaPago");
const selectBoletaTrabajador = document.querySelector("#boletaTrabajador");
const selectBoletaMes = document.querySelector("#boletaMes");
const inputBoletaAnio = document.querySelector("#boletaAnio");
const inputBoletaArchivo = document.querySelector("#boletaArchivo");
const mensajeBoleta = document.querySelector("#mensajeBoleta");
const listaBoletasPago = document.querySelector("#listaBoletasPago");

const MESES_RRHH = [
    "Enero", "Febrero", "Marzo", "Abril",
    "Mayo", "Junio", "Julio", "Agosto",
    "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

function mostrarMensajeBoleta(texto) {
    if (mensajeBoleta) {
        mensajeBoleta.textContent = texto;
    }
}

/* ==========================================
   CARGAR TRABAJADORES EN EL SELECTOR
========================================== */

async function cargarTrabajadoresBoletas() {

    if (!selectBoletaTrabajador) return;

    selectBoletaTrabajador.innerHTML = `
        <option value="">Cargando trabajadores...</option>
    `;

    try {
        const respuesta = await fetchAutenticado(
            `${API_URL}/api/personal`,
            { method: "GET" }
        );

        if (!respuesta.ok) {
            throw new Error(
                await respuesta.text() ||
                `Error HTTP ${respuesta.status}`
            );
        }

        const trabajadores = await respuesta.json();

        if (!Array.isArray(trabajadores)) {
            throw new Error("El servidor devolvió un formato incorrecto.");
        }

        selectBoletaTrabajador.innerHTML = `
            <option value="">Seleccione un trabajador</option>
        `;

        trabajadores.forEach(trabajador => {

            const opcion = document.createElement("option");
            opcion.value = trabajador.id;

            const nombre = [
                trabajador.nombres,
                trabajador.apellidos
            ].filter(Boolean).join(" ");

            opcion.textContent =
                nombre ||
                trabajador.nombreCompleto ||
                trabajador.nombre ||
                `Trabajador ${trabajador.id}`;

            selectBoletaTrabajador.appendChild(opcion);
        });

        if (trabajadores.length === 0) {
            selectBoletaTrabajador.innerHTML = `
                <option value="">No hay trabajadores registrados</option>
            `;
        }

    } catch (error) {
        console.error("Error al cargar trabajadores:", error);

        selectBoletaTrabajador.innerHTML = `
            <option value="">Error al cargar trabajadores</option>
        `;

        mostrarMensajeBoleta(
            "No se pudo cargar el listado de trabajadores: " + error.message
        );
    }
}

/* ==========================================
   REGISTRAR BOLETA DE PAGO
========================================== */

async function registrarBoletaPago(evento) {

    evento.preventDefault();

    const trabajadorId = selectBoletaTrabajador.value;
    const mes = selectBoletaMes.value;
    const anio = inputBoletaAnio.value;
    const archivo = inputBoletaArchivo.files[0];

    if (!trabajadorId || !mes || !anio || !archivo) {
        mostrarMensajeBoleta("Completa todos los campos.");
        return;
    }

    if (!archivo.name.toLowerCase().endsWith(".pdf")) {
        mostrarMensajeBoleta("Solo se permiten archivos PDF.");
        return;
    }

    const datos = new FormData();

    datos.append("trabajadorId", trabajadorId);
    datos.append("mes", mes);
    datos.append("anio", anio);
    datos.append("archivo", archivo);

    const boton = formBoletaPago.querySelector(
        'button[type="submit"]'
    );

    if (boton) {
        boton.disabled = true;
        boton.textContent = "Cargando...";
    }

    try {
        const respuesta = await fetchAutenticado(
            `${API_URL}/api/boletas`,
            {
                method: "POST",
                body: datos
            }
        );

        if (!respuesta.ok) {
            throw new Error(
                await respuesta.text() ||
                `Error HTTP ${respuesta.status}`
            );
        }

        mostrarMensajeBoleta("Boleta registrada correctamente.");

        formBoletaPago.reset();

        await cargarListaBoletasPago();

    } catch (error) {
        console.error("Error al registrar boleta:", error);
        mostrarMensajeBoleta(error.message);

    } finally {
        if (boton) {
            boton.disabled = false;
            boton.textContent = "Cargar boleta";
        }
    }
}

/* ==========================================
   LISTAR BOLETAS REGISTRADAS
========================================== */

async function cargarListaBoletasPago() {

    if (!listaBoletasPago) return;

    listaBoletasPago.innerHTML = `
        <tr><td colspan="5">Cargando boletas...</td></tr>
    `;

    try {
        const respuesta = await fetchAutenticado(
            `${API_URL}/api/boletas`,
            { method: "GET" }
        );

        if (!respuesta.ok) {
            throw new Error(
                await respuesta.text() ||
                `Error HTTP ${respuesta.status}`
            );
        }

        const boletas = await respuesta.json();

        if (!Array.isArray(boletas)) {
            throw new Error("El servidor devolvió un formato incorrecto.");
        }

        listaBoletasPago.innerHTML = "";

        if (boletas.length === 0) {
            listaBoletasPago.innerHTML = `
                <tr><td colspan="5">No hay boletas registradas.</td></tr>
            `;
            return;
        }

        boletas.sort((a, b) =>
            Number(b.periodoAnio) - Number(a.periodoAnio) ||
            Number(b.periodoMes) - Number(a.periodoMes)
        );

        boletas.forEach(boleta => {

            const fila = document.createElement("tr");

            const trabajador = document.createElement("td");
            trabajador.textContent = `ID ${boleta.trabajadorId}`;

            const mes = document.createElement("td");
            mes.textContent =
                MESES_RRHH[Number(boleta.periodoMes) - 1] || "No disponible";

            const anio = document.createElement("td");
            anio.textContent = boleta.periodoAnio ?? "No disponible";

            const archivo = document.createElement("td");
            archivo.textContent = boleta.nombreArchivo || "Documento PDF";

            const acciones = document.createElement("td");
            const boton = document.createElement("button");

            boton.type = "button";
            boton.textContent = "Descargar";
            boton.className = "btn btn-primario";

            boton.addEventListener("click", () => {
                descargarBoletaRRHH(boleta.id, boton);
            });

            acciones.appendChild(boton);

            fila.append(
                trabajador,
                mes,
                anio,
                archivo,
                acciones
            );

            listaBoletasPago.appendChild(fila);
        });

    } catch (error) {
        console.error("Error al listar boletas:", error);

        listaBoletasPago.innerHTML = `
            <tr><td colspan="5">No se pudieron cargar las boletas.</td></tr>
        `;

        mostrarMensajeBoleta(error.message);
    }
}

/* ==========================================
   DESCARGAR BOLETA DESDE RRHH
========================================== */

async function descargarBoletaRRHH(id, boton) {

    boton.disabled = true;
    boton.textContent = "Descargando...";

    try {
        const respuesta = await fetchAutenticado(
            `${API_URL}/api/boletas/${id}/archivo`,
            { method: "GET" }
        );

        if (!respuesta.ok) {
            throw new Error(
                await respuesta.text() ||
                `Error HTTP ${respuesta.status}`
            );
        }

        const archivo = await respuesta.blob();
        const url = URL.createObjectURL(archivo);

        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `boleta_pago_${id}.pdf`;

        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch (error) {
        console.error("Error al descargar boleta:", error);
        mostrarMensajeBoleta(error.message);

    } finally {
        boton.disabled = false;
        boton.textContent = "Descargar";
    }
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    cargarTrabajadoresBoletas();
    cargarListaBoletasPago();

    if (formBoletaPago) {
        formBoletaPago.addEventListener(
            "submit",
            registrarBoletaPago
        );
    }
});
