// ==========================================
// MÓDULO DE MANTENIMIENTO (modelo v5)
// Orden de mantenimiento sin estados: registra el mantenimiento realizado, las máquinas intervenidas (con sus fechas
// y tareas) y, si es preventivo, el próximo mantenimiento. Administrar maquinaria (ABM con baja lógica y marcas).
// Reemplazo de maquinaria: presupuestos del equipo nuevo («extend» de la orden) y comprobante de compra del elegido.
// ==========================================
const SUBVISTAS_MANTENIMIENTO = ['historial', 'registrar', 'orden-mantenimiento', 'maquinaria', 'registrar-maquinaria', 'historial-maquina',
    'presupuestos-maquinaria', 'registrar-presupuesto-maquinaria', 'registrar-comprobante-maquinaria'];
let itemsMantenimientoActual = [];
let maquinariaEnEdicionId = null;
let ordenPresupuestoPrecargada = null;

const idOM = id => formatearIdentificador('OM', id);
const idMaq = id => formatearIdentificador('MAQ', id);
const idPP = id => formatearIdentificador('PP', String(id).padStart(4, '0'));
const nombreMaquina = id => { const m = listaMaquinaria.find(x => x.id_maquinaria === id); return m ? `${m.nombre} (${nombresMarcasMaquinaria(m)} ${m.modelo})` : '-'; };
const hoyMant = () => new Date().toISOString().slice(0, 10);
const horaMant = () => new Date().toTimeString().slice(0, 5);
const pesosMant = n => `$ ${Math.round(Number(n) || 0).toLocaleString()}`;
const botonMant = (onclick, icono, titulo, color = 'text-slate-500 hover:bg-slate-100 hover:text-slate-800') =>
    `<button type="button" onclick="${onclick}" title="${titulo}" class="p-2 rounded-lg ${color} transition"><i data-lucide="${icono}" class="w-4 h-4"></i></button>`;
const vacioMant = (cols, texto) => `<tr><td colspan="${cols}" class="px-5 py-8 text-center text-slate-400">${texto}</td></tr>`;

function formatearFechaLatina(fechaStr) {
    if (!fechaStr) return '-';
    const partes = fechaStr.split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : fechaStr;
}
const diasHastaMant = f => f ? Math.ceil((new Date(f + 'T00:00:00') - new Date(hoyMant() + 'T00:00:00')) / 86400000) : Infinity;

function mostrarSubvistaMantenimiento(subvista) {
    SUBVISTAS_MANTENIMIENTO.forEach(v => document.getElementById(`vista-${v}`)?.classList.add('hidden'));
    document.getElementById(`vista-${subvista}`)?.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
function irAHashMantenimiento(hash) {
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
    else irASubvistaDesdeHashMantenimiento();
}
function irASubvistaDesdeHashMantenimiento() {
    const hash = (window.location.hash || '').replace('#', '') || 'historial';
    const rutas = {
        'registrar': () => { resetFormularioMantenimiento(); return 'registrar'; },
        'maquinaria': () => { renderizarTablaMaquinaria(); return 'maquinaria'; },
        'registrar-maquinaria': () => { prepararFormularioMaquinaria(); return 'registrar-maquinaria'; },
        'presupuestos-maquinaria': () => { renderizarPresupuestosMaquinaria(); return 'presupuestos-maquinaria'; },
        'registrar-presupuesto-maquinaria': () => { prepararFormularioPresupuestoMaquinaria(); return 'registrar-presupuesto-maquinaria'; },
        'registrar-comprobante-maquinaria': () => {
            if (!puedeRegistrarComprobanteMaquinaria()) {
                alert(MENSAJE_SOLO_ADMIN_COMPROBANTE_MAQ);
                history.replaceState(null, '', '#presupuestos-maquinaria');
                renderizarPresupuestosMaquinaria(); return 'presupuestos-maquinaria';
            }
            prepararFormularioComprobanteMaquinaria(); return 'registrar-comprobante-maquinaria';
        }
    };
    mostrarSubvistaMantenimiento((rutas[hash] || (() => { renderizarHistorialMantenimiento(); return 'historial'; }))());
}
function irARegistrarMantenimiento() { irAHashMantenimiento('registrar'); }
function volverAlHistorialMantenimiento() { irAHashMantenimiento('historial'); }

// ---------- Archivos adjuntos ----------
const archivosMantenimiento = {};
function elegirArchivoMantenimiento(prefijo, input) {
    const archivo = input.files && input.files[0];
    const etiqueta = document.getElementById(`${prefijo}-archivo-nombre`);
    if (!archivo) { archivosMantenimiento[prefijo] = null; etiqueta.textContent = 'Ningún archivo seleccionado.'; return; }
    const lector = new FileReader();
    lector.onload = () => { archivosMantenimiento[prefijo] = { nombre: archivo.name, tipo: archivo.type, datos: lector.result }; etiqueta.textContent = archivo.name; };
    lector.readAsDataURL(archivo);
}
function limpiarArchivoMantenimiento(prefijo) {
    archivosMantenimiento[prefijo] = null;
    const input = document.getElementById(`${prefijo}-archivo`); if (input) input.value = '';
    const etiqueta = document.getElementById(`${prefijo}-archivo-nombre`); if (etiqueta) etiqueta.textContent = 'Ningún archivo seleccionado.';
}

// ==========================================
// REGISTRAR ORDEN DE MANTENIMIENTO
// ==========================================
function resetFormularioMantenimiento() {
    itemsMantenimientoActual = [];
    document.getElementById('mant-tipo').innerHTML = dbTiposMantenimiento.map(t => `<option value="${t.nombre_tipo}">${t.nombre_tipo}</option>`).join('');
    document.getElementById('mant-empleado').value = (typeof usuarioInternoActual !== 'undefined' && usuarioInternoActual?.nombre) || 'Carlos Gómez';
    document.getElementById('mant-maquina').innerHTML = '<option value="">Elegí la máquina</option>' +
        listaMaquinaria.filter(m => m.estado_activa).map(m => `<option value="${m.id_maquinaria}">${idMaq(m.id_maquinaria)} · ${nombreMaquina(m.id_maquinaria)}</option>`).join('');
    ['mant-proximo-fecha', 'mant-proximo-hora', 'mant-observaciones', 'mant-det-tareas'].forEach(id => document.getElementById(id).value = '');
    ['mant-det-fi', 'mant-det-ff'].forEach(id => document.getElementById(id).value = hoyMant());
    document.getElementById('mant-det-hi').value = '08:00';
    document.getElementById('mant-det-hf').value = horaMant();
    fechasOrdenMantEditadas = false;
    CAMPOS_FECHAS_ORDEN_MANT.forEach(id => document.getElementById(id).value = '');
    actualizarTipoMantenimiento();
    renderizarTablaDetalleMantenimiento();
}

// CU "Registrar orden de mantenimiento", paso 5: el actor ingresa la fecha y hora de inicio y de fin del mantenimiento.
// Se proponen la primera y la última intervención de las máquinas mientras el actor no las cambie.
const CAMPOS_FECHAS_ORDEN_MANT = ['mant-fecha-inicio', 'mant-hora-inicio', 'mant-fecha-fin', 'mant-hora-fin'];
let fechasOrdenMantEditadas = false;
function marcarFechasOrdenEditadas() { fechasOrdenMantEditadas = true; }
function proponerFechasOrdenMantenimiento() {
    if (fechasOrdenMantEditadas) return;
    const set = (id, valor) => document.getElementById(id).value = valor;
    if (!itemsMantenimientoActual.length) return CAMPOS_FECHAS_ORDEN_MANT.forEach(id => set(id, ''));
    const inicio = itemsMantenimientoActual.map(i => `${i.fecha_inicio} ${i.hora_inicio}`).sort()[0].split(' ');
    const fin = itemsMantenimientoActual.map(i => `${i.fecha_fin} ${i.hora_fin}`).sort().at(-1).split(' ');
    set('mant-fecha-inicio', inicio[0]); set('mant-hora-inicio', inicio[1]);
    set('mant-fecha-fin', fin[0]); set('mant-hora-fin', fin[1]);
}

// El próximo mantenimiento solo corresponde a un mantenimiento preventivo.
function actualizarTipoMantenimiento() {
    const preventivo = document.getElementById('mant-tipo').value === 'Preventivo';
    document.getElementById('wrap-mant-proximo').classList.toggle('hidden', !preventivo);
    if (!preventivo) { document.getElementById('mant-proximo-fecha').value = ''; document.getElementById('mant-proximo-hora').value = ''; }
}

function agregarDetalleMantenimiento() {
    const id = Number(document.getElementById('mant-maquina').value);
    const v = idCampo => document.getElementById(idCampo).value;
    if (!id) return alert('Elegí la máquina intervenida.');
    if (itemsMantenimientoActual.some(i => i.id_maquinaria === id)) return alert('La máquina ya está en la orden.');
    if (!v('mant-det-fi') || !v('mant-det-hi') || !v('mant-det-ff') || !v('mant-det-hf')) return alert('Completá las fechas y horas de inicio y fin.');
    if (`${v('mant-det-ff')} ${v('mant-det-hf')}` < `${v('mant-det-fi')} ${v('mant-det-hi')}`) return alert('El fin no puede ser anterior al inicio.');
    if (v('mant-det-ff') > hoyMant()) return alert('Se registra un mantenimiento ya realizado: el fin no puede ser posterior a hoy.');
    if (!v('mant-det-tareas').trim()) return alert('Describí las tareas realizadas.');
    itemsMantenimientoActual.push({ id_maquinaria: id, fecha_inicio: v('mant-det-fi'), hora_inicio: v('mant-det-hi'), fecha_fin: v('mant-det-ff'), hora_fin: v('mant-det-hf'), tareas_realizadas: v('mant-det-tareas').trim() });
    document.getElementById('mant-maquina').value = '';
    document.getElementById('mant-det-tareas').value = '';
    renderizarTablaDetalleMantenimiento();
}
function eliminarDetalleMantenimiento(idx) { itemsMantenimientoActual.splice(idx, 1); renderizarTablaDetalleMantenimiento(); }

function renderizarTablaDetalleMantenimiento() {
    document.getElementById('tabla-detalle-mantenimiento').innerHTML = itemsMantenimientoActual.length ? itemsMantenimientoActual.map((i, idx) => `<tr>
        <td class="p-3 font-medium">${nombreMaquina(i.id_maquinaria)}</td><td class="p-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(i.fecha_inicio)} ${i.hora_inicio}</td>
        <td class="p-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(i.fecha_fin)} ${i.hora_fin}</td><td class="p-3 text-slate-600">${i.tareas_realizadas}</td>
        <td class="p-3 text-center">${botonMant(`eliminarDetalleMantenimiento(${idx})`, 'trash-2', 'Quitar', 'text-red-600 hover:bg-red-50')}</td></tr>`).join('')
        : '<tr><td colspan="5" class="p-4 text-center text-slate-400 text-xs">Agregá las máquinas intervenidas.</td></tr>';
    proponerFechasOrdenMantenimiento();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function registrarOrdenMantenimiento() {
    const tipo = document.getElementById('mant-tipo').value;
    const proximo = document.getElementById('mant-proximo-fecha').value, horaProximo = document.getElementById('mant-proximo-hora').value;
    if (!tipo) return alert('Elegí el tipo de mantenimiento.');
    if (!itemsMantenimientoActual.length) return alert('Agregá al menos una máquina intervenida.');
    if (proximo && proximo <= hoyMant()) return alert('El próximo mantenimiento debe ser una fecha futura.');
    if (proximo && !horaProximo) return alert('Completá la hora del próximo mantenimiento.');
    const [fechaInicio, horaInicio, fechaFin, horaFin] = CAMPOS_FECHAS_ORDEN_MANT.map(id => document.getElementById(id).value);
    // (E-1) Datos incompletos o inválidos: fechas de la orden faltantes o fin anterior al inicio.
    if (!fechaInicio || !horaInicio || !fechaFin || !horaFin) return alert('Completá la fecha y hora de inicio y de fin del mantenimiento.');
    if (`${fechaFin} ${horaFin}` < `${fechaInicio} ${horaInicio}`) return alert('La fecha de fin del mantenimiento no puede ser anterior a la de inicio.');
    const orden = {
        id_orden_mantenimiento: numOrdenMantContador++, id_tipo_mantenimiento: tipo, id_empleado: document.getElementById('mant-empleado').value,
        fecha_emision: hoyMant(), hora_emision: horaMant(),
        fecha_inicio: fechaInicio, hora_inicio: horaInicio, fecha_fin: fechaFin, hora_fin: horaFin,
        fecha_proximo_mantenimiento: tipo === 'Preventivo' ? proximo : '', hora_proximo_mantenimiento: tipo === 'Preventivo' ? horaProximo : '',
        observaciones: document.getElementById('mant-observaciones').value.trim(),
        detalle: itemsMantenimientoActual.map(i => ({ ...i }))
    };
    listaOrdenesMantenimiento.unshift(orden);
    guardarDatos();
    alert(`Orden de mantenimiento ${idOM(orden.id_orden_mantenimiento)} registrada.`);
    verOrdenMantenimiento(orden.id_orden_mantenimiento);
}

// ==========================================
// LISTADO Y CONSULTA
// ==========================================
function renderizarHistorialMantenimiento() {
    const selTipo = document.getElementById('om-filtro-tipo');
    if (!selTipo.options.length) selTipo.innerHTML = '<option value="">Todos</option>' + dbTiposMantenimiento.map(t => `<option>${t.nombre_tipo}</option>`).join('');
    const set = (id, n) => document.getElementById(id).textContent = n;
    set('kpi-om-total', listaOrdenesMantenimiento.length);
    set('kpi-om-preventivos', listaOrdenesMantenimiento.filter(o => o.id_tipo_mantenimiento === 'Preventivo').length);
    set('kpi-om-correctivos', listaOrdenesMantenimiento.filter(o => o.id_tipo_mantenimiento === 'Correctivo').length);
    set('kpi-om-proximos', listaOrdenesMantenimiento.filter(o => { const d = diasHastaMant(o.fecha_proximo_mantenimiento); return d >= 0 && d <= 30; }).length);
    const termino = normalizarTexto(document.getElementById('om-buscar').value).trim(), tipo = selTipo.value;
    const desde = document.getElementById('om-desde').value, hasta = document.getElementById('om-hasta').value;
    const filas = listaOrdenesMantenimiento.filter(o =>
        (!termino || normalizarTexto(`${idOM(o.id_orden_mantenimiento)} ${o.id_orden_mantenimiento} ${o.id_empleado} ${o.detalle.map(d => nombreMaquina(d.id_maquinaria)).join(' ')}`).includes(termino)) &&
        (!tipo || o.id_tipo_mantenimiento === tipo) && coincideRangoFecha(desde, hasta, o.fecha_inicio));
    document.getElementById('tabla-historial-mantenimiento').innerHTML = filas.length ? filas.map(o => {
        const dias = diasHastaMant(o.fecha_proximo_mantenimiento);
        return `<tr class="hover:bg-slate-50">
        <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idOM(o.id_orden_mantenimiento)}</td>
        <td class="px-5 py-3"><span class="text-xs px-2.5 py-1 rounded-full font-semibold ${o.id_tipo_mantenimiento === 'Preventivo' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${o.id_tipo_mantenimiento}</span></td>
        <td class="px-5 py-3 text-xs text-slate-600">${o.detalle.map(d => nombreMaquina(d.id_maquinaria)).join('<br>')}</td>
        <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(o.fecha_inicio)} ${o.hora_inicio}</td>
        <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(o.fecha_fin)} ${o.hora_fin}</td>
        <td class="px-5 py-3 text-slate-600">${o.id_empleado}</td>
        <td class="px-5 py-3 whitespace-nowrap ${dias >= 0 && dias <= 30 ? 'text-blue-700 font-semibold' : 'text-slate-500'}">${o.fecha_proximo_mantenimiento ? `${formatearFechaLatina(o.fecha_proximo_mantenimiento)} ${o.hora_proximo_mantenimiento || ''}` : '-'}</td>
        <td class="px-5 py-3 text-center whitespace-nowrap">${botonMant(`verOrdenMantenimiento(${o.id_orden_mantenimiento})`, 'eye', 'Ver orden')}</td></tr>`;
    }).join('') : vacioMant(8, 'No hay órdenes de mantenimiento para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function verOrdenMantenimiento(id) {
    const o = listaOrdenesMantenimiento.find(x => x.id_orden_mantenimiento === id);
    if (!o) return;
    const presupuestos = listaPresupuestosProveedor.filter(p => p.destino === 'Maquinaria' && p.id_orden_mantenimiento === id);
    document.getElementById('area-orden-mantenimiento').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1><p class="text-xs text-slate-500">Orden de mantenimiento</p></div>
            <div class="text-right text-xs text-slate-600 space-y-0.5"><p class="text-sm font-bold text-slate-900">${idOM(o.id_orden_mantenimiento)}</p><p>Registrada: ${formatearFechaLatina(o.fecha_emision)} ${o.hora_emision}</p><p>${o.id_tipo_mantenimiento} · ${o.id_empleado}</p></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <p><b class="text-slate-700">Inicio:</b> ${formatearFechaLatina(o.fecha_inicio)} ${o.hora_inicio}</p>
            <p><b class="text-slate-700">Fin:</b> ${formatearFechaLatina(o.fecha_fin)} ${o.hora_fin}</p>
            <p><b class="text-slate-700">Próximo mantenimiento:</b> ${o.fecha_proximo_mantenimiento ? `${formatearFechaLatina(o.fecha_proximo_mantenimiento)} ${o.hora_proximo_mantenimiento || ''}` : '-'}</p>
        </div>
        <table class="w-full text-xs text-left"><thead class="border-y border-slate-300 text-slate-700 uppercase"><tr><th class="py-2">Máquina</th><th class="py-2">Inicio</th><th class="py-2">Fin</th><th class="py-2">Tareas realizadas</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${o.detalle.map(d => `<tr><td class="py-2">${nombreMaquina(d.id_maquinaria)}</td><td class="py-2 whitespace-nowrap">${formatearFechaLatina(d.fecha_inicio)} ${d.hora_inicio}</td><td class="py-2 whitespace-nowrap">${formatearFechaLatina(d.fecha_fin)} ${d.hora_fin}</td><td class="py-2">${d.tareas_realizadas}</td></tr>`).join('')}</tbody></table>
        ${o.observaciones ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${o.observaciones}</p>` : ''}
        <div class="no-print border-t border-slate-200 pt-4 space-y-2 text-xs">
            <p class="font-semibold text-slate-700">Reemplazo de maquinaria</p>
            ${presupuestos.length ? presupuestos.map(p => `<p>${idPP(p.id_presupuesto_proveedor)} · ${p.proveedor} · ${pesosMant(p.monto_total)} · ${estadoPresupuestoProveedor(p)}</p>`).join('') : '<p class="text-slate-400">Sin presupuestos de equipos nuevos.</p>'}
            <button type="button" onclick="irARegistrarPresupuestoMaquinaria(${o.id_orden_mantenimiento})" class="text-sm font-semibold text-red-600 hover:text-red-700">Registrar presupuesto de maquinaria (equipo irreparable)</button>
        </div>`;
    mostrarSubvistaMantenimiento('orden-mantenimiento');
}

// ==========================================
// ADMINISTRAR MAQUINARIA (alta, modificación y baja lógica)
// ==========================================
function irARegistrarMaquinaria() { maquinariaEnEdicionId = null; irAHashMantenimiento('registrar-maquinaria'); }
function volverAMaquinaria() { maquinariaEnEdicionId = null; irAHashMantenimiento('maquinaria'); }
function editarMaquinaria(id) { maquinariaEnEdicionId = id; irAHashMantenimiento('registrar-maquinaria'); }

function mantenimientosDeMaquina(id) {
    return listaOrdenesMantenimiento.filter(o => o.detalle.some(d => d.id_maquinaria === id)).sort((a, b) => (b.fecha_fin || '').localeCompare(a.fecha_fin || ''));
}
function proximoMantenimientoDeMaquina(id) {
    return mantenimientosDeMaquina(id).map(o => o.fecha_proximo_mantenimiento).filter(f => f && f >= hoyMant()).sort()[0] || '';
}

function prepararFormularioMaquinaria() {
    const m = listaMaquinaria.find(x => x.id_maquinaria === maquinariaEnEdicionId) || null;
    document.getElementById('titulo-registrar-maquinaria').textContent = m ? `Modificar ${m.nombre}` : 'Registrar Máquina';
    document.getElementById('maq-nombre').value = m?.nombre || '';
    document.getElementById('maq-modelo').value = m?.modelo || '';
    document.getElementById('maq-descripcion').value = m?.descripcion || '';
    document.getElementById('maq-fecha').value = m?.fecha_adquisicion || hoyMant();
    document.getElementById('maq-activa').checked = m ? m.estado_activa : true;
    document.getElementById('maq-marcas').innerHTML = dbMarcas.map(b => `<label class="flex items-center gap-2"><input type="checkbox" value="${b.id_marca}" ${m?.marcas.includes(b.id_marca) ? 'checked' : ''} class="w-4 h-4">${b.nombre}</label>`).join('');
}

function guardarMaquinaria() {
    const v = id => document.getElementById(id).value.trim();
    const marcas = [...document.querySelectorAll('#maq-marcas input:checked')].map(i => Number(i.value));
    if (!v('maq-nombre') || !v('maq-modelo')) return alert('Completá el nombre y el modelo.');
    if (!v('maq-fecha') || v('maq-fecha') > hoyMant()) return alert('La fecha de adquisición no puede ser posterior a hoy.');
    if (!marcas.length) return alert('Elegí al menos una marca.');
    if (listaMaquinaria.some(m => m.id_maquinaria !== maquinariaEnEdicionId && normalizarTexto(m.nombre) === normalizarTexto(v('maq-nombre')) && normalizarTexto(m.modelo) === normalizarTexto(v('maq-modelo'))))
        return alert('Ya existe una máquina con ese nombre y modelo.');
    const datos = { nombre: v('maq-nombre'), modelo: v('maq-modelo'), descripcion: v('maq-descripcion'), fecha_adquisicion: v('maq-fecha'), estado_activa: document.getElementById('maq-activa').checked, marcas };
    if (maquinariaEnEdicionId) Object.assign(listaMaquinaria.find(m => m.id_maquinaria === maquinariaEnEdicionId), datos);
    else listaMaquinaria.push(new Maquinaria(numMaquinariaContador++, datos.nombre, datos.descripcion, datos.fecha_adquisicion, datos.modelo, datos.estado_activa, marcas));
    guardarDatos();
    alert(`Máquina "${datos.nombre}" ${maquinariaEnEdicionId ? 'modificada' : 'registrada'}.`);
    volverAMaquinaria();
}

function cambiarEstadoMaquinaria(id) {
    const m = listaMaquinaria.find(x => x.id_maquinaria === id);
    if (!m || !confirm(`¿${m.estado_activa ? 'Dar de baja' : 'Activar'} la máquina "${m.nombre}"?`)) return;
    m.estado_activa = !m.estado_activa;
    guardarDatos();
    renderizarTablaMaquinaria();
}

function renderizarTablaMaquinaria() {
    const set = (id, n) => document.getElementById(id).textContent = n;
    set('kpi-maq-total', listaMaquinaria.length);
    set('kpi-maq-activas', listaMaquinaria.filter(m => m.estado_activa).length);
    set('kpi-maq-proximos', listaMaquinaria.filter(m => { const d = diasHastaMant(proximoMantenimientoDeMaquina(m.id_maquinaria)); return d >= 0 && d <= 30; }).length);
    const termino = normalizarTexto(document.getElementById('maq-buscar').value).trim(), estado = document.getElementById('maq-filtro-estado').value;
    const filas = listaMaquinaria.filter(m => (!termino || normalizarTexto(`${idMaq(m.id_maquinaria)} ${m.nombre} ${nombresMarcasMaquinaria(m)} ${m.modelo}`).includes(termino)) &&
        (!estado || (estado === 'activa') === m.estado_activa));
    document.getElementById('tabla-maquinaria').innerHTML = filas.length ? filas.map(m => {
        const ultimo = mantenimientosDeMaquina(m.id_maquinaria)[0];
        const proximo = proximoMantenimientoDeMaquina(m.id_maquinaria);
        return `<tr class="hover:bg-slate-50 ${m.estado_activa ? '' : 'opacity-60'}">
            <td class="px-5 py-3 font-semibold text-slate-500 whitespace-nowrap">${idMaq(m.id_maquinaria)}</td>
            <td class="px-5 py-3"><p class="font-semibold text-slate-800">${m.nombre}</p><p class="text-xs text-slate-500">${m.descripcion}</p></td>
            <td class="px-5 py-3 text-slate-600">${nombresMarcasMaquinaria(m)}</td>
            <td class="px-5 py-3 text-slate-600">${m.modelo}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(m.fecha_adquisicion)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${ultimo ? `${formatearFechaLatina(ultimo.fecha_fin)} · ${ultimo.id_tipo_mantenimiento}` : '-'}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(proximo)}</td>
            <td class="px-5 py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full font-semibold ${m.estado_activa ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${m.estado_activa ? 'Activa' : 'Inactiva'}</span></td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${botonMant(`verHistorialMaquina(${m.id_maquinaria})`, 'history', 'Historial de mantenimientos')}${botonMant(`editarMaquinaria(${m.id_maquinaria})`, 'pencil', 'Modificar', 'text-amber-600 hover:bg-amber-50')}${botonMant(`cambiarEstadoMaquinaria(${m.id_maquinaria})`, m.estado_activa ? 'power-off' : 'power', m.estado_activa ? 'Dar de baja' : 'Activar')}</td></tr>`;
    }).join('') : vacioMant(9, 'No se encontraron máquinas con ese criterio.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function verHistorialMaquina(id) {
    const m = listaMaquinaria.find(x => x.id_maquinaria === id);
    if (!m) return;
    const ordenes = mantenimientosDeMaquina(id);
    document.getElementById('titulo-historial-maquina').textContent = `Historial de ${m.nombre}`;
    document.getElementById('area-historial-maquina').innerHTML = `
        <p class="text-sm text-slate-600">${nombresMarcasMaquinaria(m)} ${m.modelo} · adquirida el ${formatearFechaLatina(m.fecha_adquisicion)} · ${m.estado_activa ? 'Activa' : 'Inactiva'}</p>
        <table class="w-full text-sm text-left border border-slate-200 rounded-lg overflow-hidden"><thead class="bg-slate-100 text-xs text-slate-600 uppercase"><tr><th class="p-3">Orden</th><th class="p-3">Tipo</th><th class="p-3">Inicio</th><th class="p-3">Fin</th><th class="p-3">Tareas</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${ordenes.length ? ordenes.map(o => { const d = o.detalle.find(x => x.id_maquinaria === id); return `<tr><td class="p-3"><button type="button" onclick="verOrdenMantenimiento(${o.id_orden_mantenimiento})" class="text-red-600 hover:underline">${idOM(o.id_orden_mantenimiento)}</button></td><td class="p-3">${o.id_tipo_mantenimiento}</td><td class="p-3 whitespace-nowrap">${formatearFechaLatina(d.fecha_inicio)} ${d.hora_inicio}</td><td class="p-3 whitespace-nowrap">${formatearFechaLatina(d.fecha_fin)} ${d.hora_fin}</td><td class="p-3 text-slate-600">${d.tareas_realizadas}</td></tr>`; }).join('') : '<tr><td colspan="5" class="p-4 text-center text-slate-400">Sin mantenimientos registrados.</td></tr>'}</tbody></table>`;
    mostrarSubvistaMantenimiento('historial-maquina');
}

// ==========================================
// REEMPLAZO DE MAQUINARIA: presupuestos (PresupuestoMaquinariaProveedor) y comprobante de compra
// ==========================================
function irARegistrarPresupuestoMaquinaria(idOrden = null) { ordenPresupuestoPrecargada = idOrden; irAHashMantenimiento('registrar-presupuesto-maquinaria'); }

function prepararFormularioPresupuestoMaquinaria() {
    document.getElementById('pm-orden').innerHTML = '<option value="">Elegí la orden de mantenimiento</option>' +
        listaOrdenesMantenimiento.map(o => `<option value="${o.id_orden_mantenimiento}">${idOM(o.id_orden_mantenimiento)} · ${o.id_tipo_mantenimiento} · ${o.detalle.map(d => nombreMaquina(d.id_maquinaria)).join(', ')}</option>`).join('');
    document.getElementById('pm-proveedor').innerHTML = '<option value="">Elegí el proveedor</option>' +
        listaProveedores.filter(p => p.estado_activo !== false).map(p => `<option value="${p.numero_documento}">${p.nombreMostrado} · ${p.rubro || ''}</option>`).join('');
    document.getElementById('pm-orden').value = ordenPresupuestoPrecargada || '';
    ordenPresupuestoPrecargada = null;
    document.getElementById('pm-fecha').value = hoyMant();
    document.getElementById('pm-hora').value = horaMant();
    ['pm-vencimiento', 'pm-monto', 'pm-condicion'].forEach(id => document.getElementById(id).value = '');
    limpiarArchivoMantenimiento('pm');
}

function guardarPresupuestoMaquinaria() {
    const v = id => document.getElementById(id).value.trim();
    const proveedor = listaProveedores.find(p => p.numero_documento === v('pm-proveedor'));
    const monto = Number(v('pm-monto'));
    if (!v('pm-orden')) return alert('Elegí la orden de mantenimiento.');
    if (!proveedor) return alert('Elegí el proveedor.');
    if (!v('pm-fecha') || !v('pm-hora')) return alert('Completá la fecha y la hora de emisión.');
    if (!v('pm-vencimiento') || v('pm-vencimiento') < v('pm-fecha')) return alert('La fecha de vencimiento debe ser igual o posterior a la de emisión.');
    if (!v('pm-condicion')) return alert('Completá la condición de entrega.');
    if (!(monto > 0)) return alert('Ingresá el monto total.');
    if (!archivosMantenimiento['pm']) return alert('Adjuntá el presupuesto del proveedor.');
    listaPresupuestosProveedor.unshift({
        id_presupuesto_proveedor: numPresupuestoProveedorContador++, destino: 'Maquinaria', id_pedido_materia_prima: null, id_orden_mantenimiento: Number(v('pm-orden')),
        proveedorObj: proveedor, proveedor: proveedor.nombreMostrado, estado: 'Pendiente', fecha_emision: v('pm-fecha'), hora_emision: v('pm-hora'),
        fecha_vencimiento: v('pm-vencimiento'), condicion_entrega: v('pm-condicion'), monto_total: monto, archivo: archivosMantenimiento['pm']
    });
    guardarDatos();
    alert('Presupuesto de maquinaria registrado (Pendiente).');
    irAHashMantenimiento('presupuestos-maquinaria');
}

const presupuestosMaquinaria = () => listaPresupuestosProveedor.filter(p => p.destino === 'Maquinaria');
const comprobanteDePresupuesto = p => listaComprobantesCompraProveedor.find(c => c.id_presupuesto_proveedor === p.id_presupuesto_proveedor && !c.es_anulado) || null;

function renderizarPresupuestosMaquinaria() {
    document.getElementById('btn-registrar-comprobante-maquinaria').classList.toggle('hidden', !puedeRegistrarComprobanteMaquinaria());
    const filas = presupuestosMaquinaria();
    document.getElementById('tabla-presupuestos-maquinaria').innerHTML = filas.length ? filas.map(p => {
        const estado = estadoPresupuestoProveedor(p), cc = comprobanteDePresupuesto(p);
        const acciones = [p.archivo ? botonMant(`abrirArchivoAdjunto(listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === ${p.id_presupuesto_proveedor}).archivo)`, 'paperclip', 'Ver archivo') : ''];
        // La selección se hace al registrar el comprobante de compra (pasos 2, 3 y 7 del caso de uso).
        if (presupuestoMaquinariaElegible(p) && puedeRegistrarComprobanteMaquinaria()) acciones.push(botonMant(`irARegistrarComprobanteMaquinaria(${p.id_presupuesto_proveedor})`, 'receipt', 'Registrar comprobante de compra con este presupuesto', 'text-blue-600 hover:bg-blue-50'));
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idPP(p.id_presupuesto_proveedor)}</td>
            <td class="px-5 py-3 whitespace-nowrap"><button type="button" onclick="verOrdenMantenimiento(${p.id_orden_mantenimiento})" class="text-red-600 hover:underline">${idOM(p.id_orden_mantenimiento)}</button></td>
            <td class="px-5 py-3">${p.proveedor}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(p.fecha_emision)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(p.fecha_vencimiento)}</td>
            <td class="px-5 py-3 text-slate-600">${p.condicion_entrega}</td>
            <td class="px-5 py-3 text-right font-semibold whitespace-nowrap">${pesosMant(p.monto_total)}</td>
            <td class="px-5 py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full font-semibold ${COLOR_ESTADO_PRESUPUESTO_PROVEEDOR[estado]}">${estado}</span></td>
            <td class="px-5 py-3 text-slate-600 whitespace-nowrap">${cc ? `${cc.numero_comprobante} · ${pesosMant(cc.total)}` : '-'}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${acciones.join('')}</td></tr>`;
    }).join('') : vacioMant(10, 'No hay presupuestos de maquinaria.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// CU "Registrar comprobante de compra de maquinaria": se muestran los presupuestos pendientes y vigentes de la orden de
// mantenimiento, el actor elige el de la compra realizada y, al guardar, ese pasa a "Seleccionado" y los demás
// pendientes de la orden a "Descartado" (paso 7).
let presupuestoComprobantePrecargado = null;
// Actor del caso de uso: solo el Administrador (el Encargado de producción ve el módulo, pero no registra la factura).
const puedeRegistrarComprobanteMaquinaria = () => typeof usuarioInternoActual !== 'undefined' && usuarioInternoActual?.rol === 'Administrador';
const MENSAJE_SOLO_ADMIN_COMPROBANTE_MAQ = 'Solo el Administrador puede registrar el comprobante de compra de maquinaria.';
const presupuestosPendientesOrdenMant = idOrden => presupuestosMaquinaria().filter(p => p.estado === 'Pendiente' && p.id_orden_mantenimiento === idOrden);
// (E-1) Presupuesto no apto: vencido o con comprobante de compra.
const presupuestoMaquinariaElegible = p => !!p && p.destino === 'Maquinaria' && p.estado === 'Pendiente' && estadoPresupuestoProveedor(p) !== 'Vencido' && !comprobanteDePresupuesto(p);
const ordenesParaComprobanteMaquinaria = () => listaOrdenesMantenimiento.filter(o => presupuestosPendientesOrdenMant(o.id_orden_mantenimiento).some(presupuestoMaquinariaElegible));

function irARegistrarComprobanteMaquinaria(idPresupuesto = null) {
    presupuestoComprobantePrecargado = idPresupuesto;
    irAHashMantenimiento('registrar-comprobante-maquinaria');
}

function prepararFormularioComprobanteMaquinaria() {
    const ordenes = ordenesParaComprobanteMaquinaria();
    document.getElementById('ccm-orden').innerHTML = `<option value="">${ordenes.length ? 'Elegí la orden de mantenimiento' : 'No hay órdenes con presupuestos pendientes y vigentes'}</option>` +
        ordenes.map(o => `<option value="${o.id_orden_mantenimiento}">${idOM(o.id_orden_mantenimiento)} · ${o.id_tipo_mantenimiento} · ${o.detalle.map(d => nombreMaquina(d.id_maquinaria)).join(', ')}</option>`).join('');
    document.getElementById('ccm-numero').value = '';
    document.getElementById('ccm-fecha').value = hoyMant();
    document.getElementById('ccm-hora').value = horaMant();
    limpiarArchivoMantenimiento('ccm');
    const precargado = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === presupuestoComprobantePrecargado);
    presupuestoComprobantePrecargado = null;
    const elegible = presupuestoMaquinariaElegible(precargado);
    const idOrden = elegible ? precargado.id_orden_mantenimiento : (ordenes.length === 1 ? ordenes[0].id_orden_mantenimiento : null);
    document.getElementById('ccm-orden').value = idOrden || '';
    elegirOrdenComprobanteMaquinaria(elegible ? precargado.id_presupuesto_proveedor : null);
}

function elegirOrdenComprobanteMaquinaria(idPresupuesto = null) {
    const idOrden = Number(document.getElementById('ccm-orden').value);
    const wrap = document.getElementById('wrap-ccm-presupuestos');
    if (!idOrden) { wrap.classList.add('hidden'); elegirPresupuestoComprobanteMaquinaria(null); return; }
    const presupuestos = presupuestosPendientesOrdenMant(idOrden).sort((a, b) => a.monto_total - b.monto_total);
    document.getElementById('tabla-ccm-presupuestos').innerHTML = presupuestos.map(p => {
        const elegible = presupuestoMaquinariaElegible(p);
        const vencido = estadoPresupuestoProveedor(p) === 'Vencido';
        return `<tr class="${elegible ? 'hover:bg-slate-50 cursor-pointer' : 'opacity-60'}" ${elegible ? `onclick="elegirPresupuestoComprobanteMaquinaria(${p.id_presupuesto_proveedor})"` : ''}>
            <td class="p-2 text-center"><input type="radio" name="ccm-presupuesto-radio" value="${p.id_presupuesto_proveedor}" ${elegible ? '' : 'disabled'} class="w-4 h-4 accent-red-600"></td>
            <td class="p-2 font-semibold whitespace-nowrap">${idPP(p.id_presupuesto_proveedor)}</td>
            <td class="p-2">${p.proveedor}</td>
            <td class="p-2 whitespace-nowrap">${formatearFechaLatina(p.fecha_vencimiento)}${vencido ? '<span class="block text-[10px] font-semibold text-red-600">Vencido</span>' : ''}</td>
            <td class="p-2 text-slate-600">${p.condicion_entrega}</td>
            <td class="p-2 text-right font-semibold whitespace-nowrap">${pesosMant(p.monto_total)}</td>
            <td class="p-2 text-center" onclick="event.stopPropagation()">${p.archivo ? botonMant(`abrirArchivoAdjunto(listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === ${p.id_presupuesto_proveedor}).archivo)`, 'paperclip', 'Ver archivo') : '-'}</td></tr>`;
    }).join('');
    wrap.classList.remove('hidden');
    const elegibles = presupuestos.filter(presupuestoMaquinariaElegible);
    elegirPresupuestoComprobanteMaquinaria(idPresupuesto || (elegibles.length === 1 ? elegibles[0].id_presupuesto_proveedor : null));
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function elegirPresupuestoComprobanteMaquinaria(idPresupuesto) {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === idPresupuesto);
    if (p && !presupuestoMaquinariaElegible(p)) { alert(estadoPresupuestoProveedor(p) === 'Vencido' ? 'El presupuesto está vencido: no se puede seleccionar.' : 'El presupuesto ya tiene un comprobante de compra.'); return; }
    document.getElementById('ccm-presupuesto').value = p ? p.id_presupuesto_proveedor : '';
    document.querySelectorAll('input[name="ccm-presupuesto-radio"]').forEach(r => { r.checked = Number(r.value) === idPresupuesto; });
    // Se proponen los importes del presupuesto elegido; el actor los corrige con los de la factura.
    document.getElementById('ccm-total').value = p ? p.monto_total : '';
    document.getElementById('ccm-subtotal').value = p ? Math.round(p.monto_total / 1.21) : '';
}

function guardarComprobanteMaquinaria() {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(document.getElementById('ccm-presupuesto').value));
    const v = id => document.getElementById(id).value.trim();
    const subtotal = Number(v('ccm-subtotal')), total = Number(v('ccm-total'));
    if (!puedeRegistrarComprobanteMaquinaria()) return alert(MENSAJE_SOLO_ADMIN_COMPROBANTE_MAQ);
    if (!v('ccm-orden')) return alert('Elegí la orden de mantenimiento.');
    if (!presupuestoMaquinariaElegible(p)) return alert('Elegí el presupuesto de la compra realizada entre los pendientes y vigentes de la orden.');
    if (!v('ccm-numero')) return alert('Ingresá el número de comprobante.');
    if (!v('ccm-fecha') || !v('ccm-hora')) return alert('Completá la fecha y la hora de emisión.');
    if (!(subtotal > 0) || !(total >= subtotal)) return alert('El total debe ser mayor o igual al subtotal.');
    if (!archivosMantenimiento['ccm']) return alert('Adjuntá el comprobante de compra.');
    const otros = presupuestosPendientesOrdenMant(p.id_orden_mantenimiento).filter(x => x !== p);
    if (otros.length && !confirm(`Se seleccionará el presupuesto ${idPP(p.id_presupuesto_proveedor)} de ${p.proveedor} y se descartarán ${otros.length} presupuesto(s) pendiente(s) de la orden ${idOM(p.id_orden_mantenimiento)}. ¿Guardar el comprobante?`)) return;
    listaComprobantesCompraProveedor.unshift({
        id: numComprobanteCompraProveedorContador++, destino: 'Maquinaria', id_orden_compra_proveedor: null, id_presupuesto_proveedor: p.id_presupuesto_proveedor,
        numero_comprobante: v('ccm-numero'), fecha_emision: v('ccm-fecha'), hora_emision: v('ccm-hora'), es_anulado: false, subtotal, total, archivo: archivosMantenimiento['ccm']
    });
    p.estado = 'Seleccionado';
    otros.forEach(x => { x.estado = 'Descartado'; });
    guardarDatos();
    alert('Comprobante de compra de maquinaria registrado.');
    irAHashMantenimiento('presupuestos-maquinaria');
}

// ==========================================
// INICIALIZACIÓN
// ==========================================
function initPaginaMantenimiento() {
    // Contexto desde otra pantalla: abrir directamente el registro de un presupuesto de maquinaria.
    const idMant = Number(sessionStorage.getItem('presupuestoMaquinariaContexto')) || 0;
    if (idMant) { sessionStorage.removeItem('presupuestoMaquinariaContexto'); ordenPresupuestoPrecargada = idMant; }
    window.addEventListener('hashchange', irASubvistaDesdeHashMantenimiento);
    irASubvistaDesdeHashMantenimiento();
}
