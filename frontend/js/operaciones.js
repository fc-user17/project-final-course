/**
 * =============================================================================
 * MÓDULO DE OPERACIONES Y MANTENIMIENTO - LÓGICA Y CONEXIÓN REST
 * Conecta con los endpoints de Spring Boot:
 *  - /api/v1/tipos-mantenimiento (CRUD Tipos)
 *  - /api/v1/ordenes-trabajo (RF-02 CRUD Órdenes)
 *  - /api/v1/ordenes-trabajo/programar-preventivo (RF-03 Programación en Serie)
 *  - /api/v1/ordenes-trabajo/{id}/tecnico (RF-04 Asignar Técnico)
 *  - /api/v1/ordenes-trabajo/{id}/recursos (RF-05 Asignar Recursos)
 * =============================================================================
 */

const API_BASE = window.API_URL || ((window.location.protocol === 'file:' || (window.location.port && window.location.port !== '8081'))
    ? 'http://localhost:8081'
    : '');

const ENDPOINTS = {
    tipos: `${API_BASE}/api/v1/tipos-mantenimiento`,
    ordenes: `${API_BASE}/api/v1/ordenes-trabajo`,
    personal: `${API_BASE}/api/personal`,
    equiposApi: `${API_BASE}/api/v1/equipos`,
    herramientas: `${API_BASE}/api/v1/herramientas`
};

// Todas las peticiones del módulo usan el token guardado por el login.
async function fetchOperaciones(url, opciones = {}) {
    const token = sessionStorage.getItem('autenticacion')
        || localStorage.getItem('auth_token');

    if (!token) {
        throw new Error('No hay una sesión iniciada. Inicia sesión para acceder a Operaciones.');
    }

    const headers = new Headers(opciones.headers);
    headers.set('Authorization', `Bearer ${token}`);

    let respuesta;
    try {
        respuesta = await fetch(url, { ...opciones, headers });
    } catch (error) {
        if (error instanceof TypeError) {
            throw new Error('No se pudo conectar con el servidor. Revisa que el backend esté disponible y que el origen del frontend esté permitido por CORS.');
        }
        throw error;
    }

    if (respuesta.status === 401) {
        throw new Error('Tu sesión no es válida o ha expirado. Vuelve a iniciar sesión.');
    }
    if (respuesta.status === 403) {
        const esPersonal = new URL(url, window.location.href).pathname.startsWith('/api/personal');
        throw new Error(esPersonal
            ? 'Acceso denegado (403): consultar técnicos requiere una sesión con rol ADMIN. Si ya tienes ese rol, vuelve a iniciar sesión.'
            : 'Acceso denegado (403). Vuelve a iniciar sesión; si el problema continúa, revisa los permisos de tu usuario.');
    }

    return respuesta;
}

// Cache de tipos de mantenimiento para formularios y visualización
let tiposMantenimientoCache = [];
// Cache de técnicos (trabajadores activos desde RRHH)
let tecnicosCache = [];
// Cache de equipos del módulo Almacén
let equiposListaCache = [];

// =============================================================================
// UTILIDADES: NOTIFICACIONES TOAST Y MODALES
// =============================================================================

function showToast(mensaje, tipo = 'info', duracion = 4500) {
    const contenedor = document.getElementById('toastContainer');
    if (!contenedor) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${tipo}`;

    toast.innerHTML = `
        <div style="flex: 1; word-break: break-word;">${escapeHtml(mensaje)}</div>
    `;

    contenedor.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, duracion);
}

function abrirModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('open');
    }
}

function cerrarModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('open');
    }
}

// Configurar botones de cierre de modales
document.querySelectorAll('[data-cerrar]').forEach(btn => {
    btn.addEventListener('click', () => {
        cerrarModal(btn.getAttribute('data-cerrar'));
    });
});

// Cerrar modal al hacer clic en el fondo oscuro
document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            overlay.classList.remove('open');
        }
    });
});

// =============================================================================
// NAVEGACIÓN POR PESTAÑAS
// =============================================================================

const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.seccion-panel');

tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');

        tabButtons.forEach(b => {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
        });
        tabPanels.forEach(p => p.classList.remove('active'));

        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');

        const activePanel = document.getElementById(targetTab);
        if (activePanel) {
            activePanel.classList.add('active');
        }
    });
});

// =============================================================================
// GESTIÓN DE TIPOS DE MANTENIMIENTO
// =============================================================================

const checkSoloActivos = document.getElementById('checkSoloActivos');
const btnRefrescarTipos = document.getElementById('btnRefrescarTipos');
const btnToggleFormTipo = document.getElementById('btnToggleFormTipo');
const contenedorFormTipo = document.getElementById('contenedorFormTipo');
const formTipoMantenimiento = document.getElementById('formTipoMantenimiento');
const btnCancelarTipo = document.getElementById('btnCancelarTipo');
const formTipoTitulo = document.getElementById('formTipoTitulo');

if (btnToggleFormTipo) {
    btnToggleFormTipo.addEventListener('click', () => {
        resetearFormTipo();
        contenedorFormTipo.style.display = contenedorFormTipo.style.display === 'none' ? 'block' : 'none';
    });
}

if (btnCancelarTipo) {
    btnCancelarTipo.addEventListener('click', () => {
        resetearFormTipo();
        contenedorFormTipo.style.display = 'none';
    });
}

function resetearFormTipo() {
    formTipoMantenimiento.reset();
    document.getElementById('tipoId').value = '';
    formTipoTitulo.textContent = 'Registrar Tipo de Mantenimiento';
}

async function cargarTiposMantenimiento() {
    const lista = document.getElementById('listaTiposMantenimiento');
    const soloActivos = checkSoloActivos ? checkSoloActivos.checked : false;

    try {
        const res = await fetchOperaciones(`${ENDPOINTS.tipos}?soloActivos=${soloActivos}`);
        if (!res.ok) throw new Error('Error al cargar tipos de mantenimiento');

        const tipos = await res.json();
        tiposMantenimientoCache = tipos;

        // Actualizar contador KPI de tipos activos
        const activosCount = tipos.filter(t => t.activo).length;
        const kpiTipos = document.getElementById('kpiTiposActivos');
        if (kpiTipos) kpiTipos.textContent = activosCount;

        // Poblar selects de los formularios
        poblarSelectsTipos(tipos);

        // Renderizar tabla
        lista.innerHTML = '';
        if (tipos.length === 0) {
            lista.innerHTML = `<tr><td colspan="6" class="tabla-vacia">No se encontraron tipos de mantenimiento registrados.</td></tr>`;
            return;
        }

        tipos.forEach(t => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>#${t.id}</strong></td>
                <td><strong>${escapeHtml(t.nombre)}</strong></td>
                <td>${escapeHtml(t.descripcion || '-')}</td>
                <td>${t.periodicidadDias ? `${t.periodicidadDias} días` : '<em style="color:#94a3b8">No definida</em>'}</td>
                <td>
                    <span class="badge ${t.activo ? 'badge-activo' : 'badge-inactivo'}">
                        ${t.activo ? 'Activo' : 'Inactivo'}
                    </span>
                </td>
                <td>
                    <div class="acciones-td">
                        <button class="btn btn-outline btn-sm" onclick="editarTipo(${t.id})" title="Editar">Editar</button>
                        <button class="btn ${t.activo ? 'btn-warning' : 'btn-success'} btn-sm" onclick="cambiarEstadoTipo(${t.id}, ${!t.activo})" title="${t.activo ? 'Desactivar' : 'Activar'}">
                            ${t.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="eliminarTipo(${t.id})" title="Eliminar">Eliminar</button>
                    </div>
                </td>
            `;
            lista.appendChild(tr);
        });

    } catch (error) {
        console.error(error);
        lista.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 2rem; color: #dc2626;">
                    ${escapeHtml(error.message)}
                </td>
            </tr>
        `;
    }
}

function poblarSelectsTipos(tipos) {
    const tiposActivos = tipos.filter(t => t.activo);

    // Select para nueva OT
    const selectOt = document.getElementById('otTipoMantenimiento');
    if (selectOt) {
        const valorActual = selectOt.value;
        selectOt.innerHTML = '<option value="">Selecciona un tipo...</option>';
        tiposActivos.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = `${t.nombre}${t.periodicidadDias ? ` (Cada ${t.periodicidadDias} días)` : ''}`;
            selectOt.appendChild(opt);
        });
        if (valorActual) selectOt.value = valorActual;
    }

    // Select para Programar Preventivo
    const selectProg = document.getElementById('progTipoMantenimiento');
    if (selectProg) {
        const valorActualProg = selectProg.value;
        selectProg.innerHTML = '<option value="">Selecciona un tipo preventivo...</option>';
        tiposActivos.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = `${t.nombre} - [Periodicidad: ${t.periodicidadDias || 'Sin periodicidad'} días]`;
            opt.dataset.periodicidad = t.periodicidadDias || '';
            selectProg.appendChild(opt);
        });
        if (valorActualProg) selectProg.value = valorActualProg;
    }
}

// Al cambiar el tipo en Programar Preventivo, dar feedback de la periodicidad
const selectProg = document.getElementById('progTipoMantenimiento');
if (selectProg) {
    selectProg.addEventListener('change', () => {
        const selectedOption = selectProg.options[selectProg.selectedIndex];
        const periodicidad = selectedOption ? selectedOption.dataset.periodicidad : '';
        const ayuda = document.getElementById('ayudaPeriodicidad');
        if (ayuda) {
            if (periodicidad) {
                ayuda.textContent = ` Periodicidad configurada: cada ${periodicidad} días`;
                ayuda.style.color = '#15803d';
            } else {
                ayuda.textContent = ` Este tipo no tiene periodicidad configurada en días`;
                ayuda.style.color = '#b45309';
            }
        }
    });
}

// Guardar (crear o actualizar) tipo de mantenimiento
if (formTipoMantenimiento) {
    formTipoMantenimiento.addEventListener('submit', async (e) => {
        e.preventDefault();

        const id = document.getElementById('tipoId').value;
        const nombre = document.getElementById('tipoNombre').value.trim();
        const descripcion = document.getElementById('tipoDescripcion').value.trim();
        const periodicidadDias = document.getElementById('tipoPeriodicidad').value;

        const body = {
            nombre,
            descripcion: descripcion || null,
            periodicidadDias: periodicidadDias ? parseInt(periodicidadDias, 10) : null
        };

        try {
            const url = id ? `${ENDPOINTS.tipos}/${id}` : ENDPOINTS.tipos;
            const method = id ? 'PUT' : 'POST';

            const res = await fetchOperaciones(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'No se pudo guardar el tipo de mantenimiento');
            }

            showToast(id ? 'Tipo de mantenimiento actualizado' : 'Tipo de mantenimiento creado exitosamente', 'success');
            resetearFormTipo();
            contenedorFormTipo.style.display = 'none';
            cargarTiposMantenimiento();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        }
    });
}

function editarTipo(id) {
    const tipo = tiposMantenimientoCache.find(t => t.id === id);
    if (!tipo) return;

    document.getElementById('tipoId').value = tipo.id;
    document.getElementById('tipoNombre').value = tipo.nombre;
    document.getElementById('tipoDescripcion').value = tipo.descripcion || '';
    document.getElementById('tipoPeriodicidad').value = tipo.periodicidadDias || '';

    formTipoTitulo.textContent = `Editar Tipo de Mantenimiento #${tipo.id}`;
    contenedorFormTipo.style.display = 'block';
    contenedorFormTipo.scrollIntoView({ behavior: 'smooth' });
}

async function cambiarEstadoTipo(id, nuevoEstado) {
    try {
        const res = await fetchOperaciones(`${ENDPOINTS.tipos}/${id}/estado?activo=${nuevoEstado}`, {
            method: 'PATCH'
        });

        if (!res.ok) throw new Error('Error al cambiar el estado del tipo');

        showToast(`Tipo de mantenimiento ${nuevoEstado ? 'activado' : 'desactivado'}`, 'success');
        cargarTiposMantenimiento();
    } catch (error) {
        console.error(error);
        showToast(error.message, 'error');
    }
}

async function eliminarTipo(id) {
    if (!confirm(`¿Estás seguro de eliminar el tipo de mantenimiento #${id}? Esta acción no se puede deshacer.`)) {
        return;
    }

    try {
        const res = await fetchOperaciones(`${ENDPOINTS.tipos}/${id}`, { method: 'DELETE' });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || 'No se pudo eliminar el tipo de mantenimiento. Verifique que no tenga órdenes asociadas.');
        }

        showToast('Tipo de mantenimiento eliminado', 'success');
        cargarTiposMantenimiento();
    } catch (error) {
        console.error(error);
        showToast(error.message, 'error');
    }
}

if (checkSoloActivos) checkSoloActivos.addEventListener('change', cargarTiposMantenimiento);
if (btnRefrescarTipos) btnRefrescarTipos.addEventListener('click', cargarTiposMantenimiento);


// =============================================================================
// GESTIÓN DE ÓRDENES DE TRABAJO (RF-02 CRUD)
// =============================================================================

let ordenesCache = [];
const btnToggleFormOt = document.getElementById('btnToggleFormOt');
const contenedorFormOt = document.getElementById('contenedorFormOt');
const formOrdenTrabajo = document.getElementById('formOrdenTrabajo');
const btnCancelarOt = document.getElementById('btnCancelarOt');
const formOtTitulo = document.getElementById('formOtTitulo');
const filtroEstadoOt = document.getElementById('filtroEstadoOt');
const btnRefrescarOts = document.getElementById('btnRefrescarOts');

if (btnToggleFormOt) {
    btnToggleFormOt.addEventListener('click', () => {
        resetearFormOt();
        const abrir = contenedorFormOt.style.display === 'none';
        contenedorFormOt.style.display = abrir ? 'block' : 'none';
        if (abrir) prepararAsignacionesFormOt();
    });
}

if (btnCancelarOt) {
    btnCancelarOt.addEventListener('click', () => {
        resetearFormOt();
        contenedorFormOt.style.display = 'none';
    });
}

function resetearFormOt() {
    formOrdenTrabajo.reset();
    document.getElementById('otId').value = '';
    formOtTitulo.textContent = 'Registrar Nueva Orden de Trabajo';
    // Poner por defecto fecha de hoy
    const hoy = new Date().toISOString().split('T')[0];
    const fechaInput = document.getElementById('otFechaProgramada');
    if (fechaInput) {
        fechaInput.min = hoy;
        fechaInput.value = hoy;
    }
}

// -----------------------------------------------------------------------------
// Técnico y recursos desde el formulario de registro / edición de OT
// -----------------------------------------------------------------------------
let herramientasListaCache = [];
let recursosFormListos = false;
let cargaRecursosFormVersion = 0;
let otEnEdicion = null;
let recursosOriginalesForm = { equipoIds: [], herramientaIds: [] };

function claveIds(ids) {
    return ids.map(String).sort().join(',');
}

async function prepararAsignacionesFormOt(ot = null) {
    otEnEdicion = ot;
    recursosFormListos = false;
    recursosOriginalesForm = { equipoIds: [], herramientaIds: [] };
    const version = ++cargaRecursosFormVersion;

    const selectTecnico = document.getElementById('otTecnico');
    if (selectTecnico) cargarTecnicosEnSelect(selectTecnico, ot ? ot.tecnicoId : null);

    ['otOpcionesEquipos', 'otOpcionesHerramientas'].forEach(idEl => {
        document.getElementById(idEl).textContent = 'Cargando catálogo...';
    });
    ['otSelectorEquipos', 'otSelectorHerramientas'].forEach(idEl => {
        document.getElementById(idEl).open = false;
    });
    document.getElementById('otResumenEquipos').textContent = 'Seleccionar equipos';
    document.getElementById('otResumenHerramientas').textContent = 'Seleccionar herramientas';

    try {
        const consultar = async url => {
            const respuesta = await fetchOperaciones(url);
            if (!respuesta.ok) throw new Error('No se pudo cargar el catálogo de recursos.');
            return respuesta.json();
        };
        const [equipos, herramientas, recursos] = await Promise.all([
            equiposListaCache.length ? equiposListaCache : consultar(ENDPOINTS.equiposApi),
            herramientasListaCache.length ? herramientasListaCache : consultar(ENDPOINTS.herramientas),
            ot ? consultar(`${ENDPOINTS.ordenes}/${ot.id}/recursos`) : []
        ]);
        if (version !== cargaRecursosFormVersion) return;

        equiposListaCache = equipos;
        herramientasListaCache = herramientas;
        const equipoIds = recursos.filter(r => r.equipoId).map(r => r.equipoId);
        const herramientaIds = recursos.filter(r => r.herramientaId).map(r => r.herramientaId);
        recursosOriginalesForm = { equipoIds, herramientaIds };

        poblarRecursos('otOpcionesEquipos', 'otResumenEquipos', equipos, equipoIds, nombreEquipo, 'equipos');
        poblarRecursos('otOpcionesHerramientas', 'otResumenHerramientas', herramientas, herramientaIds, nombreHerramienta, 'herramientas');
        recursosFormListos = true;
    } catch (error) {
        if (version !== cargaRecursosFormVersion) return;
        console.error('prepararAsignacionesFormOt:', error);
        ['otOpcionesEquipos', 'otOpcionesHerramientas'].forEach(idEl => {
            document.getElementById(idEl).textContent = `${error.message} Podrás asignarlos luego desde "Gestionar".`;
        });
    }
}

/**
 * Tras crear/editar la OT, asigna técnico y recursos con sus endpoints propios.
 * Devuelve la lista de avisos (errores parciales) sin deshacer la orden guardada.
 */
async function aplicarAsignacionesFormOt(otId, tecnicoIdOriginal) {
    const avisos = [];
    const selectTecnico = document.getElementById('otTecnico');
    const tecnicoId = selectTecnico && !selectTecnico.disabled ? selectTecnico.value : '';

    if (tecnicoId && String(tecnicoId) !== String(tecnicoIdOriginal ?? '')) {
        try {
            const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${otId}/tecnico`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tecnicoId: parseInt(tecnicoId, 10) })
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'No se pudo asignar el técnico');
            }
        } catch (error) {
            avisos.push(`Técnico: ${error.message}`);
        }
    }

    if (recursosFormListos) {
        const equipoIds = Array.from(document.querySelectorAll('#otOpcionesEquipos input:checked'), i => Number(i.value));
        const herramientaIds = Array.from(document.querySelectorAll('#otOpcionesHerramientas input:checked'), i => Number(i.value));
        const cambio = claveIds(equipoIds) !== claveIds(recursosOriginalesForm.equipoIds)
            || claveIds(herramientaIds) !== claveIds(recursosOriginalesForm.herramientaIds);

        if (cambio) {
            try {
                const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${otId}/recursos`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ equipoIds, herramientaIds })
                });
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.message || 'No se pudieron asignar los recursos');
                }
            } catch (error) {
                avisos.push(`Recursos: ${error.message}`);
            }
        }
    }

    return avisos;
}

function equipoDeCache(equipoId) {
    return equiposListaCache.find(e => String(e.id) === String(equipoId)) || null;
}

/** Nombre legible del equipo: marca + modelo (el modelo Equipo no tiene campo "nombre"). */
function nombreEquipoLegible(equipo, codigoRespaldo = '') {
    if (!equipo) return codigoRespaldo;
    return [equipo.marca, equipo.modelo].filter(Boolean).join(' ') || equipo.codigoPatrimonial || `Equipo #${equipo.id}`;
}

function nombreEquipoOt(ot) {
    return nombreEquipoLegible(equipoDeCache(ot.equipoId), ot.equipoDescripcion || ot.equipoCodigoPatrimonial || `Equipo #${ot.equipoId}`);
}

function tituloEquipoOt(ot) {
    const equipo = equipoDeCache(ot.equipoId);
    const codigo = (equipo && equipo.codigoPatrimonial) || ot.equipoCodigoPatrimonial || '';
    const serie = equipo && equipo.numeroSerie ? ` · Serie: ${equipo.numeroSerie}` : '';
    return codigo ? `Código: ${codigo}${serie}` : '';
}

function nombreTecnico(ot) {
    if (!ot.tecnicoId) return 'Sin asignar';
    return ot.tecnicoNombre
        || (tecnicosCache.find(t => String(t.id) === String(ot.tecnicoId)) || {}).nombres
        || `Técnico #${ot.tecnicoId}`;
}

async function cargarOrdenesTrabajo() {
    const lista = document.getElementById('listaOrdenesTrabajo');
    const estado = filtroEstadoOt ? filtroEstadoOt.value : '';

    try {
        const url = estado ? `${ENDPOINTS.ordenes}?estado=${encodeURIComponent(estado)}` : ENDPOINTS.ordenes;
        const res = await fetchOperaciones(url);
        if (!res.ok) throw new Error('Error al consultar las órdenes de trabajo');

        const ordenes = await res.json();
        ordenesCache = ordenes;

        // Actualizar KPIs
        actualizarKpis(ordenes);

        // Actualizar badge del tab
        const tabBadge = document.getElementById('tabBadgeOrdenes');
        if (tabBadge) {
            const pendientes = ordenes.filter(o => o.estado === 'PENDIENTE' || o.estado === 'EN_PROCESO').length;
            tabBadge.textContent = ordenes.length;
            tabBadge.classList.toggle('visible', ordenes.length > 0);
        }

        // Renderizar tabla
        lista.innerHTML = '';
        if (ordenes.length === 0) {
            lista.innerHTML = `
                <tr><td colspan="9" class="tabla-vacia">No se encontraron órdenes de trabajo${estado ? ` con estado "${estado}"` : ''}.</td></tr>
            `;
            return;
        }

        ordenes.forEach(ot => {
            const tr = document.createElement('tr');

            // Badge prioridad
            const badgePrioridad = `<span class="badge badge-prioridad-${(ot.prioridad || '').toLowerCase()}">${ot.prioridad || '-'}</span>`;

            // Badge estado
            const estadoClase = (ot.estado || '').toLowerCase();
            const badgeEstado = `<span class="badge badge-estado-${estadoClase}">${ot.estado || '-'}</span>`;

            // Técnico asignado — muestra el nombre, no el ID
            const tecnicoHtml = ot.tecnicoId
                ? `<button type="button" class="chip-accion" onclick="abrirModalTecnico(${ot.id})" title="Cambiar técnico">${escapeHtml(nombreTecnico(ot))}</button>`
                : `<button type="button" class="chip-accion vacio" onclick="abrirModalTecnico(${ot.id})" title="Asignar técnico">Sin asignar</button>`;

            // Equipo asignado — muestra código + descripción
            const equipoHtml = ot.equipoId
                ? `<span title="${escapeHtml(tituloEquipoOt(ot))}">${escapeHtml(nombreEquipoOt(ot))}</span>`
                : `<span style="color: #94a3b8; font-style: italic;">Sin equipo</span>`;

            // Cantidad de recursos asignados
            const cantRecursos = ot.recursos ? ot.recursos.length : 0;
            const recursosHtml = cantRecursos > 0
                ? `<button type="button" class="chip-accion" onclick="abrirModalRecursos(${ot.id})" title="Ver o cambiar recursos">${cantRecursos} ${cantRecursos === 1 ? 'recurso' : 'recursos'}</button>`
                : `<button type="button" class="chip-accion vacio" onclick="abrirModalRecursos(${ot.id})" title="Asignar recursos">Sin recursos</button>`;

            tr.innerHTML = `
                <td><span class="codigo-ot">${escapeHtml(ot.codigo || `OT-#${ot.id}`)}</span></td>
                <td><strong>${escapeHtml(ot.tipoMantenimientoNombre || `Tipo #${ot.tipoMantenimientoId}`)}</strong></td>
                <td>${equipoHtml}</td>
                <td>${formatearFecha(ot.fechaProgramada)}</td>
                <td>${badgePrioridad}</td>
                <td>${badgeEstado}</td>
                <td>${tecnicoHtml}</td>
                <td>${recursosHtml}</td>
                <td>
                    <div class="acciones-td">
                        <button class="btn btn-outline btn-sm" onclick="abrirModalEstado(${ot.id}, '${ot.estado}')" title="Cambiar Estado">Estado</button>
                        <button class="btn btn-outline btn-sm" onclick="editarOt(${ot.id})" title="Editar">Editar</button>
                        <button class="btn btn-danger btn-sm" onclick="eliminarOt(${ot.id})" title="Eliminar">Eliminar</button>
                    </div>
                </td>
            `;
            lista.appendChild(tr);
        });

    } catch (error) {
        console.error(error);
        lista.innerHTML = `<tr><td colspan="9" class="tabla-vacia" style="color:#dc2626;"> ${escapeHtml(error.message)}</td></tr>`;
    }
}

function actualizarKpis(ordenes) {
    const kpiTotal = document.getElementById('kpiTotalOt');
    const kpiPendientes = document.getElementById('kpiPendientes');
    const kpiEnProceso = document.getElementById('kpiEnProceso');
    const kpiFinalizadas = document.getElementById('kpiFinalizadas');

    if (kpiTotal) kpiTotal.textContent = ordenes.length;
    if (kpiPendientes) kpiPendientes.textContent = ordenes.filter(o => o.estado === 'PENDIENTE').length;
    if (kpiEnProceso) kpiEnProceso.textContent = ordenes.filter(o => o.estado === 'EN_PROCESO').length;
    if (kpiFinalizadas) kpiFinalizadas.textContent = ordenes.filter(o => o.estado === 'FINALIZADA').length;
}

// Guardar o Actualizar Orden de Trabajo
if (formOrdenTrabajo) {
    formOrdenTrabajo.addEventListener('submit', async (e) => {
        e.preventDefault();

        const id = document.getElementById('otId').value;
        const tipoMantenimientoId = document.getElementById('otTipoMantenimiento').value;
        const equipoId = document.getElementById('otEquipo').value;
        const fechaProgramada = document.getElementById('otFechaProgramada').value;
        const prioridad = document.getElementById('otPrioridad').value;
        const descripcion = document.getElementById('otDescripcion').value.trim();

        const body = {
            tipoMantenimientoId: parseInt(tipoMantenimientoId, 10),
            equipoId: equipoId ? parseInt(equipoId, 10) : null,
            fechaProgramada,
            prioridad,
            descripcion: descripcion || null
        };

        const btnGuardarOt = document.getElementById('btnGuardarOt');
        const tecnicoIdOriginal = id && otEnEdicion ? otEnEdicion.tecnicoId : null;
        if (btnGuardarOt) btnGuardarOt.disabled = true;

        try {
            const url = id ? `${ENDPOINTS.ordenes}/${id}` : ENDPOINTS.ordenes;
            const method = id ? 'PUT' : 'POST';

            const res = await fetchOperaciones(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'Error al guardar la orden de trabajo');
            }

            const data = await res.json();
            const avisos = await aplicarAsignacionesFormOt(data.id || id, tecnicoIdOriginal);

            showToast(id ? `Orden ${data.codigo || ''} actualizada` : `Orden ${data.codigo || ''} creada exitosamente`, 'success');
            if (avisos.length) {
                showToast(`La orden se guardó, pero: ${avisos.join(' | ')}. Puedes corregirlo desde la tabla.`, 'warning', 8000);
            }
            resetearFormOt();
            contenedorFormOt.style.display = 'none';
            otEnEdicion = null;
            cargarOrdenesTrabajo();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        } finally {
            if (btnGuardarOt) btnGuardarOt.disabled = false;
        }
    });
}

function editarOt(id) {
    const ot = ordenesCache.find(o => o.id === id);
    if (!ot) return;

    document.getElementById('otId').value = ot.id;
    document.getElementById('otTipoMantenimiento').value = ot.tipoMantenimientoId;
    document.getElementById('otEquipo').value = ot.equipoId || '';
    document.getElementById('otFechaProgramada').value = ot.fechaProgramada || '';
    document.getElementById('otPrioridad').value = ot.prioridad || 'MEDIA';
    document.getElementById('otDescripcion').value = ot.descripcion || '';

    formOtTitulo.textContent = `Editar Orden de Trabajo ${ot.codigo || `#${ot.id}`}`;
    prepararAsignacionesFormOt(ot);
    contenedorFormOt.style.display = 'block';
    contenedorFormOt.scrollIntoView({ behavior: 'smooth' });
}

async function eliminarOt(id) {
    const ot = ordenesCache.find(o => o.id === id);
    const codigo = ot ? ot.codigo : `#${id}`;

    if (!confirm(`¿Deseas eliminar la orden de trabajo ${codigo}?`)) {
        return;
    }

    try {
        const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${id}`, { method: 'DELETE' });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || 'No se pudo eliminar la orden de trabajo');
        }

        showToast(`Orden ${codigo} eliminada`, 'success');
        cargarOrdenesTrabajo();
    } catch (error) {
        console.error(error);
        showToast(error.message, 'error');
    }
}

if (filtroEstadoOt) filtroEstadoOt.addEventListener('change', cargarOrdenesTrabajo);
if (btnRefrescarOts) btnRefrescarOts.addEventListener('click', cargarOrdenesTrabajo);


// =============================================================================
// PROGRAMAR PREVENTIVO EN SERIE
// =============================================================================

const formProgramarPreventivo = document.getElementById('formProgramarPreventivo');
const progFechaInicio = document.getElementById('progFechaInicio');

// Asegurar que la fecha de inicio sea futura
if (progFechaInicio) {
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    progFechaInicio.min = manana.toISOString().split('T')[0];
    progFechaInicio.value = manana.toISOString().split('T')[0];
}

if (formProgramarPreventivo) {
    formProgramarPreventivo.addEventListener('submit', async (e) => {
        e.preventDefault();

        const tipoMantenimientoId = document.getElementById('progTipoMantenimiento').value;
        const fechaInicio = document.getElementById('progFechaInicio').value;
        const cantidadOcurrencias = document.getElementById('progCantidad').value;
        const prioridad = document.getElementById('progPrioridad').value;
        const descripcion = document.getElementById('progDescripcion').value.trim();

        const body = {
            tipoMantenimientoId: parseInt(tipoMantenimientoId, 10),
            fechaInicio,
            cantidadOcurrencias: parseInt(cantidadOcurrencias, 10),
            prioridad,
            descripcion: descripcion || null
        };

        const btnSubmit = document.getElementById('btnGenerarSerie');
        if (btnSubmit) {
            btnSubmit.disabled = true;
            btnSubmit.textContent = '⏳ Generando órdenes...';
        }

        try {
            const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/programar-preventivo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'Error al programar mantenimientos en serie');
            }

            const seriesGeneradas = await res.json();
            showToast(`¡Se generaron ${seriesGeneradas.length} órdenes de trabajo en serie con éxito!`, 'success');

            // Mostrar tabla de resultados
            const resultadoContenedor = document.getElementById('resultadoSerieContenedor');
            const listaResultado = document.getElementById('listaResultadoSerie');
            const resumenEl = document.getElementById('resultadoSerieResumen');

            if (resultadoContenedor && listaResultado) {
                if (resumenEl) resumenEl.textContent = `Se generaron ${seriesGeneradas.length} órdenes en estado PROGRAMADA automáticamente.`;
                listaResultado.innerHTML = '';
                seriesGeneradas.forEach((s, idx) => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><strong>${idx + 1}</strong></td>
                        <td><span class="codigo-ot">${escapeHtml(s.codigo)}</span></td>
                        <td>${escapeHtml(s.tipoMantenimientoNombre || '')}</td>
                        <td><strong>${formatearFecha(s.fechaProgramada)}</strong></td>
                        <td><span class="badge badge-prioridad-${(s.prioridad || '').toLowerCase()}">${s.prioridad}</span></td>
                        <td><span class="badge badge-estado-${(s.estado || '').toLowerCase()}">${s.estado}</span></td>
                    `;
                    listaResultado.appendChild(tr);
                });
                resultadoContenedor.style.display = 'block';
                resultadoContenedor.scrollIntoView({ behavior: 'smooth' });
            }

            // Recargar lista principal de órdenes
            cargarOrdenesTrabajo();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        } finally {
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = ' Generar Serie de Órdenes';
            }
        }
    });
}


// =============================================================================
// CARGA DINÁMICA DE TÉCNICOS (desde módulo RRHH) Y EQUIPOS (desde Almacén)
// =============================================================================

/**
 * Carga los trabajadores activos desde /api/personal y los inyecta en un <select>.
 * Usa caché para no repetir la llamada si ya se cargaron.
 */
async function cargarTecnicosEnSelect(selectEl, tecnicoIdActual = null) {
    selectEl.disabled = true;
    selectEl.innerHTML = '<option value="">Cargando personal...</option>';
    try {
        if (tecnicosCache.length === 0) {
            const res = await fetchOperaciones(`${ENDPOINTS.personal}?estado=ACTIVO`);
            if (!res.ok) throw new Error('Error al cargar técnicos');
            tecnicosCache = await res.json();
        }

        selectEl.innerHTML = '<option value="">-- Selecciona un técnico --</option>';

        if (tecnicosCache.length === 0) {
            selectEl.innerHTML += '<option value="" disabled>No hay trabajadores registrados</option>';
            return;
        }

        selectEl.disabled = false;
        tecnicosCache.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = `${t.nombres}${t.cargo ? ' — ' + t.cargo : ''}${t.area ? ' (' + t.area + ')' : ''}`;
            if (tecnicoIdActual && String(t.id) === String(tecnicoIdActual)) {
                opt.selected = true;
            }
            selectEl.appendChild(opt);
        });
    } catch (error) {
        console.error('cargarTecnicosEnSelect:', error);
        selectEl.innerHTML = `<option value=""> ${escapeHtml(error.message)}</option>`;
    }
}

/**
 * Carga los equipos desde /api/v1/equipos y los inyecta en un <select>.
 * Usa caché para no repetir la llamada.
 */
async function cargarEquiposEnSelect(selectEl, equipoIdActual = null) {
    try {
        if (equiposListaCache.length === 0) {
            const res = await fetchOperaciones(`${ENDPOINTS.equiposApi}`);
            if (!res.ok) throw new Error('Error al cargar equipos');
            equiposListaCache = await res.json();
        }

        selectEl.innerHTML = '<option value="">Sin equipo asignado (opcional)</option>';

        equiposListaCache.forEach(e => {
            const opt = document.createElement('option');
            opt.value = e.id;
            opt.textContent = nombreEquipo(e);
            if (equipoIdActual && String(e.id) === String(equipoIdActual)) {
                opt.selected = true;
            }
            selectEl.appendChild(opt);
        });
    } catch (error) {
        console.error('cargarEquiposEnSelect:', error);
        selectEl.innerHTML = `<option value=""> ${escapeHtml(error.message)}</option>`;
    }
}

// =============================================================================
// MODAL RF-04: ASIGNAR TÉCNICO A ORDEN DE TRABAJO
// =============================================================================

let otSeleccionadaIdTecnico = null;

function abrirModalTecnico(id) {
    const ot = ordenesCache.find(o => o.id === id);
    if (!ot) return;

    otSeleccionadaIdTecnico = id;
    document.getElementById('tecnicoOtCodigo').textContent = ot.codigo || `#${ot.id}`;
    document.getElementById('tecnicoOtFecha').textContent = formatearFecha(ot.fechaProgramada);

    const selectTecnico = document.getElementById('selectTecnicoId');
    cargarTecnicosEnSelect(selectTecnico, ot.tecnicoId);

    abrirModal('modalTecnico');
}

const btnGuardarTecnico = document.getElementById('btnGuardarTecnico');
if (btnGuardarTecnico) {
    btnGuardarTecnico.addEventListener('click', async () => {
        if (!otSeleccionadaIdTecnico) return;

        const tecnicoId = document.getElementById('selectTecnicoId').value;
        if (document.getElementById('selectTecnicoId').disabled || !tecnicoId) {
            showToast('Por favor selecciona un técnico de la lista', 'warning');
            return;
        }

        btnGuardarTecnico.disabled = true;
        btnGuardarTecnico.textContent = 'Asignando...';

        try {
            const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${otSeleccionadaIdTecnico}/tecnico`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tecnicoId: parseInt(tecnicoId, 10) })
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'No se pudo asignar el técnico a la orden de trabajo');
            }

            showToast('Técnico asignado exitosamente', 'success');
            cerrarModal('modalTecnico');
            cargarOrdenesTrabajo();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error', 6000);
        } finally {
            btnGuardarTecnico.disabled = false;
            btnGuardarTecnico.textContent = 'Asignar Técnico';
        }
    });
}


// =============================================================================
// MODAL RF-05: ASIGNAR Y CONSULTAR RECURSOS (EQUIPOS Y HERRAMIENTAS)
// =============================================================================

let otSeleccionadaIdRecursos = null;
let cargaRecursosVersion = 0;

function nombreEquipo(equipo) {
    return [equipo.codigoPatrimonial, equipo.marca, equipo.modelo].filter(Boolean).join(' · ') || `Equipo #${equipo.id}`;
}

function nombreHerramienta(herramienta) {
    return [herramienta.codigo, herramienta.nombre].filter(Boolean).join(' · ') || `Herramienta #${herramienta.id}`;
}

function poblarRecursos(contenedorId, resumenId, catalogo, seleccionados, nombre, plural) {
    const contenedor = document.getElementById(contenedorId);
    contenedor.replaceChildren();
    const ids = new Set(seleccionados.map(String));
    const opciones = [...catalogo];
    // Conservar asignaciones cuyo registro ya no aparece en el catálogo.
    seleccionados.forEach(id => {
        if (!opciones.some(item => String(item.id) === String(id))) opciones.push({ id });
    });
    const actualizarResumen = () => {
        const cantidad = contenedor.querySelectorAll('input:checked').length;
        document.getElementById(resumenId).textContent = cantidad
            ? `${cantidad} ${plural} seleccionado(s)` : `Seleccionar ${plural}`;
    };
    opciones.forEach(item => {
        const etiqueta = document.createElement('label');
        etiqueta.className = 'opcion-recurso';
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.value = item.id;
        check.checked = ids.has(String(item.id));
        check.addEventListener('change', actualizarResumen);
        const texto = document.createElement('span');
        texto.textContent = nombre(item);
        etiqueta.append(check, texto);
        contenedor.appendChild(etiqueta);
    });
    if (!opciones.length) contenedor.textContent = `No hay ${plural} registrados en Almacén.`;
    actualizarResumen();
}

async function abrirModalRecursos(id) {
    const ot = ordenesCache.find(o => o.id === id);
    if (!ot) return;
    otSeleccionadaIdRecursos = id;
    const solicitudId = ++cargaRecursosVersion;
    document.getElementById('recursosOtCodigo').textContent = ot.codigo || `#${ot.id}`;
    const lista = document.getElementById('listaRecursosAsignados');
    lista.innerHTML = '<li>Cargando recursos...</li>';
    btnGuardarRecursos.disabled = true;
    ['opcionesEquipos', 'opcionesHerramientas'].forEach(nombre => {
        document.getElementById(nombre).textContent = 'Cargando catálogo...';
    });
    ['selectorEquipos', 'selectorHerramientas'].forEach(nombre => {
        document.getElementById(nombre).open = false;
    });
    document.getElementById('resumenEquipos').textContent = 'Seleccionar equipos';
    document.getElementById('resumenHerramientas').textContent = 'Seleccionar herramientas';
    abrirModal('modalRecursos');
    try {
        const consultar = async url => {
            const respuesta = await fetchOperaciones(url);
            if (!respuesta.ok) throw new Error('No se pudo consultar el catálogo o los recursos asignados.');
            return respuesta.json();
        };
        const [recursos, equipos, herramientas] = await Promise.all([
            consultar(`${ENDPOINTS.ordenes}/${id}/recursos`),
            consultar(ENDPOINTS.equiposApi),
            consultar(ENDPOINTS.herramientas)
        ]);
        if (solicitudId !== cargaRecursosVersion) return;
        const equipoIds = recursos.filter(r => r.equipoId).map(r => r.equipoId);
        const herramientaIds = recursos.filter(r => r.herramientaId).map(r => r.herramientaId);
        poblarRecursos('opcionesEquipos', 'resumenEquipos', equipos, equipoIds, nombreEquipo, 'equipos');
        poblarRecursos('opcionesHerramientas', 'resumenHerramientas', herramientas, herramientaIds, nombreHerramienta, 'herramientas');
        lista.replaceChildren();
        if (!recursos.length) lista.innerHTML = '<li>No hay recursos asignados a esta orden.</li>';
        recursos.forEach(recurso => {
            const elemento = document.createElement('li');
            const nombre = recurso.equipoId
                ? nombreEquipo(equipos.find(e => String(e.id) === String(recurso.equipoId)) || { id: recurso.equipoId })
                : nombreHerramienta(herramientas.find(h => String(h.id) === String(recurso.herramientaId)) || { id: recurso.herramientaId });
            elemento.textContent = nombre;
            lista.appendChild(elemento);
        });
        btnGuardarRecursos.disabled = false;
    } catch (error) {
        if (solicitudId !== cargaRecursosVersion) return;
        lista.innerHTML = `<li style="color:#dc2626">${escapeHtml(error.message)}</li>`;
        ['opcionesEquipos', 'opcionesHerramientas'].forEach(nombre => {
            document.getElementById(nombre).textContent = 'No se pudo completar la carga. Cierra y vuelve a abrir para reintentar.';
        });
    }
}

const btnGuardarRecursos = document.getElementById('btnGuardarRecursos');
if (btnGuardarRecursos) {
    btnGuardarRecursos.addEventListener('click', async () => {
        if (!otSeleccionadaIdRecursos) return;

        const equipoIds = Array.from(document.querySelectorAll('#opcionesEquipos input:checked'), input => Number(input.value));
        const herramientaIds = Array.from(document.querySelectorAll('#opcionesHerramientas input:checked'), input => Number(input.value));

        btnGuardarRecursos.disabled = true;
        btnGuardarRecursos.textContent = 'Guardando...';

        try {
            const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${otSeleccionadaIdRecursos}/recursos`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ equipoIds, herramientaIds })
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'Error al asignar recursos a la orden');
            }

            const recursosGuardados = await res.json();
            showToast(`Se asignaron ${recursosGuardados.length} recursos correctamente`, 'success');
            cerrarModal('modalRecursos');
            cargarOrdenesTrabajo();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        } finally {
            btnGuardarRecursos.disabled = false;
            btnGuardarRecursos.textContent = 'Guardar Recursos';
        }
    });
}


// =============================================================================
// MODAL: CAMBIAR ESTADO DE LA ORDEN
// =============================================================================

let otSeleccionadaIdEstado = null;

function abrirModalEstado(id, estadoActual) {
    const ot = ordenesCache.find(o => o.id === id);
    if (!ot) return;

    otSeleccionadaIdEstado = id;
    document.getElementById('estadoOtCodigo').textContent = ot.codigo || `#${ot.id}`;
    document.getElementById('selectNuevoEstado').value = estadoActual || 'PENDIENTE';

    abrirModal('modalEstado');
}

const btnGuardarEstado = document.getElementById('btnGuardarEstado');
if (btnGuardarEstado) {
    btnGuardarEstado.addEventListener('click', async () => {
        if (!otSeleccionadaIdEstado) return;

        const nuevoEstado = document.getElementById('selectNuevoEstado').value;

        btnGuardarEstado.disabled = true;
        btnGuardarEstado.textContent = 'Actualizando...';

        try {
            const res = await fetchOperaciones(`${ENDPOINTS.ordenes}/${otSeleccionadaIdEstado}/estado?estado=${encodeURIComponent(nuevoEstado)}`, {
                method: 'PATCH'
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'No se pudo cambiar el estado de la orden');
            }

            showToast(`Estado cambiado a ${nuevoEstado}`, 'success');
            cerrarModal('modalEstado');
            cargarOrdenesTrabajo();

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        } finally {
            btnGuardarEstado.disabled = false;
            btnGuardarEstado.textContent = 'Actualizar Estado';
        }
    });
}


// =============================================================================
// UTILIDADES DE FORMATO Y SANITIZACIÓN
// =============================================================================

function formatearFecha(fechaStr) {
    if (!fechaStr) return '-';
    // Espera formato YYYY-MM-DD
    const partes = fechaStr.split('-');
    if (partes.length === 3) {
        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }
    return fechaStr;
}

function formatearFechaHora(fechaHoraStr) {
    if (!fechaHoraStr) return '-';
    try {
        const d = new Date(fechaHoraStr);
        return d.toLocaleDateString('es-PE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return fechaHoraStr;
    }
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}


// =============================================================================
// INICIALIZACIÓN AL CARGAR LA PÁGINA
// =============================================================================

document.addEventListener('DOMContentLoaded', async () => {
    cargarTiposMantenimiento();
    // Pre-cargar equipos antes de la tabla: así la columna Equipo muestra el nombre y el formulario queda listo
    const selectEquipoForm = document.getElementById('otEquipo');
    if (selectEquipoForm) await cargarEquiposEnSelect(selectEquipoForm);
    cargarOrdenesTrabajo();
});


// =============================================================================
// HISTORIAL DE MANTENIMIENTO POR EQUIPO
// =============================================================================

const selectHistEquipo = document.getElementById('histEquipo');
const btnRefrescarHistorial = document.getElementById('btnRefrescarHistorial');
let cargaHistorialVersion = 0;

async function asegurarEquiposCargados() {
    if (equiposListaCache.length === 0) {
        const res = await fetchOperaciones(ENDPOINTS.equiposApi);
        if (!res.ok) throw new Error('No se pudo cargar la lista de equipos');
        equiposListaCache = await res.json();
    }
}

async function poblarSelectHistorial() {
    if (!selectHistEquipo) return;
    const seleccionado = selectHistEquipo.value;
    try {
        await asegurarEquiposCargados();
        selectHistEquipo.innerHTML = '<option value="">Selecciona un equipo...</option>';
        equiposListaCache.forEach(e => {
            const opt = document.createElement('option');
            opt.value = e.id;
            opt.textContent = `${nombreEquipoLegible(e)}${e.codigoPatrimonial ? ' (' + e.codigoPatrimonial + ')' : ''}`;
            selectHistEquipo.appendChild(opt);
        });
        if (seleccionado) selectHistEquipo.value = seleccionado;
    } catch (error) {
        console.error('poblarSelectHistorial:', error);
        showToast(error.message, 'error');
    }
}

function limpiarHistorial(mensaje) {
    document.getElementById('histResumen').hidden = true;
    document.getElementById('listaHistorialEquipo').innerHTML =
        `<tr><td colspan="8" class="tabla-vacia">${escapeHtml(mensaje)}</td></tr>`;
}

async function cargarHistorialEquipo() {
    if (!selectHistEquipo) return;
    const equipoId = selectHistEquipo.value;
    if (!equipoId) {
        limpiarHistorial('Selecciona un equipo para ver su historial.');
        return;
    }

    const version = ++cargaHistorialVersion;
    const lista = document.getElementById('listaHistorialEquipo');
    lista.innerHTML = '<tr><td colspan="8" class="tabla-vacia">Cargando historial...</td></tr>';

    try {
        const res = await fetchOperaciones(ENDPOINTS.ordenes);
        if (!res.ok) throw new Error('Error al consultar las órdenes de trabajo');
        const ordenes = await res.json();
        if (version !== cargaHistorialVersion) return;

        const registros = ordenes
            .map(ot => {
                if (String(ot.equipoId) === String(equipoId)) return { ot, participacion: 'Mantenimiento' };
                if ((ot.recursos || []).some(r => String(r.equipoId) === String(equipoId))) return { ot, participacion: 'Recurso' };
                return null;
            })
            .filter(Boolean)
            .sort((a, b) => String(b.ot.fechaProgramada || '').localeCompare(String(a.ot.fechaProgramada || '')));

        // Resumen
        const equipo = equipoDeCache(equipoId);
        const hoy = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD en hora local
        const mantenimientos = registros.filter(r => r.participacion === 'Mantenimiento').map(r => r.ot);
        const finalizadas = mantenimientos.filter(o => o.estado === 'FINALIZADA');
        const ultimo = finalizadas.map(o => o.fechaProgramada).filter(Boolean).sort().pop();
        const proximo = mantenimientos
            .filter(o => o.fechaProgramada && o.fechaProgramada >= hoy && !['FINALIZADA', 'CANCELADA'].includes(o.estado))
            .map(o => o.fechaProgramada).sort()[0];

        document.getElementById('histNombre').textContent = nombreEquipoLegible(equipo, `Equipo #${equipoId}`);
        document.getElementById('histDetalle').textContent = equipo
            ? [equipo.codigoPatrimonial, equipo.ubicacion, equipo.estado].filter(Boolean).join(' · ')
            : '';
        document.getElementById('histTotal').textContent = mantenimientos.length;
        document.getElementById('histFinalizadas').textContent = finalizadas.length;
        document.getElementById('histUltimo').textContent = ultimo ? formatearFecha(ultimo) : 'Sin registros';
        document.getElementById('histProximo').textContent = proximo ? formatearFecha(proximo) : 'Ninguno';
        document.getElementById('histResumen').hidden = false;

        // Tabla
        lista.innerHTML = '';
        if (!registros.length) {
            lista.innerHTML = '<tr><td colspan="8" class="tabla-vacia">Este equipo aún no tiene órdenes de trabajo registradas.</td></tr>';
            return;
        }
        registros.forEach(({ ot, participacion }) => {
            const tr = document.createElement('tr');
            const prioridad = (ot.prioridad || '').toLowerCase();
            const estado = (ot.estado || '').toLowerCase();
            const participacionHtml = participacion === 'Mantenimiento'
                ? '<strong>Mantenimiento</strong>'
                : '<span class="participacion-recurso">Usado como recurso</span>';
            tr.innerHTML = `
                <td><span class="codigo-ot">${escapeHtml(ot.codigo || `OT-#${ot.id}`)}</span></td>
                <td>${participacionHtml}</td>
                <td>${escapeHtml(ot.tipoMantenimientoNombre || `Tipo #${ot.tipoMantenimientoId}`)}</td>
                <td>${formatearFecha(ot.fechaProgramada)}</td>
                <td><span class="badge badge-prioridad-${escapeHtml(prioridad)}">${escapeHtml(ot.prioridad || '-')}</span></td>
                <td><span class="badge badge-estado-${escapeHtml(estado)}">${escapeHtml(ot.estado || '-')}</span></td>
                <td>${escapeHtml(nombreTecnico(ot))}</td>
                <td style="max-width: 280px; font-size: 0.85rem; color: #475569;">${escapeHtml(ot.descripcion || '—')}</td>
            `;
            lista.appendChild(tr);
        });
    } catch (error) {
        if (version !== cargaHistorialVersion) return;
        console.error('cargarHistorialEquipo:', error);
        limpiarHistorial(error.message);
    }
}

if (selectHistEquipo) selectHistEquipo.addEventListener('change', cargarHistorialEquipo);
if (btnRefrescarHistorial) {
    btnRefrescarHistorial.addEventListener('click', async () => {
        equiposListaCache = [];
        await poblarSelectHistorial();
        cargarHistorialEquipo();
    });
}
const tabHistorialBtn = document.querySelector('.tab-btn[data-tab="tab-historial"]');
if (tabHistorialBtn) {
    tabHistorialBtn.addEventListener('click', async () => {
        await poblarSelectHistorial();
        if (selectHistEquipo.value) cargarHistorialEquipo();
    });
}
