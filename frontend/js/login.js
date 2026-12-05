
const API_URL = "http://localhost:8081";

const RUTAS_INICIO_POR_ROL = {
    TECNICO: "tickets.html",
    RRHH: "RRHH.html",
    FINANZAS: "administracion.html"
};

function obtenerRutaInicio(rol) {
    return RUTAS_INICIO_POR_ROL[rol] || "index.html";
}

const formulario = document.getElementById("loginForm");
const inputUsuario = document.getElementById("usuario");
const inputContrasena = document.getElementById("contrasena");
const toggleContrasena = document.getElementById("toggleContrasena");
const mensaje = document.getElementById("mensaje");
const boton = formulario.querySelector("button[type='submit']");

if (toggleContrasena && inputContrasena) {
    toggleContrasena.addEventListener("click", function () {
        const esOculta = inputContrasena.type === "password";
        inputContrasena.type = esOculta ? "text" : "password";
        toggleContrasena.textContent = esOculta ? "🙈" : "👁️";
        toggleContrasena.setAttribute("aria-pressed", String(esOculta));
        const etiqueta = esOculta ? "Ocultar contraseña" : "Mostrar contraseña";
        toggleContrasena.setAttribute("aria-label", etiqueta);
        toggleContrasena.title = etiqueta;
    });
}

document.querySelectorAll(".demo-credentials li").forEach(function (item) {
    const codigos = item.querySelectorAll("code");
    if (codigos.length < 2) return;

    item.setAttribute("tabindex", "0");
    item.setAttribute("role", "button");
    item.title = "Haz clic para llenar estas credenciales";

    function llenarCredenciales() {
        inputUsuario.value = codigos[0].textContent.trim();
        inputContrasena.value = codigos[1].textContent.trim();
        mensaje.textContent = "";
        inputUsuario.focus();
    }

    item.addEventListener("click", llenarCredenciales);
    item.addEventListener("keydown", function (evento) {
        if (evento.key === "Enter" || evento.key === " ") {
            evento.preventDefault();
            llenarCredenciales();
        }
    });
});

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    const email = document.getElementById("usuario").value.trim();
    const password = document.getElementById("contrasena").value;

    mensaje.textContent = "";
    boton.disabled = true;
    boton.textContent = "Verificando...";

    try {
        const respuesta = await fetch(`${API_URL}/api/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        if (!respuesta.ok) {
            throw new Error(
                respuesta.status === 401
                    ? "Correo o contraseña incorrectos."
                    : `No se pudo iniciar sesión. Error HTTP ${respuesta.status}.`
            );
        }

        const datos = await respuesta.json();

        if (!datos.token) {
            throw new Error("El servidor no devolvió el token de acceso.");
        }

        sessionStorage.setItem("autenticacion", datos.token);
        sessionStorage.setItem("usuario", datos.email);
        sessionStorage.setItem("rol", datos.rol);

        localStorage.setItem("auth_token", datos.token);
        localStorage.setItem("auth_email", datos.email);
        localStorage.setItem("auth_role", datos.rol);

        window.location.href = obtenerRutaInicio(datos.rol);

    } catch (error) {
        mensaje.textContent =
            error.message === "Failed to fetch"
                ? "No se pudo conectar con el servidor."
                : error.message;
    } finally {
        boton.disabled = false;
        boton.textContent = "Iniciar sesión";
    }
});

