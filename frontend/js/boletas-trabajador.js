
/* ==========================================
   MÓDULO: MIS BOLETAS DE PAGO - TRABAJADOR
========================================== */

const tablaMisBoletas = document.querySelector("#tablaMisBoletas");
const mensajeMisBoletas = document.querySelector("#mensajeMisBoletas");

const MESES_BOLETA = [
    "Enero", "Febrero", "Marzo", "Abril",
    "Mayo", "Junio", "Julio", "Agosto",
    "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

function mostrarMensajeBoletas(texto) {
    if (mensajeMisBoletas) {
        mensajeMisBoletas.textContent = texto;
    }
}

function formatearFechaCarga(fecha) {
    if (!fecha) return "No disponible";

    const valor = new Date(fecha);

    if (Number.isNaN(valor.getTime())) {
        return "No disponible";
    }

    return valor.toLocaleDateString("es-PE");
}

/* ==========================================
   CARGAR BOLETAS DEL TRABAJADOR
========================================== */

async function cargarMisBoletas() {

    if (!tablaMisBoletas) return;

    tablaMisBoletas.innerHTML = `
        <tr><td colspan="4">Cargando boletas...</td></tr>
    `;

    mostrarMensajeBoletas("");

    try {
        const respuesta = await fetchAutenticado(
            `${API_URL}/api/boletas/mis-boletas`,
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

        tablaMisBoletas.innerHTML = "";

        if (boletas.length === 0) {
            tablaMisBoletas.innerHTML = `
                <tr>
                    <td colspan="4">Todavía no tienes boletas registradas.</td>
                </tr>
            `;
            return;
        }

        boletas.sort((a, b) =>
            Number(b.periodoAnio) - Number(a.periodoAnio) ||
            Number(b.periodoMes) - Number(a.periodoMes)
        );

        boletas.forEach(boleta => {
            const fila = document.createElement("tr");

            const periodo = document.createElement("td");
            periodo.textContent =
                MESES_BOLETA[Number(boleta.periodoMes) - 1] || "No disponible";

            const anio = document.createElement("td");
            anio.textContent = boleta.periodoAnio ?? "No disponible";

            const fecha = document.createElement("td");
            fecha.textContent = formatearFechaCarga(boleta.fechaCarga);

            const documento = document.createElement("td");
            const boton = document.createElement("button");

            boton.type = "button";
            boton.textContent = "Descargar PDF";
            boton.className = "btn btn-primario";

            boton.addEventListener("click", () => {
                descargarBoletaTrabajador(boleta.id, boton);
            });

            documento.appendChild(boton);

            fila.append(periodo, anio, fecha, documento);
            tablaMisBoletas.appendChild(fila);
        });

    } catch (error) {
        console.error("Error al cargar boletas:", error);

        tablaMisBoletas.innerHTML = `
            <tr><td colspan="4">No se pudieron cargar tus boletas.</td></tr>
        `;

        mostrarMensajeBoletas(error.message);
    }
}

/* ==========================================
   DESCARGAR PDF
========================================== */

async function descargarBoletaTrabajador(id, boton) {

    if (!id) return;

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

        mostrarMensajeBoletas("Boleta descargada correctamente.");

    } catch (error) {
        console.error("Error al descargar:", error);
        mostrarMensajeBoletas(error.message);

    } finally {
        boton.disabled = false;
        boton.textContent = "Descargar PDF";
    }
}

/* ==========================================
   INICIALIZACIÓN
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    cargarMisBoletas();
});
