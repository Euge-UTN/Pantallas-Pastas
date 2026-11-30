// ==========================================
// MÓDULO DE PRODUCCIÓN (modelo v5)
// Orden de producción con varios productos (receta activa de cada uno) -> nota de pedido de materia prima con la
// reserva -> inicio con el consumo real por producto -> suspensión/reanudación -> cierre con lote y costo real.
// Estados (State): Planificada, Con faltantes, Reservada, En proceso, Suspendida, Finalizada, Cancelada.
// ==========================================
const SUBVISTAS_PRODUCCION = [
    'historial', 'nueva-orden', 'detalle-orden', 'inicio-orden', 'cierre-orden', 'notas-pedido',
    'productos', 'registrar-producto',
    'recetas', 'registrar-receta',
    'maquinaria', 'registrar-maquinaria', 'historial-maquina'
];
let itemsOrdenProduccion = [];
let ordenDetalleActualId = null;
let ordenEnEjecucionId = null;

function formatearFechaLatina(fechaStr) {
    if (!fechaStr) return '-';
    const partes = fechaStr.split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : fechaStr;
}

function mostrarSubvistaProduccion(subvista) {
    SUBVISTAS_PRODUCCION.forEach(v => document.getElementById(`vista-${v}`)?.classList.add('hidden'));
    document.getElementById(`vista-${subvista}`)?.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function irASubvistaDesdeHashProduccion() {
    const hash = (window.location.hash || '').replace('#', '') || 'historial';
    if (hash === 'nueva-orden') { resetFormularioNuevaOrden(); mostrarSubvistaProduccion('nueva-orden'); }
    else if (hash === 'notas-pedido') { renderizarNotasPedido(); mostrarSubvistaProduccion('notas-pedido'); }
    else if (hash === 'productos') { renderizarTablaProductos(); mostrarSubvistaProduccion('productos'); }
    else if (hash === 'registrar-producto') { if (!productoEnEdicionId) resetFormularioProducto(); mostrarSubvistaProduccion('registrar-producto'); }
    else if (hash === 'recetas') { renderizarTablaRecetas(); mostrarSubvistaProduccion('recetas'); }
    else if (hash === 'registrar-receta') { if (!recetaEnEdicionId) resetFormularioReceta(); mostrarSubvistaProduccion('registrar-receta'); }
    else if (hash === 'maquinaria' && typeof renderizarTablaMaquinaria === 'function') { renderizarTablaMaquinaria(); mostrarSubvistaProduccion('maquinaria'); }
    else if (hash === 'registrar-maquinaria' && typeof resetFormularioMaquinaria === 'function') { if (!maquinariaEnEdicionId) resetFormularioMaquinaria(); mostrarSubvistaProduccion('registrar-maquinaria'); }
    else { renderizarStockUI(); renderizarHistorialProduccion(); mostrarSubvistaProduccion('historial'); }
}

function irAHashProduccion(hash) {
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
    else irASubvistaDesdeHashProduccion();
}
function irANuevaOrdenProduccion() { irAHashProduccion('nueva-orden'); }
function volverAlHistorialProduccion() { irAHashProduccion('historial'); }

// ---------- Utilidades ----------
const idOP = id => formatearIdentificador('OP', id);
const idNP = id => formatearIdentificador('NP', String(id).padStart(4, '0'));
const nombreProductoId = id => listaProductos.find(p => p.id_producto === id)?.nombre || '-';
const unidadProductoId = id => { const p = listaProductos.find(x => x.id_producto === id); return p ? abreviaturaUnidadMedida(p.id_unidad_medida) : ''; };
const nombreMateriaPrimaId = id => listaMateriasPrimas.find(m => m.id_materia_prima === id)?.nombre_materia_prima || '-';
const unidadMateriaPrimaId = id => { const m = listaMateriasPrimas.find(x => x.id_materia_prima === id); return m ? abreviaturaUnidadMedida(m.id_unidad_medida) : ''; };
const badgeEstadoOP = e => `<span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${COLOR_ESTADO_ORDEN_PRODUCCION[e] || 'bg-slate-100 text-slate-600'}">${e}</span>`;
const badgeEstadoNota = e => `<span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${COLOR_ESTADO_PEDIDO_MATERIA_PRIMA[e] || 'bg-slate-100 text-slate-600'}">${e}</span>`;
const notaDeOrden = o => listaPedidosMateriaPrima.find(p => p.id_pedido_materia_prima && p.id_orden_produccion === o.id_orden_produccion) || null;
const hoyProd = () => new Date().toISOString().slice(0, 10);
const horaProd = () => new Date().toTimeString().slice(0, 5);
const stockBajoMateriaPrima = mp => mp.stock_actual <= mp.stock_minimo;

function renderizarStockUI() {
    const grid = document.getElementById('grid-stock-materia-prima');
    if (!grid) return;
    grid.innerHTML = listaMateriasPrimas.filter(mp => mp.estado_activa).map(mp => {
        const reservado = stockReservadoMateriaPrima(mp.id_materia_prima);
        const bajo = stockBajoMateriaPrima(mp);
        return `<div class="bg-white border border-slate-200 rounded-xl p-4">
            <p class="text-xs text-slate-400">${mp.nombre_materia_prima}</p>
            <p class="text-xl font-bold ${bajo ? 'text-red-600' : 'text-slate-900'}">${formatearCantidad(mp.stock_actual)} <span class="text-xs font-normal text-slate-400">${abreviaturaUnidadMedida(mp.id_unidad_medida)}</span></p>
            <p class="text-[11px] text-slate-500">Reservado ${formatearCantidad(reservado)} · libre ${formatearCantidad(Math.max(0, mp.stock_actual - reservado))}</p>
            ${bajo ? '<span class="text-[10px] font-semibold text-red-500">Stock bajo</span>' : ''}</div>`;
    }).join('');
}

function inicializarEmpleadoLogueado() {
    const input = document.getElementById('prod-empleado');
    if (input) input.value = (typeof usuarioInternoActual !== 'undefined' && usuarioInternoActual?.nombre) || 'Carlos Gómez';
}

// ==========================================
// REGISTRAR ORDEN DE PRODUCCIÓN (varios productos; receta activa de cada uno)
// ==========================================
function productosConRecetaActiva() { return listaProductos.filter(p => p.estado_activo && recetaActivaDeProducto(p.id_producto)); }

function resetFormularioNuevaOrden() {
    itemsOrdenProduccion = [];
    inicializarEmpleadoLogueado();
    document.getElementById('prod-producto').innerHTML = '<option value="">Elegí el producto</option>' +
        productosConRecetaActiva().map(p => `<option value="${p.id_producto}">${p.nombre} (${recetaActivaDeProducto(p.id_producto).nombre_receta} v${recetaActivaDeProducto(p.id_producto).version})</option>`).join('');
    document.getElementById('prod-cantidad').value = '';
    document.getElementById('prod-observaciones').value = '';
    renderizarItemsOrdenProduccion();
}

function mostrarRecetaProductoOrden() {
    const id = Number(document.getElementById('prod-producto').value);
    const r = recetaActivaDeProducto(id);
    document.getElementById('prod-receta-info').textContent = r ? `Receta activa: ${r.nombre_receta} v${r.version} · rinde ${formatearCantidad(r.rendimiento_base)} ${unidadProductoId(id)} · vence a los ${r.dias_vencimiento} días` : '';
}

function agregarProductoOrden() {
    const id = Number(document.getElementById('prod-producto').value);
    const cantidad = Number(document.getElementById('prod-cantidad').value);
    if (!id) return alert('Elegí el producto.');
    if (!(cantidad > 0)) return alert('La cantidad planificada debe ser mayor a cero.');
    const existente = itemsOrdenProduccion.find(i => i.id_producto === id);
    if (existente) existente.cantidad_planificada = cantidad;
    else itemsOrdenProduccion.push({ id_producto: id, cantidad_planificada: cantidad });
    document.getElementById('prod-producto').value = '';
    document.getElementById('prod-cantidad').value = '';
    document.getElementById('prod-receta-info').textContent = '';
    renderizarItemsOrdenProduccion();
}
function quitarProductoOrden(id) { itemsOrdenProduccion = itemsOrdenProduccion.filter(i => i.id_producto !== id); renderizarItemsOrdenProduccion(); }

// Requerimiento por materia prima: DetalleReceta.cantidad × cantidadPlanificada / Receta.rendimientoBase (receta activa),
// sumando todos los productos de la orden.
function requerimientoMateriaPrima(items) {
    const mapa = new Map();
    items.forEach(i => {
        const r = recetaActivaDeProducto(i.id_producto);
        if (!r) return;
        r.detalle.forEach(d => mapa.set(d.id_materia_prima, +((mapa.get(d.id_materia_prima) || 0) + d.cantidad * i.cantidad_planificada / r.rendimiento_base).toFixed(3)));
    });
    return [...mapa.entries()].map(([id_materia_prima, cantidad_requerida]) => ({ id_materia_prima, cantidad_requerida }));
}
const stockLibreMateriaPrima = id => { const mp = listaMateriasPrimas.find(m => m.id_materia_prima === id); return mp ? Math.max(0, +(mp.stock_actual - stockReservadoMateriaPrima(id)).toFixed(3)) : 0; };

function renderizarItemsOrdenProduccion() {
    document.getElementById('tabla-productos-orden').innerHTML = itemsOrdenProduccion.length ? itemsOrdenProduccion.map(i => {
        const r = recetaActivaDeProducto(i.id_producto);
        return `<tr><td class="p-3 font-medium">${nombreProductoId(i.id_producto)}</td><td class="p-3 text-slate-500">${r ? `${r.nombre_receta} v${r.version}` : '-'}</td>
            <td class="p-3 text-center">${formatearCantidad(i.cantidad_planificada)} ${unidadProductoId(i.id_producto)}</td>
            <td class="p-3 text-center"><button type="button" onclick="quitarProductoOrden(${i.id_producto})" class="p-1.5 rounded-lg text-red-600 hover:bg-red-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td></tr>`;
    }).join('') : '<tr><td colspan="4" class="p-4 text-center text-slate-400 text-xs">Agregá los productos a producir.</td></tr>';
    const req = requerimientoMateriaPrima(itemsOrdenProduccion);
    let faltantes = 0;
    document.getElementById('tabla-requerimiento-mp').innerHTML = req.length ? req.map(d => {
        const libre = stockLibreMateriaPrima(d.id_materia_prima);
        const falta = d.cantidad_requerida > libre;
        if (falta) faltantes++;
        return `<tr><td class="p-3">${nombreMateriaPrimaId(d.id_materia_prima)}</td><td class="p-3 text-center">${formatearCantidad(d.cantidad_requerida)} ${unidadMateriaPrimaId(d.id_materia_prima)}</td>
            <td class="p-3 text-center text-slate-500">${formatearCantidad(libre)}</td>
            <td class="p-3 text-center"><span class="text-xs px-2 py-0.5 rounded-full ${falta ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}">${falta ? `Faltan ${formatearCantidad(+(d.cantidad_requerida - libre).toFixed(3))}` : 'Se reserva'}</span></td></tr>`;
    }).join('') : '<tr><td colspan="4" class="p-4 text-center text-slate-400 text-xs">Se calcula con la receta activa de cada producto.</td></tr>';
    document.getElementById('prod-aviso-faltantes').classList.toggle('hidden', !faltantes);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Registrar OP «include» Registrar pedido de materia prima: la orden nace Planificada; la nota de pedido guarda lo
// requerido, lo disponible y lo reservado, y la orden pasa a Reservada o a Con faltantes.
function registrarOrdenProduccion() {
    if (!itemsOrdenProduccion.length) return alert('Agregá al menos un producto.');
    if (itemsOrdenProduccion.some(i => !recetaActivaDeProducto(i.id_producto))) return alert('Cada producto debe tener una receta activa.');
    const orden = {
        id_orden_produccion: numOrdenProduccionContador++, id_empleado: document.getElementById('prod-empleado').value,
        estado: 'Planificada', fecha_emision: hoyProd(), hora_emision: horaProd(), fecha_inicio: '', hora_inicio: '', fecha_fin: '', hora_fin: '',
        numero_lote: null, observaciones: document.getElementById('prod-observaciones').value.trim(),
        detalle: itemsOrdenProduccion.map(i => ({ id_producto: i.id_producto, cantidad_planificada: i.cantidad_planificada, cantidad_producida_real: null, fecha_vencimiento: null, consumo: [] }))
    };
    const detalleNota = requerimientoMateriaPrima(itemsOrdenProduccion).map(d => {
        const libre = stockLibreMateriaPrima(d.id_materia_prima);
        return { id_materia_prima: d.id_materia_prima, cantidad_requerida: d.cantidad_requerida, cantidad_disponible: libre, cantidad_reservada: Math.min(libre, d.cantidad_requerida) };
    });
    const completa = detalleNota.every(d => d.cantidad_reservada >= d.cantidad_requerida);
    const nota = { id_pedido_materia_prima: numPedidoMateriaPrimaContador++, id_orden_produccion: orden.id_orden_produccion,
        estado: completa ? 'Reservado' : 'Con faltantes', fecha_emision: orden.fecha_emision, hora_emision: orden.hora_emision,
        fecha_pedido: orden.fecha_emision, hora_pedido: orden.hora_emision, observaciones: '', detalle: detalleNota };
    orden.estado = completa ? 'Reservada' : 'Con faltantes';
    listaOrdenesProduccion.unshift(orden);
    listaPedidosMateriaPrima.unshift(nota);
    guardarDatos();
    if (completa) {
        alert(`Orden ${idOP(orden.id_orden_produccion)} registrada. Se reservó toda la materia prima (nota de pedido ${idNP(nota.id_pedido_materia_prima)}): la orden quedó Reservada.`);
        return verDetalleOrdenProduccion(orden.id_orden_produccion);
    }
    if (confirm(`Orden ${idOP(orden.id_orden_produccion)} registrada con faltantes (nota de pedido ${idNP(nota.id_pedido_materia_prima)}). ¿Ir a Compras para registrar los presupuestos de los proveedores?`)) {
        sessionStorage.setItem('notaPedidoMPId', nota.id_pedido_materia_prima);
        window.location.href = 'compras.html#registrar-presupuesto';
        return;
    }
    verDetalleOrdenProduccion(orden.id_orden_produccion);
}

// ==========================================
// LISTADO DE ÓRDENES
// ==========================================
function renderizarHistorialProduccion() {
    const set = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
    set('kpi-prod-activas', listaOrdenesProduccion.filter(o => ['Planificada', 'Con faltantes', 'Reservada', 'En proceso', 'Suspendida'].includes(o.estado)).length);
    set('kpi-prod-faltantes', listaOrdenesProduccion.filter(o => o.estado === 'Con faltantes').length);
    set('kpi-prod-en-proceso', listaOrdenesProduccion.filter(o => o.estado === 'En proceso' || o.estado === 'Suspendida').length);
    set('kpi-prod-finalizadas', listaOrdenesProduccion.filter(o => o.estado === 'Finalizada').length);
    const termino = normalizarTexto(document.getElementById('prod-buscar')?.value || '').trim();
    const estado = document.getElementById('prod-filtro-estado')?.value || '';
    const desde = document.getElementById('prod-desde')?.value || '', hasta = document.getElementById('prod-hasta')?.value || '';
    const filas = listaOrdenesProduccion.filter(o =>
        (!termino || normalizarTexto(`${idOP(o.id_orden_produccion)} ${o.id_orden_produccion} ${o.id_empleado} ${o.numero_lote || ''} ${o.detalle.map(d => nombreProductoId(d.id_producto)).join(' ')}`).includes(termino)) &&
        (!estado || o.estado === estado) && coincideRangoFecha(desde, hasta, o.fecha_emision));
    document.getElementById('tabla-historial-produccion').innerHTML = filas.length ? filas.map(o => {
        const nota = notaDeOrden(o);
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idOP(o.id_orden_produccion)}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(o.fecha_emision)}</td>
            <td class="px-5 py-3 text-xs text-slate-600">${o.detalle.map(d => `${formatearCantidad(d.cantidad_planificada)} ${unidadProductoId(d.id_producto)} ${nombreProductoId(d.id_producto)}`).join('<br>')}</td>
            <td class="px-5 py-3 text-slate-600">${o.id_empleado}</td>
            <td class="px-5 py-3 whitespace-nowrap">${nota ? `${idNP(nota.id_pedido_materia_prima)} ${badgeEstadoNota(nota.estado)}` : '-'}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${o.numero_lote ? `LOTE-${o.numero_lote}` : '-'}</td>
            <td class="px-5 py-3 text-center">${badgeEstadoOP(o.estado)}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap"><button type="button" onclick="verDetalleOrdenProduccion(${o.id_orden_produccion})" title="Ver orden" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><i data-lucide="eye" class="w-4 h-4"></i></button></td></tr>`;
    }).join('') : '<tr><td colspan="8" class="px-5 py-8 text-center text-slate-400">No hay órdenes para los filtros aplicados.</td></tr>';
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// DETALLE DE LA ORDEN Y ACCIONES DEL CICLO DE VIDA
// ==========================================
function verDetalleOrdenProduccion(id) {
    ordenDetalleActualId = id;
    renderizarDetalleOrdenProduccion();
    mostrarSubvistaProduccion('detalle-orden');
}
function volverDesdeDetalleOrden() { volverAlHistorialProduccion(); }

function costoRealProducto(d) {
    if (!d.cantidad_producida_real) return null;
    return d.consumo.reduce((a, c) => a + c.cantidad_real * c.costo_unitario, 0) / d.cantidad_producida_real;
}

function renderizarDetalleOrdenProduccion() {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === ordenDetalleActualId);
    if (!o) return;
    const nota = notaDeOrden(o);
    const acciones = [];
    if (o.estado === 'Reservada') acciones.push(`<button type="button" onclick="irAInicioOrden(${o.id_orden_produccion})" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="play" class="w-4 h-4"></i>Registrar inicio</button>`);
    if (o.estado === 'En proceso') acciones.push(`<button type="button" onclick="suspenderOrdenProduccion(${o.id_orden_produccion})" class="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="pause" class="w-4 h-4"></i>Registrar suspensión</button>`,
        `<button type="button" onclick="irACierreOrden(${o.id_orden_produccion})" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="check-circle" class="w-4 h-4"></i>Registrar cierre</button>`);
    if (o.estado === 'Suspendida') acciones.push(`<button type="button" onclick="reanudarOrdenProduccion(${o.id_orden_produccion})" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="play" class="w-4 h-4"></i>Reanudar</button>`);
    if (['Planificada', 'Con faltantes', 'Reservada'].includes(o.estado)) acciones.push(`<button type="button" onclick="cancelarOrdenProduccion(${o.id_orden_produccion})" class="bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="x-circle" class="w-4 h-4"></i>Registrar cancelación</button>`);
    if (o.estado === 'Con faltantes' && nota) acciones.push(`<button type="button" onclick="irAComprasDesdeNota(${nota.id_pedido_materia_prima})" class="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2"><i data-lucide="shopping-basket" class="w-4 h-4"></i>Pedir presupuestos</button>`);
    const campo = (e, v) => `<div><p class="text-[11px] font-bold text-slate-400 uppercase">${e}</p><p class="text-sm text-slate-800">${v}</p></div>`;
    document.getElementById('area-detalle-orden').innerHTML = `
        <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 border-b border-slate-200 pb-4">
            <div><h2 class="text-2xl font-bold text-slate-900">${idOP(o.id_orden_produccion)}</h2><p class="text-xs text-slate-500">Emitida el ${formatearFechaLatina(o.fecha_emision)} ${o.hora_emision} · ${o.id_empleado}</p></div>
            <div>${badgeEstadoOP(o.estado)}</div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
            ${campo('Inicio', o.fecha_inicio ? `${formatearFechaLatina(o.fecha_inicio)} ${o.hora_inicio}` : '-')}
            ${campo('Fin', o.fecha_fin ? `${formatearFechaLatina(o.fecha_fin)} ${o.hora_fin}` : '-')}
            ${campo('N° de lote', o.numero_lote ? `LOTE-${o.numero_lote}` : 'Se asigna al cerrar')}
            ${campo('Nota de pedido', nota ? `${idNP(nota.id_pedido_materia_prima)} · ${nota.estado}` : '-')}
        </div>
        ${o.observaciones ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${o.observaciones}</p>` : ''}
        <div>
            <h3 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Productos</h3>
            <table class="w-full text-sm text-left border border-slate-200 rounded-lg overflow-hidden"><thead class="bg-slate-100 text-xs text-slate-600 uppercase"><tr><th class="p-3">Producto</th><th class="p-3 text-center">Planificado</th><th class="p-3 text-center">Producido</th><th class="p-3 text-center">Vencimiento</th><th class="p-3 text-right">Costo unitario real</th></tr></thead>
            <tbody class="divide-y divide-slate-100">${o.detalle.map(d => { const costo = costoRealProducto(d); return `<tr><td class="p-3 font-medium">${nombreProductoId(d.id_producto)}</td><td class="p-3 text-center">${formatearCantidad(d.cantidad_planificada)} ${unidadProductoId(d.id_producto)}</td><td class="p-3 text-center">${d.cantidad_producida_real != null ? formatearCantidad(d.cantidad_producida_real) : '-'}</td><td class="p-3 text-center">${formatearFechaLatina(d.fecha_vencimiento)}</td><td class="p-3 text-right">${costo != null ? `$ ${Math.round(costo).toLocaleString()}` : '-'}</td></tr>`; }).join('')}</tbody></table>
        </div>
        ${o.detalle.some(d => d.consumo.length) ? `<div>
            <h3 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Consumo real de materia prima (por producto)</h3>
            <table class="w-full text-sm text-left border border-slate-200 rounded-lg overflow-hidden"><thead class="bg-slate-100 text-xs text-slate-600 uppercase"><tr><th class="p-3">Producto</th><th class="p-3">Materia prima</th><th class="p-3 text-center">Cantidad real</th><th class="p-3 text-right">Costo unitario</th><th class="p-3 text-right">Costo</th></tr></thead>
            <tbody class="divide-y divide-slate-100">${o.detalle.flatMap(d => d.consumo.map(c => `<tr><td class="p-3 text-slate-600">${nombreProductoId(d.id_producto)}</td><td class="p-3">${nombreMateriaPrimaId(c.id_materia_prima)}</td><td class="p-3 text-center">${formatearCantidad(c.cantidad_real)} ${unidadMateriaPrimaId(c.id_materia_prima)}</td><td class="p-3 text-right">$ ${c.costo_unitario.toLocaleString()}</td><td class="p-3 text-right">$ ${Math.round(c.cantidad_real * c.costo_unitario).toLocaleString()}</td></tr>`)).join('')}</tbody></table></div>` : ''}
        ${nota ? `<div>
            <h3 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Nota de pedido de materia prima ${badgeEstadoNota(nota.estado)}</h3>
            ${tablaNotaPedido(nota)}</div>` : ''}
        <div class="no-print flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">${acciones.join('')}</div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function tablaNotaPedido(nota) {
    return `<table class="w-full text-sm text-left border border-slate-200 rounded-lg overflow-hidden"><thead class="bg-slate-100 text-xs text-slate-600 uppercase"><tr><th class="p-3">Materia prima</th><th class="p-3 text-center">Requerida</th><th class="p-3 text-center">Disponible</th><th class="p-3 text-center">Reservada</th><th class="p-3 text-center">Faltante</th></tr></thead>
        <tbody class="divide-y divide-slate-100">${nota.detalle.map(d => { const falt = Math.max(0, +(d.cantidad_requerida - d.cantidad_reservada).toFixed(3)); return `<tr><td class="p-3">${nombreMateriaPrimaId(d.id_materia_prima)}</td><td class="p-3 text-center">${formatearCantidad(d.cantidad_requerida)} ${unidadMateriaPrimaId(d.id_materia_prima)}</td><td class="p-3 text-center text-slate-500">${formatearCantidad(d.cantidad_disponible)}</td><td class="p-3 text-center">${formatearCantidad(d.cantidad_reservada)}</td><td class="p-3 text-center ${falt && ['Con faltantes'].includes(nota.estado) ? 'text-red-600 font-semibold' : 'text-slate-400'}">${formatearCantidad(falt)}</td></tr>`; }).join('')}</tbody></table>`;
}

function irAComprasDesdeNota(idNota) {
    sessionStorage.setItem('notaPedidoMPId', idNota);
    window.location.href = 'compras.html#registrar-presupuesto';
}

// Cancelación: solo antes de iniciar. La nota pasa a Cancelado (libera la reserva) y se reasignan faltantes de otras órdenes.
function cancelarOrdenProduccion(id) {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === id);
    if (!o || !['Planificada', 'Con faltantes', 'Reservada'].includes(o.estado)) return alert('Solo se puede cancelar una orden Planificada, Con faltantes o Reservada.');
    const motivo = (prompt(`Motivo de la cancelación de ${idOP(id)}:`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la cancelación.');
    o.estado = 'Cancelada';
    o.observaciones = [o.observaciones, `Cancelada: ${motivo}`].filter(Boolean).join(' · ');
    const nota = notaDeOrden(o);
    if (nota) nota.estado = 'Cancelado';
    reservarFaltantesNotasPedido();
    guardarDatos();
    renderizarDetalleOrdenProduccion();
}

// Suspensión (falla de una máquina) y reanudación: En proceso ⇄ Suspendida.
function suspenderOrdenProduccion(id) {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === id);
    if (!o || o.estado !== 'En proceso') return;
    const motivo = (prompt(`Motivo de la suspensión de ${idOP(id)} (por ejemplo, falla de una máquina):`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la suspensión.');
    o.estado = 'Suspendida';
    o.observaciones = [o.observaciones, `Suspendida el ${formatearFechaLatina(hoyProd())}: ${motivo}`].filter(Boolean).join(' · ');
    guardarDatos();
    renderizarDetalleOrdenProduccion();
}
function reanudarOrdenProduccion(id) {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === id);
    if (!o || o.estado !== 'Suspendida') return;
    o.estado = 'En proceso';
    o.observaciones = [o.observaciones, `Reanudada el ${formatearFechaLatina(hoyProd())}`].filter(Boolean).join(' · ');
    guardarDatos();
    renderizarDetalleOrdenProduccion();
}

// ==========================================
// REGISTRAR INICIO DE PRODUCCIÓN: consumo real por producto y materia prima, con su costo vigente.
// ==========================================
function irAInicioOrden(id) {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === id);
    if (!o || o.estado !== 'Reservada') return;
    ordenEnEjecucionId = id;
    document.getElementById('inicio-titulo').textContent = `Registrar inicio de ${idOP(id)}`;
    document.getElementById('inicio-fecha').value = hoyProd();
    document.getElementById('inicio-hora').value = horaProd();
    document.getElementById('inicio-consumos').innerHTML = o.detalle.map((d, i) => {
        const r = recetaActivaDeProducto(d.id_producto);
        const filas = (r ? r.detalle : []).map(dr => {
            const teorico = +(dr.cantidad * d.cantidad_planificada / r.rendimiento_base).toFixed(3);
            return `<tr><td class="p-2">${dr.nombre}</td><td class="p-2 text-center text-slate-500">${formatearCantidad(teorico)} ${unidadMateriaPrimaId(dr.id_materia_prima)}</td>
                <td class="p-2 text-center"><input type="number" min="0" step="any" value="${teorico}" data-producto="${i}" data-mp="${dr.id_materia_prima}" class="consumo-real w-24 border border-slate-300 rounded p-1 text-center text-sm"></td>
                <td class="p-2 text-right text-slate-600">$ ${ultimoPrecioCompraMateriaPrima(dr.id_materia_prima).toLocaleString()}</td></tr>`;
        }).join('');
        return `<div class="border border-slate-200 rounded-lg overflow-hidden"><p class="bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">${nombreProductoId(d.id_producto)} · ${formatearCantidad(d.cantidad_planificada)} ${unidadProductoId(d.id_producto)}</p>
            <table class="w-full text-sm"><thead class="text-xs text-slate-500 uppercase"><tr><th class="p-2 text-left">Materia prima</th><th class="p-2">Teórico</th><th class="p-2">Real (con mermas)</th><th class="p-2 text-right">Costo unitario</th></tr></thead><tbody>${filas}</tbody></table></div>`;
    }).join('');
    mostrarSubvistaProduccion('inicio-orden');
}

function confirmarInicioOrden() {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === ordenEnEjecucionId);
    if (!o || o.estado !== 'Reservada') return;
    const fecha = document.getElementById('inicio-fecha').value, hora = document.getElementById('inicio-hora').value;
    if (!fecha || !hora) return alert('Completá la fecha y la hora de inicio.');
    const entradas = [...document.querySelectorAll('#inicio-consumos .consumo-real')].map(inp => ({ producto: Number(inp.dataset.producto), id_materia_prima: Number(inp.dataset.mp), cantidad_real: Number(inp.value) }));
    if (entradas.some(e => !(e.cantidad_real >= 0) || isNaN(e.cantidad_real))) return alert('Las cantidades reales no pueden ser negativas.');
    // Control de stock: lo consumido sale de la reserva de la orden y, si hay mermas, del stock libre.
    const nota = notaDeOrden(o);
    const totales = new Map();
    entradas.forEach(e => totales.set(e.id_materia_prima, (totales.get(e.id_materia_prima) || 0) + e.cantidad_real));
    for (const [idMp, total] of totales) {
        const mp = listaMateriasPrimas.find(m => m.id_materia_prima === idMp);
        const disponible = mp.stock_actual - stockReservadoMateriaPrima(idMp, nota);
        if (total > disponible + 1e-9) return alert(`No alcanza el stock de ${mp.nombre_materia_prima}: se necesitan ${formatearCantidad(total)} y hay ${formatearCantidad(disponible)} disponibles.`);
    }
    entradas.forEach(e => o.detalle[e.producto].consumo.push({ id_materia_prima: e.id_materia_prima, cantidad_real: e.cantidad_real, costo_unitario: ultimoPrecioCompraMateriaPrima(e.id_materia_prima) }));
    totales.forEach((total, idMp) => { const mp = listaMateriasPrimas.find(m => m.id_materia_prima === idMp); mp.stock_actual = +(mp.stock_actual - total).toFixed(3); });
    if (nota) nota.estado = 'Consumido';
    Object.assign(o, { estado: 'En proceso', fecha_inicio: fecha, hora_inicio: hora });
    guardarDatos();
    alert(`Inicio registrado: ${idOP(o.id_orden_produccion)} está En proceso y se descontó el stock de materia prima.`);
    verDetalleOrdenProduccion(o.id_orden_produccion);
}

// ==========================================
// REGISTRAR CIERRE: unidades buenas, lote único automático, vencimiento = fin + días de la receta; se suma al stock.
// ==========================================
function irACierreOrden(id) {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === id);
    if (!o || o.estado !== 'En proceso') return;
    ordenEnEjecucionId = id;
    document.getElementById('cierre-titulo').textContent = `Registrar cierre de ${idOP(id)}`;
    document.getElementById('cierre-fecha').value = hoyProd();
    document.getElementById('cierre-hora').value = horaProd();
    document.getElementById('cierre-lote').textContent = `LOTE-${numLoteContador} (se asigna al confirmar)`;
    document.getElementById('cierre-productos').innerHTML = o.detalle.map((d, i) => `<tr>
        <td class="p-3 font-medium">${nombreProductoId(d.id_producto)}</td><td class="p-3 text-center">${formatearCantidad(d.cantidad_planificada)} ${unidadProductoId(d.id_producto)}</td>
        <td class="p-3 text-center"><input type="number" min="0" step="any" value="${d.cantidad_planificada}" data-producto="${i}" oninput="actualizarCostosCierre()" class="cierre-real w-24 border border-slate-300 rounded p-1 text-center text-sm"></td>
        <td class="p-3 text-center" id="cierre-venc-${i}">-</td><td class="p-3 text-right" id="cierre-costo-${i}">-</td></tr>`).join('');
    actualizarCostosCierre();
    mostrarSubvistaProduccion('cierre-orden');
}

function vencimientoDeProducto(idProducto, fechaFin) {
    const r = recetaActivaDeProducto(idProducto);
    if (!r || !fechaFin) return '';
    const f = new Date(fechaFin + 'T00:00:00');
    f.setDate(f.getDate() + Number(r.dias_vencimiento || 0));
    return f.toISOString().slice(0, 10);
}

function actualizarCostosCierre() {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === ordenEnEjecucionId);
    const fechaFin = document.getElementById('cierre-fecha').value;
    document.querySelectorAll('#cierre-productos .cierre-real').forEach(inp => {
        const i = Number(inp.dataset.producto), d = o.detalle[i], real = Number(inp.value);
        document.getElementById(`cierre-venc-${i}`).textContent = formatearFechaLatina(vencimientoDeProducto(d.id_producto, fechaFin));
        const costo = real > 0 ? d.consumo.reduce((a, c) => a + c.cantidad_real * c.costo_unitario, 0) / real : null;
        document.getElementById(`cierre-costo-${i}`).textContent = costo != null ? `$ ${Math.round(costo).toLocaleString()}` : '-';
    });
}

function confirmarCierreOrden() {
    const o = listaOrdenesProduccion.find(x => x.id_orden_produccion === ordenEnEjecucionId);
    if (!o || o.estado !== 'En proceso') return;
    const fecha = document.getElementById('cierre-fecha').value, hora = document.getElementById('cierre-hora').value;
    if (!fecha || !hora) return alert('Completá la fecha y la hora de fin.');
    if (`${fecha} ${hora}` < `${o.fecha_inicio} ${o.hora_inicio}`) return alert('El fin no puede ser anterior al inicio.');
    const reales = [...document.querySelectorAll('#cierre-productos .cierre-real')].map(inp => Number(inp.value));
    if (reales.some(r => !(r >= 0) || isNaN(r))) return alert('Las cantidades producidas no pueden ser negativas.');
    if (!reales.some(r => r > 0)) return alert('Ingresá las unidades producidas.');
    o.detalle.forEach((d, i) => {
        d.cantidad_producida_real = reales[i];
        d.fecha_vencimiento = vencimientoDeProducto(d.id_producto, fecha);
        const p = listaProductos.find(x => x.id_producto === d.id_producto);
        if (p) p.stock_actual = +(p.stock_actual + reales[i]).toFixed(3);
    });
    Object.assign(o, { estado: 'Finalizada', fecha_fin: fecha, hora_fin: hora, numero_lote: numLoteContador++ });
    guardarDatos();
    alert(`Orden ${idOP(o.id_orden_produccion)} finalizada con el lote LOTE-${o.numero_lote}. Se sumó la producción al stock de productos.`);
    verDetalleOrdenProduccion(o.id_orden_produccion);
}

// ==========================================
// NOTAS DE PEDIDO DE MATERIA PRIMA
// ==========================================
function renderizarNotasPedido() {
    const estado = document.getElementById('np-filtro-estado')?.value || '';
    const notas = listaPedidosMateriaPrima.filter(n => !estado || n.estado === estado);
    document.getElementById('tabla-notas-pedido').innerHTML = notas.length ? notas.map(n => {
        const falt = faltantesPedidoMateriaPrima(n);
        return `<tr class="hover:bg-slate-50 align-top">
            <td class="px-5 py-3 font-semibold text-slate-800 whitespace-nowrap">${idNP(n.id_pedido_materia_prima)}</td>
            <td class="px-5 py-3 whitespace-nowrap"><button type="button" onclick="verDetalleOrdenProduccion(${n.id_orden_produccion})" class="text-red-600 hover:underline">${idOP(n.id_orden_produccion)}</button></td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${formatearFechaLatina(n.fecha_emision)} ${n.hora_emision}</td>
            <td class="px-5 py-3 text-xs text-slate-600">${n.detalle.map(d => `${nombreMateriaPrimaId(d.id_materia_prima)}: ${formatearCantidad(d.cantidad_reservada)} / ${formatearCantidad(d.cantidad_requerida)} ${unidadMateriaPrimaId(d.id_materia_prima)}`).join('<br>')}</td>
            <td class="px-5 py-3 text-xs ${n.estado === 'Con faltantes' ? 'text-red-600 font-semibold' : 'text-slate-400'}">${n.estado === 'Con faltantes' ? falt.map(d => `${nombreMateriaPrimaId(d.id_materia_prima)}: ${formatearCantidad(d.faltante)}`).join('<br>') : '-'}</td>
            <td class="px-5 py-3 text-center">${badgeEstadoNota(n.estado)}</td>
            <td class="px-5 py-3 text-center whitespace-nowrap">${n.estado === 'Con faltantes' ? `<button type="button" onclick="irAComprasDesdeNota(${n.id_pedido_materia_prima})" title="Pedir presupuestos" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50"><i data-lucide="shopping-basket" class="w-4 h-4"></i></button>` : ''}</td></tr>`;
    }).join('') : '<tr><td colspan="7" class="px-5 py-8 text-center text-slate-400">No hay notas de pedido.</td></tr>';
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// MAQUINARIA (trasladado desde Mantenimiento: el catálogo de equipos vive en Producción;
// la vista "Historial por Máquina" sigue cruzando con listaOrdenesMantenimiento, que es global).
// ==========================================
let ordenListadoMaquinaria = { campo: '', direccion: '' };
let filtroEstadoMaquinariaListado = '';
let maquinariaEnEdicionId = null;

function ordenarListadoMaquinaria(campo) {
    ordenListadoMaquinaria.direccion = ordenListadoMaquinaria.campo === campo && ordenListadoMaquinaria.direccion === 'asc' ? 'desc' : 'asc';
    ordenListadoMaquinaria.campo = campo;
    renderizarTablaMaquinaria();
}

function elegirFiltroEstadoMaquinaria(estado) {
    filtroEstadoMaquinariaListado = estado;
    document.getElementById('pop-maq-estado')?.classList.add('hidden');
    renderizarTablaMaquinaria();
}

function filtrarListadoMaquinaria() { renderizarTablaMaquinaria(); }

function irAMaquinaria() {
    if (window.location.hash !== '#maquinaria') window.location.hash = 'maquinaria';
    else irASubvistaDesdeHashProduccion();
}

function irARegistrarMaquinaria() {
    maquinariaEnEdicionId = null;
    if (window.location.hash !== '#registrar-maquinaria') window.location.hash = 'registrar-maquinaria';
    else irASubvistaDesdeHashProduccion();
}

function volverAMaquinaria() {
    irAMaquinaria();
}

function poblarSelectMarcaMaquinaria() {
    const select = document.getElementById('maq-marca');
    if (!select || typeof dbMarcas === 'undefined') return;
    select.innerHTML = dbMarcas.map(m => `<option value="${m.id_marca}">${m.nombre}</option>`).join('');
}

function resetFormularioMaquinaria() {
    maquinariaEnEdicionId = null;
    document.getElementById('maq-nombre').value = '';
    poblarSelectMarcaMaquinaria();
    document.getElementById('maq-modelo').value = '';
    document.getElementById('maq-descripcion').value = '';
    document.getElementById('maq-fecha-adquisicion').value = '';
    document.getElementById('maq-unidad-tiempo').value = 'Horas';
    document.getElementById('maq-estado').value = 'Operativa';
    document.getElementById('titulo-registrar-maquinaria').innerText = 'Registrar Maquinaria';
}

function renderizarTablaMaquinaria() {
    const tbody = document.getElementById('tabla-maquinaria');
    if (!tbody) return;

    tbody.innerHTML = '';
    renderizarStatsMaquinaria();
    if (typeof listaMaquinaria === 'undefined' || !listaMaquinaria.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-slate-400">No hay maquinarias registradas.</td></tr>`;
        return;
    }

    const estadoSeleccionado = filtroEstadoMaquinariaListado;
    const filtrosColumna = {
        numero: normalizarTexto(document.getElementById('buscar-maq-numero')?.value || '').trim(),
        nombre: normalizarTexto(document.getElementById('buscar-maq-nombre')?.value || '').trim(),
        marca: normalizarTexto(document.getElementById('buscar-maq-marca')?.value || '').trim(),
        modelo: normalizarTexto(document.getElementById('buscar-maq-modelo')?.value || '').trim()
    };
    const fechaAdquisicion = document.getElementById('buscar-maq-fecha')?.value || '';
    let maquinarias = listaMaquinaria.filter(m => (!filtrosColumna.numero || normalizarTexto(`${formatearIdentificador("MAQ", m.id_maquinaria)}`).includes(filtrosColumna.numero)) && (!filtrosColumna.nombre || normalizarTexto(m.nombre).includes(filtrosColumna.nombre)) && (!filtrosColumna.marca || normalizarTexto(nombreMarca(m.id_marca)).includes(filtrosColumna.marca)) && (!filtrosColumna.modelo || normalizarTexto(m.modelo).includes(filtrosColumna.modelo)) && (!fechaAdquisicion || m.fecha_adquisicion === fechaAdquisicion) && (!estadoSeleccionado || m.estado === estadoSeleccionado));
    if (['nombre', 'marca', 'modelo'].includes(ordenListadoMaquinaria.campo)) {
        const campo = ordenListadoMaquinaria.campo;
        maquinarias.sort((a, b) => {
            const va = campo === 'nombre' ? a.nombre : campo === 'marca' ? nombreMarca(a.id_marca) : a.modelo;
            const vb = campo === 'nombre' ? b.nombre : campo === 'marca' ? nombreMarca(b.id_marca) : b.modelo;
            const cmp = typeof va === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''), 'es');
            return ordenListadoMaquinaria.direccion === 'asc' ? cmp : -cmp;
        });
    }
    maquinarias.forEach(m => {
        const idx = listaMaquinaria.indexOf(m);
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-6 py-3 font-semibold text-slate-500">${formatearIdentificador("MAQ", String(m.id_maquinaria).padStart(4, '0'))}</td>
            <td class="px-6 py-3 font-semibold text-slate-800">${m.nombre}</td>
            <td class="px-6 py-3 text-slate-600">${nombreMarca(m.id_marca)}</td>
            <td class="px-6 py-3 text-slate-600">${m.modelo || '-'}</td>
            <td class="px-6 py-3 text-slate-500">${m.descripcion || '-'}</td>
            <td class="px-6 py-3 text-slate-500">${m.id_unidad_tiempo || '-'}</td>
            <td class="px-6 py-3 whitespace-nowrap text-slate-600">${formatearFechaLatina(m.fecha_adquisicion)}</td>
            <td class="px-6 py-3 text-center">
                <span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${m.estado === 'Operativa' ? 'bg-emerald-100 text-emerald-800' : m.estado === 'En reparación' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}">${m.estado || 'Sin estado'}</span>
            </td>
            <td class="px-6 py-3 text-center whitespace-nowrap">
                <button type="button" onclick="editarMaquinaria(${idx})" title="Editar" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                <button type="button" onclick="verHistorialMaquina(${idx})" title="Ver historial de mantenimientos" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderizarStatsMaquinaria() {
    const maquinarias = typeof listaMaquinaria !== 'undefined' ? listaMaquinaria : [];
    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('kpi-maquinaria-total', maquinarias.length);
    set('kpi-maquinaria-operativa', maquinarias.filter(m => m.estado === 'Operativa').length);
    set('kpi-maquinaria-reparacion', maquinarias.filter(m => m.estado === 'En reparación').length);
    set('kpi-maquinaria-fuera-servicio', maquinarias.filter(m => m.estado === 'Fuera de servicio').length);
}

function verHistorialMaquina(idx) {
    const maquina = listaMaquinaria[idx];
    if (!maquina) return;
    document.getElementById('historial-maquina-titulo').innerText = `Listado de Mantenimientos - ${maquina.nombre}`;
    const ordenes = listaOrdenesMantenimiento.filter(o => o.detalle && o.detalle.some(d => d.id_maquinaria === maquina.id_maquinaria));
    const tbody = document.getElementById('tabla-historial-maquina');

    if (!ordenes.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-slate-400">Esta máquina no tiene mantenimientos registrados.</td></tr>`;
    } else {
        let html = '';
        ordenes.forEach(o => {
            const detMaq = o.detalle.find(d => d.id_maquinaria === maquina.id_maquinaria);
            const fIni = o.fecha_inicio || o.fecha_emision || o.fecha || '2026-10-15';
            const fFin = o.fecha_fin || o.fecha_emision || o.fecha || '2026-10-15';
            const hIni = o.hora_inicio || o.hora_emision || '08:00';
            const hFin = o.hora_fin || '12:00';

            const periodoStr = `${formatearFechaLatina(fIni)} ${hIni} - ${formatearFechaLatina(fFin)} ${hFin}`;
            html += `
                <tr class="hover:bg-slate-50 border-b border-slate-100">
                    <td class="px-6 py-3 font-semibold text-slate-800 whitespace-nowrap">${formatearIdentificador("MANT", String(o.id_orden_mantenimiento).padStart(4, '0'))}</td>
                    <td class="px-6 py-3"><span class="text-xs px-2.5 py-0.5 rounded-full whitespace-nowrap ${o.id_tipo_mantenimiento === 'Preventivo' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}">${o.id_tipo_mantenimiento}</span></td>
                    <td class="px-6 py-3 text-slate-600 whitespace-nowrap">${periodoStr}</td>
                    <td class="px-6 py-3 text-slate-600">${detMaq ? detMaq.tareas_realizadas : '-'}</td>
                    <td class="px-6 py-3 text-slate-600 whitespace-nowrap">${detMaq && detMaq.fecha_proximo_mantenimiento ? formatearFechaLatina(detMaq.fecha_proximo_mantenimiento) : '-'}</td>
                </tr>`;
        });
        tbody.innerHTML = html;
    }
    mostrarSubvistaProduccion('historial-maquina');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function volverDesdeHistorialMaquina() {
    irAMaquinaria();
}

function editarMaquinaria(idx) {
    const m = listaMaquinaria[idx];
    if (!m) return;
    maquinariaEnEdicionId = m.id_maquinaria;
    poblarSelectMarcaMaquinaria();
    document.getElementById('maq-nombre').value = m.nombre;
    document.getElementById('maq-marca').value = m.id_marca || '';
    document.getElementById('maq-modelo').value = m.modelo || '';
    document.getElementById('maq-descripcion').value = m.descripcion || '';
    document.getElementById('maq-fecha-adquisicion').value = m.fecha_adquisicion || '';
    document.getElementById('maq-unidad-tiempo').value = m.id_unidad_tiempo || 'Horas';
    document.getElementById('maq-estado').value = m.estado || 'Operativa';
    document.getElementById('titulo-registrar-maquinaria').innerText = `Editar ${formatearIdentificador("MAQ", String(m.id_maquinaria).padStart(4, '0'))}`;
    if (window.location.hash !== '#registrar-maquinaria') window.location.hash = 'registrar-maquinaria';
    else mostrarSubvistaProduccion('registrar-maquinaria');
}

function guardarMaquinaria() {
    const nombre = document.getElementById('maq-nombre').value.trim();
    const idMarca = parseInt(document.getElementById('maq-marca').value);
    const modelo = document.getElementById('maq-modelo').value.trim();
    const descripcion = document.getElementById('maq-descripcion').value.trim();
    const fechaAdquisicion = document.getElementById('maq-fecha-adquisicion').value;
    const unidadTiempo = document.getElementById('maq-unidad-tiempo').value;
    const estado = document.getElementById('maq-estado').value;

    if (!nombre) return alert('Ingrese el nombre de la máquina.');
    if (!idMarca) return alert('Seleccione la marca.');
    if (!modelo) return alert('Ingrese el modelo.');
    if (!fechaAdquisicion) return alert('Seleccione la fecha de adquisición.');
    if (!estado) return alert('Seleccione el estado de la maquinaria.');

    if (maquinariaEnEdicionId) {
        const m = listaMaquinaria.find(x => x.id_maquinaria === maquinariaEnEdicionId);
        Object.assign(m, { nombre, descripcion: descripcion || 'Sin descripción', fecha_adquisicion: fechaAdquisicion, id_unidad_tiempo: unidadTiempo, estado, id_marca: idMarca, modelo });
        guardarDatos();
        alert(`¡Máquina "${nombre}" actualizada con éxito!`);
    } else {
        const idNueva = numMaquinariaContador++;
        listaMaquinaria.push(new Maquinaria(idNueva, nombre, descripcion || 'Sin descripción', fechaAdquisicion, unidadTiempo, estado, idMarca, modelo));
        guardarDatos();
        alert(`¡Máquina "${nombre}" registrada con éxito!`);
    }
    irAMaquinaria();
}

// ==========================================
// PRODUCTOS (catálogo propio de Producción, independiente del catálogo que usa Ventas para vender)
// ==========================================
let ordenListadoProductos = { campo: '', direccion: '' };
let filtroSubtipoProductoListado = '';
let filtroEstadoProductoListado = '';
let productoEnEdicionId = null;

function irAProductos() {
    if (window.location.hash !== '#productos') window.location.hash = 'productos';
    else irASubvistaDesdeHashProduccion();
}
function irARegistrarProducto() {
    productoEnEdicionId = null;
    if (window.location.hash !== '#registrar-producto') window.location.hash = 'registrar-producto';
    else irASubvistaDesdeHashProduccion();
}
function volverAProductos() {
    irAProductos();
}

function ordenarListadoProductos(campo) {
    ordenListadoProductos.direccion = ordenListadoProductos.campo === campo && ordenListadoProductos.direccion === 'asc' ? 'desc' : 'asc';
    ordenListadoProductos.campo = campo;
    renderizarTablaProductos();
}

function elegirFiltroEstadoProducto(valor) {
    filtroEstadoProductoListado = valor;
    document.getElementById('pop-productos-estado')?.classList.add('hidden');
    renderizarTablaProductos();
}

function elegirFiltroSubtipoProducto(id) {
    filtroSubtipoProductoListado = id;
    document.getElementById('pop-productos-subtipo')?.classList.add('hidden');
    renderizarTablaProductos();
}

function poblarPopoverSubtipoProducto() {
    const cont = document.getElementById('pop-productos-subtipo');
    if (!cont || cont.children.length) return;
    cont.innerHTML = `<button type="button" onclick="elegirFiltroSubtipoProducto('')" class="block w-full text-left px-2 py-1 text-xs hover:bg-slate-100">Todos</button>` +
        dbSubtiposProducto.map(s => `<button type="button" onclick="elegirFiltroSubtipoProducto(${s.id_subtipo_producto})" class="block w-full text-left px-2 py-1 text-xs hover:bg-slate-100">${s.tipo} - ${s.subtipo}</button>`).join('');
}

function resetFormularioProducto() {
    productoEnEdicionId = null;
    document.getElementById('prodn-nombre').value = '';
    poblarSelectTipoProducto('prodn-tipo');
    poblarSelectSubtipoProductoCascada('prodn-tipo', 'prodn-subtipo');
    poblarSelectUnidadMedida('prodn-unidad');
    document.getElementById('prodn-precio').value = '';
    document.getElementById('prodn-estado').value = 'true';
    document.getElementById('prodn-stock-actual').value = 0;
    document.getElementById('prodn-stock-minimo').value = 0;
    document.getElementById('prodn-descripcion').value = '';
    document.getElementById('titulo-registrar-producto').innerText = 'Registrar Producto';
}

function renderizarTablaProductos() {
    const tbody = document.getElementById('tabla-productos');
    if (!tbody) return;
    poblarPopoverSubtipoProducto();

    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('kpi-productos-total', listaProductos.length);
    set('kpi-productos-activos', listaProductos.filter(p => p.estado_activo).length);
    set('kpi-productos-inactivos', listaProductos.filter(p => !p.estado_activo).length);
    set('kpi-productos-stock-bajo', listaProductos.filter(p => p.stock_actual <= p.stock_minimo).length);

    const terminoNumero = normalizarTexto(document.getElementById('buscar-productos-numero')?.value || '').trim();
    const terminoNombre = normalizarTexto(document.getElementById('buscar-productos-nombre')?.value || '').trim();

    let productos = listaProductos.filter(p => {
        return (!terminoNumero || String(p.id_producto).includes(terminoNumero)) &&
            (!terminoNombre || normalizarTexto(p.nombre).includes(terminoNombre)) &&
            (!filtroSubtipoProductoListado || p.id_subtipo_producto === filtroSubtipoProductoListado) &&
            (!filtroEstadoProductoListado || (filtroEstadoProductoListado === 'activo' ? p.estado_activo : !p.estado_activo));
    });

    if (ordenListadoProductos.campo) {
        const campo = ordenListadoProductos.campo;
        productos.sort((a, b) => {
            const va = a[campo], vb = b[campo];
            const cmp = typeof va === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''), 'es');
            return ordenListadoProductos.direccion === 'asc' ? cmp : -cmp;
        });
    }

    if (!productos.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-slate-400">No se encontraron productos con ese criterio.</td></tr>`;
    } else {
        tbody.innerHTML = productos.map(p => {
            const st = subtipoProducto(p.id_subtipo_producto);
            const idx = listaProductos.indexOf(p);
            return `
            <tr class="hover:bg-slate-50 border-b border-slate-100">
                <td class="px-6 py-3 font-semibold text-slate-500">${formatearIdentificador("PROD", String(p.id_producto).padStart(4, '0'))}</td>
                <td class="px-6 py-3 font-semibold text-slate-800">${p.nombre}</td>
                <td class="px-6 py-3 text-slate-600">${st ? `${st.tipo} - ${st.subtipo}` : '-'}</td>
                <td class="px-6 py-3 text-slate-500">${nombreUnidadMedida(p.id_unidad_medida)}</td>
                <td class="px-6 py-3 text-right whitespace-nowrap">$ ${p.precio_unitario.toLocaleString()}</td>
                <td class="px-6 py-3 text-right ${p.stock_actual <= p.stock_minimo ? 'text-red-600 font-semibold' : 'text-slate-700'}">${p.stock_actual}</td>
                <td class="px-6 py-3 text-right text-slate-500">${p.stock_minimo}</td>
                <td class="px-6 py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${p.estado_activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${p.estado_activo ? 'Activo' : 'Inactivo'}</span></td>
                <td class="px-6 py-3 text-center whitespace-nowrap">
                    <button type="button" onclick="verProducto(${idx})" title="Ver producto" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    <button type="button" onclick="editarProducto(${idx})" title="Editar" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                </td>
            </tr>`;
        }).join('');
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Modal de solo lectura compartido por Productos y Materias Primas.
const campoVerRegistro = (etiqueta, valor) => `<div><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${etiqueta}</p><p class="text-sm text-slate-800">${valor}</p></div>`;
const stockConAviso = (actual, minimo) => actual <= minimo
    ? `<span class="text-red-600 font-semibold">${actual}</span> <span class="text-xs text-red-500">(stock bajo)</span>`
    : actual;

function abrirModalVerRegistro(icono, titulo, nombre, activo, textoEstado, campos, pie = '') {
    document.getElementById('modal-ver-registro-icono').innerHTML = `<i data-lucide="${icono}" class="w-5 h-5"></i>`;
    document.getElementById('modal-ver-registro-titulo').innerText = titulo;
    document.getElementById('modal-ver-registro-contenido').innerHTML = `
        <div class="flex items-center justify-between">
            <h4 class="text-lg font-bold text-slate-900">${nombre}</h4>
            <span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${textoEstado}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${campos.map(([etiqueta, valor]) => campoVerRegistro(etiqueta, valor)).join('')}</div>
        ${pie}`;
    document.getElementById('modal-ver-registro').classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function cerrarModalVerRegistro() {
    document.getElementById('modal-ver-registro').classList.add('hidden');
}

function verProducto(idx) {
    const p = listaProductos[idx];
    if (!p) return;
    const st = subtipoProducto(p.id_subtipo_producto);
    abrirModalVerRegistro('package', `Producto ${formatearIdentificador("PROD", String(p.id_producto).padStart(4, '0'))}`, p.nombre,
        p.estado_activo, p.estado_activo ? 'Activo' : 'Inactivo',
        [
            ['Tipo', st ? st.tipo : '-'],
            ['Subtipo', st ? st.subtipo : '-'],
            ['Unidad de Medida', nombreUnidadMedida(p.id_unidad_medida)],
            ['Precio Unitario', `$ ${p.precio_unitario.toLocaleString()}`],
            ['Stock Actual', stockConAviso(p.stock_actual, p.stock_minimo)],
            ['Stock Mínimo', p.stock_minimo]
        ],
        campoVerRegistro('Descripción', p.descripcion || '-'));
}

// "+" al lado de Tipo y Subtipo: abre el alta de la tabla del sistema y deja elegida la fila nueva.
function altaRapidaTipoProducto() {
    abrirAltaParametrica('tiposProducto', tipo => {
        poblarSelectTipoProducto('prodn-tipo');
        document.getElementById('prodn-tipo').value = tipo.nombre_tipo_producto;
        poblarSelectSubtipoProductoCascada('prodn-tipo', 'prodn-subtipo');
    });
}

function altaRapidaSubtipoProducto() {
    abrirAltaParametrica('subtiposProducto', subtipo => {
        poblarSelectTipoProducto('prodn-tipo');
        document.getElementById('prodn-tipo').value = subtipo.tipo;
        poblarSelectSubtipoProductoCascada('prodn-tipo', 'prodn-subtipo');
        document.getElementById('prodn-subtipo').value = subtipo.id_subtipo_producto;
    });
    // Propone el tipo que ya estaba elegido en el formulario del producto.
    const tipo = dbTiposProducto.find(t => t.nombre_tipo_producto === document.getElementById('prodn-tipo').value);
    if (tipo) document.getElementById('param-id_tipo_producto').value = tipo.id_tipo_producto;
}

function editarProducto(idx) {
    const p = listaProductos[idx];
    if (!p) return;
    productoEnEdicionId = p.id_producto;
    const st = subtipoProducto(p.id_subtipo_producto);
    poblarSelectTipoProducto('prodn-tipo');
    if (st) document.getElementById('prodn-tipo').value = st.tipo;
    poblarSelectSubtipoProductoCascada('prodn-tipo', 'prodn-subtipo');
    poblarSelectUnidadMedida('prodn-unidad');
    document.getElementById('prodn-nombre').value = p.nombre;
    document.getElementById('prodn-subtipo').value = p.id_subtipo_producto;
    document.getElementById('prodn-unidad').value = p.id_unidad_medida;
    document.getElementById('prodn-precio').value = p.precio_unitario;
    document.getElementById('prodn-estado').value = String(p.estado_activo);
    document.getElementById('prodn-stock-actual').value = p.stock_actual;
    document.getElementById('prodn-stock-minimo').value = p.stock_minimo;
    document.getElementById('prodn-descripcion').value = p.descripcion || '';
    document.getElementById('titulo-registrar-producto').innerText = `Editar ${formatearIdentificador("PROD", String(p.id_producto).padStart(4, '0'))}`;
    if (window.location.hash !== '#registrar-producto') window.location.hash = 'registrar-producto';
    else mostrarSubvistaProduccion('registrar-producto');
}

function guardarProducto() {
    const nombre = document.getElementById('prodn-nombre').value.trim();
    const idSubtipo = parseInt(document.getElementById('prodn-subtipo').value);
    const idUnidad = parseInt(document.getElementById('prodn-unidad').value);
    const precio = parseFloat(document.getElementById('prodn-precio').value);
    const estadoActivo = document.getElementById('prodn-estado').value === 'true';
    const stockActual = parseFloat(document.getElementById('prodn-stock-actual').value) || 0;
    const stockMinimo = parseFloat(document.getElementById('prodn-stock-minimo').value) || 0;
    const descripcion = document.getElementById('prodn-descripcion').value.trim();

    if (!nombre) return alert('Ingrese el nombre del producto.');
    if (!idSubtipo) return alert('Seleccione el tipo/subtipo.');
    if (!idUnidad) return alert('Seleccione la unidad de medida.');
    if (!precio || precio <= 0) return alert('Ingrese un precio unitario válido.');

    if (productoEnEdicionId) {
        const p = listaProductos.find(x => x.id_producto === productoEnEdicionId);
        Object.assign(p, { nombre, id_subtipo_producto: idSubtipo, id_unidad_medida: idUnidad, precio_unitario: precio, estado_activo: estadoActivo, stock_actual: stockActual, stock_minimo: stockMinimo, descripcion });
        guardarDatos();
        alert(`¡Producto "${nombre}" actualizado con éxito!`);
    } else {
        const idNuevo = numProductoContador++;
        listaProductos.push(new Producto(idNuevo, idSubtipo, idUnidad, nombre, descripcion, precio, stockActual, stockMinimo, estadoActivo));
        guardarDatos();
        alert(`¡Producto "${nombre}" registrado con éxito!`);
    }
    volverAProductos();
}

// ==========================================
// RECETAS (Receta + detalle de ingredientes). Las Órdenes de Producción eligen sus productos entre las
// recetas activas y calculan la MP necesaria con la cantidad de cada ingrediente sobre el rendimiento base.
// ==========================================
let ordenListadoRecetas = { campo: '', direccion: '' };
let filtroEstadoRecetaListado = '';
let recetaEnEdicionId = null;
let ingredientesRecetaActual = []; // Detalle_Receta en edición: [{ id_materia_prima, id_unidad_medida, cantidad }]

function irARecetas() {
    if (window.location.hash !== '#recetas') window.location.hash = 'recetas';
    else irASubvistaDesdeHashProduccion();
}
function irARegistrarReceta() {
    recetaEnEdicionId = null;
    if (window.location.hash !== '#registrar-receta') window.location.hash = 'registrar-receta';
    else irASubvistaDesdeHashProduccion();
}
function volverARecetas() {
    recetaEnEdicionId = null;
    irARecetas();
}

function ordenarListadoRecetas(campo) {
    ordenListadoRecetas.direccion = ordenListadoRecetas.campo === campo && ordenListadoRecetas.direccion === 'asc' ? 'desc' : 'asc';
    ordenListadoRecetas.campo = campo;
    renderizarTablaRecetas();
}

function elegirFiltroEstadoReceta(valor) {
    filtroEstadoRecetaListado = valor;
    document.getElementById('pop-recetas-estado')?.classList.add('hidden');
    renderizarTablaRecetas();
}

const unidadProductoDeReceta = r => {
    const p = listaProductos.find(x => x.id_producto === r.id_producto);
    return p ? abreviaturaUnidadMedida(p.id_unidad_medida) : 'kg';
};

function renderizarTablaRecetas() {
    const tbody = document.getElementById('tabla-recetas');
    if (!tbody) return;

    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('kpi-recetas-total', listaRecetas.length);
    set('kpi-recetas-activas', listaRecetas.filter(r => r.estado_activa).length);
    set('kpi-recetas-inactivas', listaRecetas.filter(r => !r.estado_activa).length);
    set('kpi-recetas-por-vencer', listaProductos.filter(p => p.estado_activo && !recetaActivaDeProducto(p.id_producto)).length);

    const terminoNumero = normalizarTexto(document.getElementById('buscar-recetas-numero')?.value || '').trim();
    const terminoNombre = normalizarTexto(document.getElementById('buscar-recetas-nombre')?.value || '').trim();
    const terminoProducto = normalizarTexto(document.getElementById('buscar-recetas-producto')?.value || '').trim();

    const recetas = listaRecetas.filter(r =>
        (!terminoNumero || String(r.id_receta).includes(terminoNumero)) &&
        (!terminoNombre || normalizarTexto(r.nombre_receta).includes(terminoNombre)) &&
        (!terminoProducto || normalizarTexto(r.nombre_producto).includes(terminoProducto)) &&
        (!filtroEstadoRecetaListado || (filtroEstadoRecetaListado === 'activa' ? r.estado_activa : !r.estado_activa)));

    if (ordenListadoRecetas.campo) {
        const campo = ordenListadoRecetas.campo;
        recetas.sort((a, b) => {
            const va = a[campo], vb = b[campo];
            const cmp = typeof va === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''), 'es');
            return ordenListadoRecetas.direccion === 'asc' ? cmp : -cmp;
        });
    }

    if (!recetas.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center text-slate-400">No se encontraron recetas con ese criterio.</td></tr>`;
    } else {
        tbody.innerHTML = recetas.map(r => {
            const idx = listaRecetas.indexOf(r);
            return `
            <tr class="hover:bg-slate-50 border-b border-slate-100">
                <td class="px-6 py-3 font-semibold text-slate-500 whitespace-nowrap">${formatearIdentificador("REC", String(r.id_receta).padStart(4, '0'))}</td>
                <td class="px-6 py-3 font-semibold text-slate-800">${r.nombre_receta}</td>
                <td class="px-6 py-3 text-slate-600">${r.nombre_producto || '-'}</td>
                <td class="px-6 py-3 text-center text-slate-600">v${r.version}</td>
                <td class="px-6 py-3 text-right text-slate-600 whitespace-nowrap">${formatearCantidad(r.rendimiento_base)} ${unidadProductoDeReceta(r)}</td>
                <td class="px-6 py-3 text-center"><button type="button" onclick="verReceta(${idx})" title="Ver detalle de materias primas" class="text-slate-600 hover:text-red-600 underline decoration-dotted underline-offset-2">${r.detalle.length}</button></td>
                <td class="px-6 py-3 text-center text-slate-600">${r.dias_vencimiento} días</td>
                <td class="px-6 py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${r.estado_activa ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${r.estado_activa ? 'Activa' : 'Inactiva'}</span></td>
                <td class="px-6 py-3 text-center whitespace-nowrap">
                    <button type="button" onclick="verReceta(${idx})" title="Ver receta" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    <button type="button" onclick="editarReceta(${idx})" title="Editar" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                </td>
            </tr>`;
        }).join('');
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ---------- Formulario Registrar / Editar Receta ----------
function poblarSelectProductoReceta(idSeleccionado) {
    const select = document.getElementById('rec-producto');
    select.innerHTML = `<option value="" disabled ${idSeleccionado ? '' : 'selected'}>Elegí un producto</option>` +
        listaProductos.filter(p => p.estado_activo || p.id_producto === idSeleccionado)
            .map(p => `<option value="${p.id_producto}" ${p.id_producto === idSeleccionado ? 'selected' : ''}>${p.nombre}</option>`).join('');
    actualizarUnidadProductoReceta();
}

function actualizarUnidadProductoReceta() {
    actualizarVersionReceta();
    const p = listaProductos.find(x => x.id_producto === parseInt(document.getElementById('rec-producto').value));
    document.getElementById('rec-unidad-producto').textContent = p ? `(${abreviaturaUnidadMedida(p.id_unidad_medida)})` : '';
}

function poblarSelectMateriaPrimaReceta() {
    const select = document.getElementById('rec-ing-mp');
    select.innerHTML = `<option value="" disabled selected>Elegí una materia prima</option>` +
        listaMateriasPrimas.filter(m => m.estado_activa)
            .map(m => `<option value="${m.id_materia_prima}">${m.nombre_materia_prima} (${nombreTipoMateriaPrima(m.id_tipo_materia_prima)} · ${nombresMarcasMateriaPrima(m)})</option>`).join('');
    actualizarUnidadIngredienteReceta();
}

// Detalle_Receta.id_unidad_medida: por defecto, la unidad en la que se lleva el stock de esa materia prima.
function actualizarUnidadIngredienteReceta() {
    const mp = listaMateriasPrimas.find(m => m.id_materia_prima === parseInt(document.getElementById('rec-ing-mp').value));
    poblarSelectUnidadMedida('rec-ing-unidad-medida');
    if (mp) document.getElementById('rec-ing-unidad-medida').value = mp.id_unidad_medida;
}

function resetFormularioReceta() {
    recetaEnEdicionId = null;
    ingredientesRecetaActual = [];
    document.getElementById('titulo-registrar-receta').innerText = 'Registrar Receta';
    document.getElementById('rec-nombre').value = '';
    document.getElementById('rec-version').value = 1;
    poblarSelectProductoReceta(null);
    document.getElementById('rec-estado').value = 'true';
    document.getElementById('rec-rendimiento').value = '';
    document.getElementById('rec-dias-vencimiento').value = '';
    document.getElementById('rec-procedimiento').value = '';
    poblarSelectMateriaPrimaReceta();
    document.getElementById('rec-ing-cant').value = '';
    renderizarTablaIngredientesReceta();
}

function agregarIngredienteReceta() {
    const idMp = parseInt(document.getElementById('rec-ing-mp').value);
    const cantidad = parseFloat(document.getElementById('rec-ing-cant').value);
    const idUnidad = parseInt(document.getElementById('rec-ing-unidad-medida').value);
    if (!idMp) return alert('Elegí una materia prima.');
    if (!cantidad || cantidad <= 0) return alert('Ingresá una cantidad válida.');
    if (!idUnidad) return alert('Elegí la unidad de medida.');

    // Clave (id_receta, id_materia_prima): si la materia prima ya está en la receta se suma a esa misma línea.
    const existente = ingredientesRecetaActual.find(i => i.id_materia_prima === idMp);
    if (existente && existente.id_unidad_medida !== idUnidad) {
        return alert(`Esa materia prima ya está en la receta en ${nombreUnidadMedida(existente.id_unidad_medida)}. Modificá la cantidad en la tabla.`);
    }
    if (existente) existente.cantidad = +(existente.cantidad + cantidad).toFixed(3);
    else ingredientesRecetaActual.push({ id_materia_prima: idMp, id_unidad_medida: idUnidad, cantidad });

    document.getElementById('rec-ing-cant').value = '';
    renderizarTablaIngredientesReceta();
}

function actualizarCantidadIngredienteReceta(idMp, valor) {
    const item = ingredientesRecetaActual.find(i => i.id_materia_prima === idMp);
    const cantidad = parseFloat(valor);
    if (item && cantidad > 0) item.cantidad = cantidad;
    renderizarTablaIngredientesReceta();
}

function eliminarIngredienteReceta(idMp) {
    ingredientesRecetaActual = ingredientesRecetaActual.filter(i => i.id_materia_prima !== idMp);
    renderizarTablaIngredientesReceta();
}

function renderizarTablaIngredientesReceta() {
    const tbody = document.getElementById('tabla-ingredientes-receta');
    if (!ingredientesRecetaActual.length) {
        tbody.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-slate-400 text-xs">Todavía no agregó ingredientes a la receta.</td></tr>`;
        return;
    }
    tbody.innerHTML = ingredientesRecetaActual.map(i => {
        const mp = listaMateriasPrimas.find(m => m.id_materia_prima === i.id_materia_prima);
        return `
        <tr>
            <td class="p-3 font-medium text-slate-800">${mp ? mp.nombre_materia_prima : '-'}</td>
            <td class="p-3 text-center"><input type="number" min="0" step="any" value="${i.cantidad}" onchange="actualizarCantidadIngredienteReceta(${i.id_materia_prima}, this.value)" class="w-24 text-center border border-slate-300 rounded-md p-1 text-sm outline-none focus:ring-2 focus:ring-red-500"></td>
            <td class="p-3 text-center text-slate-500">${nombreUnidadMedida(i.id_unidad_medida)}</td>
            <td class="p-3 text-center"><button type="button" onclick="eliminarIngredienteReceta(${i.id_materia_prima})" class="text-red-500 hover:text-red-700"><i data-lucide="trash-2" class="w-4 h-4 inline"></i></button></td>
        </tr>`;
    }).join('');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function editarReceta(idx) {
    const r = listaRecetas[idx];
    if (!r) return;
    resetFormularioReceta();
    recetaEnEdicionId = r.id_receta;
    document.getElementById('titulo-registrar-receta').innerText = `Editar ${formatearIdentificador("REC", String(r.id_receta).padStart(4, '0'))}`;
    document.getElementById('rec-nombre').value = r.nombre_receta;
    document.getElementById('rec-version').value = r.version;
    poblarSelectProductoReceta(r.id_producto);
    document.getElementById('rec-estado').value = String(r.estado_activa);
    document.getElementById('rec-rendimiento').value = r.rendimiento_base;
    document.getElementById('rec-dias-vencimiento').value = r.dias_vencimiento;
    document.getElementById('rec-procedimiento').value = r.procedimiento;
    ingredientesRecetaActual = r.detalle.map(d => ({ id_materia_prima: d.id_materia_prima, id_unidad_medida: d.id_unidad_medida, cantidad: d.cantidad }));
    renderizarTablaIngredientesReceta();
    if (window.location.hash !== '#registrar-receta') window.location.hash = 'registrar-receta';
    else mostrarSubvistaProduccion('registrar-receta');
}

// Una sola receta activa por producto: al guardar una receta activa, las demás del producto pasan a inactivas.
// La versión se numera sola: una receta nueva toma la versión siguiente a la última del producto.
function actualizarVersionReceta() {
    if (recetaEnEdicionId) return;
    const idProducto = parseInt(document.getElementById('rec-producto').value);
    document.getElementById('rec-version').value = idProducto ? Math.max(0, ...listaRecetas.filter(r => r.id_producto === idProducto).map(r => r.version)) + 1 : 1;
}

function guardarReceta() {
    const nombre = document.getElementById('rec-nombre').value.trim();
    const idProducto = parseInt(document.getElementById('rec-producto').value);
    const estadoActiva = document.getElementById('rec-estado').value === 'true';
    const rendimiento = parseFloat(document.getElementById('rec-rendimiento').value);
    const diasVencimiento = parseInt(document.getElementById('rec-dias-vencimiento').value);
    const procedimiento = document.getElementById('rec-procedimiento').value.trim();
    if (!nombre) return alert('Ingresá el nombre de la receta.');
    if (!idProducto) return alert('Elegí el producto que elabora la receta.');
    if (!rendimiento || rendimiento <= 0) return alert('Ingresá el rendimiento base.');
    if (!(diasVencimiento > 0)) return alert('Ingresá los días de vencimiento del producto.');
    if (!procedimiento) return alert('Describí el procedimiento de la receta.');
    if (!ingredientesRecetaActual.length) return alert('Agregá al menos una materia prima.');
    const otraActiva = listaRecetas.find(r => r.id_producto === idProducto && r.estado_activa && r.id_receta !== recetaEnEdicionId);
    if (estadoActiva && otraActiva && !confirm(`El producto ya tiene activa "${otraActiva.nombre_receta}" v${otraActiva.version}. Un producto tiene una sola receta activa: ¿desactivarla?`)) return;
    const producto = listaProductos.find(p => p.id_producto === idProducto);
    let receta;
    if (recetaEnEdicionId) {
        receta = listaRecetas.find(x => x.id_receta === recetaEnEdicionId);
        Object.assign(receta, { id_producto: idProducto, nombre_receta: nombre, nombre_producto: producto.nombre, estado_activa: estadoActiva, procedimiento, rendimiento_base: rendimiento, dias_vencimiento: diasVencimiento });
    } else {
        const version = Math.max(0, ...listaRecetas.filter(r => r.id_producto === idProducto).map(r => r.version)) + 1;
        receta = new Receta(numRecetaContador++, idProducto, nombre, producto.nombre, rendimiento, version, estadoActiva, procedimiento, diasVencimiento);
        listaRecetas.push(receta);
    }
    if (estadoActiva && otraActiva) otraActiva.estado_activa = false;
    for (let i = listaDetallesReceta.length - 1; i >= 0; i--) {
        if (listaDetallesReceta[i].id_receta === receta.id_receta) listaDetallesReceta.splice(i, 1);
    }
    ingredientesRecetaActual.forEach(i => listaDetallesReceta.push(new DetalleReceta(receta.id_receta, i.id_materia_prima, i.id_unidad_medida, i.cantidad)));
    guardarDatos();
    alert(`Receta "${nombre}" v${receta.version} ${recetaEnEdicionId ? 'actualizada' : 'registrada'}.`);
    volverARecetas();
}

// ---------- Ver receta: formato de "receta estándar de producción" (imprimible) ----------
function verReceta(idx) {
    const r = listaRecetas[idx];
    if (!r) return;
    const producto = listaProductos.find(p => p.id_producto === r.id_producto);
    const st = producto ? subtipoProducto(producto.id_subtipo_producto) : null;
    const celdaEtiqueta = 'border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 w-1/4';
    const celdaValor = 'border border-slate-300 px-3 py-2 w-1/4';
    const filasIngredientes = r.detalle.map((d, i) => `
        <tr>
            <td class="border border-slate-300 px-3 py-2">${d.nombre}</td>
            <td class="border border-slate-300 px-3 py-2 text-center">${formatearCantidad(d.cantidad)}</td>
            <td class="border border-slate-300 px-3 py-2 text-center">${d.unidad}</td>
            ${i === 0 ? `<td rowspan="${r.detalle.length}" class="border border-slate-300 px-3 py-2 align-top text-xs leading-relaxed whitespace-pre-line">${r.procedimiento || '-'}</td>` : ''}
        </tr>`).join('');

    document.getElementById('modal-ver-receta-titulo').innerText = `Receta ${formatearIdentificador("REC", String(r.id_receta).padStart(4, '0'))}`;
    document.getElementById('area-receta').innerHTML = `
        <div class="border border-slate-300 text-slate-800">
            <div class="text-center py-4 border-b border-slate-300">
                <p class="text-[11px] uppercase tracking-wider text-slate-500">${DATOS_EMPRESA.razonSocial}</p>
                <h2 class="text-xl font-bold">Receta Estándar de Producción</h2>
            </div>
            <table class="w-full border-collapse">
                <tr><td class="${celdaEtiqueta}">Nombre receta</td><td class="${celdaValor} font-semibold" colspan="3">${r.nombre_receta}</td></tr>
                <tr><td class="${celdaEtiqueta}">Producto</td><td class="${celdaValor}">${r.nombre_producto || '-'}</td><td class="${celdaEtiqueta}">Tipo / Subtipo</td><td class="${celdaValor}">${st ? `${st.tipo} · ${st.subtipo}` : '-'}</td></tr>
                <tr><td class="${celdaEtiqueta}">Rendimiento base</td><td class="${celdaValor}">${formatearCantidad(r.rendimiento_base)} ${unidadProductoDeReceta(r)}</td><td class="${celdaEtiqueta}">Días de vencimiento</td><td class="${celdaValor}">${r.dias_vencimiento} días desde el fin de la producción</td></tr>
                <tr><td class="${celdaEtiqueta}">Versión</td><td class="${celdaValor}">v${r.version}</td><td class="${celdaEtiqueta}">Estado</td><td class="${celdaValor}">${r.estado_activa ? 'Activa' : 'Inactiva'}</td></tr>
            </table>
            <div class="text-center font-semibold bg-slate-100 border-y border-slate-300 py-1.5">Preparación</div>
            <table class="w-full border-collapse">
                <thead>
                    <tr class="text-xs text-slate-600">
                        <th class="border border-slate-300 px-3 py-2 text-left w-[30%]">Ingredientes</th>
                        <th class="border border-slate-300 px-3 py-2 w-[12%]">Cantidad</th>
                        <th class="border border-slate-300 px-3 py-2 w-[14%]">Unidad de medida</th>
                        <th class="border border-slate-300 px-3 py-2 text-left">Procedimiento</th>
                    </tr>
                </thead>
                <tbody>${filasIngredientes}</tbody>
            </table>
        </div>`;
    document.getElementById('modal-ver-receta').classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function cerrarModalVerReceta() {
    document.getElementById('modal-ver-receta').classList.add('hidden');
}

function diasHasta(fechaStr) {
    if (!fechaStr) return Infinity;
    return Math.ceil((new Date(fechaStr + 'T00:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 86400000);
}

// ==========================================
// INICIALIZACIÓN
// ==========================================
function initPaginaProduccion() {
    inicializarEmpleadoLogueado();
    window.addEventListener('hashchange', irASubvistaDesdeHashProduccion);
    irASubvistaDesdeHashProduccion();
}
