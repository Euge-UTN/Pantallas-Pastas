// ==========================================
// MÓDULO DE COMPRAS
// Presupuestos de Proveedores -> Registrar Orden de Compra -> Órdenes de Compra
// Mismo patrón que Ventas (Presupuesto -> Pedido), aplicado a Proveedores / Materias Primas.
// ==========================================

const SUBVISTAS_COMPRAS = ['ordenes-compra', 'registrar-orden-compra', 'detalle-orden-compra', 'presupuestos-proveedor', 'registrar-presupuesto-proveedor', 'presupuesto-proveedor-detalle', 'remitos', 'registrar-remito', 'detalle-remito', 'comprobantes-compra', 'registrar-comprobante-compra-proveedor', 'comprobantes-pago', 'registrar-comprobante-pago-proveedor', 'anular-comprobante-pago-proveedor', 'comprobante-proveedor-detalle'];
function mostrarSubvistaCompras(subvista) {
    SUBVISTAS_COMPRAS.forEach(v => document.getElementById(`vista-${v}`).classList.add('hidden'));
    const vistaDestino = document.getElementById(`vista-${subvista}`);
    if (vistaDestino) vistaDestino.classList.remove('hidden');
}

// Navegación por hash: sincroniza el sub-menú del sidebar con la subvista mostrada.
function irASubvistaDesdeHashCompras() {
    const hash = (window.location.hash || '').replace('#', '') || 'ordenes-compra';
    if (hash === 'registrar-orden-compra') {
        if (!ordenCompraEnConversionId && !preservarOrdenCompraAlNavegar) resetFormularioOC();
        preservarOrdenCompraAlNavegar = false;
        precargarNotaPedidoMPPendiente();
        mostrarSubvistaCompras('registrar-orden-compra');
    } else if (hash === 'presupuestos') {
        renderizarTablaPresupuestosProveedor();
        mostrarSubvistaCompras('presupuestos-proveedor');
    } else if (hash === 'registrar-presupuesto') {
        if (!presupuestoProveedorEnEdicionId) {
            resetFormularioPresupuestoProveedor();
            aplicarContextoPresupuestoMaquinaria();
        }
        mostrarSubvistaCompras('registrar-presupuesto-proveedor');
    } else if (hash === 'remitos') {
        renderizarTablaRemitos();
        mostrarSubvistaCompras('remitos');
    } else if (hash === 'comprobantes-compra') {
        renderizarComprobantesProveedor('compra'); mostrarSubvistaCompras('comprobantes-compra');
    } else if (hash === 'comprobantes-pago') {
        renderizarComprobantesProveedor('pago'); mostrarSubvistaCompras('comprobantes-pago');
    } else if (hash === 'registrar-comprobante-compra') {
        if (!esAdministradorCompras()) { renderizarComprobantesProveedor('compra'); mostrarSubvistaCompras('comprobantes-compra'); window.location.hash = 'comprobantes-compra'; return; }
        resetFormularioComprobanteProveedor('compra'); aplicarContextoComprobanteCompraMaquinaria(); mostrarSubvistaCompras('registrar-comprobante-compra-proveedor');
    } else if (hash === 'registrar-comprobante-pago') {
        resetFormularioComprobanteProveedor('pago'); mostrarSubvistaCompras('registrar-comprobante-pago-proveedor');
    } else if (hash === 'anular-comprobante-pago') {
        if (renderizarFormularioAnulacionComprobantePagoProveedor()) mostrarSubvistaCompras('anular-comprobante-pago-proveedor');
        else {
            sessionStorage.removeItem('comprobantePagoProveedorAnulacion');
            renderizarComprobantesProveedor('pago'); mostrarSubvistaCompras('comprobantes-pago');
            window.location.hash = 'comprobantes-pago';
        }
    } else if (hash === 'registrar-remito') {
        if (!esAdministradorCompras()) { renderizarTablaRemitos(); mostrarSubvistaCompras('remitos'); window.location.hash = 'remitos'; return; }
        resetFormularioRemito();
        mostrarSubvistaCompras('registrar-remito');
    } else {
        renderizarTablaOrdenesCompra();
        mostrarSubvistaCompras('ordenes-compra');
    }
}

function irARegistrarOrdenCompra() {
    resetFormularioOC();
    mostrarSubvistaCompras('registrar-orden-compra');
    if (window.location.hash !== '#registrar-orden-compra') window.location.hash = 'registrar-orden-compra';
}

function volverAlListadoCompras() {
    resetFormularioOC();
    renderizarTablaOrdenesCompra();
    mostrarSubvistaCompras('ordenes-compra');
    if (window.location.hash !== '#ordenes-compra') window.location.hash = 'ordenes-compra';
}

// ==========================================
// REGISTRAR ORDEN DE COMPRA
// ==========================================
let itemsOCActual = [];
let proveedorSeleccionadoOC = null;
let ordenCompraEnConversionId = null; // id del presupuesto de proveedor que se está convirtiendo en orden
let presupuestoIncluidoOCId = null;
let contextoOrdenCompraEnPresupuesto = null;
let detallePresupuestoProveedorActual = [];
let preservarOrdenCompraAlNavegar = false;

// ==========================================
// MODAL: AGREGAR PROVEEDOR RÁPIDO (desde Cargar Presupuesto de Proveedor)
// ==========================================
function abrirModalNuevoProveedor() {
    ['mprov-razon-social', 'mprov-numero-documento', 'mprov-altura', 'mprov-cp', 'mprov-telefono', 'mprov-email', 'mprov-rubro', 'mprov-tiempo-entrega'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('mprov-tipo-documento').selectedIndex = 0;
    document.getElementById('mprov-iva').selectedIndex = 0;
    document.getElementById('mprov-fecha-alta').value = new Date().toISOString().slice(0, 10);
    document.getElementById('mprov-provincia').selectedIndex = 0;
    cargarLocalidadesCascada('mprov');
    document.getElementById('modal-nuevo-proveedor').classList.remove('hidden');
}

function cerrarModalNuevoProveedor() {
    document.getElementById('modal-nuevo-proveedor').classList.add('hidden');
}

function guardarProveedorDesdeCompras() {
    const razonSocial = document.getElementById('mprov-razon-social').value.trim();
    const tipoDocumento = document.getElementById('mprov-tipo-documento').value;
    const numeroDocumento = document.getElementById('mprov-numero-documento').value.trim();
    const calleObj = obtenerCalleSeleccionada('mprov');
    const provincia = document.getElementById('mprov-provincia').value;
    const localidad = document.getElementById('mprov-localidad').value;
    const altura = document.getElementById('mprov-altura').value.trim();
    const telefono = document.getElementById('mprov-telefono').value.trim();
    const email = document.getElementById('mprov-email').value.trim();
    const iva = document.getElementById('mprov-iva').value;
    const rubro = document.getElementById('mprov-rubro').value.trim();
    const fechaAlta = document.getElementById('mprov-fecha-alta').value;
    const tiempoEntrega = document.getElementById('mprov-tiempo-entrega').value.trim();

    if (!razonSocial || !numeroDocumento) return alert('Completá el Nombre y el Número de Documento.');
    if (!provincia || !localidad || !calleObj || !altura) return alert('Completá Provincia, Localidad, Calle y Altura.');
    if (!telefono) return alert('Completá el Teléfono.');
    if (!email) return alert('Completá el Correo Electrónico.');
    if (!rubro) return alert('Completá el Rubro.');
    if (!fechaAlta) return alert('Seleccioná la Fecha de Alta.');
    if (!tiempoEntrega) return alert('Completá el Tiempo de Entrega Estimado.');

    const nuevo = new Proveedor('', '', tipoDocumento, numeroDocumento, calleObj, altura, telefono, email, iva, rubro, razonSocial, fechaAlta, tiempoEntrega, true);
    listaProveedores.unshift(nuevo);
    guardarDatos();

    const formularioCompraVisible = !document.getElementById('vista-registrar-comprobante-compra-proveedor').classList.contains('hidden');
    const formularioPagoVisible = !document.getElementById('vista-registrar-comprobante-pago-proveedor').classList.contains('hidden');
    if (formularioCompraVisible) elegirProveedorComprobante('compra', nuevo.numero_documento);
    else if (formularioPagoVisible) elegirProveedorComprobante('pago', nuevo.numero_documento);
    else elegirProveedorPresupuesto(listaProveedores.indexOf(nuevo));
    cerrarModalNuevoProveedor();
}

// La Orden de Compra se origina obligatoriamente en un Presupuesto de Proveedor Confirmado: se busca el
// presupuesto (por N° o por proveedor) y éste define el proveedor. Como el presupuesto se carga como archivo,
// las materias primas a comprar se agregan en la propia orden.
function filtrarPresupuestosAutocompletadoOC() {
    const input = document.getElementById('oc-presupuesto-autocompletar');
    const cont = document.getElementById('oc-presupuesto-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('select-oc-presupuesto').value = '';
    proveedorSeleccionadoOC = null;
    ordenCompraEnConversionId = null;
    document.getElementById('ficha-proveedor-oc').classList.add('hidden');

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const confirmados = listaPresupuestosProveedor.filter(pr => pr.estado === 'Confirmado' && destinoPresupuestoProveedor(pr) !== 'Maquinaria');
    const filtrados = confirmados.filter(pr => {
        const proveedor = pr.proveedorObj ? pr.proveedorObj.nombreMostrado : (pr.proveedor || '');
        return normalizarTexto(proveedor).includes(termino) || String(pr.id_presupuesto_proveedor).includes(termino);
    });
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(pr => {
        const idx = listaPresupuestosProveedor.indexOf(pr);
        const proveedor = pr.proveedorObj ? pr.proveedorObj.nombreMostrado : (pr.proveedor || '-');
        return `<button type="button" onmousedown="event.preventDefault(); elegirPresupuestoOC(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${formatearIdentificador("PRES-PROV", String(pr.id_presupuesto_proveedor).padStart(4, '0'))} - ${proveedor}</span>
            <span class="block text-[11px] text-slate-400">$ ${pr.total_estimado.toLocaleString()}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#oc-presupuesto-autocompletar') && !e.target.closest('#oc-presupuesto-autocompletar-opciones')) {
        document.getElementById('oc-presupuesto-autocompletar-opciones')?.classList.add('hidden');
    }
});

function elegirPresupuestoOC(idx) {
    const pr = listaPresupuestosProveedor[idx];
    if (!pr || (pr.estado !== 'Confirmado' && !(pr.estado === 'Pendiente' && pr.id_presupuesto_proveedor === presupuestoIncluidoOCId)) || destinoPresupuestoProveedor(pr) === 'Maquinaria') return;

    ordenCompraEnConversionId = pr.id_presupuesto_proveedor;
    proveedorSeleccionadoOC = pr.proveedorObj;
    document.getElementById('oc-presupuesto-autocompletar').value = `${formatearIdentificador("PRES-PROV", String(pr.id_presupuesto_proveedor).padStart(4, '0'))} - ${pr.proveedorObj ? pr.proveedorObj.nombreMostrado : pr.proveedor}`;
    document.getElementById('select-oc-presupuesto').value = idx;
    document.getElementById('oc-presupuesto-autocompletar-opciones').classList.add('hidden');
    mostrarFichaProveedorOC(pr);
    if (!itemsOCActual.length && Array.isArray(pr.detalle) && pr.detalle.length) {
        itemsOCActual = pr.detalle.map(d => {
            const materia = CATALOGO_MATERIAS_PRIMAS.find(m => m.clave === (d.clave || d.clave_catalogo));
            return {
                id: Date.now() + Math.random(), clave: d.clave || d.clave_catalogo,
                tipo: d.tipo || (materia ? nombreTipoMateriaPrima(materia.id_tipo_materia_prima) : '-'),
                marca: d.marca || (materia ? nombreMarca(materia.id_marca) : '-'),
                nombre: d.nombre || materia?.nombre || d.clave,
                cantidad: Number(d.cantidad), precioUnitario: Number(d.precioUnitario ?? d.precio_unitario),
                subtotal: Number(d.subtotal) || Number(d.cantidad) * Number(d.precioUnitario ?? d.precio_unitario)
            };
        });
        renderizarTablaOC();
    }
    limpiarValidacionOC();
}

function mostrarValidacionOC(mensaje) {
    const el = document.getElementById('oc-validacion');
    if (el) { el.textContent = mensaje; el.classList.remove('hidden'); }
}
function limpiarValidacionOC() {
    const el = document.getElementById('oc-validacion');
    if (el) { el.textContent = ''; el.classList.add('hidden'); }
}

function iniciarPresupuestoIncluidoOC() {
    contextoOrdenCompraEnPresupuesto = {
        items: itemsOCActual.map(i => ({ ...i })),
        condicionPago: document.getElementById('oc-condicion-pago').value,
        observaciones: document.getElementById('oc-observaciones').value,
        presupuestoId: ordenCompraEnConversionId
    };
    presupuestoIncluidoOCId = null;
    resetFormularioPresupuestoProveedor();
    mostrarSubvistaCompras('registrar-presupuesto-proveedor');
    if (window.location.hash !== '#registrar-presupuesto') window.location.hash = 'registrar-presupuesto';
}

function volverOrdenCompraDesdePresupuesto(idPresupuesto = null) {
    if (contextoOrdenCompraEnPresupuesto) {
        const contexto = contextoOrdenCompraEnPresupuesto;
        contextoOrdenCompraEnPresupuesto = null;
        const idASeleccionar = idPresupuesto || contexto.presupuestoId;
        itemsOCActual = contexto.items;
        document.getElementById('oc-condicion-pago').value = contexto.condicionPago;
        document.getElementById('oc-observaciones').value = contexto.observaciones;
        presupuestoIncluidoOCId = idPresupuesto || null;
        resetSeleccionPresupuestoOC();
        if (idASeleccionar) {
            const idx = listaPresupuestosProveedor.findIndex(p => p.id_presupuesto_proveedor === idASeleccionar);
            if (idx >= 0) elegirPresupuestoOC(idx);
        }
        renderizarTablaOC();
        mostrarSubvistaCompras('registrar-orden-compra');
        if (window.location.hash !== '#registrar-orden-compra') {
            preservarOrdenCompraAlNavegar = true;
            window.location.hash = 'registrar-orden-compra';
        } else preservarOrdenCompraAlNavegar = false;
        return;
    }
    volverAPresupuestosProveedor();
}

function resetSeleccionPresupuestoOC() {
    proveedorSeleccionadoOC = null;
    ordenCompraEnConversionId = null;
    document.getElementById('oc-presupuesto-autocompletar').value = '';
    document.getElementById('select-oc-presupuesto').value = '';
    document.getElementById('ficha-proveedor-oc').classList.add('hidden');
}

function mostrarFichaProveedorOC(pr) {
    const ficha = document.getElementById('ficha-proveedor-oc');
    const p = proveedorSeleccionadoOC;
    if (!p) { ficha.classList.add('hidden'); return; }
    ficha.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <p><b class="text-slate-700">Proveedor:</b> ${p.nombreMostrado}</p>
            <p><b class="text-slate-700">Rubro:</b> ${p.rubro || '-'}</p>
            <p><b class="text-slate-700">Documento:</b> ${p.documentoCompleto}</p>
            <p><b class="text-slate-700">Condición IVA:</b> ${p.condicion_iva}</p>
            <p><b class="text-slate-700">Dirección:</b> ${p.direccionCompleta}</p>
            <p><b class="text-slate-700">Total presupuestado:</b> $ ${pr.total_estimado.toLocaleString()}${pr.archivo ? ` · <button type="button" onclick="abrirArchivoPresupuestoProveedor(${pr.id_presupuesto_proveedor})" class="text-red-600 font-semibold hover:underline">ver archivo</button>` : ''}</p>
        </div>`;
    ficha.classList.remove('hidden');
}

function filtrarMateriaPrimaAutocompletadoOC() {
    const input = document.getElementById('oc-mp-autocompletar');
    const cont = document.getElementById('oc-mp-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('oc-mp-select').value = '';

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = CATALOGO_MATERIAS_PRIMAS.filter(m => normalizarTexto(m.nombre).includes(termino) || normalizarTexto(nombreTipoMateriaPrima(m.id_tipo_materia_prima)).includes(termino) || normalizarTexto(nombreMarca(m.id_marca)).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(m => {
        const idx = CATALOGO_MATERIAS_PRIMAS.indexOf(m);
        return `<button type="button" onmousedown="event.preventDefault(); elegirMateriaPrimaOC(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${m.nombre}</span>
            <span class="block text-[11px] text-slate-400">${nombreTipoMateriaPrima(m.id_tipo_materia_prima)} · ${nombreMarca(m.id_marca)}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

function elegirMateriaPrimaOC(idx) {
    const m = CATALOGO_MATERIAS_PRIMAS[idx];
    document.getElementById('oc-mp-autocompletar').value = m.nombre;
    document.getElementById('oc-mp-select').value = idx;
    document.getElementById('oc-mp-autocompletar-opciones').classList.add('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#oc-mp-autocompletar') && !e.target.closest('#oc-mp-autocompletar-opciones')) {
        document.getElementById('oc-mp-autocompletar-opciones')?.classList.add('hidden');
    }
});

function agregarMateriaPrimaOC() {
    const idx = parseInt(document.getElementById('oc-mp-select').value);
    const cantidad = Number(document.getElementById('oc-mp-cant').value);

    if (isNaN(idx)) return mostrarValidacionOC('Elegí una materia prima de la lista de sugerencias.');
    if (!Number.isFinite(cantidad) || cantidad <= 0) return mostrarValidacionOC('Ingresá una cantidad válida mayor que cero.');

    const m = CATALOGO_MATERIAS_PRIMAS[idx];
    const presupuestoActual = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === ordenCompraEnConversionId);
    const lineaCotizada = presupuestoActual?.detalle?.find(d => String(d.clave || d.clave_catalogo) === String(m.clave));
    if (presupuestoActual && !lineaCotizada) return mostrarValidacionOC(`La materia prima "${m.nombre}" no está incluida en el presupuesto asociado.`);
    const precioUnitario = lineaCotizada ? Number(lineaCotizada.precioUnitario ?? lineaCotizada.precio_unitario) : Number(m.precio);
    if (!Number.isFinite(precioUnitario) || precioUnitario <= 0) return mostrarValidacionOC(`El precio de "${m.nombre}" no es válido para la orden.`);
    const itemExistente = itemsOCActual.find(item => item.clave === m.clave);
    if (itemExistente) {
        itemExistente.cantidad += cantidad;
        itemExistente.precioUnitario = precioUnitario;
        itemExistente.subtotal = itemExistente.cantidad * itemExistente.precioUnitario;
    } else {
        itemsOCActual.push({ id: Date.now(), clave: m.clave, tipo: nombreTipoMateriaPrima(m.id_tipo_materia_prima), marca: nombreMarca(m.id_marca), nombre: m.nombre, cantidad, precioUnitario, subtotal: precioUnitario * cantidad });
    }
    limpiarValidacionOC();
    document.getElementById('oc-mp-autocompletar').value = '';
    document.getElementById('oc-mp-select').value = '';
    document.getElementById('oc-mp-cant').value = 1;
    renderizarTablaOC();
}

function eliminarItemOC(id) {
    itemsOCActual = itemsOCActual.filter(item => item.id !== id);
    renderizarTablaOC();
}

function renderizarTablaOC() {
    const tbody = document.getElementById('tabla-items-oc');
    tbody.innerHTML = '';
    itemsOCActual.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="p-3 text-slate-500">${item.tipo}</td>
            <td class="p-3 text-slate-500">${item.marca}</td>
            <td class="p-3 font-medium text-slate-800">${item.nombre}</td>
            <td class="p-3 text-center">
                <input type="number" min="0.01" step="any" value="${item.cantidad}" onchange="actualizarCantidadItemOC(${item.id}, this.value)" class="w-16 text-center border border-slate-300 rounded-md p-1 text-sm outline-none focus:ring-2 focus:ring-red-500">
            </td>
            <td class="p-3 text-right">$ ${item.precioUnitario.toLocaleString()}</td>
            <td class="p-3 text-right font-semibold">$ ${item.subtotal.toLocaleString()}</td>
            <td class="p-3 text-center">
                <button type="button" onclick="eliminarItemOC(${item.id})" class="text-red-500 hover:text-red-700">
                    <i data-lucide="trash-2" class="w-4 h-4 inline"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
    calcularTotalOC();
}

function actualizarCantidadItemOC(id, nuevaCantidad) {
    const cantidad = Number(nuevaCantidad);
    const item = itemsOCActual.find(i => i.id === id);
    if (!item) return;
    if (!Number.isFinite(cantidad) || cantidad <= 0) { renderizarTablaOC(); mostrarValidacionOC('Ingresá una cantidad válida mayor que cero.'); return; }
    item.cantidad = cantidad;
    item.subtotal = item.cantidad * item.precioUnitario;
    renderizarTablaOC();
}

function calcularTotalOC() {
    const total = itemsOCActual.reduce((acc, i) => acc + i.subtotal, 0);
    document.getElementById('cant-items-oc').innerText = itemsOCActual.length;
    document.getElementById('total-oc-monto').innerText = `$ ${total.toLocaleString()}`;
    return total;
}

function resetFormularioOC() {
    itemsOCActual = [];
    proveedorSeleccionadoOC = null;
    ordenCompraEnConversionId = null;
    presupuestoIncluidoOCId = null;
    contextoOrdenCompraEnPresupuesto = null;
    limpiarValidacionOC();
    document.getElementById('oc-presupuesto-autocompletar').value = '';
    document.getElementById('select-oc-presupuesto').value = '';
    document.getElementById('ficha-proveedor-oc').classList.add('hidden');
    document.getElementById('oc-condicion-pago').selectedIndex = 0;
    document.getElementById('oc-observaciones').value = '';
    document.getElementById('oc-mp-autocompletar').value = '';
    document.getElementById('oc-mp-select').value = '';
    document.getElementById('oc-mp-cant').value = 1;
    renderizarTablaOC();
    lucide.createIcons();
}

function confirmarOrdenCompra() {
    if (!ordenCompraEnConversionId || !proveedorSeleccionadoOC) return mostrarValidacionOC('Seleccioná un presupuesto de proveedor confirmado para continuar.');
    if (itemsOCActual.length === 0) return mostrarValidacionOC('Añadí al menos una materia prima a la orden.');
    const condicionPago = document.getElementById('oc-condicion-pago').value;
    if (!condicionPago) return mostrarValidacionOC('Seleccioná la condición de pago.');

    const presupuesto = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === ordenCompraEnConversionId);
    const incluidoPendiente = presupuesto && presupuesto.id_presupuesto_proveedor === presupuestoIncluidoOCId && presupuesto.estado === 'Pendiente';
    if (!presupuesto || (presupuesto.estado !== 'Confirmado' && !incluidoPendiente) || destinoPresupuestoProveedor(presupuesto) === 'Maquinaria') return mostrarValidacionOC('El presupuesto seleccionado ya no está disponible para esta orden.');
    const detalleCotizado = presupuesto.detalle || [];
    const proveedorCotizado = presupuesto.proveedorObj || listaProveedores.find(p => p.numero_documento === presupuesto.proveedorDocumento);
    if (proveedorCotizado && proveedorCotizado.numero_documento !== proveedorSeleccionadoOC.numero_documento) return mostrarValidacionOC('El proveedor de la orden no coincide con el proveedor del presupuesto.');
    if (!detalleCotizado.length) return mostrarValidacionOC('El presupuesto asociado no tiene detalle de materias primas. Editalo y agregá sus productos, cantidades y precios antes de emitir la orden.');
    const cotizadas = new Map(detalleCotizado.map(d => [String(d.clave || d.clave_catalogo || d.id_materia_prima), d]));
    for (const item of itemsOCActual) {
        const cotizado = cotizadas.get(String(item.clave));
        if (!cotizado) return mostrarValidacionOC(`La materia prima "${item.nombre}" no está incluida en el presupuesto asociado.`);
        const cantidadMaxima = Number(cotizado.cantidad);
        const precioMaximo = Number(cotizado.precioUnitario ?? cotizado.precio_unitario);
        if (!Number.isFinite(cantidadMaxima) || Math.abs(item.cantidad - cantidadMaxima) > 0.0001) return mostrarValidacionOC(`La cantidad de "${item.nombre}" debe coincidir con la cotizada (${cantidadMaxima || 0}).`);
        if (!Number.isFinite(precioMaximo) || Math.abs(item.precioUnitario - precioMaximo) > 0.01) return mostrarValidacionOC(`El precio unitario de "${item.nombre}" no coincide con el presupuesto.`);
    }
    const clavesOrden = new Set(itemsOCActual.map(i => String(i.clave)));
    const itemCotizadoFaltante = detalleCotizado.find(d => !clavesOrden.has(String(d.clave || d.clave_catalogo || d.id_materia_prima)));
    if (itemCotizadoFaltante) return mostrarValidacionOC(`Agregá "${itemCotizadoFaltante.nombre || itemCotizadoFaltante.clave}" que figura en el presupuesto asociado.`);
    const total = calcularTotalOC();
    const totalCotizado = Number(presupuesto.total_estimado);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(totalCotizado) || Math.abs(total - totalCotizado) > 0.01) return mostrarValidacionOC('El total de la orden debe coincidir con el total del presupuesto asociado.');

    const observaciones = document.getElementById('oc-observaciones').value.trim();
    const detalle = itemsOCActual.map(i => ({ ...i }));
    const ahora = new Date();

    const nuevaOrden = {
        id: numOrdenCompraContador++, id_presupuesto_proveedor: ordenCompraEnConversionId,
        proveedorObj: proveedorSeleccionadoOC, proveedor: proveedorSeleccionadoOC.nombreMostrado,
        fecha_emision: ahora.toISOString().slice(0, 10), hora_emision: ahora.toTimeString().slice(0, 5),
        condicion_pago: condicionPago, estado: 'Enviada', observaciones, detalle, total
    };
    listaOrdenesCompra.unshift(nuevaOrden);

    presupuesto.estado = 'Convertido'; presupuesto.idOrdenCompraGenerada = nuevaOrden.id;

    guardarDatos();
    presupuestoIncluidoOCId = null;
    alert(`¡Orden de Compra ${formatearIdentificador("OC", nuevaOrden.id)} emitida a "${proveedorSeleccionadoOC.nombreMostrado}"!`);
    volverAlListadoCompras();
}

// ==========================================
// ÓRDENES DE COMPRA (listado)
// ==========================================
let ordenOCCampo = null;
let ordenOCDireccion = null;
let filtroOCEstadoSeleccionado = '';

function actualizarEstadoPagoOrdenCompra(idOrdenCompra) {
    const orden = listaOrdenesCompra.find(oc => Number(oc.id) === Number(idOrdenCompra));
    if (!orden) return '';
    const comprobantesCompra = listaComprobantesCompraProveedor.filter(c => Number(c.id_orden_compra_proveedor) === Number(idOrdenCompra));
    if (!comprobantesCompra.length) {
        orden.estado_pago = 'Pendiente de pago';
        return orden.estado_pago;
    }
    const importes = comprobantesCompra.map(compra => ({
        total: Number(compra.total) || 0,
        pagado: listaComprobantesPagoProveedor
            .filter(p => Number(p.id_comprobante_compra_proveedor) === Number(compra.id) && (p.condicion || 'Vigente') !== 'Anulado')
            .reduce((suma, pago) => suma + (Number(pago.total) || 0), 0)
    }));
    orden.estado_pago = importes.every(i => i.total > 0 && i.pagado >= i.total)
        ? 'Pagada'
        : importes.some(i => i.pagado > 0) ? 'Pago parcial' : 'Pendiente de pago';
    return orden.estado_pago;
}

function renderizarTablaOrdenesCompra() {
    const tbody = document.getElementById('tabla-ordenes-compra');
    tbody.innerHTML = '';

    const ordenesValidas = listaOrdenesCompra.filter(oc => oc.estado !== 'Cancelada');
    document.getElementById('kpi-oc-total-ordenes').innerText = listaOrdenesCompra.length;
    document.getElementById('kpi-oc-enviadas').innerText = listaOrdenesCompra.filter(oc => ['Enviada', 'Recepción parcial'].includes(oc.estado)).length;
    document.getElementById('kpi-oc-proveedores').innerText = new Set(ordenesValidas.map(oc => oc.proveedorObj)).size;
    actualizarTarjetasMonto();
    const ticketPromedio = ordenesValidas.length ? ordenesValidas.reduce((a, oc) => a + oc.total, 0) / ordenesValidas.length : 0;
    document.getElementById('kpi-oc-ticket-promedio').innerText = `$ ${Math.round(ticketPromedio).toLocaleString()}`;

    const terminoNum = normalizarTexto(document.getElementById('buscar-num-oc')?.value || '').trim();
    const terminoPresupuesto = normalizarTexto(document.getElementById('buscar-num-presupuesto-oc')?.value || '').trim();
    const terminoProveedor = normalizarTexto(document.getElementById('buscar-proveedor-oc')?.value || '').trim();
    const fechaDesde = document.getElementById('buscar-fecha-desde-oc')?.value || '';
    const fechaHasta = document.getElementById('buscar-fecha-hasta-oc')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-oc')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-oc')?.value || '';

    let ordenesFiltradas = listaOrdenesCompra.filter(oc => {
        const proveedor = oc.proveedorObj ? oc.proveedorObj.nombreMostrado : (oc.proveedor || '');
        return (!terminoNum || String(oc.id).includes(terminoNum)) &&
            (!terminoPresupuesto || (oc.id_presupuesto_proveedor && String(oc.id_presupuesto_proveedor).includes(terminoPresupuesto))) &&
            (!terminoProveedor || normalizarTexto(proveedor).includes(terminoProveedor)) &&
            (!filtroOCEstadoSeleccionado || oc.estado === filtroOCEstadoSeleccionado) &&
            coincideRangoFecha(fechaDesde, fechaHasta, oc.fecha_emision) &&
            coincideRangoMonto(montoDesde, montoHasta, oc.total);
    });

    if (ordenOCCampo && ordenOCDireccion) {
        ordenesFiltradas.sort((a, b) => {
            const va = (a.proveedorObj ? a.proveedorObj.nombreMostrado : (a.proveedor || '')) || '';
            const vb = (b.proveedorObj ? b.proveedorObj.nombreMostrado : (b.proveedor || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenOCDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenOC();
    actualizarIconoFiltroEstadoOC();

    if (!ordenesFiltradas.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron órdenes de compra con ese criterio.</td></tr>`;
    }
    ordenesFiltradas.forEach(oc => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        const activa = oc.estado === 'Enviada';
        const aptaRecepcion = ['Enviada', 'Recepción parcial'].includes(oc.estado);
        const fechaFormateada = oc.fecha_emision ? new Date(oc.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const estadoPago = actualizarEstadoPagoOrdenCompra(oc.id);
        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador('OC', oc.id)}</td>
            <td class="px-6 py-4 text-slate-500">${oc.id_presupuesto_proveedor ? `${formatearIdentificador("PRES-PROV", String(oc.id_presupuesto_proveedor).padStart(4, '0'))}` : '-'}</td>
            <td class="px-6 py-4 text-slate-800">${oc.proveedorObj ? oc.proveedorObj.nombreMostrado : (oc.proveedor || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${fechaFormateada}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${oc.total.toLocaleString()}</td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${COLOR_ESTADO_ORDEN_COMPRA[oc.estado]} text-xs font-semibold rounded-full whitespace-nowrap">${oc.estado}</span></td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${COLOR_ESTADO_PAGO_ORDEN_COMPRA[estadoPago] || ''} text-xs font-semibold rounded-full whitespace-nowrap">${estadoPago}</span></td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verDetalleOrdenCompra(${oc.id})" title="Ver detalle" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${aptaRecepcion && usuarioInternoActual?.rol === 'Administrador' ? `<button onclick="irARegistrarRemito(${oc.id})" title="Registrar recepción" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="package-check" class="w-4 h-4"></i></button>` : ''}
                    ${activa ? `<button onclick="cancelarOrdenCompra(${oc.id})" title="Cancelar orden" class="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"><i data-lucide="x-circle" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

function alternarOrdenOC(campo) {
    if (ordenOCCampo !== campo) { ordenOCCampo = campo; ordenOCDireccion = 'asc'; }
    else if (ordenOCDireccion === 'asc') { ordenOCDireccion = 'desc'; }
    else { ordenOCCampo = null; ordenOCDireccion = null; }
    renderizarTablaOrdenesCompra();
}

function actualizarIconosOrdenOC() {
    ['proveedor'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}-oc`);
        if (!boton) return;
        const activo = ordenOCCampo === campo;
        const icono = activo && ordenOCDireccion === 'asc' ? 'arrow-up' : activo && ordenOCDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroEstadoOC(valor) {
    filtroOCEstadoSeleccionado = valor;
    document.getElementById('pop-estado-oc').classList.add('hidden');
    renderizarTablaOrdenesCompra();
}
function actualizarIconoFiltroEstadoOC() {
    const boton = document.getElementById('btn-filtro-estado-oc');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroOCEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado-oc').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroOCEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroOCEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroOCEstadoSeleccionado);
    });
}

function avanzarEstadoOrdenCompra(id) {
    const oc = listaOrdenesCompra.find(o => o.id === id);
    if (!oc || oc.estado !== 'Enviada') return;
    irARegistrarRemito(id);
}

function cancelarOrdenCompra(id) {
    if (!confirm(`¿Confirma la cancelación de la orden de compra ${formatearIdentificador("OC", id)}?`)) return;
    const oc = listaOrdenesCompra.find(o => o.id === id);
    if (!oc) return;
    oc.estado = 'Cancelada';
    guardarDatos();
    renderizarTablaOrdenesCompra();
}

function tarjetaProveedorComprasHTML(proveedor, nombreFallback, etiquetaExtra, valorExtra) {
    return `
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1 text-xs">
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"><i data-lucide="truck" class="w-3.5 h-3.5"></i>Proveedor</h3>
            ${proveedor ? `
                <p><b class="text-slate-700">Nombre:</b> ${proveedor.nombreMostrado}</p>
                <p><b class="text-slate-700">Documento:</b> ${proveedor.documentoCompleto}</p>
                <p><b class="text-slate-700">Domicilio:</b> ${proveedor.direccionCompleta}</p>
                <p><b class="text-slate-700">Teléfono:</b> ${proveedor.telefono || '-'}</p>` : `<p><b class="text-slate-700">Nombre:</b> ${nombreFallback || '-'}</p>`}
            ${etiquetaExtra ? `<p><b class="text-slate-700">${etiquetaExtra}:</b> ${valorExtra || '-'}</p>` : ''}
        </div>`;
}

function verDetalleOrdenCompra(id) {
    const oc = listaOrdenesCompra.find(o => o.id === id);
    if (!oc) return;
    inicializarCantidadesRecepcionOC();
    const p = oc.proveedorObj;
    const fechaFormateada = oc.fecha_emision ? new Date(oc.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';

    const filas = (oc.detalle || []).map(i => `
        <tr class="border-b border-slate-100">
            <td class="py-2 text-slate-500">${i.tipo}</td>
            <td class="py-2 text-slate-500">${i.marca}</td>
            <td class="py-2">${i.nombre}</td>
            <td class="py-2 text-right">${i.cantidad}</td>
            <td class="py-2 text-right">${Number(i.cantidad_recibida || 0)}</td>
            <td class="py-2 text-right">${Number(i.cantidad_pendiente ?? (Number(i.cantidad) - Number(i.cantidad_recibida || 0)))}</td>
            <td class="py-2 text-right">$ ${i.precioUnitario.toLocaleString()}</td>
            <td class="py-2 text-right">$ ${i.subtotal.toLocaleString()}</td>
        </tr>`).join('');

    const fechaRecepcionFormateada = oc.fecha_recepcion ? new Date(oc.fecha_recepcion + 'T00:00:00').toLocaleDateString('es-AR') : null;

    document.getElementById('area-detalle-orden-compra').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
                <h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1>
                <p class="text-xs text-slate-500">Orden de Compra a Proveedor</p>
                <p class="text-sm font-bold text-slate-800 mt-2">${formatearIdentificador('OC', oc.id)}</p>
                ${oc.id_presupuesto_proveedor ? `<p class="text-xs text-slate-400 mt-1">Generada desde ${formatearIdentificador("PRES-PROV", String(oc.id_presupuesto_proveedor).padStart(4, '0'))}</p>` : ''}
            </div>
            <div class="text-right text-xs text-slate-500 space-y-0.5">
                <p><b class="text-slate-700">Fecha de Emisión:</b> ${fechaFormateada}</p><p class="pl-1">${oc.hora_emision || '-'} hs</p>
                <p><b class="text-slate-700">Fecha de Recepción:</b> ${fechaRecepcionFormateada || 'Aún no recibida'}</p><p class="pl-1">${fechaRecepcionFormateada ? `${oc.hora_recepcion || '-'} hs` : ''}</p>
            </div>
        </div>

        ${tarjetaProveedorComprasHTML(p, oc.proveedor, 'Condición de Pago', oc.condicion_pago)}

        <div>
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Detalle de Materias Primas</h3>
            <table class="w-full text-xs text-left">
                <thead class="border-b border-slate-300 uppercase text-slate-500">
                    <tr><th class="py-2">Tipo</th><th class="py-2">Marca</th><th class="py-2">Producto</th><th class="py-2 text-right">Pedida</th><th class="py-2 text-right">Recibida</th><th class="py-2 text-right">Pendiente</th><th class="py-2 text-right">P. Unitario</th><th class="py-2 text-right">Subtotal</th></tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>

        ${oc.observaciones ? `
        <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
            <b>Observaciones:</b> ${oc.observaciones}
        </div>` : ''}

        <div class="border-t border-slate-200 pt-4 flex items-baseline gap-2">
            <span class="text-sm font-semibold text-slate-500">Total:</span>
            <span class="text-lg font-bold text-slate-900">$ ${oc.total.toLocaleString()}</span>
        </div>
    `;
    lucide.createIcons();
    mostrarSubvistaCompras('detalle-orden-compra');
}

// ==========================================
// PRESUPUESTOS DE PROVEEDORES
// ==========================================
// El presupuesto del proveedor se carga como archivo (PDF/imagen) + datos mínimos para el listado.
// Ciclo: Pendiente -> Confirmado (se puede avisar al proveedor por correo) -> Convertido (generó su Orden de Compra).
let proveedorSeleccionadoPresupuesto = null;
let archivoPresupuestoProveedorActual = null; // { nombre, tipo, datos (data URL) }
let presupuestoProveedorEnEdicionId = null;
let ordenPresupuestoProveedorCampo = null;
let ordenPresupuestoProveedorDireccion = null;
let filtroPresupuestoProveedorEstadoSeleccionado = '';
let filtroPresupuestoDestinoSeleccionado = '';
function destinoPresupuestoProveedor(pr) { return pr.destino || 'Materia Prima'; }

// Si Producción generó una Nota de Pedido de MP por faltante de stock, la precarga como ítems de la Orden de Compra
// (las cantidades ya vienen en envases del catálogo de compra).
function precargarNotaPedidoMPPendiente() {
    const crudo = sessionStorage.getItem('notaPedidoMPPendiente');
    if (!crudo) return;
    sessionStorage.removeItem('notaPedidoMPPendiente');
    try {
        JSON.parse(crudo).forEach(f => {
            const cat = CATALOGO_MATERIAS_PRIMAS.find(c => c.clave === f.clave);
            if (!cat) return;
            const cantidad = Math.ceil(f.cantidad);
            itemsOCActual.push({ id: Date.now() + Math.random(), clave: cat.clave, tipo: nombreTipoMateriaPrima(cat.id_tipo_materia_prima), marca: nombreMarca(cat.id_marca), nombre: cat.nombre, cantidad, precioUnitario: cat.precio, subtotal: cantidad * cat.precio });
        });
        renderizarTablaOC();
        document.getElementById('oc-observaciones').value = 'Generado automáticamente desde Producción por faltante de materia prima.';
    } catch (e) { /* nota corrupta o vacía: se ignora */ }
}

function elegirArchivoPresupuestoProveedor(input) {
    const archivo = input.files[0];
    input.value = '';
    if (!archivo) return;
    leerArchivoAdjunto(archivo, document.getElementById('presup-destino')?.value === 'Maquinaria')
        .then(adjunto => {
            archivoPresupuestoProveedorActual = adjunto;
            mostrarArchivoPresupuestoProveedor();
        })
        .catch(error => alert(error.message));
}

function mostrarArchivoPresupuestoProveedor() {
    const p = document.getElementById('presup-archivo-nombre');
    p.innerHTML = archivoPresupuestoProveedorActual
        ? `<span class="inline-flex items-center gap-1.5 text-emerald-700 font-medium"><i data-lucide="file-check-2" class="w-4 h-4"></i>${archivoPresupuestoProveedorActual.nombre}</span>`
        : '';
    lucide.createIcons();
}

function irARegistrarPresupuestoProveedor() {
    contextoOrdenCompraEnPresupuesto = null;
    presupuestoIncluidoOCId = null;
    resetFormularioPresupuestoProveedor();
    mostrarSubvistaCompras('registrar-presupuesto-proveedor');
    if (window.location.hash !== '#registrar-presupuesto') window.location.hash = 'registrar-presupuesto';
}

function volverAPresupuestosProveedor() {
    renderizarTablaPresupuestosProveedor();
    mostrarSubvistaCompras('presupuestos-proveedor');
    if (window.location.hash !== '#presupuestos') window.location.hash = 'presupuestos';
}

function filtrarProveedoresAutocompletadoPresupuesto() {
    const input = document.getElementById('presup-prov-autocompletar');
    const cont = document.getElementById('presup-prov-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('select-presup-proveedor').value = '';
    proveedorSeleccionadoPresupuesto = null;
    document.getElementById('ficha-proveedor-presupuesto').classList.add('hidden');

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = listaProveedores.filter(p => p.estado_activo && (normalizarTexto(`${p.nombre} ${p.apellido}`).includes(termino) || normalizarTexto(p.razon_social).includes(termino) || normalizarTexto(p.numero_documento).includes(termino)));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(p => {
        const idx = listaProveedores.indexOf(p);
        return `<button type="button" onmousedown="event.preventDefault(); elegirProveedorPresupuesto(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${p.nombreMostrado}</span>
            <span class="block text-[11px] text-slate-400">${p.rubro || '-'} · ${p.documentoCompleto}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#presup-prov-autocompletar') && !e.target.closest('#presup-prov-autocompletar-opciones')) {
        document.getElementById('presup-prov-autocompletar-opciones')?.classList.add('hidden');
    }
});

function elegirProveedorPresupuesto(idx) {
    proveedorSeleccionadoPresupuesto = listaProveedores[idx];
    document.getElementById('presup-prov-autocompletar').value = proveedorSeleccionadoPresupuesto.nombreMostrado;
    document.getElementById('select-presup-proveedor').value = idx;
    document.getElementById('presup-prov-autocompletar-opciones').classList.add('hidden');

    const ficha = document.getElementById('ficha-proveedor-presupuesto');
    const p = proveedorSeleccionadoPresupuesto;
    ficha.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <p><b class="text-slate-700">Rubro:</b> ${p.rubro || '-'}</p>
            <p><b class="text-slate-700">Documento:</b> ${p.documentoCompleto}</p>
            <p><b class="text-slate-700">Dirección:</b> ${p.direccionCompleta}</p>
        </div>`;
    ficha.classList.remove('hidden');
}

// Alta rápida de una materia prima desde la Orden de Compra: queda en el catálogo de Materias Primas (Producción)
// y, si está activa, se suma al catálogo de compra y queda elegida en el buscador de la orden.
function abrirModalNuevaMateriaPrimaCompras() {
    document.getElementById('nmp-nombre').value = document.getElementById('oc-mp-autocompletar').value.trim();
    poblarSelectTipoMateriaPrima('nmp-tipo');
    poblarSelectMarcaMateriaPrima('nmp-marca');
    poblarSelectUnidadMedida('nmp-unidad');
    document.getElementById('nmp-factor').value = 1;
    document.getElementById('nmp-precio').value = '';
    document.getElementById('nmp-stock-actual').value = 0;
    document.getElementById('nmp-stock-minimo').value = 0;
    document.getElementById('nmp-stock-maximo').value = 0;
    document.getElementById('nmp-estado').value = 'true';
    document.getElementById('nmp-tiene-vencimiento').checked = false;
    document.getElementById('nmp-fecha-vencimiento').value = '';
    document.getElementById('wrap-nmp-vencimiento').classList.add('hidden');
    document.getElementById('modal-nueva-mp-presupuesto').classList.remove('hidden');
    lucide.createIcons();
}

function cerrarModalNuevaMateriaPrimaCompras() {
    document.getElementById('modal-nueva-mp-presupuesto').classList.add('hidden');
}

function guardarNuevaMateriaPrimaCompras() {
    const nombre = document.getElementById('nmp-nombre').value.trim();
    const idTipo = parseInt(document.getElementById('nmp-tipo').value);
    const idMarca = parseInt(document.getElementById('nmp-marca').value);
    const idUnidad = parseInt(document.getElementById('nmp-unidad').value);
    const factor = parseFloat(document.getElementById('nmp-factor').value) || 1;
    const precio = parseFloat(document.getElementById('nmp-precio').value);
    const stockActual = parseFloat(document.getElementById('nmp-stock-actual').value) || 0;
    const stockMinimo = parseFloat(document.getElementById('nmp-stock-minimo').value) || 0;
    const stockMaximo = parseFloat(document.getElementById('nmp-stock-maximo').value) || 0;
    const estadoActiva = document.getElementById('nmp-estado').value === 'true';
    const tieneVencimiento = document.getElementById('nmp-tiene-vencimiento').checked;
    const fechaVencimiento = document.getElementById('nmp-fecha-vencimiento').value || null;

    if (!nombre) return alert('Ingrese el nombre de la materia prima.');
    if (!idTipo) return alert('Seleccione el tipo de materia prima.');
    if (!idMarca) return alert('Seleccione la marca.');
    if (!idUnidad) return alert('Seleccione la unidad de medida.');
    if (!precio || precio <= 0) return alert('Ingrese un precio unitario válido.');
    if (tieneVencimiento && !fechaVencimiento) return alert('Ingrese la fecha de vencimiento.');
    if (listaMateriasPrimas.some(m => normalizarTexto(m.nombre_materia_prima) === normalizarTexto(nombre))) return alert(`Ya existe una materia prima llamada "${nombre}".`);

    const mp = new MateriaPrima(numMateriaPrimaContador++, idUnidad, idTipo, idMarca, nombre, '', estadoActiva, factor, stockActual, stockMinimo, stockMaximo, tieneVencimiento, tieneVencimiento ? fechaVencimiento : null, precio);
    listaMateriasPrimas.push(mp);
    const idxCatalogo = estadoActiva ? agregarMateriaPrimaAlCatalogoCompras(mp) : -1;
    guardarDatos();
    cerrarModalNuevaMateriaPrimaCompras();

    if (!estadoActiva) return alert(`Materia prima "${nombre}" registrada como Inactiva: no se puede comprar hasta activarla.`);
    elegirMateriaPrimaOC(idxCatalogo);
    alert(`¡Materia prima "${nombre}" registrada! Ya quedó elegida: indicá la cantidad y agregala a la orden.`);
}

function poblarOrdenesMantenimientoPresupuesto() {
    const select = document.getElementById('presup-orden-mantenimiento');
    if (!select) return;
    select.innerHTML = `<option value="">Seleccioná una orden de mantenimiento</option>` + listaOrdenesMantenimiento.map(o => {
        const maquinas = (o.detalle || []).map(d => d.nombre_maquinaria).filter(Boolean).join(', ');
        return `<option value="${o.id_orden_mantenimiento}">${formatearIdentificador('MANT', String(o.id_orden_mantenimiento).padStart(4, '0'))} · ${maquinas || 'Maquinaria'} · ${o.fecha_emision || '-'}</option>`;
    }).join('');
}

function actualizarTipoPresupuestoProveedor() {
    const maquinaria = document.getElementById('presup-destino')?.value === 'Maquinaria';
    document.getElementById('wrap-presup-orden-mantenimiento')?.classList.toggle('hidden', !maquinaria);
    document.getElementById('wrap-presup-pedido-mp')?.classList.toggle('hidden', maquinaria);
    document.getElementById('wrap-presup-detalle-mp')?.classList.toggle('hidden', maquinaria);
    const titulo = document.getElementById('titulo-form-presupuesto-proveedor');
    if (titulo && !presupuestoProveedorEnEdicionId) titulo.textContent = maquinaria ? 'Registrar presupuesto de maquinaria' : 'Registrar Presupuesto';
    const inputArchivo = document.getElementById('presup-archivo');
    if (inputArchivo) inputArchivo.accept = maquinaria ? 'application/pdf,.pdf' : '.pdf,image/*';
    const ayuda = document.getElementById('presup-archivo-ayuda');
    if (ayuda) ayuda.textContent = maquinaria ? 'PDF, hasta 1 MB' : 'PDF o imagen, hasta 1 MB';
    if (maquinaria && archivoPresupuestoProveedorActual && archivoPresupuestoProveedorActual.tipo !== 'application/pdf') {
        archivoPresupuestoProveedorActual = null;
        mostrarArchivoPresupuestoProveedor();
    }
}

function aplicarContextoPresupuestoMaquinaria() {
    const id = Number(sessionStorage.getItem('presupuestoMaquinariaContexto')) || 0;
    if (!id) return;
    sessionStorage.removeItem('presupuestoMaquinariaContexto');
    document.getElementById('presup-destino').value = 'Maquinaria';
    actualizarTipoPresupuestoProveedor();
    if (listaOrdenesMantenimiento.some(o => o.id_orden_mantenimiento === id)) {
        document.getElementById('presup-orden-mantenimiento').value = String(id);
    }
}

function resetFormularioPresupuestoProveedor() {
    archivoPresupuestoProveedorActual = null;
    proveedorSeleccionadoPresupuesto = null;
    presupuestoProveedorEnEdicionId = null;
    document.getElementById('titulo-form-presupuesto-proveedor').innerText = 'Registrar Presupuesto';
    document.getElementById('btn-guardar-presupuesto-proveedor').innerHTML = '<i data-lucide="upload" class="w-4 h-4"></i><span>Cargar Presupuesto</span>';
    document.getElementById('presup-prov-autocompletar').value = '';
    document.getElementById('select-presup-proveedor').value = '';
    document.getElementById('ficha-proveedor-presupuesto').classList.add('hidden');
    document.getElementById('presup-fecha-emision').value = new Date().toISOString().slice(0, 10);
    document.getElementById('presup-fecha-vencimiento').value = '';
    document.getElementById('presup-total').value = '';
    document.getElementById('presup-destino').value = 'Materia Prima';
    detallePresupuestoProveedorActual = [];
    poblarPedidosMateriaPrimaPresupuesto();
    poblarMateriasPrimasPresupuesto();
    renderizarDetallePresupuestoProveedor();
    document.getElementById('presup-pedido-mp').value = '';
    const error = document.getElementById('presup-validacion');
    if (error) { error.textContent = ''; error.classList.add('hidden'); }
    poblarOrdenesMantenimientoPresupuesto();
    document.getElementById('presup-orden-mantenimiento').value = '';
    actualizarTipoPresupuestoProveedor();
    document.getElementById('presup-proveedor-empleado-nombre').textContent = `${usuarioInternoActual.nombre} (${usuarioInternoActual.rol})`;
    mostrarArchivoPresupuestoProveedor();
}

function poblarPedidosMateriaPrimaPresupuesto() {
    const select = document.getElementById('presup-pedido-mp');
    if (!select) return;
    select.innerHTML = '<option value="">Sin pedido asociado</option>' + listaPedidosMateriaPrima.map(p => {
        const codigo = formatearIdentificador('PED-MP', String(p.id_pedido_materia_prima).padStart(4, '0'));
        const fecha = p.fecha_emision || '-';
        const estado = p.estado || 'Registrado';
        const articulos = (p.detalle || []).map(d => `${d.nombre || d.clave} × ${d.cantidad}`).join(', ');
        return `<option value="${p.id_pedido_materia_prima}">${codigo} · ${fecha} · ${estado}${articulos ? ` · ${articulos}` : ''}</option>`;
    }).join('');
}

function poblarMateriasPrimasPresupuesto() {
    const select = document.getElementById('presup-mp-producto');
    if (!select) return;
    select.innerHTML = '<option value="">Seleccioná una materia prima</option>' + CATALOGO_MATERIAS_PRIMAS.map(m => `<option value="${m.clave}">${m.nombre}</option>`).join('');
}

function agregarDetallePresupuestoProveedor() {
    const clave = document.getElementById('presup-mp-producto').value;
    const materia = CATALOGO_MATERIAS_PRIMAS.find(m => m.clave === clave);
    const cantidad = Number(document.getElementById('presup-mp-cantidad').value);
    const precioUnitario = Number(document.getElementById('presup-mp-precio').value);
    const error = document.getElementById('presup-detalle-error');
    const mostrarError = mensaje => { error.textContent = mensaje; error.classList.remove('hidden'); };
    if (!materia) return mostrarError('Seleccioná una materia prima del catálogo.');
    if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(precioUnitario) || precioUnitario <= 0) return mostrarError('Ingresá una cantidad y un precio unitario mayores que cero.');
    error.classList.add('hidden');
    const existente = detallePresupuestoProveedorActual.find(d => d.clave === clave);
    if (existente) { existente.cantidad = cantidad; existente.precio_unitario = precioUnitario; existente.subtotal = cantidad * precioUnitario; }
    else detallePresupuestoProveedorActual.push({ clave, nombre: materia.nombre, cantidad, precio_unitario: precioUnitario, subtotal: cantidad * precioUnitario });
    document.getElementById('presup-mp-producto').value = '';
    document.getElementById('presup-mp-cantidad').value = '';
    document.getElementById('presup-mp-precio').value = '';
    renderizarDetallePresupuestoProveedor();
}

function eliminarDetallePresupuestoProveedor(clave) {
    detallePresupuestoProveedorActual = detallePresupuestoProveedorActual.filter(d => d.clave !== clave);
    renderizarDetallePresupuestoProveedor();
}

function renderizarDetallePresupuestoProveedor() {
    const tbody = document.getElementById('tabla-detalle-presupuesto-mp');
    if (!tbody) return;
    tbody.innerHTML = detallePresupuestoProveedorActual.map(d => `<tr><td class="p-2">${d.nombre}</td><td class="p-2 text-right">${d.cantidad}</td><td class="p-2 text-right">$ ${Number(d.precio_unitario).toLocaleString()}</td><td class="p-2 text-right">$ ${Number(d.subtotal).toLocaleString()}</td><td class="p-2 text-center"><button type="button" onclick="eliminarDetallePresupuestoProveedor('${d.clave}')" class="text-red-600 hover:underline">Quitar</button></td></tr>`).join('');
    if (detallePresupuestoProveedorActual.length) {
        const total = detallePresupuestoProveedorActual.reduce((sum, d) => sum + Number(d.subtotal), 0);
        document.getElementById('presup-total').value = total.toFixed(2);
    }
}

function cancelarFormularioPresupuestoProveedor() {
    if (contextoOrdenCompraEnPresupuesto) volverOrdenCompraDesdePresupuesto();
    else volverAPresupuestosProveedor();
}

function editarPresupuestoProveedor(id) {
    const presupuesto = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id);
    if (!presupuesto || presupuesto.estado !== 'Pendiente') return;

    resetFormularioPresupuestoProveedor();
    presupuestoProveedorEnEdicionId = id;
    archivoPresupuestoProveedorActual = presupuesto.archivo || null;

    document.getElementById('titulo-form-presupuesto-proveedor').innerText = `Editar Presupuesto ${formatearIdentificador("PRES-PROV", String(id).padStart(4, '0'))}`;
    document.getElementById('btn-guardar-presupuesto-proveedor').innerHTML = '<i data-lucide="save" class="w-4 h-4"></i><span>Guardar Cambios</span>';

    elegirProveedorPresupuesto(listaProveedores.indexOf(presupuesto.proveedorObj));
    document.getElementById('presup-fecha-emision').value = presupuesto.fecha_emision || '';
    document.getElementById('presup-fecha-vencimiento').value = presupuesto.fecha_vencimiento || '';
    document.getElementById('presup-total').value = presupuesto.total_estimado || '';
    document.getElementById('presup-destino').value = presupuesto.destino || 'Materia Prima';
    poblarOrdenesMantenimientoPresupuesto();
    document.getElementById('presup-orden-mantenimiento').value = presupuesto.id_orden_mantenimiento || '';
    document.getElementById('presup-pedido-mp').value = presupuesto.id_pedido_materia_prima || '';
    detallePresupuestoProveedorActual = (presupuesto.detalle || []).map(d => ({ ...d, precio_unitario: Number(d.precio_unitario ?? d.precioUnitario) || 0 }));
    renderizarDetallePresupuestoProveedor();
    actualizarTipoPresupuestoProveedor();
    document.getElementById('presup-proveedor-empleado-nombre').textContent = presupuesto.empleado || `${usuarioInternoActual.nombre} (${usuarioInternoActual.rol})`;
    mostrarArchivoPresupuestoProveedor();

    mostrarSubvistaCompras('registrar-presupuesto-proveedor');
    if (window.location.hash !== '#registrar-presupuesto') window.location.hash = 'registrar-presupuesto';
    lucide.createIcons();
}

function guardarPresupuestoProveedor() {
    const fechaEmision = document.getElementById('presup-fecha-emision').value;
    const fechaVencimiento = document.getElementById('presup-fecha-vencimiento').value;
    const total = parseFloat(document.getElementById('presup-total').value);
    const destino = document.getElementById('presup-destino').value;
    const ordenMantenimientoId = destino === 'Maquinaria' ? Number(document.getElementById('presup-orden-mantenimiento').value) || 0 : 0;
    const pedidoMateriaPrimaId = destino === 'Materia Prima' ? Number(document.getElementById('presup-pedido-mp').value) || 0 : 0;
    const error = document.getElementById('presup-validacion');
    const rechazar = mensaje => { error.textContent = mensaje; error.classList.remove('hidden'); };
    error.classList.add('hidden');

    if (!proveedorSeleccionadoPresupuesto) return rechazar('Buscá y seleccioná el proveedor.');
    if (!fechaEmision) return rechazar('La fecha de emisión es obligatoria.');
    if (!fechaVencimiento) return rechazar('La fecha de vencimiento es obligatoria.');
    if (fechaVencimiento < fechaEmision) return rechazar('La fecha de vencimiento no puede ser anterior a la de emisión.');
    if (!Number.isFinite(total) || total <= 0) return rechazar('Ingresá un total mayor que cero.');
    if (!archivoPresupuestoProveedorActual) return rechazar('Adjuntá el archivo del presupuesto.');
    if (destino === 'Maquinaria' && archivoPresupuestoProveedorActual.tipo !== 'application/pdf') return rechazar('El presupuesto de maquinaria debe estar adjunto en formato PDF.');
    if (destino === 'Maquinaria' && !ordenMantenimientoId) return rechazar('Seleccioná la orden de mantenimiento asociada.');
    if (ordenMantenimientoId && !listaOrdenesMantenimiento.some(o => o.id_orden_mantenimiento === ordenMantenimientoId)) return rechazar('La orden de mantenimiento seleccionada ya no está disponible.');
    if (destino === 'Materia Prima' && !detallePresupuestoProveedorActual.length) return rechazar('Agregá al menos una materia prima cotizada.');
    if (pedidoMateriaPrimaId && !listaPedidosMateriaPrima.some(p => p.id_pedido_materia_prima === pedidoMateriaPrimaId)) return rechazar('El pedido de materia prima seleccionado ya no está disponible.');
    const totalDetalle = detallePresupuestoProveedorActual.reduce((sum, d) => sum + Number(d.subtotal), 0);
    if (destino === 'Materia Prima' && Math.abs(totalDetalle - total) > 0.01) return rechazar('El total debe coincidir con la suma del detalle cotizado.');

    const datosComunes = {
        proveedorObj: proveedorSeleccionadoPresupuesto, proveedor: proveedorSeleccionadoPresupuesto.nombreMostrado,
        fecha_emision: fechaEmision, fecha_vencimiento: fechaVencimiento, total_estimado: total,
        archivo: archivoPresupuestoProveedorActual, destino, id_orden_mantenimiento: ordenMantenimientoId,
        id_pedido_materia_prima: pedidoMateriaPrimaId,
        detalle: destino === 'Materia Prima' ? detallePresupuestoProveedorActual.map(d => ({ ...d })) : []
    };

    if (presupuestoProveedorEnEdicionId) {
        const presupuesto = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === presupuestoProveedorEnEdicionId);
        Object.assign(presupuesto, datosComunes);
        guardarDatos();
        alert(`¡Presupuesto ${formatearIdentificador("PRES-PROV", String(presupuesto.id_presupuesto_proveedor).padStart(4, '0'))} actualizado con éxito!`);
    } else {
        const nuevoPresupuesto = { id_presupuesto_proveedor: numPresupuestoProveedorContador++, estado: 'Pendiente', idOrdenCompraGenerada: null, idComprobanteCompraGenerado: null, empleado: usuarioInternoActual.nombre, ...datosComunes };
        listaPresupuestosProveedor.unshift(nuevoPresupuesto);
        guardarDatos();
        if (contextoOrdenCompraEnPresupuesto) {
            volverOrdenCompraDesdePresupuesto(nuevoPresupuesto.id_presupuesto_proveedor);
            return;
        }
        alert(`¡Presupuesto ${formatearIdentificador("PRES-PROV", String(nuevoPresupuesto.id_presupuesto_proveedor).padStart(4, '0'))} guardado para "${nuevoPresupuesto.proveedor}"!`);
    }
    volverAPresupuestosProveedor();
}

function renderizarTablaPresupuestosProveedor() {
    const tbody = document.getElementById('tabla-presupuestos-proveedor');
    tbody.innerHTML = '';
    renderizarStatsPresupuestosProveedor();

    const terminoNum = normalizarTexto(document.getElementById('buscar-num-presupuesto-proveedor')?.value || '').trim();
    const terminoProveedor = normalizarTexto(document.getElementById('buscar-proveedor-presupuesto-proveedor')?.value || '').trim();
    const terminoEmpleado = normalizarTexto(document.getElementById('buscar-empleado-presupuesto-proveedor')?.value || '').trim();
    const fechaEmisionExacta = document.getElementById('buscar-emision-presupuesto-proveedor')?.value || '';
    const fechaVencimientoExacta = document.getElementById('buscar-vencimiento-presupuesto-proveedor')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-presupuesto-proveedor')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-presupuesto-proveedor')?.value || '';
    filtroPresupuestoDestinoSeleccionado = document.getElementById('filtro-destino-presupuesto-proveedor')?.value || '';
    const tituloConsulta = document.getElementById('titulo-consulta-presupuestos');
    if (tituloConsulta) tituloConsulta.textContent = filtroPresupuestoDestinoSeleccionado === 'Maquinaria' ? 'Consultar presupuesto de maquinaria' : 'Consultar Presupuestos';

    let filtrados = listaPresupuestosProveedor.filter(pr => {
        const proveedor = pr.proveedorObj ? pr.proveedorObj.nombreMostrado : (pr.proveedor || '');
        return (!terminoNum || String(pr.id_presupuesto_proveedor).includes(terminoNum)) &&
            (!filtroPresupuestoDestinoSeleccionado || destinoPresupuestoProveedor(pr) === filtroPresupuestoDestinoSeleccionado) &&
            (!terminoProveedor || normalizarTexto(proveedor).includes(terminoProveedor)) &&
            (!terminoEmpleado || normalizarTexto(pr.empleado).includes(terminoEmpleado)) &&
            (!filtroPresupuestoProveedorEstadoSeleccionado || pr.estado === filtroPresupuestoProveedorEstadoSeleccionado) &&
            coincideFechaExacta(fechaEmisionExacta, pr.fecha_emision) &&
            coincideFechaExacta(fechaVencimientoExacta, pr.fecha_vencimiento) &&
            coincideRangoMonto(montoDesde, montoHasta, pr.total_estimado);
    });

    if (ordenPresupuestoProveedorCampo && ordenPresupuestoProveedorDireccion) {
        filtrados.sort((a, b) => {
            const va = (a.proveedorObj ? a.proveedorObj.nombreMostrado : (a.proveedor || '')) || '';
            const vb = (b.proveedorObj ? b.proveedorObj.nombreMostrado : (b.proveedor || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenPresupuestoProveedorDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenPresupuestoProveedor();
    actualizarIconoFiltroEstadoPresupuestoProveedor();

    if (!filtrados.length) {
        tbody.innerHTML = `<tr><td colspan="10" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron presupuestos con ese criterio.</td></tr>`;
    }
    filtrados.forEach(pr => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        const fechaEmisionFormateada = pr.fecha_emision ? new Date(pr.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const fechaVencimientoFormateada = pr.fecha_vencimiento ? new Date(pr.fecha_vencimiento + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const ordenMantenimiento = listaOrdenesMantenimiento.find(o => o.id_orden_mantenimiento === Number(pr.id_orden_mantenimiento));
        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador("PRES-PROV", String(pr.id_presupuesto_proveedor).padStart(4, '0'))}</td>
            <td class="px-6 py-4"><span class="px-2.5 py-1 ${destinoPresupuestoProveedor(pr) === 'Maquinaria' ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-700'} text-xs font-semibold rounded-full">${destinoPresupuestoProveedor(pr)}</span></td>
            <td class="px-6 py-4 text-slate-600">${ordenMantenimiento ? formatearIdentificador('MANT', String(ordenMantenimiento.id_orden_mantenimiento).padStart(4, '0')) : '-'}</td>
            <td class="px-6 py-4 text-slate-800">${pr.proveedorObj ? pr.proveedorObj.nombreMostrado : (pr.proveedor || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${pr.empleado || '-'}</td>
            <td class="px-6 py-4 text-slate-500">${fechaEmisionFormateada}</td>
            <td class="px-6 py-4 text-slate-500">${fechaVencimientoFormateada}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${pr.total_estimado.toLocaleString()}</td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${COLOR_ESTADO_PRESUPUESTO_PROVEEDOR[pr.estado] || ''} text-xs font-semibold rounded-full whitespace-nowrap">${pr.estado}</span></td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verPresupuestoProveedor(${pr.id_presupuesto_proveedor})" title="Ver presupuesto" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${pr.archivo ? `<button onclick="abrirArchivoPresupuestoProveedor(${pr.id_presupuesto_proveedor})" title="Ver archivo: ${pr.archivo.nombre}" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="paperclip" class="w-4 h-4"></i></button>` : ''}
                    ${pr.estado === 'Pendiente' ? `<button onclick="editarPresupuestoProveedor(${pr.id_presupuesto_proveedor})" title="Editar presupuesto" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                    <button onclick="confirmarPresupuestoProveedor(${pr.id_presupuesto_proveedor})" title="Confirmar presupuesto" class="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 transition"><i data-lucide="badge-check" class="w-4 h-4"></i></button>` : ''}
                    ${pr.estado !== 'Pendiente' && destinoPresupuestoProveedor(pr) !== 'Maquinaria' ? `<button onclick="notificarProveedorPresupuesto(${pr.id_presupuesto_proveedor})" title="Enviar correo al proveedor" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="mail" class="w-4 h-4"></i></button>` : ''}
                    ${destinoPresupuestoProveedor(pr) === 'Maquinaria' && pr.estado === 'Confirmado' ? `<button onclick="registrarComprobanteCompraMaquinaria(${pr.id_presupuesto_proveedor})" title="Registrar comprobante de compra" class="p-2 rounded-lg text-violet-600 hover:bg-violet-50 transition"><i data-lucide="receipt" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

function renderizarStatsPresupuestosProveedor() {
    const contar = estado => listaPresupuestosProveedor.filter(pr => pr.estado === estado).length;
    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('kpi-pres-prov-total', listaPresupuestosProveedor.length);
    set('kpi-pres-prov-pendientes', contar('Pendiente'));
    set('kpi-pres-prov-confirmados', contar('Confirmado'));
    set('kpi-pres-prov-convertidos', contar('Convertido') + contar('Comprado'));
}

function abrirArchivoPresupuestoProveedor(id) {
    abrirArchivoAdjunto(listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id)?.archivo);
}

function confirmarPresupuestoProveedor(id) {
    const pr = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id);
    if (!pr || pr.estado !== 'Pendiente') return;
    const numero = formatearIdentificador("PRES-PROV", String(id).padStart(4, '0'));
    if (!confirm(`¿Confirmar el presupuesto ${numero} de "${pr.proveedor}"? Después ya no se podrá editar.`)) return;
    pr.estado = 'Confirmado';
    pr.fecha_confirmacion = new Date().toISOString().slice(0, 10);
    guardarDatos();
    renderizarTablaPresupuestosProveedor();
    if (confirm(`Presupuesto ${numero} confirmado. ¿Querés avisarle al proveedor por correo ahora?`)) notificarProveedorPresupuesto(id);
}

// No hay servidor de correo: se abre el programa de correo del usuario con el mensaje ya armado.
function notificarProveedorPresupuesto(id) {
    const pr = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id);
    if (!pr || pr.estado === 'Pendiente') return;
    const email = pr.proveedorObj?.email;
    if (!email) return alert(`El proveedor "${pr.proveedor}" no tiene correo electrónico registrado.`);

    const numero = formatearIdentificador("PRES-PROV", String(id).padStart(4, '0'));
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const asunto = `Presupuesto ${numero} confirmado - ${DATOS_EMPRESA.razonSocial}`;
    const cuerpo = [
        `Estimados ${pr.proveedor}:`,
        '',
        `Les informamos que confirmamos su presupuesto ${numero}, emitido el ${fecha(pr.fecha_emision)} por un total de $ ${pr.total_estimado.toLocaleString()}.`,
        pr.idOrdenCompraGenerada ? `Ya emitimos la Orden de Compra ${formatearIdentificador("OC", pr.idOrdenCompraGenerada)} correspondiente.` : 'En breve les enviaremos la Orden de Compra correspondiente.',
        '',
        'Saludos cordiales,',
        usuarioInternoActual.nombre,
        DATOS_EMPRESA.razonSocial
    ].join('\n');

    const enlace = document.createElement('a');
    enlace.href = `mailto:${email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
    enlace.click();

    pr.fecha_notificacion = new Date().toISOString().slice(0, 10);
    guardarDatos();
    if (document.getElementById('vista-presupuesto-proveedor-detalle').classList.contains('hidden')) renderizarTablaPresupuestosProveedor();
    else verPresupuestoProveedor(id);
}

function alternarOrdenPresupuestoProveedor(campo) {
    if (ordenPresupuestoProveedorCampo !== campo) { ordenPresupuestoProveedorCampo = campo; ordenPresupuestoProveedorDireccion = 'asc'; }
    else if (ordenPresupuestoProveedorDireccion === 'asc') { ordenPresupuestoProveedorDireccion = 'desc'; }
    else { ordenPresupuestoProveedorCampo = null; ordenPresupuestoProveedorDireccion = null; }
    renderizarTablaPresupuestosProveedor();
}

function actualizarIconosOrdenPresupuestoProveedor() {
    ['proveedor'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}-presupuesto-proveedor`);
        if (!boton) return;
        const activo = ordenPresupuestoProveedorCampo === campo;
        const icono = activo && ordenPresupuestoProveedorDireccion === 'asc' ? 'arrow-up' : activo && ordenPresupuestoProveedorDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroEstadoPresupuestoProveedor(valor) {
    filtroPresupuestoProveedorEstadoSeleccionado = valor;
    document.getElementById('pop-estado-presupuesto-proveedor').classList.add('hidden');
    renderizarTablaPresupuestosProveedor();
}

function actualizarIconoFiltroEstadoPresupuestoProveedor() {
    const boton = document.getElementById('btn-filtro-estado-presupuesto-proveedor');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPresupuestoProveedorEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado-presupuesto-proveedor').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPresupuestoProveedorEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPresupuestoProveedorEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPresupuestoProveedorEstadoSeleccionado);
    });
}

// Vista del Presupuesto de Proveedor: datos cargados + archivo adjunto + acciones según el estado.
function verPresupuestoProveedor(id) {
    const pr = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id);
    if (!pr) return;
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const boton = (onclick, icono, texto, clases) => `<button type="button" onclick="${onclick}" class="${clases} px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center space-x-2"><i data-lucide="${icono}" class="w-4 h-4"></i><span>${texto}</span></button>`;
    const secundario = 'bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200';
    const primario = 'bg-red-600 hover:bg-red-700 text-white';

    document.getElementById('presupuesto-proveedor-linea').innerHTML = tarjetaProveedorComprasHTML(pr.proveedorObj, pr.proveedor, 'Correo', pr.proveedorObj?.email || '-');
    document.getElementById('presupuesto-proveedor-numero').innerText = formatearIdentificador("PRES-PROV", String(pr.id_presupuesto_proveedor).padStart(4, '0'));
    document.getElementById('presupuesto-proveedor-fecha-emision').textContent = fecha(pr.fecha_emision);
    document.getElementById('presupuesto-proveedor-vencimiento').textContent = fecha(pr.fecha_vencimiento);
    document.getElementById('presupuesto-proveedor-empleado').textContent = pr.empleado || '-';
    document.getElementById('presupuesto-proveedor-estado').innerHTML = `<span class="px-2.5 py-1 ${COLOR_ESTADO_PRESUPUESTO_PROVEEDOR[pr.estado] || ''} text-xs font-semibold rounded-full">${pr.estado}</span>`;
    document.getElementById('presupuesto-proveedor-total-monto').innerText = `$ ${pr.total_estimado.toLocaleString()}`;
    const ordenMantenimiento = listaOrdenesMantenimiento.find(o => o.id_orden_mantenimiento === Number(pr.id_orden_mantenimiento));
    document.getElementById('presupuesto-proveedor-destino').textContent = destinoPresupuestoProveedor(pr);
    document.getElementById('presupuesto-proveedor-orden-mantenimiento').innerHTML = ordenMantenimiento
        ? `${formatearIdentificador('MANT', String(ordenMantenimiento.id_orden_mantenimiento).padStart(4, '0'))} · ${(ordenMantenimiento.detalle || []).map(d => d.nombre_maquinaria).filter(Boolean).join(', ') || 'Maquinaria'}`
        : 'No aplica';

    document.getElementById('presupuesto-proveedor-archivo').innerHTML = pr.archivo
        ? `<div class="flex items-center justify-between gap-3">
               <span class="flex items-center gap-2 text-slate-700 min-w-0"><i data-lucide="${pr.archivo.tipo === 'application/pdf' ? 'file-text' : 'image'}" class="w-5 h-5 text-red-600 shrink-0"></i><span class="truncate">${pr.archivo.nombre}</span></span>
               <button type="button" onclick="abrirArchivoPresupuestoProveedor(${pr.id_presupuesto_proveedor})" class="no-print shrink-0 text-sm font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"><i data-lucide="external-link" class="w-4 h-4"></i>Ver archivo</button>
           </div>`
        : `<p class="text-slate-400">Sin archivo adjunto.</p>`;

    const notificacion = document.getElementById('presupuesto-proveedor-notificacion');
    notificacion.textContent = pr.fecha_notificacion ? `Se avisó al proveedor por correo el ${fecha(pr.fecha_notificacion)}.` : '';
    notificacion.classList.toggle('hidden', !pr.fecha_notificacion);

    const id_ = pr.id_presupuesto_proveedor;
    const maquinaria = destinoPresupuestoProveedor(pr) === 'Maquinaria';
    const acciones = {
        'Pendiente': boton(`editarPresupuestoProveedor(${id_})`, 'pencil', 'Editar', secundario) + boton(`confirmarPresupuestoProveedor(${id_}); verPresupuestoProveedor(${id_})`, 'badge-check', 'Confirmar presupuesto', primario),
        'Confirmado': maquinaria ? boton(`irARegistrarComprobanteCompraMaquinaria(${id_})`, 'receipt', 'Registrar comprobante de compra', primario) : boton(`notificarProveedorPresupuesto(${id_})`, 'mail', 'Enviar correo al proveedor', secundario) + boton(`generarOrdenCompraDesdePresupuesto(${id_})`, 'arrow-right-circle', 'Generar Orden de Compra', primario),
        'Convertido': boton(`notificarProveedorPresupuesto(${id_})`, 'mail', 'Enviar correo al proveedor', secundario) + (pr.idOrdenCompraGenerada ? `<p class="text-xs text-slate-500 self-center">Convertido en la orden de compra ${formatearIdentificador("OC", pr.idOrdenCompraGenerada)}.</p>` : ''),
        'Comprado': pr.idComprobanteCompraGenerado ? `<p class="text-xs text-slate-500 self-center">Comprobante registrado: ${formatearIdentificador('COMP-PROV', String(pr.idComprobanteCompraGenerado).padStart(4, '0'))}.</p>` : ''
    };
    document.getElementById('presupuesto-proveedor-generar-oc-wrap').innerHTML = acciones[pr.estado] || '';
    lucide.createIcons();
    mostrarSubvistaCompras('presupuesto-proveedor-detalle');
}

// Precarga Registrar Orden de Compra con el proveedor de este presupuesto confirmado (misma lógica que
// elegirPresupuestoOC, pero disparada desde el botón del detalle en vez de la búsqueda).
function generarOrdenCompraDesdePresupuesto(id) {
    const idx = listaPresupuestosProveedor.findIndex(p => p.id_presupuesto_proveedor === id);
    if (idx === -1 || destinoPresupuestoProveedor(listaPresupuestosProveedor[idx]) === 'Maquinaria') return;

    resetFormularioOC();
    elegirPresupuestoOC(idx);

    mostrarSubvistaCompras('registrar-orden-compra');
    if (window.location.hash !== '#registrar-orden-compra') window.location.hash = 'registrar-orden-compra';
    lucide.createIcons();
}

// ==========================================
// REMITOS DE PROVEEDORES
// Un remito siempre está asociado a una Orden de Compra ya emitida (de ella sale el proveedor). Se adjunta el PDF
// del remito y, al confirmarlo, las materias primas recibidas se suman al stock y la orden pasa a "Recibida".
// ==========================================
let itemsRemitoActual = [];
let ordenCompraSeleccionadaRemito = null;
let archivoRemitoActual = null;
let archivoComprobanteRecepcionActual = null;
let ordenRemitosDireccion = null;
let ordenRemitoPrecargadaId = null;

const esAdministradorCompras = () => usuarioInternoActual?.rol === 'Administrador';
function irARemitos() {
    if (window.location.hash !== '#remitos') window.location.hash = 'remitos'; else irASubvistaDesdeHashCompras();
}
function irARegistrarRemito(idOrden = null) {
    if (!esAdministradorCompras()) return mostrarSubvistaCompras('remitos');
    ordenRemitoPrecargadaId = Number(idOrden) || null;
    resetFormularioRemito();
    mostrarSubvistaCompras('registrar-remito');
    if (window.location.hash !== '#registrar-remito') window.location.hash = 'registrar-remito';
}
function volverARemitos() {
    ordenRemitoPrecargadaId = null;
    renderizarTablaRemitos();
    mostrarSubvistaCompras('remitos');
    if (window.location.hash !== '#remitos') window.location.hash = 'remitos';
}

function lineaMateriaPrimaDeCatalogo(clave) {
    const catalogo = CATALOGO_MATERIAS_PRIMAS.find(m => String(m.clave) === String(clave));
    return catalogo && listaMateriasPrimas.some(mp => mp.id_materia_prima === catalogo.id_materia_prima) ? catalogo : null;
}

function inicializarCantidadesRecepcionOC() {
    listaOrdenesCompra.forEach(oc => {
        const recibidosPorLinea = new Map();
        const recibidosLegadosPorClave = new Map();
        listaRemitos.filter(r => Number(r.id_orden_compra_proveedor) === Number(oc.id)).forEach(r => (r.detalle || []).forEach(d => {
            const cantidad = Number(d.cantidad || 0);
            if (Number.isInteger(Number(d.indiceDetalleOrden))) {
                const indice = Number(d.indiceDetalleOrden);
                recibidosPorLinea.set(indice, (recibidosPorLinea.get(indice) || 0) + cantidad);
            } else {
                recibidosLegadosPorClave.set(d.clave, (recibidosLegadosPorClave.get(d.clave) || 0) + cantidad);
            }
        }));
        (oc.detalle || []).forEach((item, indice) => {
            const legado = recibidosLegadosPorClave.get(item.clave) || 0;
            const deRemitos = (recibidosPorLinea.get(indice) || 0) + Math.min(legado, Math.max(0, Number(item.cantidad) - (recibidosPorLinea.get(indice) || 0)));
            recibidosLegadosPorClave.set(item.clave, Math.max(0, legado - Math.min(legado, Math.max(0, Number(item.cantidad) - (recibidosPorLinea.get(indice) || 0)))));
            const legadoCompleto = oc.estado === 'Recibida' && !listaRemitos.some(r => Number(r.id_orden_compra_proveedor) === Number(oc.id));
            item.cantidad_recibida = legadoCompleto ? Number(item.cantidad) : deRemitos;
            item.cantidad_pendiente = Math.max(0, Number(item.cantidad) - item.cantidad_recibida);
        });
        const lineasMP = (oc.detalle || []).filter(i => lineaMateriaPrimaDeCatalogo(i.clave));
        const tieneLineas = lineasMP.length > 0;
        const quedan = lineasMP.some(i => i.cantidad_pendiente > 0.0001);
        const recibio = lineasMP.some(i => i.cantidad_recibida > 0);
        if (tieneLineas && !quedan) oc.estado = 'Recibida';
        else if (recibio && quedan) oc.estado = 'Recepción parcial';
        else if (!recibio && oc.estado === 'Recepción parcial') oc.estado = 'Enviada';
    });
}

function poblarOrdenesCompraRemito() {
    inicializarCantidadesRecepcionOC();
    const select = document.getElementById('remito-orden-compra');
    const vacio = document.getElementById('remito-oc-vacio');
    const ordenes = listaOrdenesCompra.filter(oc => ['Enviada', 'Recepción parcial'].includes(oc.estado) && (oc.detalle || []).some(i => lineaMateriaPrimaDeCatalogo(i.clave) && i.cantidad_pendiente > 0.0001));
    vacio.classList.toggle('hidden', ordenes.length > 0);
    select.innerHTML = `<option value="">${ordenes.length ? 'Elegí una orden de compra' : 'Sin órdenes pendientes de recepción'}</option>` +
        ordenes.map(oc => `<option value="${oc.id}">${formatearIdentificador('OC', String(oc.id).padStart(4, '0'))} · ${oc.proveedor} · ${oc.estado}</option>`).join('');
    select.disabled = ordenes.length === 0;
    if (ordenRemitoPrecargadaId && ordenes.some(o => Number(o.id) === ordenRemitoPrecargadaId)) select.value = String(ordenRemitoPrecargadaId);
}

function cargarOrdenCompraEnRemito() {
    const idOC = Number(document.getElementById('remito-orden-compra').value);
    const oc = listaOrdenesCompra.find(o => Number(o.id) === idOC && ['Enviada', 'Recepción parcial'].includes(o.estado));
    const ficha = document.getElementById('ficha-proveedor-remito');
    ordenCompraSeleccionadaRemito = oc || null;
    itemsRemitoActual = oc ? (oc.detalle || []).map((i, indiceDetalle) => ({
        id: `${oc.id}-${indiceDetalle}`, indiceDetalle, clave: i.clave, tipo: i.tipo, marca: i.marca, nombre: i.nombre,
        cantidadPedida: Number(i.cantidad), cantidadRecibidaAcumulada: Number(i.cantidad_recibida || 0),
        saldoPendiente: Number(i.cantidad_pendiente ?? Math.max(0, Number(i.cantidad) - Number(i.cantidad_recibida || 0))), cantidad: 0
    })).filter(i => lineaMateriaPrimaDeCatalogo(i.clave) && i.saldoPendiente > 0.0001) : [];
    renderizarTablaItemsRemito();
    limpiarErrorRecepcion();
    if (!oc) { ficha.classList.add('hidden'); return; }
    const p = oc.proveedorObj;
    ficha.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1"><p><b class="text-slate-700">Proveedor:</b> ${oc.proveedor}</p><p><b class="text-slate-700">Documento:</b> ${p ? p.documentoCompleto : '-'}</p><p><b class="text-slate-700">Rubro:</b> ${p?.rubro || '-'}</p><p><b class="text-slate-700">Fecha de la orden:</b> ${oc.fecha_emision ? new Date(oc.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-'}</p></div>`;
    ficha.classList.remove('hidden');
}

function mostrarErrorRecepcion(mensaje, tipo = 'remito') {
    const el = document.getElementById(tipo === 'compra' ? 'comprobante-recepcion-error' : 'remito-error');
    if (el) { el.textContent = mensaje; el.classList.remove('hidden'); }
    return false;
}
function limpiarErrorRecepcion(tipo = '') {
    const ids = tipo === 'compra' ? ['comprobante-recepcion-error'] : tipo === 'remito' ? ['remito-error'] : ['remito-error', 'comprobante-recepcion-error'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) { el.textContent = ''; el.classList.add('hidden'); } });
}
function fechaISOValida(valor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || '')) return false;
    const d = new Date(`${valor}T00:00:00`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

function elegirArchivoRemito(input) {
    const archivo = input.files[0]; input.value = ''; if (!archivo) return;
    leerArchivoAdjunto(archivo, true).then(adjunto => { archivoRemitoActual = adjunto; mostrarArchivoRemito(); }).catch(error => mostrarErrorRecepcion(error.message));
}
function mostrarArchivoRemito() {
    document.getElementById('remito-archivo-nombre').textContent = archivoRemitoActual?.nombre || '';
}
function elegirArchivoComprobanteRecepcion(input) {
    const archivo = input.files[0]; input.value = ''; if (!archivo) return;
    leerArchivoAdjunto(archivo, true).then(adjunto => {
        archivoComprobanteRecepcionActual = adjunto;
        document.getElementById('remito-compra-archivo-nombre').textContent = adjunto.nombre;
        limpiarErrorRecepcion('compra');
    }).catch(error => mostrarErrorRecepcion(error.message, 'compra'));
}
function abrirArchivoRemito(id) {
    abrirArchivoAdjunto(listaRemitos.find(r => r.id_remito_proveedor === id)?.archivo);
}

function actualizarCantidadItemRemito(id, valor) {
    const item = itemsRemitoActual.find(i => i.id === String(id));
    if (!item) return;
    item.cantidad = valor === '' ? 0 : Number(valor);
    if (!Number.isFinite(item.cantidad) || item.cantidad < 0 || item.cantidad > item.saldoPendiente + 0.0001) mostrarErrorRecepcion(`La cantidad de ${item.nombre} debe ser positiva y no superar el saldo pendiente de ${item.saldoPendiente}.`);
    else limpiarErrorRecepcion();
    renderizarTablaItemsRemito();
}

function renderizarTablaItemsRemito() {
    const tbody = document.getElementById('tabla-items-remito');
    if (!tbody) return;
    tbody.innerHTML = itemsRemitoActual.map(item => `<tr>
        <td class="p-3 font-medium text-slate-800">${item.nombre}</td>
        <td class="p-3 text-right">${item.cantidadPedida}</td>
        <td class="p-3 text-right">${item.cantidadRecibidaAcumulada}</td>
        <td class="p-3 text-right font-semibold">${item.saldoPendiente}</td>
        <td class="p-3 text-right"><input type="number" min="0" max="${item.saldoPendiente}" step="any" value="${item.cantidad || ''}" onchange="actualizarCantidadItemRemito('${item.id}', this.value)" class="w-24 text-right border border-slate-300 rounded-md p-1 text-sm outline-none focus:ring-2 focus:ring-red-500"></td>
    </tr>`).join('');
    document.getElementById('cant-items-remito').innerText = itemsRemitoActual.filter(i => i.cantidad > 0).length;
}

function resetFormularioRemito() {
    itemsRemitoActual = []; ordenCompraSeleccionadaRemito = null; archivoRemitoActual = null; archivoComprobanteRecepcionActual = null;
    document.getElementById('ficha-proveedor-remito').classList.add('hidden');
    poblarOrdenesCompraRemito();
    document.getElementById('remito-numero').value = '';
    document.getElementById('remito-fecha').value = new Date().toISOString().slice(0, 10);
    document.getElementById('remito-observaciones').value = '';
    document.getElementById('remito-archivo').value = '';
    document.getElementById('remito-compra-tipo').value = '';
    document.getElementById('remito-compra-numero').value = '';
    document.getElementById('remito-compra-fecha').value = new Date().toISOString().slice(0, 10);
    document.getElementById('remito-compra-total').value = '';
    document.getElementById('remito-compra-observaciones').value = '';
    document.getElementById('remito-compra-archivo').value = '';
    document.getElementById('remito-compra-archivo-nombre').textContent = '';
    mostrarArchivoRemito(); limpiarErrorRecepcion(); renderizarTablaItemsRemito();
    if (ordenRemitoPrecargadaId) {
        document.getElementById('remito-orden-compra').value = String(ordenRemitoPrecargadaId);
        cargarOrdenCompraEnRemito();
    }
}

function confirmarRemito() {
    if (!esAdministradorCompras()) return mostrarErrorRecepcion('Solo el Administrador puede registrar una recepción.');
    const oc = ordenCompraSeleccionadaRemito;
    if (!oc || !['Enviada', 'Recepción parcial'].includes(oc.estado)) return mostrarErrorRecepcion('Seleccioná una orden apta para recibir mercadería.');
    const numeroRemito = document.getElementById('remito-numero').value.trim();
    const fechaRemito = document.getElementById('remito-fecha').value;
    const numeroExistente = listaRemitos.some(r => Number(r.id_orden_compra_proveedor) === Number(oc.id) && normalizarTexto(r.numero_remito || '') === normalizarTexto(numeroRemito));
    if (!numeroRemito) return mostrarErrorRecepcion('Ingresá el número del remito.');
    if (!fechaISOValida(fechaRemito)) return mostrarErrorRecepcion('Ingresá una fecha válida para el remito.');
    if (numeroExistente) return mostrarErrorRecepcion('Ya existe un remito con ese número para esta orden.');
    if (!archivoRemitoActual) return mostrarErrorRecepcion('Adjuntá el PDF del remito.');
    const lineasRecibidas = itemsRemitoActual.filter(i => Number(i.cantidad) > 0);
    if (!lineasRecibidas.length) return mostrarErrorRecepcion('Ingresá al menos una cantidad recibida.');
    for (const item of lineasRecibidas) {
        const lineaOC = oc.detalle?.[item.indiceDetalle];
        const pendienteActual = Number(lineaOC?.cantidad_pendiente ?? (Number(lineaOC?.cantidad) - Number(lineaOC?.cantidad_recibida || 0)));
        if (!lineaOC || lineaOC.clave !== item.clave) return mostrarErrorRecepcion('El detalle de la orden cambió. Volvé a seleccionar la orden.');
        if (!lineaMateriaPrimaDeCatalogo(item.clave)) return mostrarErrorRecepcion(`La materia prima ${item.nombre} no está disponible en el catálogo de stock.`);
        if (!Number.isFinite(item.cantidad) || item.cantidad <= 0 || item.cantidad > pendienteActual + 0.0001) return mostrarErrorRecepcion(`La cantidad de ${item.nombre} supera el saldo pendiente (${pendienteActual}).`);
    }

    const tipoComprobante = document.getElementById('remito-compra-tipo').value;
    const numeroComprobante = document.getElementById('remito-compra-numero').value.trim();
    const fechaComprobante = document.getElementById('remito-compra-fecha').value;
    const totalComprobante = Number(document.getElementById('remito-compra-total').value);
    const datosComprobante = { proveedor: oc.proveedorObj, orden: oc, tipo: tipoComprobante, numero: numeroComprobante, fecha: fechaComprobante, total: totalComprobante, observaciones: document.getElementById('remito-compra-observaciones').value.trim(), archivo: archivoComprobanteRecepcionActual };
    const errorComprobante = validarComprobanteCompraProveedor(datosComprobante);
    if (errorComprobante) return mostrarErrorRecepcion(errorComprobante, 'compra');
    const proveedorDoc = oc.proveedorObj?.numero_documento;

    const ahora = new Date();
    const remito = {
        id_remito_proveedor: numRemitoContador,
        numero_remito: numeroRemito, id_proveedor: proveedorDoc || null, proveedorObj: oc.proveedorObj,
        proveedor: oc.proveedor, id_orden_compra_proveedor: oc.id, fecha_emision: fechaRemito,
        fecha_registro: ahora.toISOString().slice(0, 10), hora_registro: ahora.toTimeString().slice(0, 5),
        empleado: usuarioInternoActual.nombre, observaciones: document.getElementById('remito-observaciones').value.trim(),
        archivo: archivoRemitoActual,
        detalle: lineasRecibidas.map(i => ({ indiceDetalleOrden: i.indiceDetalle, clave: i.clave, tipo: i.tipo, marca: i.marca, nombre: i.nombre, cantidad: i.cantidad }))
    };
    const estadosAnteriores = { estado: oc.estado, fecha_recepcion: oc.fecha_recepcion, hora_recepcion: oc.hora_recepcion };
    const cantidadesAnteriores = oc.detalle.map(i => ({ cantidad_recibida: i.cantidad_recibida, cantidad_pendiente: i.cantidad_pendiente }));
    const stockAnterior = new Map(listaMateriasPrimas.map(mp => [mp.id_materia_prima, mp.stock_actual]));
    const contadorRemitoAnterior = numRemitoContador;
    const contadorComprobanteAnterior = numComprobanteCompraProveedorContador;
    let comprobante;
    try {
        comprobante = crearRegistroComprobanteCompraProveedor({ ...datosComprobante, idRemito: remito.id_remito_proveedor });
        listaRemitos.unshift(remito); listaComprobantesCompraProveedor.unshift(comprobante);
        lineasRecibidas.forEach(i => {
            const linea = oc.detalle[i.indiceDetalle];
            linea.cantidad_recibida = Number(linea.cantidad_recibida || 0) + i.cantidad;
            linea.cantidad_pendiente = Math.max(0, Number(linea.cantidad) - linea.cantidad_recibida);
        });
        ingresarStockMateriaPrima(remito.detalle);
        const completa = oc.detalle.filter(i => lineaMateriaPrimaDeCatalogo(i.clave)).every(i => Number(i.cantidad_pendiente) <= 0.0001);
        oc.estado = completa ? 'Recibida' : 'Recepción parcial';
        oc.fecha_recepcion = fechaRemito; oc.hora_recepcion = ahora.toTimeString().slice(0, 5);
        numRemitoContador++;
        guardarDatos();
    } catch (error) {
        const indiceRemito = listaRemitos.indexOf(remito);
        if (indiceRemito >= 0) listaRemitos.splice(indiceRemito, 1);
        if (comprobante) {
            const indiceComprobante = listaComprobantesCompraProveedor.indexOf(comprobante);
            if (indiceComprobante >= 0) listaComprobantesCompraProveedor.splice(indiceComprobante, 1);
        }
        oc.estado = estadosAnteriores.estado; oc.fecha_recepcion = estadosAnteriores.fecha_recepcion; oc.hora_recepcion = estadosAnteriores.hora_recepcion;
        oc.detalle.forEach((i, idx) => Object.assign(i, cantidadesAnteriores[idx]));
        listaMateriasPrimas.forEach(mp => { if (stockAnterior.has(mp.id_materia_prima)) mp.stock_actual = stockAnterior.get(mp.id_materia_prima); });
        numRemitoContador = contadorRemitoAnterior;
        numComprobanteCompraProveedorContador = contadorComprobanteAnterior;
        return mostrarErrorRecepcion('No se pudieron guardar la recepción y el comprobante. No se aplicaron cambios.');
    }
    const aviso = document.getElementById('remito-confirmacion');
    if (aviso) { aviso.textContent = `Recepción ${remito.numero_remito} y comprobante ${comprobante.numero_comprobante} registrados. Orden ${formatearIdentificador('OC', oc.id)}: ${oc.estado}.`; aviso.classList.remove('hidden'); }
    renderizarTablaOrdenesCompra();
    volverARemitos();
}

function alternarOrdenRemitos() {
    ordenRemitosDireccion = ordenRemitosDireccion === null ? 'asc' : ordenRemitosDireccion === 'asc' ? 'desc' : null;
    renderizarTablaRemitos();
}

function actualizarIconoOrdenRemitos() {
    const boton = document.getElementById('btn-orden-proveedor-remito');
    if (!boton) return;
    const icono = ordenRemitosDireccion === 'asc' ? 'arrow-up' : ordenRemitosDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
    boton.className = `normal-case transition ${ordenRemitosDireccion ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    lucide.createIcons();
}

function renderizarTablaRemitos() {
    const tbody = document.getElementById('tabla-remitos');
    if (!tbody) return;
    renderizarStatsRemitos();
    const terminoNum = normalizarTexto(document.getElementById('buscar-num-remito')?.value || '').trim();
    const terminoCompra = normalizarTexto(document.getElementById('buscar-num-compra-remito')?.value || '').trim();
    const terminoProveedor = normalizarTexto(document.getElementById('buscar-proveedor-remito')?.value || '').trim();
    const terminoEmpleado = normalizarTexto(document.getElementById('buscar-empleado-remito')?.value || '').trim();
    const fechaRemito = document.getElementById('buscar-fecha-remito')?.value || '';

    let filtrados = listaRemitos.filter(r =>
        (!terminoNum || normalizarTexto(`${r.numero_remito || ''} ${formatearIdentificador('REM', r.id_remito_proveedor)}`).includes(terminoNum)) &&
        (!terminoCompra || normalizarTexto(formatearIdentificador('OC', r.id_orden_compra_proveedor)).includes(terminoCompra)) &&
        (!terminoProveedor || normalizarTexto(`${r.proveedorObj?.nombreMostrado || r.proveedor}`).includes(terminoProveedor)) &&
        (!terminoEmpleado || normalizarTexto(empleadoRemito(r)).includes(terminoEmpleado)) &&
        coincideFechaExacta(fechaRemito, r.fecha_emision)
    );

    if (ordenRemitosDireccion) {
        filtrados = [...filtrados].sort((a, b) => {
            const cmp = (a.proveedor || '').localeCompare(b.proveedor || '', 'es');
            return ordenRemitosDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconoOrdenRemitos();

    tbody.innerHTML = '';
    if (!filtrados.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">No se encontraron remitos con ese criterio.</td></tr>`;
        return;
    }
    filtrados.forEach(r => {
        const fechaEmisionFormateada = r.fecha_emision ? new Date(r.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        tr.innerHTML = `
            <td class="px-6 py-3 font-semibold text-slate-900 whitespace-nowrap">${r.numero_remito || formatearIdentificador('REM', String(r.id_remito_proveedor).padStart(4, '0'))}</td>
            <td class="px-6 py-3 text-slate-500 whitespace-nowrap">${formatearIdentificador("OC", String(r.id_orden_compra_proveedor).padStart(4, '0'))}</td>
            <td class="px-6 py-3 font-semibold text-slate-800">${r.proveedor}</td>
            <td class="px-6 py-3 text-slate-500 whitespace-nowrap">${fechaEmisionFormateada}</td>
            <td class="px-6 py-3 text-slate-600">${empleadoRemito(r)}</td>
            <td class="px-6 py-3 text-center">${r.archivo
                ? `<button onclick="abrirArchivoRemito(${r.id_remito_proveedor})" title="Ver PDF: ${r.archivo.nombre}" class="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"><i data-lucide="file-text" class="w-4 h-4"></i></button>`
                : '<span class="text-slate-400">-</span>'}</td>
            <td class="px-6 py-3">
                <button onclick="verDetalleRemito(${r.id_remito_proveedor})" title="Visualizar" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

// Los remitos anteriores al cambio guardaban la "firma de recepción" en lugar del empleado que lo registró.
const empleadoRemito = r => r.empleado || r.firma_recepcion || '-';

function renderizarStatsRemitos() {
    const total = listaRemitos.length;
    const proveedores = new Set(listaRemitos.map(r => r.proveedorObj?.numero_documento || r.proveedor).filter(Boolean)).size;
    const conPdf = listaRemitos.filter(r => r.archivo).length;
    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('kpi-remitos-total', total);
    set('kpi-remitos-proveedores', proveedores);
    set('kpi-remitos-con-pdf', conPdf);
    set('kpi-remitos-sin-pdf', total - conPdf);
}

function verDetalleRemito(id) {
    const r = listaRemitos.find(x => x.id_remito_proveedor === id);
    if (!r) return;
    const fechaEmisionFormateada = r.fecha_emision ? new Date(r.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const filas = r.detalle.map(d => `
        <tr class="border-b border-slate-100">
            <td class="py-2 text-slate-500">${d.tipo}</td>
            <td class="py-2 text-slate-500">${d.marca}</td>
            <td class="py-2 font-medium text-slate-800">${d.nombre}</td>
            <td class="py-2 text-center">${d.cantidad}</td>
        </tr>`).join('');

    document.getElementById('area-detalle-remito').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
                <h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1>
                <p class="text-xs text-slate-500">Remito de Proveedor</p>
                <p class="text-sm font-bold text-slate-800 mt-2">${r.numero_remito || formatearIdentificador('REM', String(r.id_remito_proveedor).padStart(4, '0'))}</p>
            </div>
            <div class="text-right text-xs text-slate-500 space-y-0.5">
                <p><b class="text-slate-700">Fecha:</b> ${fechaEmisionFormateada}${r.hora_registro ? ` · Registrado ${r.hora_registro}` : ''}</p>
                <p><b class="text-slate-700">Orden de Compra:</b> ${formatearIdentificador("OC", String(r.id_orden_compra_proveedor).padStart(4, '0'))}</p>
                <p><b class="text-slate-700">Registrado por:</b> ${empleadoRemito(r)}</p>
            </div>
        </div>
        ${tarjetaProveedorComprasHTML(r.proveedorObj, r.proveedor)}
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm">
            ${r.archivo
                ? `<div class="flex items-center justify-between gap-3">
                       <span class="flex items-center gap-2 text-slate-700 min-w-0"><i data-lucide="file-text" class="w-5 h-5 text-red-600 shrink-0"></i><span class="truncate">Remito adjunto: ${r.archivo.nombre}</span></span>
                       <button type="button" onclick="abrirArchivoRemito(${r.id_remito_proveedor})" class="no-print shrink-0 text-sm font-semibold text-red-600 hover:text-red-700 flex items-center gap-1"><i data-lucide="external-link" class="w-4 h-4"></i>Ver PDF</button>
                   </div>`
                : '<p class="text-slate-400">Sin PDF adjunto.</p>'}
        </div>
        <div>
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Materias Primas Recibidas</h3>
            <table class="w-full text-xs text-left">
                <thead class="border-b border-slate-300 uppercase text-slate-500">
                    <tr><th class="py-2">Tipo</th><th class="py-2">Marca</th><th class="py-2">Producto</th><th class="py-2 text-center">Cantidad</th></tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
        ${r.observaciones ? `
        <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
            <b>Observaciones:</b> ${r.observaciones}
        </div>` : ''}`;
    mostrarSubvistaCompras('detalle-remito');
    lucide.createIcons();
}

// ==========================================
// COMPROBANTES DE COMPRA Y PAGO A PROVEEDORES
// ==========================================
const archivoComprobanteProveedorActual = { compra: null, pago: null };
let ordenComprobantesProveedor = { compra: 'asc', pago: 'asc' };
let filtroCondicionComprobantePago = '';
function irARegistrarComprobanteProveedor(tipo) {
    if (tipo === 'compra' && !esAdministradorCompras()) { mostrarSubvistaCompras('comprobantes-compra'); return; }
    resetFormularioComprobanteProveedor(tipo);
    const hash = tipo === 'compra' ? 'registrar-comprobante-compra' : 'registrar-comprobante-pago';
    mostrarSubvistaCompras(`registrar-comprobante-${tipo}-proveedor`);
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
    else irASubvistaDesdeHashCompras();
}
function irARegistrarComprobanteCompraMaquinaria(idPresupuesto) {
    const presupuesto = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === Number(idPresupuesto));
    if (!presupuesto || destinoPresupuestoProveedor(presupuesto) !== 'Maquinaria' || presupuesto.estado !== 'Confirmado') return;
    sessionStorage.setItem('presupuestoMaquinariaCompraPendiente', String(idPresupuesto));
    irARegistrarComprobanteProveedor('compra');
}
function poblarPresupuestosMaquinariaComprobante() {
    const select = document.getElementById('cpcomp-presupuesto-maquinaria');
    if (!select) return;
    const disponibles = listaPresupuestosProveedor.filter(p => destinoPresupuestoProveedor(p) === 'Maquinaria' && p.estado === 'Confirmado' && !p.idComprobanteCompraGenerado);
    select.innerHTML = `<option value="">Sin presupuesto de maquinaria asociado</option>` + disponibles.map(p => {
        const fecha = p.fecha_emision ? new Date(`${p.fecha_emision}T00:00:00`).toLocaleDateString('es-AR') : '-';
        return `<option value="${p.id_presupuesto_proveedor}">${formatearIdentificador('PRES-PROV', String(p.id_presupuesto_proveedor).padStart(4, '0'))} · ${p.proveedorObj?.nombreMostrado || p.proveedor} · ${fecha} · $ ${Number(p.total_estimado).toLocaleString('es-AR')}</option>`;
    }).join('');
}
function aplicarContextoComprobanteCompraMaquinaria() {
    const id = Number(sessionStorage.getItem('presupuestoMaquinariaCompraPendiente')) || 0;
    if (!id) return;
    sessionStorage.removeItem('presupuestoMaquinariaCompraPendiente');
    const select = document.getElementById('cpcomp-presupuesto-maquinaria');
    if (select && [...select.options].some(o => Number(o.value) === id)) {
        select.value = String(id);
        seleccionarPresupuestoMaquinariaComprobante();
    }
}
function seleccionarPresupuestoMaquinariaComprobante() {
    const id = Number(document.getElementById('cpcomp-presupuesto-maquinaria')?.value) || 0;
    const presupuesto = listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === id);
    if (!presupuesto) return;
    const doc = presupuesto.proveedorObj?.numero_documento;
    if (doc) elegirProveedorComprobante('compra', doc);
    document.getElementById('cpcomp-total').value = presupuesto.total_estimado;
}
function volverAComprobantesProveedor(tipo) {
    const hash = tipo === 'compra' ? 'comprobantes-compra' : 'comprobantes-pago';
    renderizarComprobantesProveedor(tipo); mostrarSubvistaCompras(hash);
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
}
function resetFormularioComprobanteProveedor(tipo) {
    const prefijo = tipo === 'compra' ? 'cpcomp' : 'cppago';
    [`${prefijo}-proveedor`, `${prefijo}-proveedor-id`, `${prefijo}-fecha`, `${prefijo}-total`, ...(tipo === 'compra' ? ['cpcomp-tipo', 'cpcomp-numero', 'cpcomp-observaciones', 'cpcomp-orden-compra'] : [])].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById(`${prefijo}-fecha`).value = new Date().toISOString().slice(0, 10);
    document.getElementById(`${prefijo}-empleado`).textContent = usuarioInternoActual?.nombre || '-';
    document.getElementById(`${prefijo}-ficha-proveedor`).classList.add('hidden');
    document.getElementById(`${prefijo}-archivo-nombre`).textContent = '';
    document.getElementById(`${prefijo}-archivo`).value = '';
    archivoComprobanteProveedorActual[tipo] = null;
    if (tipo === 'compra') {
        const error = document.getElementById('cpcomp-error');
        if (error) { error.textContent = ''; error.classList.add('hidden'); }
        poblarOrdenesCompraComprobante();
    }
    if (tipo === 'compra') {
        poblarPresupuestosMaquinariaComprobante();
        document.getElementById('cpcomp-presupuesto-maquinaria').value = '';
    }
    if (tipo === 'pago') { document.getElementById('cppago-compra').value = ''; document.getElementById('cppago-compra-id').value = ''; document.getElementById('cppago-compras').innerHTML = ''; }
}
function filtrarProveedorComprobante(tipo) {
    const prefijo = tipo === 'compra' ? 'cpcomp' : 'cppago';
    const termino = normalizarTexto(document.getElementById(`${prefijo}-proveedor`).value).trim();
    document.getElementById(`${prefijo}-proveedor-id`).value = '';
    if (tipo === 'compra') document.getElementById('cpcomp-orden-compra').value = '';
    const opciones = document.getElementById(`${prefijo}-proveedor-opciones`);
    const lista = listaProveedores.filter(p => p.estado_activo && (!termino || normalizarTexto(`${p.nombreMostrado} ${p.numero_documento}`).includes(termino)));
    opciones.innerHTML = lista.map(p => `<button type="button" onmousedown="event.preventDefault();elegirProveedorComprobante('${tipo}','${p.numero_documento}')" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">${p.nombreMostrado} · ${p.documentoCompleto}</button>`).join('') || '<p class="p-3 text-xs text-slate-400">Sin resultados.</p>';
    opciones.classList.remove('hidden');
}
function elegirProveedorComprobante(tipo, documento) {
    const p = listaProveedores.find(x => String(x.numero_documento) === String(documento)); if (!p) return;
    const prefijo = tipo === 'compra' ? 'cpcomp' : 'cppago';
    document.getElementById(`${prefijo}-proveedor`).value = p.nombreMostrado;
    document.getElementById(`${prefijo}-proveedor-id`).value = documento;
    document.getElementById(`${prefijo}-proveedor-opciones`).classList.add('hidden');
    const ficha = document.getElementById(`${prefijo}-ficha-proveedor`);
    ficha.innerHTML = `<div class="grid sm:grid-cols-2 gap-2"><p><b>Proveedor:</b> ${p.nombreMostrado}</p><p><b>Documento:</b> ${p.documentoCompleto}</p><p><b>Rubro:</b> ${p.rubro || '-'}</p></div>`; ficha.classList.remove('hidden');
    if (tipo === 'pago') {
        const compras = listaComprobantesCompraProveedor.filter(c => c.proveedorObj?.numero_documento === p.numero_documento);
        document.getElementById('cppago-compras').innerHTML = compras.map(c => `<option value="${formatearIdentificador('COMP-PROV', String(c.id).padStart(4, '0'))} · ${c.fecha_emision} · $ ${Number(c.total).toLocaleString()}" data-id="${c.id}"></option>`).join('');
        document.getElementById('cppago-compra').value = ''; document.getElementById('cppago-compra-id').value = '';
    } else poblarOrdenesCompraComprobante(documento);
}

function poblarOrdenesCompraComprobante(numeroDocumento = document.getElementById('cpcomp-proveedor-id')?.value || '') {
    const select = document.getElementById('cpcomp-orden-compra');
    if (!select) return;
    const ordenes = listaOrdenesCompra.filter(oc => oc.estado !== 'Cancelada' && (!numeroDocumento || String(oc.proveedorObj?.numero_documento || '') === String(numeroDocumento)));
    select.innerHTML = '<option value="">Seleccioná una orden de compra</option>' + ordenes.map(oc => `<option value="${oc.id}">${formatearIdentificador('OC', String(oc.id).padStart(4, '0'))} · ${oc.proveedor} · $ ${Number(oc.total).toLocaleString()} · ${oc.estado}</option>`).join('');
}

function seleccionarOrdenComprobanteCompra() {
    const id = Number(document.getElementById('cpcomp-orden-compra')?.value) || 0;
    const oc = listaOrdenesCompra.find(o => Number(o.id) === id && o.estado !== 'Cancelada');
    if (!oc) return;
    const numeroDocumento = oc.proveedorObj?.numero_documento;
    const seleccionado = document.getElementById('cpcomp-proveedor-id').value;
    if (seleccionado && String(seleccionado) !== String(numeroDocumento)) {
        document.getElementById('cpcomp-orden-compra').value = '';
        mostrarErrorComprobanteCompra('La orden seleccionada pertenece a otro proveedor.');
        return;
    }
    if (numeroDocumento) elegirProveedorComprobante('compra', numeroDocumento);
    document.getElementById('cpcomp-orden-compra').value = String(id);
    document.getElementById('cpcomp-total').value = Number(oc.total).toFixed(2);
}

function mostrarErrorComprobanteCompra(mensaje) {
    const error = document.getElementById('cpcomp-error');
    if (error) { error.textContent = mensaje; error.classList.remove('hidden'); }
    return false;
}

function validarComprobanteCompraProveedor(datos) {
    if (!esAdministradorCompras()) return 'Solo el Administrador puede registrar comprobantes de compra.';
    if (!datos.tipo || !datos.numero) return 'Completá el tipo y número del comprobante.';
    if (!fechaISOValida(datos.fecha)) return 'Ingresá una fecha válida para el comprobante.';
    if (!Number.isFinite(Number(datos.total)) || Number(datos.total) <= 0) return 'El importe debe ser mayor que cero.';
    if (!datos.archivo || datos.archivo.tipo !== 'application/pdf') return 'Adjuntá el PDF del comprobante de compra.';
    const proveedorDoc = datos.proveedor?.numero_documento;
    if (!datos.proveedor) return 'Seleccioná el proveedor asociado al comprobante.';
    if (datos.orden && (datos.orden.estado === 'Cancelada' || String(datos.orden.proveedorObj?.numero_documento) !== String(proveedorDoc))) return 'La orden de compra debe estar vigente y corresponder al proveedor.';
    if (!datos.orden && !datos.presupuestoMaquinaria) return 'Seleccioná la orden de compra asociada.';
    if (listaComprobantesCompraProveedor.some(c => String(c.proveedorObj?.numero_documento || '') === String(proveedorDoc) && c.tipo_comprobante === datos.tipo && c.numero_comprobante === datos.numero)) return 'Ya existe ese número de comprobante para el proveedor.';
    if (datos.orden) {
        const facturado = listaComprobantesCompraProveedor.filter(c => Number(c.id_orden_compra_proveedor) === Number(datos.orden.id)).reduce((sum, c) => sum + Number(c.total || 0), 0);
        if (Number(datos.total) + facturado > Number(datos.orden.total) + 0.01) return 'El importe supera el saldo pendiente de facturar de la orden.';
    }
    return '';
}

function crearRegistroComprobanteCompraProveedor(datos) {
    const ahora = new Date();
    return {
        id: numComprobanteCompraProveedorContador++,
        id_orden_compra_proveedor: datos.orden ? Number(datos.orden.id) : null,
        id_remito_proveedor: datos.idRemito || null,
        proveedorObj: datos.proveedor, proveedor: datos.proveedor.nombreMostrado,
        tipo_comprobante: datos.tipo, numero_comprobante: datos.numero,
        fecha_emision: datos.fecha, total: Number(datos.total),
        observaciones: datos.observaciones || '', empleado: usuarioInternoActual.nombre,
        archivo: datos.archivo, fecha_registro: ahora.toISOString().slice(0, 10)
    };
}
function seleccionarCompraPagoProveedor() {
    const valor = document.getElementById('cppago-compra').value;
    const compra = listaComprobantesCompraProveedor.find(c => `${formatearIdentificador('COMP-PROV', String(c.id).padStart(4, '0'))} · ${c.fecha_emision} · $ ${Number(c.total).toLocaleString()}` === valor);
    document.getElementById('cppago-compra-id').value = compra ? compra.id : '';
    if (compra) document.getElementById('cppago-total').value = compra.total;
}
function elegirArchivoComprobanteProveedor(tipo, input) {
    const archivo = input.files[0]; input.value = ''; if (!archivo) return;
    leerArchivoAdjunto(archivo, true).then(adjunto => {
        archivoComprobanteProveedorActual[tipo] = adjunto;
        document.getElementById(`${tipo === 'compra' ? 'cpcomp' : 'cppago'}-archivo-nombre`).textContent = adjunto.nombre;
        if (tipo === 'compra') { const error = document.getElementById('cpcomp-error'); error.textContent = ''; error.classList.add('hidden'); }
    }).catch(error => tipo === 'compra' ? mostrarErrorComprobanteCompra(error.message) : alert(error.message));
}
function abrirAdjuntoComprobanteProveedor(tipo, id) {
    const lista = tipo === 'compra' ? listaComprobantesCompraProveedor : listaComprobantesPagoProveedor;
    abrirArchivoAdjunto(lista.find(c => c.id === id)?.archivo);
}
function guardarComprobanteProveedor(tipo) {
    if (tipo === 'compra' && !esAdministradorCompras()) return mostrarErrorComprobanteCompra('Solo el Administrador puede registrar comprobantes de compra.');
    const prefijo = tipo === 'compra' ? 'cpcomp' : 'cppago';
    const proveedor = listaProveedores.find(p => String(p.numero_documento) === document.getElementById(`${prefijo}-proveedor-id`).value);
    const fecha = document.getElementById(`${prefijo}-fecha`).value;
    const total = Number(document.getElementById(`${prefijo}-total`).value);
    const archivo = archivoComprobanteProveedorActual[tipo];
    const tipoComprobante = tipo === 'compra' ? document.getElementById('cpcomp-tipo').value : '';
    const numeroComprobante = tipo === 'compra' ? document.getElementById('cpcomp-numero').value.trim() : '';
    const idOrdenCompra = tipo === 'compra' ? Number(document.getElementById('cpcomp-orden-compra').value) || 0 : 0;
    const ordenCompra = idOrdenCompra ? listaOrdenesCompra.find(o => Number(o.id) === idOrdenCompra) : null;
    const idPresupuestoMaquinaria = tipo === 'compra' ? Number(document.getElementById('cpcomp-presupuesto-maquinaria')?.value) || 0 : 0;
    const presupuestoMaquinaria = idPresupuestoMaquinaria
        ? listaPresupuestosProveedor.find(p => p.id_presupuesto_proveedor === idPresupuestoMaquinaria)
        : null;
    if (tipo === 'compra') {
        const error = validarComprobanteCompraProveedor({ proveedor, orden: ordenCompra, presupuestoMaquinaria, tipo: tipoComprobante, numero: numeroComprobante, fecha, total, archivo });
        if (error) return mostrarErrorComprobanteCompra(error);
    } else if (!proveedor) return alert('Seleccioná un proveedor de las sugerencias.');
    if (tipo === 'pago' && !document.getElementById('cppago-compra-id').value) return alert('Seleccioná un comprobante de compra del proveedor elegido.');
    if (tipo === 'pago' && (!fechaISOValida(fecha) || !Number.isFinite(total) || total <= 0)) return alert('Completá la fecha y un total válido.');
    if (!archivo) return alert('Adjuntá el comprobante en PDF.');
    if (idPresupuestoMaquinaria && (!presupuestoMaquinaria || destinoPresupuestoProveedor(presupuestoMaquinaria) !== 'Maquinaria' || presupuestoMaquinaria.estado !== 'Confirmado' || presupuestoMaquinaria.idComprobanteCompraGenerado || presupuestoMaquinaria.proveedorObj?.numero_documento !== proveedor.numero_documento)) return alert('El presupuesto de maquinaria debe estar aprobado, disponible y corresponder al proveedor seleccionado.');
    const ahora = new Date();
    const registro = tipo === 'compra'
        ? crearRegistroComprobanteCompraProveedor({ proveedor, orden: ordenCompra, presupuestoMaquinaria, tipo: tipoComprobante, numero: numeroComprobante, fecha, total, archivo, observaciones: document.getElementById('cpcomp-observaciones').value.trim() })
        : { id: numComprobantePagoProveedorContador++, proveedorObj: proveedor, proveedor: proveedor.nombreMostrado, fecha_emision: fecha, total, empleado: usuarioInternoActual.nombre, archivo, fecha_registro: ahora.toISOString().slice(0, 10), condicion: 'Vigente' };
    if (presupuestoMaquinaria) {
        registro.id_presupuesto_maquinaria = presupuestoMaquinaria.id_presupuesto_proveedor;
        presupuestoMaquinaria.estado = 'Comprado';
        presupuestoMaquinaria.idComprobanteCompraGenerado = registro.id;
    }
    if (tipo === 'pago') {
        registro.id_comprobante_compra_proveedor = Number(document.getElementById('cppago-compra-id').value);
    }
    (tipo === 'compra' ? listaComprobantesCompraProveedor : listaComprobantesPagoProveedor).unshift(registro);
    let ordenCompraPago = null;
    let condicionPagoAnterior = '';
    if (tipo === 'pago') {
        const comprobanteCompra = listaComprobantesCompraProveedor.find(c => Number(c.id) === registro.id_comprobante_compra_proveedor);
        if (comprobanteCompra) {
            ordenCompraPago = listaOrdenesCompra.find(oc => Number(oc.id) === Number(comprobanteCompra.id_orden_compra_proveedor));
            condicionPagoAnterior = ordenCompraPago?.estado_pago || '';
            actualizarEstadoPagoOrdenCompra(comprobanteCompra.id_orden_compra_proveedor);
        }
    }
    if (!guardarDatos()) {
        if (tipo === 'pago') {
            listaComprobantesPagoProveedor.splice(listaComprobantesPagoProveedor.indexOf(registro), 1);
            numComprobantePagoProveedorContador = Number(registro.id);
            if (ordenCompraPago) ordenCompraPago.estado_pago = condicionPagoAnterior;
        } else {
            listaComprobantesCompraProveedor.splice(listaComprobantesCompraProveedor.indexOf(registro), 1);
            numComprobanteCompraProveedorContador = Number(registro.id);
            if (presupuestoMaquinaria) { presupuestoMaquinaria.estado = 'Confirmado'; delete presupuestoMaquinaria.idComprobanteCompraGenerado; }
        }
        return;
    }
    if (tipo === 'pago') renderizarTablaOrdenesCompra();
    volverAComprobantesProveedor(tipo);
}

let comprobantePagoProveedorAnulacionActualId = null;

function abrirAnulacionComprobantePagoProveedor(id) {
    const comprobante = listaComprobantesPagoProveedor.find(c => Number(c.id) === Number(id));
    if (usuarioInternoActual?.rol !== 'Administrador' || !comprobante || (comprobante.condicion || 'Vigente') !== 'Vigente') return;
    comprobantePagoProveedorAnulacionActualId = Number(id);
    sessionStorage.setItem('comprobantePagoProveedorAnulacion', String(id));
    document.getElementById('anular-pago-motivo').value = '';
    document.getElementById('anular-pago-observaciones').value = '';
    document.getElementById('anular-pago-fecha').value = new Date().toISOString().slice(0, 10);
    if (window.location.hash !== '#anular-comprobante-pago') window.location.hash = 'anular-comprobante-pago';
    else irASubvistaDesdeHashCompras();
}

function renderizarFormularioAnulacionComprobantePagoProveedor() {
    const id = Number(sessionStorage.getItem('comprobantePagoProveedorAnulacion')) || comprobantePagoProveedorAnulacionActualId;
    const comprobante = listaComprobantesPagoProveedor.find(c => Number(c.id) === id);
    if (usuarioInternoActual?.rol !== 'Administrador' || !comprobante || (comprobante.condicion || 'Vigente') !== 'Vigente') return false;
    comprobantePagoProveedorAnulacionActualId = id;
    const comprobanteCompra = listaComprobantesCompraProveedor.find(c => Number(c.id) === Number(comprobante.id_comprobante_compra_proveedor));
    const ordenCompra = comprobanteCompra && listaOrdenesCompra.find(oc => Number(oc.id) === Number(comprobanteCompra.id_orden_compra_proveedor));
    const valores = {
        'anular-pago-numero': formatearIdentificador('PAGO-PROV', String(comprobante.id).padStart(4, '0')),
        'anular-pago-proveedor': comprobante.proveedorObj?.nombreMostrado || comprobante.proveedor || '-',
        'anular-pago-orden-compra': ordenCompra ? formatearIdentificador('OC', ordenCompra.id) : '-',
        'anular-pago-fecha-pago': comprobante.fecha_emision ? new Date(`${comprobante.fecha_emision}T00:00:00`).toLocaleDateString('es-AR') : '-',
        'anular-pago-total': `$ ${Number(comprobante.total || 0).toLocaleString('es-AR')}`
    };
    Object.entries(valores).forEach(([campo, valor]) => { const el = document.getElementById(campo); if (el) el.textContent = valor; });
    const fecha = document.getElementById('anular-pago-fecha');
    if (fecha && !fecha.value) fecha.value = new Date().toISOString().slice(0, 10);
    const error = document.getElementById('error-anular-pago');
    if (error) { error.textContent = ''; error.classList.add('hidden'); }
    return true;
}

function cancelarAnulacionComprobantePagoProveedor() {
    sessionStorage.removeItem('comprobantePagoProveedorAnulacion');
    comprobantePagoProveedorAnulacionActualId = null;
    document.getElementById('anular-pago-motivo').value = '';
    document.getElementById('anular-pago-observaciones').value = '';
    document.getElementById('anular-pago-fecha').value = '';
    volverAComprobantesProveedor('pago');
}

function confirmarAnulacionComprobantePagoProveedor() {
    const error = document.getElementById('error-anular-pago');
    const mostrarError = mensaje => {
        if (error) { error.textContent = mensaje; error.classList.remove('hidden'); }
    };
    if (usuarioInternoActual?.rol !== 'Administrador') return mostrarError('Solo el Administrador puede anular un comprobante de pago.');
    const comprobante = listaComprobantesPagoProveedor.find(c => Number(c.id) === Number(comprobantePagoProveedorAnulacionActualId));
    if (!comprobante || (comprobante.condicion || 'Vigente') !== 'Vigente') return mostrarError('El comprobante ya está anulado o no se encuentra disponible.');
    const fecha = document.getElementById('anular-pago-fecha')?.value || '';
    const motivo = document.getElementById('anular-pago-motivo')?.value.trim() || '';
    const fechaParseada = new Date(`${fecha}T00:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(fechaParseada.getTime()) || fechaParseada.toISOString().slice(0, 10) !== fecha) return mostrarError('Ingresá una fecha de anulación válida.');
    if (!motivo) return mostrarError('Ingresá el motivo de la anulación.');
    const condicionAnterior = comprobante.condicion;
    const datosAnulacionAnteriores = { fecha_anulacion: comprobante.fecha_anulacion, motivo_anulacion: comprobante.motivo_anulacion, observaciones_anulacion: comprobante.observaciones_anulacion };
    comprobante.condicion = 'Anulado';
    comprobante.fecha_anulacion = fecha;
    comprobante.motivo_anulacion = motivo;
    comprobante.observaciones_anulacion = document.getElementById('anular-pago-observaciones')?.value.trim() || '';
    const comprobanteCompra = listaComprobantesCompraProveedor.find(c => Number(c.id) === Number(comprobante.id_comprobante_compra_proveedor));
    const ordenCompraPago = comprobanteCompra && listaOrdenesCompra.find(oc => Number(oc.id) === Number(comprobanteCompra.id_orden_compra_proveedor));
    const condicionOrdenAnterior = ordenCompraPago?.estado_pago;
    if (comprobanteCompra) actualizarEstadoPagoOrdenCompra(comprobanteCompra.id_orden_compra_proveedor);
    if (!guardarDatos()) {
        comprobante.condicion = condicionAnterior;
        Object.assign(comprobante, datosAnulacionAnteriores);
        if (ordenCompraPago) ordenCompraPago.estado_pago = condicionOrdenAnterior;
        return mostrarError('No se pudo guardar la anulación. El comprobante sigue vigente.');
    }
    sessionStorage.removeItem('comprobantePagoProveedorAnulacion');
    comprobantePagoProveedorAnulacionActualId = null;
    renderizarTablaOrdenesCompra();
    volverAComprobantesProveedor('pago');
}

function ordenarComprobantesProveedor(tipo) { ordenComprobantesProveedor[tipo] = ordenComprobantesProveedor[tipo] === 'asc' ? 'desc' : 'asc'; renderizarComprobantesProveedor(tipo); }
function elegirFiltroCondicionComprobantePago(condicion) {
    filtroCondicionComprobantePago = condicion;
    document.getElementById('pop-cppago-condicion')?.classList.add('hidden');
    renderizarComprobantesProveedor('pago');
}
function renderizarComprobantesProveedor(tipo) {
    const compra = tipo === 'compra'; const prefijo = compra ? 'cpcomp' : 'cppago';
    const lista = compra ? listaComprobantesCompraProveedor : listaComprobantesPagoProveedor;
    const tbody = document.getElementById(compra ? 'tabla-comprobantes-compra-proveedor' : 'tabla-comprobantes-pago-proveedor'); if (!tbody) return;
    const buscar = sufijo => normalizarTexto(document.getElementById(`filtro-${prefijo}-${sufijo}`)?.value || '').trim();
    const num = buscar('num'), prov = buscar('prov'), emp = buscar('emp'), compraNum = buscar('compra');
    const fechaExacta = document.getElementById(`filtro-${prefijo}-fecha`)?.value || '';
    const montoDesde = document.getElementById(`filtro-${prefijo}-min`)?.value || '';
    const montoHasta = document.getElementById(`filtro-${prefijo}-max`)?.value || '';
    const filtrados = lista.filter(c => {
        const compraOrigen = listaComprobantesCompraProveedor.find(x => x.id === c.id_comprobante_compra_proveedor);
        const numeroComprobante = `${c.tipo_comprobante || ''} ${c.numero_comprobante || ''} ${c.id}`;
        return (!num || normalizarTexto(numeroComprobante).includes(num)) &&
            (compra || !filtroCondicionComprobantePago || (c.condicion || 'Vigente') === filtroCondicionComprobantePago) &&
            (!compraNum || (compraOrigen && String(compraOrigen.id).includes(compraNum))) &&
            (!prov || normalizarTexto(c.proveedorObj?.nombreMostrado || c.proveedor).includes(prov)) &&
            (!emp || normalizarTexto(c.empleado).includes(emp)) &&
            coincideFechaExacta(fechaExacta, c.fecha_emision) && coincideRangoMonto(montoDesde, montoHasta, c.total);
    }).sort((a,b) => (a.proveedorObj?.nombreMostrado || a.proveedor || '').localeCompare(b.proveedorObj?.nombreMostrado || b.proveedor || '', 'es') * (ordenComprobantesProveedor[tipo] === 'asc' ? 1 : -1));
    const pagosVigentes = compra ? lista : lista.filter(c => (c.condicion || 'Vigente') !== 'Anulado');
    const fechaHoy = new Date(); const esteMes = pagosVigentes.filter(c => c.fecha_emision?.slice(0,7) === fechaHoy.toISOString().slice(0,7));
    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set(`kpi-${prefijo}-total`, lista.length); set(`kpi-${prefijo}-monto`, `$ ${pagosVigentes.reduce((a,c)=>a+Number(c.total||0),0).toLocaleString()}`); set(`kpi-${prefijo}-proveedores`, new Set(pagosVigentes.map(c=>c.proveedorObj?.numero_documento || c.proveedor)).size); set(`kpi-${prefijo}-mes`, esteMes.length);
    tbody.innerHTML = filtrados.map(c => {
        const fecha = c.fecha_emision ? new Date(c.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const compraOrigen = listaComprobantesCompraProveedor.find(x => x.id === c.id_comprobante_compra_proveedor);
        const numero = compra && c.numero_comprobante ? `${c.tipo_comprobante || 'Comprobante'} ${c.numero_comprobante}` : formatearIdentificador(compra ? 'COMP-PROV' : 'PAGO-PROV', String(c.id).padStart(4, '0'));
        const condicion = c.condicion || 'Vigente';
        const acciones = `<div class="flex items-center justify-start gap-1.5"><button type="button" onclick="verDetalleComprobanteProveedor('${tipo}',${c.id})" title="Ver comprobante" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>${c.archivo ? `<button type="button" onclick="abrirAdjuntoComprobanteProveedor('${tipo}',${c.id})" title="Abrir PDF" class="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"><i data-lucide="paperclip" class="w-4 h-4"></i></button>` : ''}${!compra && condicion === 'Vigente' && usuarioInternoActual?.rol === 'Administrador' ? `<button type="button" onclick="abrirAnulacionComprobantePagoProveedor(${c.id})" title="Anular comprobante" class="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"><i data-lucide="ban" class="w-4 h-4"></i></button>` : ''}</div>`;
        return `<tr class="hover:bg-slate-50"><td class="px-6 py-4 font-semibold text-slate-900">${numero}</td>${compra ? '' : `<td class="px-6 py-4 text-slate-500">${compraOrigen ? formatearIdentificador('COMP-PROV', String(compraOrigen.id).padStart(4, '0')) : '-'}</td>`}<td class="px-6 py-4 text-slate-800">${c.proveedorObj?.nombreMostrado || c.proveedor || '-'}</td><td class="px-6 py-4 text-slate-500">${c.empleado || '-'}</td><td class="px-6 py-4 text-slate-500">${fecha}</td><td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${Number(c.total).toLocaleString()}</td>${compra ? '' : `<td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${COLOR_CONDICION_COMPROBANTE_PAGO_PROVEEDOR[condicion] || ''} text-xs font-semibold rounded-full whitespace-nowrap">${condicion}</span></td>`}<td class="px-6 py-4">${acciones}</td></tr>`;
    }).join('') || `<tr><td colspan="${compra ? 6 : 8}" class="px-6 py-10 text-center text-slate-400">No hay comprobantes con ese criterio.</td></tr>`;
    lucide.createIcons();
}

let tipoComprobanteProveedorDetalleActual = 'compra';

function construirHTMLComprobanteProveedor(tipo, comprobante) {
    const proveedor = comprobante.proveedorObj;
    const nombreProveedor = proveedor?.nombreMostrado || comprobante.proveedor || '-';
    const numero = tipo === 'compra' && comprobante.numero_comprobante ? `${comprobante.tipo_comprobante || 'Comprobante'} ${comprobante.numero_comprobante}` : formatearIdentificador(tipo === 'compra' ? 'COMP-PROV' : 'PAGO-PROV', String(comprobante.id).padStart(4, '0'));
    const fecha = comprobante.fecha_emision ? new Date(comprobante.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const importe = Number(comprobante.total || 0).toLocaleString('es-AR');
    const compraOrigen = listaComprobantesCompraProveedor.find(c => c.id === comprobante.id_comprobante_compra_proveedor);
    const idOrdenCompra = tipo === 'compra' ? comprobante.id_orden_compra_proveedor : compraOrigen?.id_orden_compra_proveedor;
    const ordenCompraOrigen = listaOrdenesCompra.find(oc => Number(oc.id) === Number(idOrdenCompra));

    if (tipo === 'compra') {
        return `<div class="space-y-6 text-slate-800">
            <div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-start border border-slate-300 p-4">
                <div class="text-[11px] text-slate-700 space-y-0.5"><p class="font-bold text-sm">${proveedor?.razon_social || nombreProveedor}</p><p>${proveedor?.direccionCompleta || 'Domicilio del proveedor no registrado'}</p><p>Condición frente al IVA: ${proveedor?.condicion_iva || '-'}</p><p>CUIT: ${proveedor?.numero_documento || '-'}</p></div>
                <div class="border border-slate-400 px-4 py-1 text-center"><p class="text-3xl font-bold leading-none">X</p><p class="text-[10px]">Interno</p></div>
                <div class="text-right text-[11px] text-slate-700 space-y-0.5"><p class="text-sm font-bold">Comprobante de Compra</p><p>N°: ${numero}</p><p>Fecha de Emisión: ${fecha}</p><p>Orden de Compra: ${ordenCompraOrigen ? formatearIdentificador('OC', String(ordenCompraOrigen.id).padStart(4, '0')) : '-'}</p><p>Cargado por: ${comprobante.empleado || '-'}</p></div>
            </div>
            <div class="border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]"><p><b>Comprador:</b> ${DATOS_EMPRESA.razonSocial}</p><p><b>CUIT:</b> ${DATOS_EMPRESA.cuit}</p><p><b>Tipo de comprobante:</b> ${comprobante.tipo_comprobante || '-'}</p><p><b>Proveedor:</b> ${nombreProveedor}</p>${comprobante.observaciones ? `<p class="sm:col-span-2"><b>Observaciones:</b> ${comprobante.observaciones}</p>` : ''}</div>
            <table class="w-full text-xs text-left"><thead class="border-y border-slate-300 text-slate-700"><tr><th class="py-2">Fecha</th><th class="py-2">Concepto</th><th class="py-2 text-center">Cant.</th><th class="py-2 text-right">Precio Unitario</th><th class="py-2 text-right">% Bonif.</th><th class="py-2 text-right">Total</th></tr></thead><tbody>${(ordenCompraOrigen?.detalle?.length ? ordenCompraOrigen.detalle : [{ nombre: 'Compra a proveedor', cantidad: 1, precioUnitario: comprobante.total, subtotal: comprobante.total }]).map(item => `<tr class="border-b border-slate-200"><td class="py-3">${fecha}</td><td class="py-3">${item.nombre || item.descripcion || 'Compra a proveedor'}</td><td class="py-3 text-center">${item.cantidad || 1}</td><td class="py-3 text-right">$ ${Number(item.precioUnitario ?? item.precio_unitario ?? comprobante.total).toLocaleString('es-AR')}</td><td class="py-3 text-right">0</td><td class="py-3 text-right">$ ${Number(item.subtotal ?? comprobante.total).toLocaleString('es-AR')}</td></tr>`).join('')}</tbody></table>
            <div class="border-t border-slate-300 pt-3 text-right"><p class="text-lg font-bold">Importe Total: ARS $ ${importe}</p></div>
            <p class="text-[10px] text-slate-500 text-right">Representación interna de datos cargados. No reemplaza el comprobante fiscal adjunto.</p>
        </div>`;
    }

    return `<div class="comprobante-pago-proveedor-documento border border-stone-300 p-6 sm:p-8 min-h-[680px] flex flex-col text-slate-800">
        <div class="flex items-start justify-between border-b border-dotted border-stone-400 pb-5"><div class="flex items-center gap-3"><div class="w-10 h-10 flex items-center justify-center rounded-lg bg-red-50 text-red-700"><i data-lucide="warehouse" class="w-6 h-6"></i></div><p class="text-sm font-bold">${DATOS_EMPRESA.razonSocial}</p></div><div class="text-right"><h1 class="text-2xl font-serif uppercase tracking-wide">Recibo de Pago</h1><div class="mt-2 grid grid-cols-2 gap-x-5 text-[10px] uppercase text-slate-500"><span>Fecha</span><span>Número</span><b class="text-slate-700 normal-case">${fecha}</b><b class="text-slate-700 normal-case">${numero}</b></div></div></div>
        <div class="py-5 border-b border-dotted border-stone-400"><h2 class="text-[10px] font-bold uppercase tracking-[0.18em] text-stone-500 mb-3">Información del Proveedor</h2><div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[11px]"><p><b class="block text-stone-500 uppercase text-[9px]">Nombre</b>${nombreProveedor}</p><p><b class="block text-stone-500 uppercase text-[9px]">Documento</b>${proveedor?.documentoCompleto || '-'}</p><p><b class="block text-stone-500 uppercase text-[9px]">Dirección</b>${proveedor?.direccionCompleta || '-'}</p><p><b class="block text-stone-500 uppercase text-[9px]">Condición frente al IVA</b>${proveedor?.condicion_iva || '-'}</p><p><b class="block text-stone-500 uppercase text-[9px]">Registrado por</b>${comprobante.empleado || '-'}</p><p><b class="block text-stone-500 uppercase text-[9px]">CUIT de la empresa</b>${DATOS_EMPRESA.cuit}</p></div></div>
        <div class="pt-5"><h2 class="text-[10px] font-bold uppercase tracking-[0.18em] text-stone-500 mb-3">Descripción</h2><table class="w-full text-xs"><thead class="border-b border-stone-400 text-[9px] uppercase tracking-widest text-stone-500"><tr><th class="py-2 text-left">Concepto</th><th class="py-2 text-center">Moneda</th><th class="py-2 text-right">Total</th></tr></thead><tbody><tr class="border-b border-stone-200"><td class="py-3">Pago del comprobante ${compraOrigen ? formatearIdentificador('COMP-PROV', String(compraOrigen.id).padStart(4, '0')) : 'de compra'}</td><td class="py-3 text-center text-stone-500">ARS</td><td class="py-3 text-right">${importe}</td></tr></tbody></table><div class="ml-auto mt-3 max-w-xs space-y-2 text-right text-xs"><p class="text-stone-500">Subtotal <b class="ml-8 text-slate-700">ARS ${importe}</b></p><p class="inline-block bg-stone-100 px-4 py-3"><span class="block text-[9px] uppercase text-stone-500">Total</span><b class="text-lg tracking-wide">ARS ${importe}</b></p></div></div>
        <div class="mt-auto border-t border-stone-300 pt-4"><p class="text-[9px] font-bold uppercase tracking-widest text-stone-500">Observaciones</p><p class="text-[10px] text-slate-600">Pago registrado para ${compraOrigen ? formatearIdentificador('COMP-PROV', String(compraOrigen.id).padStart(4, '0')) : 'un comprobante de compra'}.</p><p class="mt-7 text-center font-serif italic text-sm">Gracias por su confianza.</p><p class="mt-1 text-center text-[9px] text-stone-500">Recibo interno de pago. No válido como factura.</p></div>
    </div>`;
}

function verDetalleComprobanteProveedor(tipo, id) {
    const lista = tipo === 'compra' ? listaComprobantesCompraProveedor : listaComprobantesPagoProveedor;
    const comprobante = lista.find(c => c.id === id);
    if (!comprobante) return;
    tipoComprobanteProveedorDetalleActual = tipo;
    document.getElementById('titulo-detalle-comprobante-proveedor').textContent = tipo === 'compra' ? 'Comprobante de Compra' : 'Comprobante de Pago';
    document.getElementById('area-comprobante-proveedor').innerHTML = construirHTMLComprobanteProveedor(tipo, comprobante);
    const btn = document.getElementById('detalle-comprobante-proveedor-archivo');
    btn.classList.toggle('hidden', !comprobante.archivo);
    btn.onclick = () => abrirAdjuntoComprobanteProveedor(tipo, id);
    mostrarSubvistaCompras('comprobante-proveedor-detalle'); lucide.createIcons();
}

function volverDesdeDetalleComprobanteProveedor() {
    volverAComprobantesProveedor(tipoComprobanteProveedorDetalleActual);
}

function initPaginaCompras() {
    inicializarCombosUbicacion();
    inicializarCantidadesRecepcionOC();
    document.getElementById('btn-nuevo-remito')?.classList.toggle('hidden', !esAdministradorCompras());
    document.getElementById('btn-nuevo-comprobante-compra')?.classList.toggle('hidden', !esAdministradorCompras());
    renderizarTablaOrdenesCompra();
    renderizarTablaPresupuestosProveedor();
    renderizarTablaRemitos();
    resetFormularioOC();
    resetFormularioPresupuestoProveedor();
    resetFormularioRemito();
    irASubvistaDesdeHashCompras();
    window.addEventListener('hashchange', irASubvistaDesdeHashCompras);
}
