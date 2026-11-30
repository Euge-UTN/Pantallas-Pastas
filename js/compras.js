// ==========================================
// MÓDULO DE COMPRAS (modelo v5)
// Presupuesto de proveedor (nota de pedido de materia prima u orden de mantenimiento) -> Orden de compra ->
// Recepción (remito + comprobante de compra) y Pago. Estados de la orden: Emitida, Pagada, Recibida, Finalizada, Cancelada.
// ==========================================

const SUBVISTAS_COMPRAS = ['presupuestos-proveedor', 'registrar-presupuesto-proveedor', 'presupuesto-proveedor-detalle',
    'ordenes-compra', 'registrar-orden-compra', 'detalle-orden-compra', 'remitos', 'registrar-remito', 'detalle-remito',
    'comprobantes-compra', 'registrar-comprobante-compra-proveedor', 'comprobantes-pago', 'registrar-comprobante-pago-proveedor',
    'comprobante-proveedor-detalle', 'materias-primas', 'registrar-materia-prima'];

function mostrarSubvistaCompras(subvista) {
    SUBVISTAS_COMPRAS.forEach(v => document.getElementById(`vista-${v}`)?.classList.add('hidden'));
    document.getElementById(`vista-${subvista}`)?.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function irAHashCompras(hash) {
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
    else irASubvistaDesdeHashCompras();
}

function irASubvistaDesdeHashCompras() {
    const hash = (window.location.hash || '').replace('#', '') || 'ordenes-compra';
    const rutas = {
        'presupuestos': () => { renderizarTablaPresupuestosProveedor(); return 'presupuestos-proveedor'; },
        'registrar-presupuesto': () => { prepararFormularioPresupuestoProveedor(); return 'registrar-presupuesto-proveedor'; },
        'registrar-orden-compra': () => { prepararFormularioOrdenCompra(); return 'registrar-orden-compra'; },
        'remitos': () => { renderizarTablaRemitos(); return 'remitos'; },
        'registrar-remito': () => { prepararFormularioRemito(); return 'registrar-remito'; },
        'comprobantes-compra': () => { renderizarComprobantesCompra(); return 'comprobantes-compra'; },
        'registrar-comprobante-compra': () => { prepararFormularioComprobanteMaquinaria(); return 'registrar-comprobante-compra-proveedor'; },
        'comprobantes-pago': () => { renderizarComprobantesPago(); return 'comprobantes-pago'; },
        'registrar-comprobante-pago': () => { prepararFormularioPagoProveedor(); return 'registrar-comprobante-pago-proveedor'; },
        'materias-primas': () => { renderizarTablaMateriasPrimas(); return 'materias-primas'; },
        'registrar-materia-prima': () => { prepararFormularioMateriaPrima(); return 'registrar-materia-prima'; }
    };
    const vista = (rutas[hash] || (() => { renderizarTablaOrdenesCompra(); return 'ordenes-compra'; }))();
    mostrarSubvistaCompras(vista);
}

// ---------- Utilidades ----------
const fechaCompras = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
const pesos = n => `$ ${Math.round(Number(n) || 0).toLocaleString()}`;
const hoyISO = () => new Date().toISOString().slice(0, 10);
const horaAhora = () => new Date().toTimeString().slice(0, 5);
const idOC = id => formatearIdentificador('OC', id);
const idPresupuestoProveedor = id => formatearIdentificador('PP', String(id).padStart(4, '0'));
const idNotaPedido = id => formatearIdentificador('NP', String(id).padStart(4, '0'));
const nombreMP = id => listaMateriasPrimas.find(m => m.id_materia_prima === id)?.nombre_materia_prima || '-';
const unidadMP = id => { const m = listaMateriasPrimas.find(x => x.id_materia_prima === id); return m ? abreviaturaUnidadMedida(m.id_unidad_medida) : ''; };
const badge = (texto, clases) => `<span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${clases || 'bg-slate-100 text-slate-600'}">${texto}</span>`;
const botonAccion = (onclick, icono, titulo, color = 'text-slate-500 hover:bg-slate-100 hover:text-slate-800') =>
    `<button type="button" onclick="${onclick}" title="${titulo}" class="p-2 rounded-lg ${color} transition"><i data-lucide="${icono}" class="w-4 h-4"></i></button>`;
const filaVacia = (cols, texto) => `<tr><td colspan="${cols}" class="px-5 py-8 text-center text-slate-400">${texto}</td></tr>`;
const valor = id => document.getElementById(id)?.value ?? '';

function textoBuscado(prefijo) { return normalizarTexto(valor(`${prefijo}-buscar`)).trim(); }
function enRango(prefijo, fecha) { return coincideRangoFecha(valor(`${prefijo}-desde`), valor(`${prefijo}-hasta`), fecha); }

// Archivos adjuntos (archivoPdf) de los documentos del proveedor.
const archivosCompras = {};
function elegirArchivoCompras(prefijo, input) {
    const archivo = input.files && input.files[0];
    const etiqueta = document.getElementById(`${prefijo}-archivo-nombre`);
    if (!archivo) { archivosCompras[prefijo] = null; if (etiqueta) etiqueta.textContent = 'Ningún archivo seleccionado.'; return; }
    const lector = new FileReader();
    lector.onload = () => {
        archivosCompras[prefijo] = { nombre: archivo.name, tipo: archivo.type, datos: lector.result };
        if (etiqueta) etiqueta.textContent = archivo.name;
    };
    lector.readAsDataURL(archivo);
}
function limpiarArchivoCompras(prefijo) {
    archivosCompras[prefijo] = null;
    const input = document.getElementById(`${prefijo}-archivo`);
    if (input) input.value = '';
    const etiqueta = document.getElementById(`${prefijo}-archivo-nombre`);
    if (etiqueta) etiqueta.textContent = 'Ningún archivo seleccionado.';
}

function fichaProveedorHTML(pr) {
    if (!pr) return '';
    return `<p><b class="text-slate-700">${pr.nombreMostrado}</b> · ${pr.tipo_documento} ${pr.numero_documento} · ${pr.condicion_iva}</p>
        <p>Rubro: ${pr.rubro || '-'} · Entrega estimada: ${pr.tiempo_entrega_estimado || '-'}</p>
        <p>Condición de pago: <b>${pr.condicion_pago || '-'}</b>${pr.exige_pago_anticipado ? ' · <span class="text-amber-700 font-semibold">Exige pago anticipado</span>' : ''}</p>`;
}

function origenPresupuestoTexto(pr) {
    return pr.destino === 'Maquinaria'
        ? `Mantenimiento ${formatearIdentificador('OM', pr.id_orden_mantenimiento)}`
        : `Nota de pedido ${idNotaPedido(pr.id_pedido_materia_prima)}`;
}

// ==========================================
// MODAL: PROVEEDOR NUEVO (desde Registrar presupuesto)
// ==========================================
function abrirModalNuevoProveedor() {
    ['mprov-razon-social', 'mprov-numero-documento', 'mprov-altura', 'mprov-piso', 'mprov-departamento', 'mprov-cp', 'mprov-telefono', 'mprov-email', 'mprov-rubro', 'mprov-tiempo-entrega', 'mprov-condicion-pago']
        .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('mprov-exige-pago-anticipado').checked = false;
    document.getElementById('mprov-tipo-documento').selectedIndex = 0;
    document.getElementById('mprov-iva').selectedIndex = 0;
    document.getElementById('mprov-fecha-alta').value = hoyISO();
    document.getElementById('mprov-provincia').selectedIndex = 0;
    cargarLocalidadesCascada('mprov');
    document.getElementById('modal-nuevo-proveedor').classList.remove('hidden');
}
function cerrarModalNuevoProveedor() { document.getElementById('modal-nuevo-proveedor').classList.add('hidden'); }

function guardarProveedorDesdeCompras() {
    const v = id => document.getElementById(id).value.trim();
    const calleObj = obtenerCalleSeleccionada('mprov');
    if (!v('mprov-razon-social') || !v('mprov-numero-documento')) return alert('Completá la razón social y el número de documento.');
    if (listaProveedores.some(p => p.numero_documento === v('mprov-numero-documento'))) return alert('Ya existe un proveedor con ese número de documento.');
    if (!v('mprov-provincia') || !v('mprov-localidad') || !calleObj || !v('mprov-altura')) return alert('Completá provincia, localidad, calle y altura.');
    if (!v('mprov-telefono') || !v('mprov-email')) return alert('Completá el teléfono y el correo electrónico.');
    if (!v('mprov-rubro') || !v('mprov-tiempo-entrega')) return alert('Completá el rubro y el tiempo de entrega estimado.');
    if (!v('mprov-condicion-pago')) return alert('Completá la condición de pago.');
    const nuevo = new Proveedor('', '', v('mprov-tipo-documento'), v('mprov-numero-documento'), calleObj, v('mprov-altura'), v('mprov-telefono'), v('mprov-email'),
        v('mprov-iva'), v('mprov-rubro'), v('mprov-razon-social'), v('mprov-fecha-alta'), v('mprov-tiempo-entrega'), true);
    Object.assign(nuevo, leerPisoDepartamento('mprov'), { condicion_pago: v('mprov-condicion-pago'), exige_pago_anticipado: document.getElementById('mprov-exige-pago-anticipado').checked });
    listaProveedores.unshift(nuevo);
    guardarDatos();
    poblarProveedoresPresupuesto();
    document.getElementById('pp-form-proveedor').value = nuevo.numero_documento;
    mostrarFichaProveedorPresupuesto();
    cerrarModalNuevoProveedor();
}

// ==========================================
// PRESUPUESTOS DE PROVEEDOR (Factory Method: un mismo registro crea el de materia prima o el de maquinaria)
// ==========================================
let volverAOrdenCompraTrasPresupuesto = false;

function irARegistrarPresupuestoProveedor() { irAHashCompras('registrar-presupuesto'); }
function volverAPresupuestosProveedor() {
    if (volverAOrdenCompraTrasPresupuesto) { volverAOrdenCompraTrasPresupuesto = false; return irAHashCompras('registrar-orden-compra'); }
    irAHashCompras('presupuestos');
}

function notasPedidoConFaltantes() { return listaPedidosMateriaPrima.filter(p => p.estado === 'Con faltantes'); }

function prepararFormularioPresupuestoProveedor() {
    const notas = notasPedidoConFaltantes();
    document.getElementById('pp-form-nota').innerHTML = `<option value="">${notas.length ? 'Elegí la nota de pedido' : 'No hay notas de pedido con faltantes'}</option>` +
        notas.map(p => `<option value="${p.id_pedido_materia_prima}">${idNotaPedido(p.id_pedido_materia_prima)} · ${formatearIdentificador('OP', p.id_orden_produccion)} · ${fechaCompras(p.fecha_emision)}</option>`).join('');
    document.getElementById('pp-form-orden-mant').innerHTML = '<option value="">Elegí la orden de mantenimiento</option>' +
        listaOrdenesMantenimiento.map(o => `<option value="${o.id_orden_mantenimiento}">${formatearIdentificador('OM', o.id_orden_mantenimiento)} · ${(o.detalle || []).map(d => d.nombre_maquinaria).join(', ')}</option>`).join('');
    poblarProveedoresPresupuesto();
    document.getElementById('pp-form-destino').value = 'Materia Prima';
    document.getElementById('pp-form-fecha-emision').value = hoyISO();
    document.getElementById('pp-form-hora-emision').value = horaAhora();
    ['pp-form-fecha-vencimiento', 'pp-form-condicion-entrega', 'pp-form-monto'].forEach(id => document.getElementById(id).value = '');
    limpiarArchivoCompras('pp-form');
    // Contextos: nota de pedido generada en Producción u orden de mantenimiento con un equipo irreparable.
    const idNota = Number(sessionStorage.getItem('notaPedidoMPId')) || 0;
    const idMant = Number(sessionStorage.getItem('presupuestoMaquinariaContexto')) || 0;
    sessionStorage.removeItem('notaPedidoMPId'); sessionStorage.removeItem('presupuestoMaquinariaContexto');
    if (idMant) { document.getElementById('pp-form-destino').value = 'Maquinaria'; document.getElementById('pp-form-orden-mant').value = idMant; }
    if (idNota) document.getElementById('pp-form-nota').value = idNota;
    actualizarDestinoPresupuestoProveedor();
}

function poblarProveedoresPresupuesto() {
    const select = document.getElementById('pp-form-proveedor');
    const actual = select.value;
    select.innerHTML = '<option value="">Elegí el proveedor</option>' + listaProveedores.filter(p => p.estado_activo !== false)
        .map(p => `<option value="${p.numero_documento}">${p.nombreMostrado} · ${p.rubro || ''}</option>`).join('');
    select.value = actual;
}

function actualizarDestinoPresupuestoProveedor() {
    const esMP = valor('pp-form-destino') === 'Materia Prima';
    document.getElementById('wrap-pp-nota').classList.toggle('hidden', !esMP);
    document.getElementById('wrap-pp-orden-mant').classList.toggle('hidden', esMP);
    mostrarFaltantesNotaPresupuesto();
}

// Muestra los faltantes de la nota y sugiere los proveedores de esas materias primas (MateriaPrimaProveedor).
function mostrarFaltantesNotaPresupuesto() {
    const caja = document.getElementById('pp-form-faltantes');
    const sugerencia = document.getElementById('pp-form-sugerencia');
    const nota = pedidoMateriaPrimaPorId(Number(valor('pp-form-nota')));
    if (valor('pp-form-destino') !== 'Materia Prima' || !nota) { caja.classList.add('hidden'); sugerencia.textContent = ''; return; }
    const faltantes = faltantesPedidoMateriaPrima(nota);
    caja.innerHTML = `<p class="font-semibold text-slate-700 mb-1">Faltantes de la nota ${idNotaPedido(nota.id_pedido_materia_prima)}</p>` +
        (faltantes.length ? faltantes.map(d => `<p>${nombreMP(d.id_materia_prima)}: <b>${d.faltante} ${unidadMP(d.id_materia_prima)}</b> (requerido ${d.cantidad_requerida}, reservado ${d.cantidad_reservada})</p>`).join('') : '<p>Sin faltantes.</p>');
    caja.classList.remove('hidden');
    const docs = new Set(faltantes.flatMap(d => listaMateriasPrimas.find(m => m.id_materia_prima === d.id_materia_prima)?.proveedores || []));
    const nombres = listaProveedores.filter(p => docs.has(p.numero_documento)).map(p => p.nombreMostrado);
    sugerencia.textContent = nombres.length ? `Proveedores de estas materias primas: ${nombres.join(', ')}.` : '';
}

function mostrarFichaProveedorPresupuesto() {
    const pr = listaProveedores.find(p => p.numero_documento === valor('pp-form-proveedor'));
    const ficha = document.getElementById('pp-form-ficha-proveedor');
    ficha.innerHTML = fichaProveedorHTML(pr);
    ficha.classList.toggle('hidden', !pr);
}

function guardarPresupuestoProveedor() {
    const destino = valor('pp-form-destino');
    const proveedor = listaProveedores.find(p => p.numero_documento === valor('pp-form-proveedor'));
    const idNota = Number(valor('pp-form-nota')) || null;
    const idMant = Number(valor('pp-form-orden-mant')) || null;
    const fechaEmision = valor('pp-form-fecha-emision'), horaEmision = valor('pp-form-hora-emision'), fechaVencimiento = valor('pp-form-fecha-vencimiento');
    const condicion = valor('pp-form-condicion-entrega').trim();
    const monto = Number(valor('pp-form-monto'));
    if (destino === 'Materia Prima' && !idNota) return alert('Elegí la nota de pedido de materia prima.');
    if (destino === 'Maquinaria' && !idMant) return alert('Elegí la orden de mantenimiento.');
    if (!proveedor) return alert('Elegí el proveedor.');
    if (!fechaEmision || !horaEmision) return alert('Completá la fecha y la hora de emisión del presupuesto.');
    if (!fechaVencimiento || fechaVencimiento < fechaEmision) return alert('La fecha de vencimiento debe ser igual o posterior a la de emisión.');
    if (!condicion) return alert('Completá la condición de entrega.');
    if (!(monto > 0)) return alert('Ingresá el monto total del presupuesto.');
    if (!archivosCompras['pp-form']) return alert('Adjuntá el archivo del presupuesto del proveedor.');
    const nuevo = {
        id_presupuesto_proveedor: numPresupuestoProveedorContador++, destino,
        id_pedido_materia_prima: destino === 'Materia Prima' ? idNota : null, id_orden_mantenimiento: destino === 'Maquinaria' ? idMant : null,
        proveedorObj: proveedor, proveedor: proveedor.nombreMostrado, estado: 'Pendiente',
        fecha_emision: fechaEmision, hora_emision: horaEmision, fecha_vencimiento: fechaVencimiento,
        condicion_entrega: condicion, monto_total: monto, archivo: archivosCompras['pp-form']
    };
    listaPresupuestosProveedor.unshift(nuevo);
    guardarDatos();
    alert(`Presupuesto ${idPresupuestoProveedor(nuevo.id_presupuesto_proveedor)} registrado (Pendiente).`);
    volverAPresupuestosProveedor();
}

function renderizarTablaPresupuestosProveedor() {
    const tbody = document.getElementById('tabla-presupuestos-proveedor');
    const set = (id, n) => document.getElementById(id).textContent = n;
    set('kpi-pp-pendientes', listaPresupuestosProveedor.filter(p => estadoPresupuestoProveedor(p) === 'Pendiente').length);
    set('kpi-pp-seleccionados', listaPresupuestosProveedor.filter(p => p.estado === 'Seleccionado' && p.destino === 'Materia Prima' && !listaOrdenesCompra.some(o => o.id_presupuesto_proveedor === p.id_presupuesto_proveedor)).length);
    set('kpi-pp-vencidos', listaPresupuestosProveedor.filter(p => estadoPresupuestoProveedor(p) === 'Vencido').length);
    set('kpi-pp-total', listaPresupuestosProveedor.length);
    const termino = textoBuscado('pp'), estado = valor('pp-estado'), destino = valor('pp-destino');
    const filas = listaPresupuestosProveedor.filter(p =>
        (!termino || normalizarTexto(`${idPresupuestoProveedor(p.id_presupuesto_proveedor)} ${p.id_presupuesto_proveedor} ${p.proveedor} ${origenPresupuestoTexto(p)}`).includes(termino)) &&
        (!estado || estadoPresupuestoProveedor(p) === estado) && (!destino || p.destino === destino) && enRango('pp', p.fecha_emision));
    tbody.innerHTML = filas.length ? filas.map(p => {
        const estadoVisible = estadoPresupuestoProveedor(p);
        const tieneOC = listaOrdenesCompra.some(o => o.id_presupuesto_proveedor === p.id_presupuesto_proveedor);
        const tieneCC = listaComprobantesCompraProveedor.some(c => c.id_presupuesto_proveedor === p.id_presupuesto_proveedor && !c.es_anulado);
        const acciones = [botonAccion(`verPresupuestoProveedor(${p.id_presupuesto_proveedor})`, 'eye', 'Ver presupuesto'),
            p.archivo ? botonAccion(`abrirArchivoAdjunto(listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === ${p.id_presupuesto_proveedor}).archivo)`, 'paperclip', 'Ver archivo') : ''];
        if (estadoVisible === 'Pendiente') acciones.push(botonAccion(`seleccionarPresupuestoProveedor(${p.id_presupuesto_proveedor})`, 'check-circle', 'Seleccionar', 'text-emerald-600 hover:bg-emerald-50'));
        if (p.estado === 'Pendiente') acciones.push(botonAccion(`descartarPresupuestoProveedor(${p.id_presupuesto_proveedor})`, 'x-circle', 'Descartar', 'text-red-600 hover:bg-red-50'));
        if (p.estado === 'Seleccionado' && p.destino === 'Materia Prima' && !tieneOC) acciones.push(botonAccion(`irARegistrarOrdenCompra(${p.id_presupuesto_proveedor})`, 'shopping-basket', 'Registrar orden de compra', 'text-blue-600 hover:bg-blue-50'));
        if (p.estado === 'Seleccionado' && p.destino === 'Maquinaria' && !tieneCC) acciones.push(botonAccion(`irARegistrarComprobanteCompraMaquinaria(${p.id_presupuesto_proveedor})`, 'receipt', 'Registrar comprobante de compra', 'text-blue-600 hover:bg-blue-50'));
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idPresupuestoProveedor(p.id_presupuesto_proveedor)}</td>
            <td class="px-5 py-3 text-slate-600 whitespace-nowrap">${origenPresupuestoTexto(p)}</td>
            <td class="px-5 py-3">${p.proveedor}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(p.fecha_emision)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(p.fecha_vencimiento)}</td>
            <td class="px-5 py-3 text-slate-600">${p.condicion_entrega}</td>
            <td class="px-5 py-3 text-right font-semibold whitespace-nowrap">${pesos(p.monto_total)}</td>
            <td class="px-5 py-3 text-center">${badge(estadoVisible, COLOR_ESTADO_PRESUPUESTO_PROVEEDOR[estadoVisible])}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${acciones.join('')}</td></tr>`;
    }).join('') : filaVacia(9, 'No hay presupuestos para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Seleccionar: no se puede elegir un presupuesto vencido. Los demás presupuestos pendientes del mismo origen se descartan.
function seleccionarPresupuestoProveedor(id) {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === id);
    if (!p || p.estado !== 'Pendiente') return;
    if (estadoPresupuestoProveedor(p) === 'Vencido') return alert('El presupuesto está vencido: no se puede seleccionar.');
    const mismoOrigen = x => x !== p && x.estado === 'Pendiente' && x.destino === p.destino &&
        (p.destino === 'Maquinaria' ? x.id_orden_mantenimiento === p.id_orden_mantenimiento : x.id_pedido_materia_prima === p.id_pedido_materia_prima);
    const otros = listaPresupuestosProveedor.filter(mismoOrigen);
    if (!confirm(`¿Seleccionar el presupuesto ${idPresupuestoProveedor(id)} de ${p.proveedor}?${otros.length ? `\nSe descartarán ${otros.length} presupuesto(s) pendiente(s) del mismo origen.` : ''}`)) return;
    p.estado = 'Seleccionado';
    otros.forEach(x => { x.estado = 'Descartado'; });
    guardarDatos();
    renderizarTablaPresupuestosProveedor();
}
function descartarPresupuestoProveedor(id) {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === id);
    if (!p || p.estado !== 'Pendiente' || !confirm(`¿Descartar el presupuesto ${idPresupuestoProveedor(id)}?`)) return;
    p.estado = 'Descartado';
    guardarDatos();
    renderizarTablaPresupuestosProveedor();
}

function verPresupuestoProveedor(id) {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === id);
    if (!p) return;
    const estadoVisible = estadoPresupuestoProveedor(p);
    const nota = p.destino === 'Materia Prima' ? pedidoMateriaPrimaPorId(p.id_pedido_materia_prima) : null;
    const oc = listaOrdenesCompra.find(o => o.id_presupuesto_proveedor === p.id_presupuesto_proveedor);
    document.getElementById('area-presupuesto-proveedor').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-xl font-bold text-slate-900">${idPresupuestoProveedor(p.id_presupuesto_proveedor)}</h1><p class="text-xs text-slate-500">Presupuesto de ${p.destino === 'Maquinaria' ? 'maquinaria' : 'materia prima'}</p></div>
            ${badge(estadoVisible, COLOR_ESTADO_PRESUPUESTO_PROVEEDOR[estadoVisible])}
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-0.5">${fichaProveedorHTML(p.proveedorObj)}</div>
        <div class="grid grid-cols-2 gap-3 text-sm">
            <p><b class="text-slate-700">Origen:</b> ${origenPresupuestoTexto(p)}</p>
            <p><b class="text-slate-700">Emisión:</b> ${fechaCompras(p.fecha_emision)} ${p.hora_emision || ''}</p>
            <p><b class="text-slate-700">Vencimiento:</b> ${fechaCompras(p.fecha_vencimiento)}</p>
            <p><b class="text-slate-700">Condición de entrega:</b> ${p.condicion_entrega}</p>
            <p><b class="text-slate-700">Orden de compra:</b> ${oc ? `${idOC(oc.id)} (${oc.estado})` : '-'}</p>
            <p class="text-lg font-bold text-slate-900">Monto total: ${pesos(p.monto_total)}</p>
        </div>
        ${nota ? `<div class="text-xs text-slate-600"><p class="font-semibold text-slate-700 mb-1">Faltantes de la nota ${idNotaPedido(nota.id_pedido_materia_prima)} (${nota.estado})</p>${(nota.detalle || []).map(d => `<p>${nombreMP(d.id_materia_prima)}: requerido ${d.cantidad_requerida} ${unidadMP(d.id_materia_prima)}, reservado ${d.cantidad_reservada}</p>`).join('')}</div>` : ''}
        ${p.archivo ? `<button type="button" onclick="abrirArchivoAdjunto(listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === ${p.id_presupuesto_proveedor}).archivo)" class="no-print text-sm font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"><i data-lucide="external-link" class="w-4 h-4"></i>Ver archivo del proveedor</button>` : ''}`;
    mostrarSubvistaCompras('presupuesto-proveedor-detalle');
}

// ==========================================
// ÓRDENES DE COMPRA
// ==========================================
let itemsOC = [];
let presupuestoOCPrecargado = null;

function irARegistrarOrdenCompra(idPresupuesto = null) {
    presupuestoOCPrecargado = idPresupuesto;
    irAHashCompras('registrar-orden-compra');
}
function volverAlListadoCompras() { irAHashCompras('ordenes-compra'); }
function irARegistrarPresupuestoDesdeOC() {
    volverAOrdenCompraTrasPresupuesto = true;
    irAHashCompras('registrar-presupuesto');
}

function presupuestosDisponiblesOC() {
    return listaPresupuestosProveedor.filter(p => p.destino === 'Materia Prima' && p.estado === 'Seleccionado' && !listaOrdenesCompra.some(o => o.id_presupuesto_proveedor === p.id_presupuesto_proveedor));
}

function prepararFormularioOrdenCompra() {
    itemsOC = [];
    const disponibles = presupuestosDisponiblesOC();
    document.getElementById('oc-presupuesto').innerHTML = `<option value="">${disponibles.length ? 'Elegí el presupuesto' : 'No hay presupuestos seleccionados sin orden'}</option>` +
        disponibles.map(p => `<option value="${p.id_presupuesto_proveedor}">${idPresupuestoProveedor(p.id_presupuesto_proveedor)} · ${p.proveedor} · ${pesos(p.monto_total)}</option>`).join('');
    ['oc-condicion-pago', 'oc-fecha-recepcion', 'oc-hora-recepcion', 'oc-observaciones', 'oc-mp-precio'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('oc-bonificacion').value = 0;
    document.getElementById('oc-mp-cantidad').value = 1;
    const idPre = presupuestoOCPrecargado || (disponibles.length === 1 ? disponibles[0].id_presupuesto_proveedor : null);
    presupuestoOCPrecargado = null;
    document.getElementById('oc-presupuesto').value = idPre || '';
    elegirPresupuestoOC();
}

// El presupuesto define el proveedor; se proponen las materias primas faltantes de su nota de pedido
// (en unidades de compra: faltante / factor de conversión, redondeado hacia arriba).
function elegirPresupuestoOC() {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(valor('oc-presupuesto')));
    const ficha = document.getElementById('oc-ficha-presupuesto');
    itemsOC = [];
    if (!p) {
        ficha.classList.add('hidden');
        document.getElementById('oc-mp').innerHTML = '<option value="">Elegí primero el presupuesto</option>';
        renderizarTablaItemsOC();
        return;
    }
    const nota = pedidoMateriaPrimaPorId(p.id_pedido_materia_prima);
    ficha.innerHTML = fichaProveedorHTML(p.proveedorObj) +
        `<p>Presupuesto: <b>${pesos(p.monto_total)}</b> · ${p.condicion_entrega} · vence ${fechaCompras(p.fecha_vencimiento)} · ${origenPresupuestoTexto(p)}</p>`;
    ficha.classList.remove('hidden');
    document.getElementById('oc-condicion-pago').value = p.proveedorObj?.condicion_pago || '';
    const mps = listaMateriasPrimas.filter(m => m.estado_activa);
    const delProveedor = mps.filter(m => m.proveedores.includes(p.proveedorObj?.numero_documento));
    const otras = mps.filter(m => !delProveedor.includes(m));
    document.getElementById('oc-mp').innerHTML = '<option value="">Elegí la materia prima</option>' +
        (delProveedor.length ? `<optgroup label="Del proveedor">${delProveedor.map(m => `<option value="${m.id_materia_prima}">${m.nombre_materia_prima} (× ${m.factor_conversion} ${abreviaturaUnidadMedida(m.id_unidad_medida)})</option>`).join('')}</optgroup>` : '') +
        (otras.length ? `<optgroup label="Otras">${otras.map(m => `<option value="${m.id_materia_prima}">${m.nombre_materia_prima} (× ${m.factor_conversion} ${abreviaturaUnidadMedida(m.id_unidad_medida)})</option>`).join('')}</optgroup>` : '');
    faltantesPedidoMateriaPrima(nota).forEach(d => {
        const mp = listaMateriasPrimas.find(m => m.id_materia_prima === d.id_materia_prima);
        if (!mp || !mp.proveedores.includes(p.proveedorObj?.numero_documento)) return;
        itemsOC.push({ id_materia_prima: mp.id_materia_prima, cantidad: Math.ceil(d.faltante / mp.factor_conversion), precio_unitario: ultimoPrecioUnidadCompra(mp.id_materia_prima) });
    });
    renderizarTablaItemsOC();
}

// Precio sugerido por unidad de compra: el último pagado en una orden de compra.
function ultimoPrecioUnidadCompra(idMp) {
    const oc = listaOrdenesCompra.filter(o => o.estado !== 'Cancelada' && o.detalle.some(d => d.id_materia_prima === idMp))
        .sort((a, b) => `${b.fecha_emision}${b.hora_emision}`.localeCompare(`${a.fecha_emision}${a.hora_emision}`))[0];
    return oc ? oc.detalle.find(d => d.id_materia_prima === idMp).precio_unitario : 0;
}
function sugerirPrecioOC() {
    const id = Number(valor('oc-mp'));
    if (id) document.getElementById('oc-mp-precio').value = ultimoPrecioUnidadCompra(id) || '';
}

function agregarItemOC() {
    const id = Number(valor('oc-mp')), cantidad = Number(valor('oc-mp-cantidad')), precio = Number(valor('oc-mp-precio'));
    if (!valor('oc-presupuesto')) return alert('Elegí primero el presupuesto.');
    if (!id) return alert('Elegí la materia prima.');
    if (!(cantidad > 0)) return alert('La cantidad debe ser mayor a cero.');
    if (!(precio > 0)) return alert('Ingresá el precio unitario.');
    const existente = itemsOC.find(i => i.id_materia_prima === id);
    if (existente) Object.assign(existente, { cantidad, precio_unitario: precio });
    else itemsOC.push({ id_materia_prima: id, cantidad, precio_unitario: precio });
    document.getElementById('oc-mp').value = '';
    document.getElementById('oc-mp-cantidad').value = 1;
    document.getElementById('oc-mp-precio').value = '';
    renderizarTablaItemsOC();
}
function eliminarItemOC(id) { itemsOC = itemsOC.filter(i => i.id_materia_prima !== id); renderizarTablaItemsOC(); }
function actualizarItemOC(id, campo, valorNuevo) {
    const item = itemsOC.find(i => i.id_materia_prima === id);
    if (item) item[campo] = Math.max(0, Number(valorNuevo) || 0);
    renderizarTablaItemsOC();
}

function renderizarTablaItemsOC() {
    const tbody = document.getElementById('tabla-items-oc');
    tbody.innerHTML = itemsOC.length ? itemsOC.map(i => `<tr>
        <td class="p-3">${nombreMP(i.id_materia_prima)}</td>
        <td class="p-3 text-center"><input type="number" min="0.01" step="any" value="${i.cantidad}" onchange="actualizarItemOC(${i.id_materia_prima}, 'cantidad', this.value)" class="w-20 border border-slate-300 rounded p-1 text-center text-sm"></td>
        <td class="p-3 text-right"><input type="number" min="0" step="any" value="${i.precio_unitario}" onchange="actualizarItemOC(${i.id_materia_prima}, 'precio_unitario', this.value)" class="w-28 border border-slate-300 rounded p-1 text-right text-sm"></td>
        <td class="p-3 text-right font-semibold">${pesos(i.cantidad * i.precio_unitario)}</td>
        <td class="p-3 text-center">${botonAccion(`eliminarItemOC(${i.id_materia_prima})`, 'trash-2', 'Quitar', 'text-red-600 hover:bg-red-50')}</td></tr>`).join('')
        : '<tr><td colspan="5" class="p-4 text-center text-slate-400 text-xs">Todavía no agregaste materias primas.</td></tr>';
    const borrador = { detalle: itemsOC, porcentaje_bonificacion: Number(valor('oc-bonificacion')) || 0 };
    const subtotal = subtotalOrdenCompra(borrador), total = totalOrdenCompra(borrador);
    document.getElementById('oc-subtotal').textContent = pesos(subtotal);
    document.getElementById('oc-descuento').textContent = `- ${pesos(subtotal - total)}`;
    document.getElementById('oc-total').textContent = pesos(total);
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(valor('oc-presupuesto')));
    document.getElementById('oc-monto-presupuesto').textContent = p ? pesos(p.monto_total) : '-';
    const aviso = document.getElementById('oc-aviso-monto');
    const difiere = p && itemsOC.length && Math.round(total) !== Math.round(p.monto_total);
    aviso.textContent = difiere ? `El total de la orden (${pesos(total)}) no coincide con el monto presupuestado (${pesos(p.monto_total)}). Revisá cantidades y precios.` : '';
    aviso.classList.toggle('hidden', !difiere);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function confirmarOrdenCompra() {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(valor('oc-presupuesto')));
    const bonificacion = Number(valor('oc-bonificacion')) || 0;
    if (!p) return alert('Elegí el presupuesto seleccionado que origina la orden.');
    if (!valor('oc-condicion-pago').trim()) return alert('Completá la condición de pago.');
    if (bonificacion < 0 || bonificacion > 100) return alert('La bonificación debe estar entre 0 y 100 %.');
    if (!valor('oc-fecha-recepcion') || !valor('oc-hora-recepcion')) return alert('Completá la fecha y la hora de recepción estimada.');
    if (valor('oc-fecha-recepcion') < hoyISO()) return alert('La fecha de recepción estimada no puede ser anterior a hoy.');
    if (!itemsOC.length) return alert('Agregá al menos una materia prima.');
    if (itemsOC.some(i => !(i.cantidad > 0) || !(i.precio_unitario > 0))) return alert('Cada renglón debe tener cantidad y precio mayores a cero.');
    const orden = {
        id: numOrdenCompraContador++, id_presupuesto_proveedor: p.id_presupuesto_proveedor, proveedorObj: p.proveedorObj, proveedor: p.proveedor,
        estado: 'Emitida', fecha_emision: hoyISO(), hora_emision: horaAhora(),
        fecha_recepcion: valor('oc-fecha-recepcion'), hora_recepcion: valor('oc-hora-recepcion'),
        condicion_pago: valor('oc-condicion-pago').trim(), porcentaje_bonificacion: bonificacion, observaciones: valor('oc-observaciones').trim(),
        detalle: itemsOC.map(i => ({ ...i }))
    };
    if (Math.round(totalOrdenCompra(orden)) !== Math.round(p.monto_total) && !confirm('El total de la orden no coincide con el monto presupuestado. ¿Emitir igual?')) return;
    listaOrdenesCompra.unshift(orden);
    guardarDatos();
    alert(`Orden de compra ${idOC(orden.id)} emitida.${exigePagoAnticipadoOrden(orden) ? ' El proveedor exige pago anticipado: registrá el pago antes de la recepción.' : ''}`);
    verDetalleOrdenCompra(orden.id);
}

function renderizarTablaOrdenesCompra() {
    const set = (id, n) => document.getElementById(id).textContent = n;
    set('kpi-oc-emitidas', listaOrdenesCompra.filter(o => o.estado === 'Emitida').length);
    set('kpi-oc-a-recibir', listaOrdenesCompra.filter(ordenCompraAdmiteRemito).length);
    set('kpi-oc-a-pagar', listaOrdenesCompra.filter(ordenCompraAdmitePago).length);
    set('kpi-oc-finalizadas', listaOrdenesCompra.filter(o => o.estado === 'Finalizada').length);
    const termino = textoBuscado('oc'), estado = valor('oc-estado');
    const filas = listaOrdenesCompra.filter(o =>
        (!termino || normalizarTexto(`${idOC(o.id)} ${o.id} ${o.proveedor} ${idPresupuestoProveedor(o.id_presupuesto_proveedor)}`).includes(termino)) &&
        (!estado || o.estado === estado) && enRango('oc', o.fecha_emision));
    document.getElementById('tabla-ordenes-compra').innerHTML = filas.length ? filas.map(o => {
        const acciones = [botonAccion(`verDetalleOrdenCompra(${o.id})`, 'eye', 'Consultar orden')];
        if (ordenCompraAdmiteRemito(o)) acciones.push(botonAccion(`irARegistrarRemito(${o.id})`, 'truck', 'Registrar recepción', 'text-indigo-600 hover:bg-indigo-50'));
        if (ordenCompraAdmitePago(o)) acciones.push(botonAccion(`irARegistrarPagoProveedor(${o.id})`, 'wallet', 'Registrar pago', 'text-blue-600 hover:bg-blue-50'));
        if (o.estado === 'Emitida') acciones.push(botonAccion(`cancelarOrdenCompra(${o.id})`, 'x-circle', 'Registrar cancelación', 'text-red-600 hover:bg-red-50'));
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idOC(o.id)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${idPresupuestoProveedor(o.id_presupuesto_proveedor)}</td>
            <td class="px-5 py-3">${o.proveedor}${exigePagoAnticipadoOrden(o) ? ' <span class="text-[10px] text-amber-700">(pago anticipado)</span>' : ''}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(o.fecha_emision)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(o.fecha_recepcion)} ${o.hora_recepcion || ''}</td>
            <td class="px-5 py-3 text-slate-600">${o.condicion_pago}</td>
            <td class="px-5 py-3 text-right font-semibold whitespace-nowrap">${pesos(totalOrdenCompra(o))}</td>
            <td class="px-5 py-3 text-center">${badge(o.estado, COLOR_ESTADO_ORDEN_COMPRA[o.estado])}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${acciones.join('')}</td></tr>`;
    }).join('') : filaVacia(9, 'No hay órdenes de compra para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Registrar cancelación de orden de compra: solo desde "Emitida" (antes de pagar o recibir).
function cancelarOrdenCompra(id) {
    const o = listaOrdenesCompra.find(x => x.id === id);
    if (!o) return;
    if (o.estado !== 'Emitida') return alert('Solo se puede cancelar una orden de compra Emitida.');
    const motivo = (prompt(`Motivo de la cancelación de ${idOC(id)}:`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la cancelación.');
    o.estado = 'Cancelada';
    o.observaciones = [o.observaciones, `Cancelada: ${motivo}`].filter(Boolean).join(' · ');
    guardarDatos();
    renderizarTablaOrdenesCompra();
}

// Consultar orden de compra: presupuesto -> proveedor, estado y detalle con sus materias primas.
function verDetalleOrdenCompra(id) {
    const o = listaOrdenesCompra.find(x => x.id === id);
    if (!o) return;
    const remito = remitoDeOrdenCompra(o), comprobante = comprobanteCompraDeOrdenCompra(o), pago = pagoVigenteDeOrdenCompra(o);
    const subtotal = subtotalOrdenCompra(o), total = totalOrdenCompra(o);
    document.getElementById('area-detalle-orden-compra').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1><p class="text-xs text-slate-500">Orden de compra a proveedor</p></div>
            <div class="text-right text-xs text-slate-600 space-y-0.5"><p class="text-sm font-bold text-slate-900">${idOC(o.id)}</p><p>Emisión: ${fechaCompras(o.fecha_emision)} ${o.hora_emision}</p><p>Recepción estimada: ${fechaCompras(o.fecha_recepcion)} ${o.hora_recepcion || ''}</p><p>${badge(o.estado, COLOR_ESTADO_ORDEN_COMPRA[o.estado])}</p></div>
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-0.5">${fichaProveedorHTML(o.proveedorObj)}</div>
        <div class="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <p><b class="text-slate-700">Presupuesto:</b> ${idPresupuestoProveedor(o.id_presupuesto_proveedor)}</p>
            <p><b class="text-slate-700">Condición de pago:</b> ${o.condicion_pago}</p>
        </div>
        <table class="w-full text-xs text-left"><thead class="border-y border-slate-300 text-slate-700 uppercase"><tr><th class="py-2">Materia prima</th><th class="py-2 text-center">Cantidad</th><th class="py-2 text-right">Precio unitario</th><th class="py-2 text-right">Subtotal</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${o.detalle.map(d => `<tr><td class="py-2">${nombreMP(d.id_materia_prima)}</td><td class="py-2 text-center">${d.cantidad}</td><td class="py-2 text-right">${pesos(d.precio_unitario)}</td><td class="py-2 text-right">${pesos(d.cantidad * d.precio_unitario)}</td></tr>`).join('')}</tbody></table>
        <div class="text-right text-sm space-y-0.5"><p>Subtotal: ${pesos(subtotal)}</p><p>Bonificación (${o.porcentaje_bonificacion || 0} %): - ${pesos(subtotal - total)}</p><p class="text-lg font-bold text-slate-900">Total: ${pesos(total)}</p></div>
        ${o.observaciones ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${o.observaciones}</p>` : ''}
        <div class="no-print border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div class="border border-slate-200 rounded-lg p-3"><p class="font-semibold text-slate-700">Recepción</p>${remito ? `<button type="button" onclick="verDetalleRemito(${remito.id_remito_proveedor})" class="text-red-600 font-semibold hover:underline">Remito ${remito.numero_remito}</button><p>${fechaCompras(remito.fecha_entrega)}</p>` : (ordenCompraAdmiteRemito(o) ? `<button type="button" onclick="irARegistrarRemito(${o.id})" class="text-red-600 font-semibold hover:underline">Registrar recepción</button>` : '<p class="text-slate-400">Pendiente</p>')}</div>
            <div class="border border-slate-200 rounded-lg p-3"><p class="font-semibold text-slate-700">Comprobante de compra</p>${comprobante ? `<button type="button" onclick="verComprobanteProveedor('compra', ${comprobante.id})" class="text-red-600 font-semibold hover:underline">${comprobante.numero_comprobante}</button><p>${pesos(comprobante.total)}</p>` : '<p class="text-slate-400">Se carga con la recepción</p>'}</div>
            <div class="border border-slate-200 rounded-lg p-3"><p class="font-semibold text-slate-700">Pago</p>${pago ? `<button type="button" onclick="verComprobanteProveedor('pago', ${pago.id})" class="text-red-600 font-semibold hover:underline">${formatearIdentificador('PAG', String(pago.id).padStart(4, '0'))}</button><p>${fechaCompras(pago.fecha_pago)} · ${pesos(pago.importe)}</p>` : (ordenCompraAdmitePago(o) ? `<button type="button" onclick="irARegistrarPagoProveedor(${o.id})" class="text-red-600 font-semibold hover:underline">Registrar pago</button>` : `<p class="text-slate-400">${o.estado === 'Cancelada' ? 'No corresponde' : (exigePagoAnticipadoOrden(o) ? 'Anticipado' : 'Después de la recepción')}</p>`)}</div>
        </div>`;
    mostrarSubvistaCompras('detalle-orden-compra');
}

// ==========================================
// REGISTRAR RECEPCIÓN DE MATERIA PRIMA (remito + «include» comprobante de compra)
// ==========================================
let ordenRemitoPrecargada = null;
let itemsRemito = [];

function irARegistrarRemito(idOrden = null) { ordenRemitoPrecargada = idOrden; irAHashCompras('registrar-remito'); }
function volverARemitos() { irAHashCompras('remitos'); }

function prepararFormularioRemito() {
    const ordenes = listaOrdenesCompra.filter(ordenCompraAdmiteRemito);
    document.getElementById('rem-orden').innerHTML = `<option value="">${ordenes.length ? 'Elegí la orden de compra' : 'No hay órdenes pendientes de recepción'}</option>` +
        ordenes.map(o => `<option value="${o.id}">${idOC(o.id)} · ${o.proveedor} · ${o.estado}</option>`).join('');
    ['rem-numero', 'rem-cc-numero', 'rem-cc-subtotal', 'rem-cc-total'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('rem-fecha-entrega').value = hoyISO();
    document.getElementById('rem-hora-entrega').value = horaAhora();
    document.getElementById('rem-cc-fecha').value = hoyISO();
    document.getElementById('rem-cc-hora').value = horaAhora();
    limpiarArchivoCompras('rem'); limpiarArchivoCompras('rem-cc');
    document.getElementById('rem-error').classList.add('hidden');
    document.getElementById('rem-orden').value = ordenRemitoPrecargada && ordenes.some(o => o.id === ordenRemitoPrecargada) ? ordenRemitoPrecargada : '';
    ordenRemitoPrecargada = null;
    cargarOrdenEnRemito();
}

function cargarOrdenEnRemito() {
    const o = listaOrdenesCompra.find(x => x.id === Number(valor('rem-orden')));
    const ficha = document.getElementById('rem-ficha-orden');
    itemsRemito = o ? o.detalle.map(d => ({ id_materia_prima: d.id_materia_prima, pedido: d.cantidad, cantidad: d.cantidad })) : [];
    ficha.innerHTML = o ? `${fichaProveedorHTML(o.proveedorObj)}<p>Total de la orden: <b>${pesos(totalOrdenCompra(o))}</b> · Recepción estimada ${fechaCompras(o.fecha_recepcion)} ${o.hora_recepcion || ''}</p>` : '';
    ficha.classList.toggle('hidden', !o);
    if (o) {
        const total = totalOrdenCompra(o);
        document.getElementById('rem-cc-total').value = total;
        document.getElementById('rem-cc-subtotal').value = Math.round(total / 1.21);
        document.getElementById('rem-proximo-estado').innerHTML = `La orden pasa a <b>${o.estado === 'Pagada' ? 'Finalizada' : 'Recibida'}</b>${o.estado === 'Pagada' ? ' (ya estaba pagada)' : ' y queda pendiente de pago'}.`;
    }
    renderizarItemsRemito();
}

function renderizarItemsRemito() {
    const tbody = document.getElementById('tabla-items-remito');
    tbody.innerHTML = itemsRemito.length ? itemsRemito.map((i, idx) => {
        const mp = listaMateriasPrimas.find(m => m.id_materia_prima === i.id_materia_prima);
        return `<tr><td class="p-3">${nombreMP(i.id_materia_prima)}</td><td class="p-3 text-center">${i.pedido}</td>
            <td class="p-3 text-center"><input type="number" min="0" step="any" max="${i.pedido}" value="${i.cantidad}" onchange="itemsRemito[${idx}].cantidad = Number(this.value) || 0; renderizarItemsRemito()" class="w-20 border border-slate-300 rounded p-1 text-center text-sm"></td>
            <td class="p-3 text-right text-slate-600">+ ${+(i.cantidad * (mp?.factor_conversion || 1)).toFixed(3)} ${unidadMP(i.id_materia_prima)}</td></tr>`;
    }).join('') : '<tr><td colspan="4" class="p-4 text-center text-slate-400 text-xs">Elegí la orden de compra.</td></tr>';
}

function errorRemito(mensaje) {
    const el = document.getElementById('rem-error');
    el.textContent = mensaje; el.classList.remove('hidden');
    return false;
}

function confirmarRemito() {
    const o = listaOrdenesCompra.find(x => x.id === Number(valor('rem-orden')));
    if (!o) return errorRemito('Elegí la orden de compra.');
    if (!ordenCompraAdmiteRemito(o)) return errorRemito(exigePagoAnticipadoOrden(o) ? 'El proveedor exige pago anticipado: registrá primero el pago.' : 'La orden no admite recepción.');
    if (!valor('rem-numero').trim()) return errorRemito('Ingresá el número de remito.');
    if (listaRemitos.some(r => r.numero_remito === valor('rem-numero').trim() && r.id_orden_compra_proveedor !== o.id)) return errorRemito('Ya hay un remito con ese número.');
    if (!valor('rem-fecha-entrega') || !valor('rem-hora-entrega')) return errorRemito('Completá la fecha y la hora de entrega.');
    if (valor('rem-fecha-entrega') < o.fecha_emision) return errorRemito('La entrega no puede ser anterior a la emisión de la orden.');
    if (!archivosCompras['rem']) return errorRemito('Adjuntá el remito escaneado.');
    if (itemsRemito.some(i => i.cantidad < 0 || i.cantidad > i.pedido)) return errorRemito('Lo recibido no puede superar lo pedido en la orden.');
    if (!itemsRemito.some(i => i.cantidad > 0)) return errorRemito('Indicá lo recibido.');
    const subtotal = Number(valor('rem-cc-subtotal')), total = Number(valor('rem-cc-total'));
    if (!valor('rem-cc-numero').trim()) return errorRemito('Ingresá el número del comprobante de compra.');
    if (!valor('rem-cc-fecha') || !valor('rem-cc-hora')) return errorRemito('Completá la fecha y la hora de emisión del comprobante.');
    if (!(subtotal > 0) || !(total >= subtotal)) return errorRemito('El total del comprobante debe ser mayor o igual al subtotal.');
    if (!archivosCompras['rem-cc']) return errorRemito('Adjuntá el comprobante de compra.');
    if (itemsRemito.some(i => i.cantidad < i.pedido) && !confirm('Lo recibido es menor que lo pedido. No hay recepción parcial: la orden se da por recibida igual. ¿Continuar?')) return;

    const remito = {
        id_remito_proveedor: numRemitoContador++, id_orden_compra_proveedor: o.id, numero_remito: valor('rem-numero').trim(),
        fecha_emision: hoyISO(), hora_emision: horaAhora(), fecha_entrega: valor('rem-fecha-entrega'), hora_entrega: valor('rem-hora-entrega'),
        archivo: archivosCompras['rem'], detalle: itemsRemito.filter(i => i.cantidad > 0).map(i => ({ id_materia_prima: i.id_materia_prima, cantidad: i.cantidad }))
    };
    const comprobante = {
        id: numComprobanteCompraProveedorContador++, destino: 'Materia Prima', id_orden_compra_proveedor: o.id, id_presupuesto_proveedor: null,
        numero_comprobante: valor('rem-cc-numero').trim(), fecha_emision: valor('rem-cc-fecha'), hora_emision: valor('rem-cc-hora'),
        es_anulado: false, subtotal, total, archivo: archivosCompras['rem-cc']
    };
    listaRemitos.unshift(remito);
    listaComprobantesCompraProveedor.unshift(comprobante);
    ingresarStockMateriaPrima(remito.detalle);
    o.estado = o.estado === 'Pagada' ? 'Finalizada' : 'Recibida';
    // Observer: al ingresar materia prima se reservan los faltantes de las notas de pedido.
    if (typeof reservarFaltantesNotasPedido === 'function') reservarFaltantesNotasPedido();
    guardarDatos();
    alert(`Recepción registrada: remito ${remito.numero_remito}. La orden ${idOC(o.id)} pasó a ${o.estado}.`);
    verDetalleRemito(remito.id_remito_proveedor);
}

function renderizarTablaRemitos() {
    const termino = textoBuscado('rem');
    const filas = listaRemitos.filter(r => {
        const o = listaOrdenesCompra.find(x => x.id === r.id_orden_compra_proveedor);
        return (!termino || normalizarTexto(`${r.numero_remito} ${idOC(r.id_orden_compra_proveedor)} ${o?.proveedor || ''}`).includes(termino)) && enRango('rem', r.fecha_entrega);
    });
    document.getElementById('tabla-remitos').innerHTML = filas.length ? filas.map(r => {
        const o = listaOrdenesCompra.find(x => x.id === r.id_orden_compra_proveedor);
        const cc = o && comprobanteCompraDeOrdenCompra(o);
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${r.numero_remito}</td>
            <td class="px-5 py-3 whitespace-nowrap"><button type="button" onclick="verDetalleOrdenCompra(${r.id_orden_compra_proveedor})" class="text-red-600 hover:underline">${idOC(r.id_orden_compra_proveedor)}</button></td>
            <td class="px-5 py-3">${o?.proveedor || '-'}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(r.fecha_entrega)} ${r.hora_entrega || ''}</td>
            <td class="px-5 py-3 text-xs text-slate-600">${r.detalle.map(d => `${d.cantidad} × ${nombreMP(d.id_materia_prima)}`).join(', ')}</td>
            <td class="px-5 py-3 text-slate-600 whitespace-nowrap">${cc ? cc.numero_comprobante : '-'}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${botonAccion(`verDetalleRemito(${r.id_remito_proveedor})`, 'eye', 'Ver remito')}${r.archivo ? botonAccion(`abrirArchivoAdjunto(listaRemitos.find(x => x.id_remito_proveedor === ${r.id_remito_proveedor}).archivo)`, 'paperclip', 'Ver archivo') : ''}</td></tr>`;
    }).join('') : filaVacia(7, 'No hay remitos para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function verDetalleRemito(id) {
    const r = listaRemitos.find(x => x.id_remito_proveedor === id);
    if (!r) return;
    const o = listaOrdenesCompra.find(x => x.id === r.id_orden_compra_proveedor);
    const cc = o && comprobanteCompraDeOrdenCompra(o);
    document.getElementById('area-detalle-remito').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-xl font-bold text-slate-900">Remito ${r.numero_remito}</h1><p class="text-xs text-slate-500">${o?.proveedor || '-'}</p></div>
            <div class="text-right text-xs text-slate-600"><p>Entrega: ${fechaCompras(r.fecha_entrega)} ${r.hora_entrega}</p><p>Registrado: ${fechaCompras(r.fecha_emision)} ${r.hora_emision}</p></div>
        </div>
        <p class="text-sm"><b class="text-slate-700">Orden de compra:</b> <button type="button" onclick="verDetalleOrdenCompra(${r.id_orden_compra_proveedor})" class="text-red-600 hover:underline">${idOC(r.id_orden_compra_proveedor)}</button> ${o ? badge(o.estado, COLOR_ESTADO_ORDEN_COMPRA[o.estado]) : ''}</p>
        <table class="w-full text-xs text-left"><thead class="border-y border-slate-300 text-slate-700 uppercase"><tr><th class="py-2">Materia prima</th><th class="py-2 text-center">Cantidad recibida</th><th class="py-2 text-right">Ingresó al stock</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${r.detalle.map(d => { const mp = listaMateriasPrimas.find(m => m.id_materia_prima === d.id_materia_prima); return `<tr><td class="py-2">${nombreMP(d.id_materia_prima)}</td><td class="py-2 text-center">${d.cantidad}</td><td class="py-2 text-right">${+(d.cantidad * (mp?.factor_conversion || 1)).toFixed(3)} ${unidadMP(d.id_materia_prima)}</td></tr>`; }).join('')}</tbody></table>
        <p class="text-sm"><b class="text-slate-700">Comprobante de compra:</b> ${cc ? `<button type="button" onclick="verComprobanteProveedor('compra', ${cc.id})" class="text-red-600 hover:underline">${cc.numero_comprobante}</button> · ${pesos(cc.total)}` : '-'}</p>
        ${r.archivo ? `<button type="button" onclick="abrirArchivoAdjunto(listaRemitos.find(x => x.id_remito_proveedor === ${r.id_remito_proveedor}).archivo)" class="no-print text-sm font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"><i data-lucide="external-link" class="w-4 h-4"></i>Ver remito escaneado</button>` : ''}`;
    mostrarSubvistaCompras('detalle-remito');
}

// ==========================================
// COMPROBANTES DE COMPRA (materia prima: con la recepción; maquinaria: del presupuesto elegido)
// ==========================================
let presupuestoComprobantePrecargado = null;
let origenDetalleComprobante = 'compra';

function irARegistrarComprobanteCompraMaquinaria(idPresupuesto = null) { presupuestoComprobantePrecargado = idPresupuesto; irAHashCompras('registrar-comprobante-compra'); }
function volverAComprobantes(tipo) { irAHashCompras(tipo === 'pago' ? 'comprobantes-pago' : 'comprobantes-compra'); }

function presupuestosMaquinariaSinComprobante() {
    return listaPresupuestosProveedor.filter(p => p.destino === 'Maquinaria' && p.estado === 'Seleccionado' && !listaComprobantesCompraProveedor.some(c => c.id_presupuesto_proveedor === p.id_presupuesto_proveedor && !c.es_anulado));
}

function prepararFormularioComprobanteMaquinaria() {
    const disponibles = presupuestosMaquinariaSinComprobante();
    document.getElementById('ccm-presupuesto').innerHTML = `<option value="">${disponibles.length ? 'Elegí el presupuesto' : 'No hay presupuestos de maquinaria seleccionados sin comprobante'}</option>` +
        disponibles.map(p => `<option value="${p.id_presupuesto_proveedor}">${idPresupuestoProveedor(p.id_presupuesto_proveedor)} · ${p.proveedor} · ${pesos(p.monto_total)}</option>`).join('');
    ['ccm-numero', 'ccm-subtotal', 'ccm-total'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('ccm-fecha').value = hoyISO();
    document.getElementById('ccm-hora').value = horaAhora();
    limpiarArchivoCompras('ccm');
    document.getElementById('ccm-presupuesto').value = presupuestoComprobantePrecargado || '';
    presupuestoComprobantePrecargado = null;
    mostrarPresupuestoComprobanteMaquinaria();
}

function mostrarPresupuestoComprobanteMaquinaria() {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(valor('ccm-presupuesto')));
    const ficha = document.getElementById('ccm-ficha');
    ficha.innerHTML = p ? `${fichaProveedorHTML(p.proveedorObj)}<p>${origenPresupuestoTexto(p)} · presupuestado ${pesos(p.monto_total)}</p>` : '';
    ficha.classList.toggle('hidden', !p);
    if (p) { document.getElementById('ccm-total').value = p.monto_total; document.getElementById('ccm-subtotal').value = Math.round(p.monto_total / 1.21); }
}

function guardarComprobanteCompraMaquinaria() {
    const p = listaPresupuestosProveedor.find(x => x.id_presupuesto_proveedor === Number(valor('ccm-presupuesto')));
    const subtotal = Number(valor('ccm-subtotal')), total = Number(valor('ccm-total'));
    if (!p) return alert('Elegí el presupuesto de maquinaria seleccionado.');
    if (!valor('ccm-numero').trim()) return alert('Ingresá el número de comprobante.');
    if (!valor('ccm-fecha') || !valor('ccm-hora')) return alert('Completá la fecha y la hora de emisión.');
    if (!(subtotal > 0) || !(total >= subtotal)) return alert('El total debe ser mayor o igual al subtotal.');
    if (!archivosCompras['ccm']) return alert('Adjuntá el comprobante de compra.');
    listaComprobantesCompraProveedor.unshift({
        id: numComprobanteCompraProveedorContador++, destino: 'Maquinaria', id_orden_compra_proveedor: null, id_presupuesto_proveedor: p.id_presupuesto_proveedor,
        numero_comprobante: valor('ccm-numero').trim(), fecha_emision: valor('ccm-fecha'), hora_emision: valor('ccm-hora'),
        es_anulado: false, subtotal, total, archivo: archivosCompras['ccm']
    });
    guardarDatos();
    alert('Comprobante de compra de maquinaria registrado.');
    volverAComprobantes('compra');
}

function proveedorDeComprobanteCompra(c) {
    if (c.destino === 'Maquinaria') return listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === c.id_presupuesto_proveedor)?.proveedor || '-';
    return listaOrdenesCompra.find(o => o.id === c.id_orden_compra_proveedor)?.proveedor || '-';
}
const origenComprobanteCompra = c => c.destino === 'Maquinaria' ? `Maquinaria · ${idPresupuestoProveedor(c.id_presupuesto_proveedor)}` : `Materia prima · ${idOC(c.id_orden_compra_proveedor)}`;

function renderizarComprobantesCompra() {
    const termino = textoBuscado('cc');
    const filas = listaComprobantesCompraProveedor.filter(c => (!termino || normalizarTexto(`${c.numero_comprobante} ${proveedorDeComprobanteCompra(c)} ${origenComprobanteCompra(c)}`).includes(termino)) && enRango('cc', c.fecha_emision));
    document.getElementById('tabla-comprobantes-compra').innerHTML = filas.length ? filas.map(c => `<tr class="hover:bg-slate-50">
        <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${c.numero_comprobante}</td>
        <td class="px-5 py-3 text-slate-600 whitespace-nowrap">${origenComprobanteCompra(c)}</td>
        <td class="px-5 py-3">${proveedorDeComprobanteCompra(c)}</td>
        <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(c.fecha_emision)}</td>
        <td class="px-5 py-3 text-right whitespace-nowrap">${pesos(c.subtotal)}</td>
        <td class="px-5 py-3 text-right font-semibold whitespace-nowrap">${pesos(c.total)}</td>
        <td class="px-5 py-3 text-center">${badge(c.es_anulado ? 'Anulado' : 'Vigente', c.es_anulado ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800')}</td>
        <td class="px-5 py-3 text-center whitespace-nowrap">${botonAccion(`verComprobanteProveedor('compra', ${c.id})`, 'eye', 'Ver comprobante')}${c.archivo ? botonAccion(`abrirArchivoAdjunto(listaComprobantesCompraProveedor.find(x => x.id === ${c.id}).archivo)`, 'paperclip', 'Ver archivo') : ''}</td></tr>`).join('')
        : filaVacia(8, 'No hay comprobantes de compra para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// PAGOS A PROVEEDORES (uno por orden) y ANULACIÓN
// ==========================================
let ordenPagoPrecargada = null;

function irARegistrarPagoProveedor(idOrden = null) { ordenPagoPrecargada = idOrden; irAHashCompras('registrar-comprobante-pago'); }

function prepararFormularioPagoProveedor() {
    const ordenes = listaOrdenesCompra.filter(ordenCompraAdmitePago);
    document.getElementById('cpp-orden').innerHTML = `<option value="">${ordenes.length ? 'Elegí la orden de compra' : 'No hay órdenes pendientes de pago'}</option>` +
        ordenes.map(o => `<option value="${o.id}">${idOC(o.id)} · ${o.proveedor} · ${o.estado} · ${pesos(totalOrdenCompra(o))}</option>`).join('');
    const medio = document.getElementById('cpp-medio');
    medio.innerHTML = '<option value="">Elegí el medio de pago</option>' + MEDIOS_PAGO.filter(m => m.estado_activo !== false).map(m => `<option value="${m.id}">${m.nombre}</option>`).join('');
    document.getElementById('cpp-fecha').value = hoyISO();
    document.getElementById('cpp-hora').value = horaAhora();
    document.getElementById('cpp-importe').value = '';
    limpiarArchivoCompras('cpp');
    document.getElementById('cpp-orden').value = ordenPagoPrecargada && ordenes.some(o => o.id === ordenPagoPrecargada) ? ordenPagoPrecargada : '';
    ordenPagoPrecargada = null;
    mostrarOrdenPagoProveedor();
}

function importeAPagarOrden(o) { return comprobanteCompraDeOrdenCompra(o)?.total ?? totalOrdenCompra(o); }

function mostrarOrdenPagoProveedor() {
    const o = listaOrdenesCompra.find(x => x.id === Number(valor('cpp-orden')));
    const ficha = document.getElementById('cpp-ficha');
    ficha.innerHTML = o ? `${fichaProveedorHTML(o.proveedorObj)}<p>Total de la orden: <b>${pesos(totalOrdenCompra(o))}</b>${comprobanteCompraDeOrdenCompra(o) ? ` · Comprobante de compra ${comprobanteCompraDeOrdenCompra(o).numero_comprobante}: <b>${pesos(comprobanteCompraDeOrdenCompra(o).total)}</b>` : ''}</p>` : '';
    ficha.classList.toggle('hidden', !o);
    document.getElementById('cpp-importe').value = o ? importeAPagarOrden(o) : '';
    document.getElementById('cpp-proximo-estado').innerHTML = o ? `Al registrar el pago, la orden pasa a <b>${o.estado === 'Recibida' ? 'Finalizada' : 'Pagada'}</b>.` : '';
}

function guardarPagoProveedor() {
    const o = listaOrdenesCompra.find(x => x.id === Number(valor('cpp-orden')));
    const importe = Number(valor('cpp-importe'));
    if (!o) return alert('Elegí la orden de compra.');
    if (!ordenCompraAdmitePago(o)) return alert('La orden no admite el pago en su estado actual.');
    if (pagoVigenteDeOrdenCompra(o)) return alert('La orden ya tiene un pago registrado.');
    if (!valor('cpp-medio')) return alert('Elegí el medio de pago.');
    if (!valor('cpp-fecha') || !valor('cpp-hora')) return alert('Completá la fecha y la hora del pago.');
    if (valor('cpp-fecha') > hoyISO()) return alert('La fecha de pago no puede ser posterior a hoy.');
    if (!(importe > 0)) return alert('Ingresá el importe del pago.');
    if (!archivosCompras['cpp']) return alert('Adjuntá el comprobante del pago.');
    if (Math.round(importe) !== Math.round(importeAPagarOrden(o)) && !confirm(`El importe no coincide con lo que corresponde pagar (${pesos(importeAPagarOrden(o))}). Hay un solo pago por orden. ¿Registrar igual?`)) return;
    const pago = {
        id: numComprobantePagoProveedorContador++, id_orden_compra_proveedor: o.id, id_medio_pago: Number(valor('cpp-medio')),
        fecha_emision: hoyISO(), hora_emision: horaAhora(), fecha_pago: valor('cpp-fecha'), hora_pago: valor('cpp-hora'),
        es_anulado: false, importe, archivo: archivosCompras['cpp']
    };
    listaComprobantesPagoProveedor.unshift(pago);
    o.estado = o.estado === 'Recibida' ? 'Finalizada' : 'Pagada';
    guardarDatos();
    alert(`Pago registrado. La orden ${idOC(o.id)} pasó a ${o.estado}.`);
    verComprobanteProveedor('pago', pago.id);
}

// Anular comprobante de pago a proveedor (pago registrado por error): la orden vuelve a esperar el pago.
function anularPagoProveedor(id) {
    const pago = listaComprobantesPagoProveedor.find(c => c.id === id);
    if (!pago || pago.es_anulado) return;
    if (!confirm(`¿Anular el pago ${formatearIdentificador('PAG', String(id).padStart(4, '0'))}? Después podrás registrar el pago correcto.`)) return;
    pago.es_anulado = true;
    const o = listaOrdenesCompra.find(x => x.id === pago.id_orden_compra_proveedor);
    if (o && (o.estado === 'Pagada' || o.estado === 'Finalizada')) o.estado = remitoDeOrdenCompra(o) ? 'Recibida' : 'Emitida';
    guardarDatos();
    renderizarComprobantesPago();
}

function renderizarComprobantesPago() {
    const termino = textoBuscado('cpp'), estado = valor('cpp-estado');
    const filas = listaComprobantesPagoProveedor.filter(c => {
        const o = listaOrdenesCompra.find(x => x.id === c.id_orden_compra_proveedor);
        return (!termino || normalizarTexto(`${c.id} ${idOC(c.id_orden_compra_proveedor)} ${o?.proveedor || ''}`).includes(termino)) &&
            (!estado || (estado === 'Anulado') === !!c.es_anulado) && enRango('cpp', c.fecha_pago);
    });
    document.getElementById('tabla-comprobantes-pago').innerHTML = filas.length ? filas.map(c => {
        const o = listaOrdenesCompra.find(x => x.id === c.id_orden_compra_proveedor);
        return `<tr class="hover:bg-slate-50 ${c.es_anulado ? 'opacity-60' : ''}">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${formatearIdentificador('PAG', String(c.id).padStart(4, '0'))}</td>
            <td class="px-5 py-3 whitespace-nowrap"><button type="button" onclick="verDetalleOrdenCompra(${c.id_orden_compra_proveedor})" class="text-red-600 hover:underline">${idOC(c.id_orden_compra_proveedor)}</button></td>
            <td class="px-5 py-3">${o?.proveedor || '-'}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fechaCompras(c.fecha_pago)} ${c.hora_pago || ''}</td>
            <td class="px-5 py-3 text-slate-600">${nombreMedioPago(c.id_medio_pago)}</td>
            <td class="px-5 py-3 text-right font-semibold whitespace-nowrap">${pesos(c.importe)}</td>
            <td class="px-5 py-3 text-center">${badge(c.es_anulado ? 'Anulado' : 'Vigente', c.es_anulado ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800')}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${botonAccion(`verComprobanteProveedor('pago', ${c.id})`, 'eye', 'Ver pago')}${c.archivo ? botonAccion(`abrirArchivoAdjunto(listaComprobantesPagoProveedor.find(x => x.id === ${c.id}).archivo)`, 'paperclip', 'Ver archivo') : ''}${!c.es_anulado ? botonAccion(`anularPagoProveedor(${c.id})`, 'ban', 'Anular', 'text-red-600 hover:bg-red-50') : ''}</td></tr>`;
    }).join('') : filaVacia(8, 'No hay pagos para los filtros aplicados.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function verComprobanteProveedor(tipo, id) {
    origenDetalleComprobante = tipo;
    const c = (tipo === 'pago' ? listaComprobantesPagoProveedor : listaComprobantesCompraProveedor).find(x => x.id === id);
    if (!c) return;
    const lista = tipo === 'pago' ? 'listaComprobantesPagoProveedor' : 'listaComprobantesCompraProveedor';
    const estado = badge(c.es_anulado ? 'Anulado' : 'Vigente', c.es_anulado ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800');
    const cuerpo = tipo === 'pago' ? `
        <div class="grid grid-cols-2 gap-3 text-sm">
            <p><b class="text-slate-700">Orden de compra:</b> <button type="button" onclick="verDetalleOrdenCompra(${c.id_orden_compra_proveedor})" class="text-red-600 hover:underline">${idOC(c.id_orden_compra_proveedor)}</button></p>
            <p><b class="text-slate-700">Proveedor:</b> ${listaOrdenesCompra.find(o => o.id === c.id_orden_compra_proveedor)?.proveedor || '-'}</p>
            <p><b class="text-slate-700">Fecha de pago:</b> ${fechaCompras(c.fecha_pago)} ${c.hora_pago}</p>
            <p><b class="text-slate-700">Registrado:</b> ${fechaCompras(c.fecha_emision)} ${c.hora_emision}</p>
            <p><b class="text-slate-700">Medio de pago:</b> ${nombreMedioPago(c.id_medio_pago)}</p>
            <p class="text-lg font-bold text-slate-900">Importe: ${pesos(c.importe)}</p>
        </div>` : `
        <div class="grid grid-cols-2 gap-3 text-sm">
            <p><b class="text-slate-700">Origen:</b> ${origenComprobanteCompra(c)}</p>
            <p><b class="text-slate-700">Proveedor:</b> ${proveedorDeComprobanteCompra(c)}</p>
            <p><b class="text-slate-700">Emisión:</b> ${fechaCompras(c.fecha_emision)} ${c.hora_emision || ''}</p>
            <p><b class="text-slate-700">Subtotal:</b> ${pesos(c.subtotal)}</p>
            <p class="text-lg font-bold text-slate-900">Total: ${pesos(c.total)}</p>
        </div>`;
    document.getElementById('area-comprobante-proveedor').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-xl font-bold text-slate-900">${tipo === 'pago' ? `Pago ${formatearIdentificador('PAG', String(c.id).padStart(4, '0'))}` : `Comprobante ${c.numero_comprobante}`}</h1><p class="text-xs text-slate-500">${tipo === 'pago' ? 'Comprobante de pago a proveedor' : 'Comprobante de compra de proveedor'}</p></div>
            ${estado}
        </div>${cuerpo}
        ${c.archivo ? `<button type="button" onclick="abrirArchivoAdjunto(${lista}.find(x => x.id === ${c.id}).archivo)" class="no-print text-sm font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"><i data-lucide="external-link" class="w-4 h-4"></i>Ver archivo</button>` : ''}`;
    mostrarSubvistaCompras('comprobante-proveedor-detalle');
}
function volverDesdeDetalleComprobante() { volverAComprobantes(origenDetalleComprobante); }

// ==========================================
// ADMINISTRAR MATERIA PRIMA (alta, modificación y baja lógica)
// ==========================================
let materiaPrimaEnEdicionId = null;

function irARegistrarMateriaPrima() { materiaPrimaEnEdicionId = null; irAHashCompras('registrar-materia-prima'); }
function volverAMateriasPrimas() { materiaPrimaEnEdicionId = null; irAHashCompras('materias-primas'); }

function prepararFormularioMateriaPrima() {
    const m = listaMateriasPrimas.find(x => x.id_materia_prima === materiaPrimaEnEdicionId) || null;
    poblarSelectTipoMateriaPrima('mpn-tipo');
    poblarSelectUnidadMedida('mpn-unidad');
    document.getElementById('mpn-marcas').innerHTML = dbMarcas.map(b => `<label class="flex items-center gap-2"><input type="checkbox" value="${b.id_marca}" ${m?.marcas.includes(b.id_marca) ? 'checked' : ''} class="w-4 h-4">${b.nombre}</label>`).join('');
    document.getElementById('mpn-proveedores').innerHTML = listaProveedores.map(p => `<label class="flex items-center gap-2"><input type="checkbox" value="${p.numero_documento}" ${m?.proveedores.includes(p.numero_documento) ? 'checked' : ''} class="w-4 h-4">${p.nombreMostrado} <span class="text-[11px] text-slate-400">${p.rubro || ''}</span></label>`).join('');
    document.getElementById('mpn-nombre').value = m?.nombre_materia_prima || '';
    document.getElementById('mpn-descripcion').value = m?.descripcion || '';
    if (m) { document.getElementById('mpn-tipo').value = m.id_tipo_materia_prima; document.getElementById('mpn-unidad').value = m.id_unidad_medida; }
    document.getElementById('mpn-factor').value = m?.factor_conversion ?? 1;
    document.getElementById('mpn-stock-actual').value = m?.stock_actual ?? 0;
    document.getElementById('mpn-stock-actual').disabled = !!m;
    document.getElementById('mpn-stock-minimo').value = m?.stock_minimo ?? 0;
    document.getElementById('mpn-stock-maximo').value = m?.stock_maximo ?? 0;
    document.getElementById('mpn-tiene-vencimiento').checked = !!m?.tiene_vencimiento;
    document.getElementById('mpn-estado').checked = m ? m.estado_activa : true;
    document.getElementById('titulo-registrar-materia-prima').textContent = m ? `Modificar ${m.nombre_materia_prima}` : 'Registrar Materia Prima';
}

function editarMateriaPrima(id) { materiaPrimaEnEdicionId = id; irAHashCompras('registrar-materia-prima'); }

function guardarMateriaPrima() {
    const nombre = valor('mpn-nombre').trim();
    const marcas = [...document.querySelectorAll('#mpn-marcas input:checked')].map(i => Number(i.value));
    const proveedores = [...document.querySelectorAll('#mpn-proveedores input:checked')].map(i => i.value);
    const factor = Number(valor('mpn-factor')), minimo = Number(valor('mpn-stock-minimo')), maximo = Number(valor('mpn-stock-maximo')), actual = Number(valor('mpn-stock-actual')) || 0;
    if (!nombre) return alert('Ingresá el nombre de la materia prima.');
    if (listaMateriasPrimas.some(m => m.id_materia_prima !== materiaPrimaEnEdicionId && normalizarTexto(m.nombre_materia_prima) === normalizarTexto(nombre))) return alert('Ya existe una materia prima con ese nombre.');
    if (!valor('mpn-tipo') || !valor('mpn-unidad')) return alert('Elegí el tipo y la unidad de medida.');
    if (!(factor > 0)) return alert('El factor de conversión debe ser mayor a cero.');
    if (minimo < 0 || maximo < minimo) return alert('El stock máximo debe ser mayor o igual al mínimo.');
    if (!marcas.length) return alert('Elegí al menos una marca.');
    const datos = { nombre_materia_prima: nombre, descripcion: valor('mpn-descripcion').trim(), id_tipo_materia_prima: Number(valor('mpn-tipo')), id_unidad_medida: Number(valor('mpn-unidad')),
        factor_conversion: factor, stock_minimo: minimo, stock_maximo: maximo, tiene_vencimiento: document.getElementById('mpn-tiene-vencimiento').checked,
        estado_activa: document.getElementById('mpn-estado').checked, marcas, proveedores };
    if (materiaPrimaEnEdicionId) Object.assign(listaMateriasPrimas.find(m => m.id_materia_prima === materiaPrimaEnEdicionId), datos);
    else {
        const nueva = new MateriaPrima(numMateriaPrimaContador++, datos.id_unidad_medida, datos.id_tipo_materia_prima, marcas, nombre, datos.descripcion, datos.estado_activa, factor, actual, minimo, maximo, datos.tiene_vencimiento, proveedores);
        listaMateriasPrimas.push(nueva);
    }
    guardarDatos();
    alert(`Materia prima "${nombre}" ${materiaPrimaEnEdicionId ? 'modificada' : 'registrada'}.`);
    volverAMateriasPrimas();
}

// Baja lógica: una materia prima inactiva no se ofrece en órdenes nuevas ni en recetas, pero se conserva en el historial.
function cambiarEstadoMateriaPrima(id) {
    const m = listaMateriasPrimas.find(x => x.id_materia_prima === id);
    if (!m) return;
    if (m.estado_activa && listaDetallesReceta.some(d => d.id_materia_prima === id && listaRecetas.find(r => r.id_receta === d.id_receta)?.estado_activa)
        && !confirm('La materia prima se usa en recetas activas. ¿Darla de baja igual?')) return;
    m.estado_activa = !m.estado_activa;
    guardarDatos();
    renderizarTablaMateriasPrimas();
}

function renderizarTablaMateriasPrimas() {
    const selTipo = document.getElementById('mp-filtro-tipo');
    if (!selTipo.options.length) selTipo.innerHTML = '<option value="">Todos</option>' + dbTiposMateriaPrima.map(t => `<option value="${t.id_tipo_materia_prima}">${t.nombre}</option>`).join('');
    const set = (id, n) => document.getElementById(id).textContent = n;
    set('kpi-mp-total', listaMateriasPrimas.length);
    set('kpi-mp-activas', listaMateriasPrimas.filter(m => m.estado_activa).length);
    set('kpi-mp-stock-bajo', listaMateriasPrimas.filter(m => m.estado_activa && m.stock_actual < m.stock_minimo).length);
    set('kpi-mp-con-vencimiento', listaMateriasPrimas.filter(m => m.tiene_vencimiento).length);
    const termino = textoBuscado('mp'), tipo = Number(valor('mp-filtro-tipo')), estado = valor('mp-filtro-estado');
    const filas = listaMateriasPrimas.filter(m =>
        (!termino || normalizarTexto(`${m.id_materia_prima} ${m.nombre_materia_prima} ${nombresMarcasMateriaPrima(m)}`).includes(termino)) &&
        (!tipo || m.id_tipo_materia_prima === tipo) && (!estado || (estado === 'activa') === m.estado_activa));
    document.getElementById('tabla-materias-primas').innerHTML = filas.length ? filas.map(m => `<tr class="hover:bg-slate-50 ${m.estado_activa ? '' : 'opacity-60'}">
        <td class="px-5 py-3 font-semibold text-slate-500 whitespace-nowrap">${formatearIdentificador('MP', String(m.id_materia_prima).padStart(4, '0'))}</td>
        <td class="px-5 py-3 font-semibold text-slate-800">${m.nombre_materia_prima}</td>
        <td class="px-5 py-3 text-slate-600">${nombreTipoMateriaPrima(m.id_tipo_materia_prima)}</td>
        <td class="px-5 py-3 text-slate-600">${nombresMarcasMateriaPrima(m)}</td>
        <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${nombreUnidadMedida(m.id_unidad_medida)}</td>
        <td class="px-5 py-3 text-right text-slate-500">${m.factor_conversion}</td>
        <td class="px-5 py-3 text-right ${m.stock_actual < m.stock_minimo ? 'text-red-600 font-semibold' : 'text-slate-700'}">${m.stock_actual}</td>
        <td class="px-5 py-3 text-right text-slate-500">${m.stock_minimo}</td>
        <td class="px-5 py-3 text-right text-slate-500">${m.stock_maximo}</td>
        <td class="px-5 py-3 text-center text-slate-500">${m.tiene_vencimiento ? 'Sí' : 'No'}</td>
        <td class="px-5 py-3 text-xs text-slate-600">${listaProveedores.filter(p => m.proveedores.includes(p.numero_documento)).map(p => p.nombreMostrado).join(', ') || '-'}</td>
        <td class="px-5 py-3 text-center">${badge(m.estado_activa ? 'Activa' : 'Inactiva', m.estado_activa ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600')}</td>
        <td class="px-5 py-3 text-center whitespace-nowrap">${botonAccion(`editarMateriaPrima(${m.id_materia_prima})`, 'pencil', 'Modificar', 'text-amber-600 hover:bg-amber-50')}${botonAccion(`cambiarEstadoMateriaPrima(${m.id_materia_prima})`, m.estado_activa ? 'power-off' : 'power', m.estado_activa ? 'Dar de baja' : 'Activar')}</td></tr>`).join('')
        : filaVacia(13, 'No se encontraron materias primas con ese criterio.');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// INICIALIZACIÓN
// ==========================================
function initPaginaCompras() {
    window.addEventListener('hashchange', irASubvistaDesdeHashCompras);
    irASubvistaDesdeHashCompras();
}
