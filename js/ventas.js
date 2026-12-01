// ==========================================
// MÓDULO DE VENTAS
// ==========================================
let itemsPedidoActual = [];
let clienteSeleccionadoPedido = null;
let pedidoEnEdicionId = null;
let ordenHistorialCampo = null; // 'nombre' | 'apellido' | null
let ordenHistorialDireccion = null; // null | 'asc' | 'desc'
let filtroPedidoTipoSeleccionado = '';
let filtroPedidoTipoDocSeleccionado = '';
let filtroPedidoEstadoSeleccionado = '';
let filtroPedidoTipoPedidoSeleccionado = ''; // '' | 'Normal' | 'Web' | 'Evento' | 'Donación' - filtro de la columna "Tipo pedido"

const SUBVISTAS_VENTAS = ['dashboard', 'nuevo-pedido', 'presupuesto', 'detalle-pedido', 'comprobante-venta', 'presupuestos', 'registrar-presupuesto', 'comprobantes-venta', 'comprobante-venta-detalle', 'comprobantes-devolucion', 'registrar-devolucion', 'comprobante-devolucion-detalle', 'ordenes-reposicion', 'registrar-orden-reposicion', 'orden-reposicion-detalle', 'remitos-cliente', 'registrar-remito-cliente', 'remito-cliente-detalle'];
function mostrarSubvistaVentas(subvista) {
    SUBVISTAS_VENTAS.forEach(v => document.getElementById(`vista-${v}`).classList.add('hidden'));
    const vistaDestino = document.getElementById(`vista-${subvista}`);
    if (vistaDestino) vistaDestino.classList.remove('hidden');
}

// Navegación por hash: sincroniza el sub-menú del sidebar (#dashboard / #registrar / #presupuestos / #registrar-presupuesto) con la subvista mostrada.
function irASubvistaDesdeHash() {
    const hash = (window.location.hash || '').replace('#', '') || 'dashboard';
    if (hash !== 'registrar-devolucion') formularioDevolucionInicializado = false;
    if (hash !== 'registrar-orden-reposicion') formularioOrdenReposicionInicializado = false;
    if (hash === 'registrar') {
        if (!pedidoEnEdicionId && !presupuestoEnConversionId) resetFormularioPedido();
        mostrarSubvistaVentas('nuevo-pedido');
    } else if (hash === 'presupuestos') {
        renderizarTablaPresupuestos();
        mostrarSubvistaVentas('presupuestos');
    } else if (hash === 'registrar-presupuesto') {
        if (!presupuestoEnEdicionId) resetFormularioPresupuesto();
        mostrarSubvistaVentas('registrar-presupuesto');
    } else if (hash === 'comprobantes-venta') {
        renderizarTablaComprobantesVenta();
        mostrarSubvistaVentas('comprobantes-venta');
    } else if (hash === 'comprobantes-devolucion') {
        renderizarTablaComprobantesDevolucion();
        mostrarSubvistaVentas('comprobantes-devolucion');
    } else if (hash === 'registrar-devolucion') {
        if (!formularioDevolucionInicializado) prepararFormularioComprobanteDevolucion();
        mostrarSubvistaVentas('registrar-devolucion');
    } else if (hash.startsWith('comprobante-devolucion-detalle-')) {
        const id = Number(hash.replace('comprobante-devolucion-detalle-', ''));
        renderizarDetalleComprobanteDevolucion(id);
        mostrarSubvistaVentas('comprobante-devolucion-detalle');
    } else if (hash === 'ordenes-reposicion') {
        renderizarTablaOrdenesReposicion();
        mostrarSubvistaVentas('ordenes-reposicion');
    } else if (hash === 'registrar-orden-reposicion') {
        // La orden de reposición se emite incluida en la devolución (no tiene alta propia).
        prepararFormularioComprobanteDevolucion();
        mostrarSubvistaVentas('registrar-devolucion');
    } else if (hash === 'remitos') {
        renderizarTablaRemitosCliente();
        mostrarSubvistaVentas('remitos-cliente');
    } else if (hash === 'registrar-remito') {
        prepararFormularioRemitoCliente(pedidoRemitoClienteId);
        mostrarSubvistaVentas('registrar-remito-cliente');
    } else if (hash.startsWith('remito-detalle-')) {
        renderizarDetalleRemitoCliente(Number(hash.replace('remito-detalle-', '')));
        mostrarSubvistaVentas('remito-cliente-detalle');
    } else if (hash.startsWith('orden-reposicion-detalle-')) {
        renderizarDetalleOrdenReposicion(Number(hash.replace('orden-reposicion-detalle-', '')));
        mostrarSubvistaVentas('orden-reposicion-detalle');
    } else {
        pedidoEnEdicionId = null;
        mostrarSubvistaVentas('dashboard');
    }
}

function irARegistrarPedido() {
    resetFormularioPedido();
    mostrarSubvistaVentas('nuevo-pedido');
    if (window.location.hash !== '#registrar') window.location.hash = 'registrar';
}

function volverAlListadoVentas() {
    resetFormularioPedido();
    renderizarTablaPedidosRegistrados();
    mostrarSubvistaVentas('dashboard');
    if (window.location.hash !== '#dashboard') window.location.hash = 'dashboard';
}

// ==========================================
// COMPROBANTES DE VENTA (listado histórico + detalle de solo lectura)
// ==========================================
let ordenCVCampo = null;
let ordenCVDireccion = null;
let filtroCVTipoSeleccionado = '';
let filtroCVTipoDocSeleccionado = '';
let filtroCVEstadoSeleccionado = '';
let filtroCVTipoPedidoSeleccionado = ''; // '' | 'Normal' | 'Web' | 'Evento' | 'Donación' - filtro de la columna "Tipo de pedido"
let filtroCVTipoComprobanteSeleccionado = ''; // '' | '1' | '2' - filtro de la columna "Tipo comprobante" (id_tipo_comprobante_venta)

function renderizarTablaComprobantesVenta() {
    const tbody = document.getElementById('tabla-comprobantes-venta');
    tbody.innerHTML = '';

    const comprobantesVenta = listaComprobantesVenta.map(cv => ({ cv, estado: estadoComprobanteVenta(cv) }));
    document.getElementById('kpi-cv-total').innerText = comprobantesVenta.length;
    document.getElementById('kpi-cv-pendientes').innerText = comprobantesVenta.filter(f => f.estado === 'Pendiente').length;
    document.getElementById('kpi-cv-cobrados').innerText = comprobantesVenta.filter(f => f.estado === 'Cobrada').length;
    document.getElementById('kpi-cv-anulados').innerText = comprobantesVenta.filter(f => f.estado === 'Anulada').length;
    document.getElementById('kpi-cv-total-monto').innerText = `$ ${comprobantesVenta.filter(f => !f.cv.es_anulado).reduce((a, f) => a + f.cv.total, 0).toLocaleString()}`;
    document.getElementById('kpi-cv-pendiente-monto').innerText = `$ ${comprobantesVenta.filter(f => f.estado === 'Pendiente').reduce((a, f) => a + f.cv.total, 0).toLocaleString()}`;

    const terminoNum = normalizarTexto(document.getElementById('buscar-num-cv')?.value || '').trim();
    const terminoCliente = normalizarTexto(document.getElementById('buscar-cliente-cv')?.value || '').trim();
    const terminoDocumento = normalizarTexto(document.getElementById('buscar-documento-cv')?.value || '').trim();
    const terminoPedido = normalizarTexto(document.getElementById('buscar-pedido-cv')?.value || '').trim();
    const fechaExacta = document.getElementById('buscar-fecha-cv')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-cv')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-cv')?.value || '';

    let filtradas = comprobantesVenta.filter(({ cv, estado }) => {
        const cliente = cv.clienteObj ? cv.clienteObj.nombreMostrado : (cv.cliente || '');
        const documento = cv.clienteObj ? cv.clienteObj.numero_documento : '';
        const tipoDocumento = cv.clienteObj ? cv.clienteObj.tipo_documento : '';
        const tipoCliente = cv.clienteObj ? cv.clienteObj.tipo_cliente : '';
        return (!terminoNum || String(cv.id_comprobante_venta_cliente).includes(terminoNum)) &&
            (!terminoCliente || normalizarTexto(cliente).includes(terminoCliente)) &&
            (!terminoDocumento || normalizarTexto(documento).includes(terminoDocumento)) &&
            (!terminoPedido || String(cv.id_orden_pedido_cliente).includes(terminoPedido)) &&
            (!filtroCVTipoDocSeleccionado || tipoDocumento === filtroCVTipoDocSeleccionado) &&
            (!filtroCVEstadoSeleccionado || estado === filtroCVEstadoSeleccionado) &&
            (!filtroCVTipoSeleccionado || tipoCliente === filtroCVTipoSeleccionado) &&
            coincideTipoPedido(cv, filtroCVTipoPedidoSeleccionado) &&
            (!filtroCVTipoComprobanteSeleccionado || String(cv.id_tipo_comprobante_venta) === filtroCVTipoComprobanteSeleccionado) &&
            coincideFechaExacta(fechaExacta, cv.fecha_emision) &&
            coincideRangoMonto(montoDesde, montoHasta, cv.total);
    });

    if (ordenCVCampo && ordenCVDireccion) {
        filtradas.sort((a, b) => {
            const va = (a.cv.clienteObj ? a.cv.clienteObj.nombreMostrado : (a.cv.cliente || '')) || '';
            const vb = (b.cv.clienteObj ? b.cv.clienteObj.nombreMostrado : (b.cv.cliente || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenCVDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenComprobantesVenta();
    actualizarIconoFiltroTipoComprobantesVenta();
    actualizarIconoFiltroTipoDocComprobantesVenta();
    actualizarIconoFiltroEstadoComprobantesVenta();
    actualizarIconoFiltroTipoPedidoComprobantesVenta();
    actualizarIconoFiltroTipoComprobanteCV();

    if (!filtradas.length) {
        tbody.innerHTML = `<tr><td colspan="12" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron comprobantes con ese criterio.</td></tr>`;
    }
    const coloresEstadoCV = { 'Pendiente': 'bg-amber-100 text-amber-800', 'Cobrada': 'bg-emerald-100 text-emerald-800', 'Anulada': 'bg-slate-200 text-slate-600' };
    filtradas.forEach(({ cv, estado }) => {
        const fechaFormateada = cv.fecha_emision ? new Date(cv.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador("CV", String(cv.id_comprobante_venta_cliente).padStart(4, '0'))}</td>
            <td class="px-6 py-4 text-slate-500 whitespace-nowrap">${formatearIdentificador('PED', cv.id_orden_pedido_cliente)}</td>
            <td class="px-6 py-4">${cv.clienteObj ? cv.clienteObj.nombreMostrado : (cv.cliente || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${cv.clienteObj ? cv.clienteObj.tipo_documento : '-'}</td>
            <td class="px-6 py-4 text-slate-500">${cv.clienteObj ? cv.clienteObj.numero_documento : '-'}</td>
            <td class="px-6 py-4">${badgeTipoCliente(cv.clienteObj ? cv.clienteObj.tipo_cliente : '-')}</td>
            <td class="px-6 py-4">${badgeTipoPedido(cv)}</td>
            <td class="px-6 py-4 text-slate-500 whitespace-nowrap">${nombreTipoComprobanteVenta(cv.id_tipo_comprobante_venta)}</td>
            <td class="px-6 py-4 text-slate-500">${fechaFormateada}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${cv.total.toLocaleString()}</td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${coloresEstadoCV[estado]} text-xs font-semibold rounded-full whitespace-nowrap">${estado}</span></td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verComprobanteVentaDesdeListado(${cv.id_comprobante_venta_cliente})" title="Ver comprobante" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${comprobanteVentaEsCobrable(cv) ? `<button onclick="irARegistrarCobroDesdeVentas(${cv.id_comprobante_venta_cliente})" title="Registrar cobro" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="hand-coins" class="w-4 h-4"></i></button>` : ''}
                    ${!cv.es_anulado ? `<button onclick="anularComprobanteVentaListado(${cv.id_comprobante_venta_cliente})" title="Anular comprobante" class="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"><i data-lucide="ban" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

// Anular desde el listado: además de marcar el comprobante como anulado, cancela el pedido asociado
// para que ambos queden siempre consistentes (mismo criterio que ya usa cancelarPedidoListado, a la inversa).
// Anular comprobante de venta a cliente: se registra el motivo; luego puede emitirse uno nuevo para la misma orden.
function anularComprobanteVentaListado(idComprobante) {
    const cv = listaComprobantesVenta.find(c => c.id_comprobante_venta_cliente === idComprobante);
    if (!cv || cv.es_anulado) return alert('El comprobante ya está anulado.');
    const motivo = (prompt(`Motivo de la anulación del comprobante ${formatearIdentificador("CV", String(idComprobante).padStart(4, '0'))}:`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la anulación.');
    anularComprobanteVenta(cv, motivo);
    guardarDatos();
    renderizarTablaComprobantesVenta();
    alert('Comprobante anulado. Podés emitir uno nuevo desde el listado de pedidos.');
}

function alternarOrdenComprobantesVenta(campo) {
    if (ordenCVCampo !== campo) { ordenCVCampo = campo; ordenCVDireccion = 'asc'; }
    else if (ordenCVDireccion === 'asc') { ordenCVDireccion = 'desc'; }
    else { ordenCVCampo = null; ordenCVDireccion = null; }
    renderizarTablaComprobantesVenta();
}

function actualizarIconosOrdenComprobantesVenta() {
    ['cliente'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}-cv`);
        if (!boton) return;
        const activo = ordenCVCampo === campo;
        const icono = activo && ordenCVDireccion === 'asc' ? 'arrow-up' : activo && ordenCVDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroTipoComprobanteCV(valor) {
    filtroCVTipoComprobanteSeleccionado = valor;
    document.getElementById('pop-tipo-comprobante-cv').classList.add('hidden');
    renderizarTablaComprobantesVenta();
}
function actualizarIconoFiltroTipoComprobanteCV() {
    const boton = document.getElementById('btn-filtro-tipo-comprobante-cv');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroCVTipoComprobanteSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-comprobante-cv').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroCVTipoComprobanteSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroCVTipoComprobanteSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroCVTipoComprobanteSeleccionado);
    });
}

function elegirFiltroTipoPedidoComprobantesVenta(valor) {
    filtroCVTipoPedidoSeleccionado = valor;
    document.getElementById('pop-tipo-pedido-cv').classList.add('hidden');
    renderizarTablaComprobantesVenta();
}
function actualizarIconoFiltroTipoPedidoComprobantesVenta() {
    const boton = document.getElementById('btn-filtro-tipo-pedido-cv');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroCVTipoPedidoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-pedido-cv').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroCVTipoPedidoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroCVTipoPedidoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroCVTipoPedidoSeleccionado);
    });
}

function elegirFiltroTipoComprobantesVenta(valor) {
    filtroCVTipoSeleccionado = valor;
    document.getElementById('pop-tipo-cv').classList.add('hidden');
    renderizarTablaComprobantesVenta();
}
function actualizarIconoFiltroTipoComprobantesVenta() {
    const boton = document.getElementById('btn-filtro-tipo-cv');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroCVTipoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-cv').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroCVTipoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroCVTipoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroCVTipoSeleccionado);
    });
}

function elegirFiltroTipoDocComprobantesVenta(valor) {
    filtroCVTipoDocSeleccionado = valor;
    document.getElementById('pop-tipo-doc-cv').classList.add('hidden');
    renderizarTablaComprobantesVenta();
}
function actualizarIconoFiltroTipoDocComprobantesVenta() {
    const boton = document.getElementById('btn-filtro-tipo-doc-cv');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroCVTipoDocSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-doc-cv').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroCVTipoDocSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroCVTipoDocSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroCVTipoDocSeleccionado);
    });
}

function elegirFiltroEstadoComprobantesVenta(valor) {
    filtroCVEstadoSeleccionado = valor;
    document.getElementById('pop-estado-cv').classList.add('hidden');
    renderizarTablaComprobantesVenta();
}
function actualizarIconoFiltroEstadoComprobantesVenta() {
    const boton = document.getElementById('btn-filtro-estado-cv');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroCVEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado-cv').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroCVEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroCVEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroCVEstadoSeleccionado);
    });
}

// Ver el detalle impreso de un comprobante de venta desde el listado (mismo formato que el que se
// imprime al confirmar un pedido, armado con el helper compartido de js/data.js para no duplicar el documento).
function verComprobanteVentaDesdeListado(idComprobante) {
    const cv = listaComprobantesVenta.find(c => c.id_comprobante_venta_cliente === idComprobante);
    if (!cv) return;
    document.getElementById('area-comprobante-venta-detalle').innerHTML = construirHTMLComprobanteVenta(cv);
    lucide.createIcons();
    mostrarSubvistaVentas('comprobante-venta-detalle');
}

function volverAComprobantesVenta() {
    renderizarTablaComprobantesVenta();
    mostrarSubvistaVentas('comprobantes-venta');
    if (window.location.hash !== '#comprobantes-venta') window.location.hash = 'comprobantes-venta';
}

// Handoff a Cobranzas > Registrar cobro: pasa el id elegido por sessionStorage porque es una navegación
// entre páginas distintas (ventas.html -> cobranzas.html), no un cambio de subvista dentro de la misma página.
function irARegistrarCobroDesdeVentas(idComprobanteVenta) {
    const cv = listaComprobantesVenta.find(c => c.id_comprobante_venta_cliente === idComprobanteVenta);
    if (!cv) return;
    sessionStorage.setItem('cobro_prefill_pedido', cv.id_orden_pedido_cliente);
    window.location.href = 'cobranzas.html#registrar-cobro';
}

function filtrarClientesAutocompletado() {
    const input = document.getElementById('cliente-autocompletar');
    const cont = document.getElementById('cliente-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    // Cualquier edición del texto invalida la selección previa hasta que se elija una sugerencia.
    document.getElementById('select-cliente-pedido').value = '';
    clienteSeleccionadoPedido = null;
    document.getElementById('ficha-cliente-pedido').classList.add('hidden');
    calcularTotalPedido();

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = listaClientes.filter(c => normalizarTexto(`${c.nombre || ''} ${c.apellido || ''} ${c.razon_social || ''}`).includes(termino) || normalizarTexto(c.numero_documento).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(c => {
        const idx = listaClientes.indexOf(c);
        return `<button type="button" onmousedown="event.preventDefault(); elegirClientePedido(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${c.nombre} ${c.apellido}</span>
            <span class="block text-[11px] text-slate-400">${c.tipo_cliente} · ${c.documentoCompleto}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#cliente-autocompletar') && !e.target.closest('#cliente-autocompletar-opciones')) {
        document.getElementById('cliente-autocompletar-opciones')?.classList.add('hidden');
    }
});

function elegirClientePedido(idx) {
    clienteSeleccionadoPedido = listaClientes[idx];
    if (!clienteSeleccionadoPedido) return;
    document.getElementById('cliente-autocompletar').value = clienteSeleccionadoPedido.nombreMostrado;
    document.getElementById('select-cliente-pedido').value = idx;
    document.getElementById('cliente-autocompletar-opciones').classList.add('hidden');
    cerrarModalNuevoCliente();
    mostrarFichaClientePedido();
    calcularTotalPedido();
}

function mostrarFichaClientePedido() {
    const ficha = document.getElementById('ficha-cliente-pedido');
    const c = clienteSeleccionadoPedido;
    if (!c) { ficha.classList.add('hidden'); return; }
    const deuda = deudaCuentaCorrienteCliente(c);
    const vencida = deudaVencidaCliente(c);
    ficha.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <p><b class="text-slate-700">Categoría:</b> <span class="inline-block bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">${c.tipo_cliente || '-'}</span></p>
            <p><b class="text-slate-700">Documento:</b> ${c.documentoCompleto || '-'}</p>
            <p><b class="text-slate-700">Condición IVA:</b> ${c.condicion_iva || '-'}</p>
            <p><b class="text-slate-700">Dirección:</b> ${c.direccionCompleta || '-'}</p>
            <p><b class="text-slate-700">Bonificación:</b> ${Number(c.porcentaje_bonificacion || 0)} %</p>
            <p><b class="text-slate-700">Cuenta corriente:</b> ${c.tiene_cuenta_corriente ? `Sí · límite $ ${Number(c.limite_credito || 0).toLocaleString()}` : 'No'}</p>
            ${c.tiene_cuenta_corriente ? `<p><b class="text-slate-700">Deuda pendiente:</b> $ ${deuda.toLocaleString()}${vencida > 0 ? ` <span class="text-red-600 font-semibold">(vencida: $ ${vencida.toLocaleString()})</span>` : ''}</p>` : ''}
        </div>`;
    ficha.classList.remove('hidden');
    document.getElementById('pedido-bonificacion').value = Number(c.porcentaje_bonificacion || 0);
    const ctaCte = document.getElementById('pedido-es-cuenta-corriente');
    ctaCte.disabled = !c.tiene_cuenta_corriente;
    if (!c.tiene_cuenta_corriente) ctaCte.checked = false;
    else if (!pedidoEnEdicionId) ctaCte.checked = c.tipo_cliente === 'Mayorista';
    poblarPresupuestosPedido();
}

// Domicilio de Entrega del pedido: por defecto usa el domicilio registrado del cliente; "Cargar otro domicilio"
// habilita una cascada propia (prefijo "pedEntrega") que se guarda aparte, solo para esa orden.
function actualizarOpcionDomicilioPedido() {
    const esNuevo = document.getElementById('pedido-domicilio-opcion-nuevo').checked;
    document.getElementById('pedido-domicilio-nuevo-wrap').classList.toggle('hidden', !esNuevo);
}

function resetDomicilioEntregaPedido() {
    document.getElementById('pedido-domicilio-opcion-cliente').checked = true;
    document.getElementById('pedido-domicilio-nuevo-wrap').classList.add('hidden');
    document.getElementById('pedEntrega-provincia').selectedIndex = 0;
    cargarLocalidadesCascada('pedEntrega');
    document.getElementById('pedEntrega-altura').value = '';
    document.getElementById('pedEntrega-cp').value = '';
    cargarPisoDepartamento('pedEntrega');
}

let destinoModalNuevoCliente = 'pedido'; // 'pedido' | 'presupuesto' - a qué formulario vuelve el cliente recién creado

function abrirModalNuevoCliente(destino = 'pedido') {
    destinoModalNuevoCliente = destino;
    document.getElementById('mcli-tipo-cliente').selectedIndex = 0;
    ['mcli-nombre', 'mcli-apellido', 'mcli-razon-social', 'mcli-numero-documento', 'mcli-telefono', 'mcli-email', 'mcli-altura', 'mcli-cp', 'mcli-usuario', 'mcli-contrasena'].forEach(id => document.getElementById(id).value = '');
    limpiarCamposTelefono('mcli');
    document.getElementById('mcli-cuenta-corriente').checked = false;
    document.getElementById('mcli-limite').value = 0;
    actualizarVisibilidadLimiteCliente('mcli');
    actualizarVisibilidadRazonSocialCliente('mcli');
    document.getElementById('mcli-provincia').selectedIndex = 0;
    cargarLocalidadesCascada('mcli');
    document.getElementById('modal-nuevo-cliente-pedido').classList.remove('hidden');
}

function cerrarModalNuevoCliente() {
    document.getElementById('modal-nuevo-cliente-pedido').classList.add('hidden');
}

function guardarClienteDesdePedido() {
    const tipoCliente = document.getElementById('mcli-tipo-cliente').value;
    const nombre = document.getElementById('mcli-nombre').value.trim();
    const apellido = document.getElementById('mcli-apellido').value.trim();
    const razonSocial = document.getElementById('mcli-razon-social').value.trim();
    const tipoDocumento = document.getElementById('mcli-tipo-documento').value;
    const numeroDocumento = document.getElementById('mcli-numero-documento').value.trim();
    const calleObj = obtenerCalleSeleccionada('mcli');
    const provincia = document.getElementById('mcli-provincia').value;
    const localidad = document.getElementById('mcli-localidad').value;
    const altura = document.getElementById('mcli-altura').value.trim();
    const telefono = document.getElementById('mcli-telefono').value.trim();
    const telefonosAdicionales = obtenerTelefonosAdicionales('mcli');
    const email = document.getElementById('mcli-email').value.trim();
    const iva = document.getElementById('mcli-iva').value;
    const cuentaCorriente = document.getElementById('mcli-cuenta-corriente').checked;
    const limite = parseFloat(document.getElementById('mcli-limite').value) || 0;
    const usuario = document.getElementById('mcli-usuario').value.trim();
    const contrasena = document.getElementById('mcli-contrasena').value;

    if (!tipoCliente) return alert('Seleccioná el tipo de cliente.');
    if (!numeroDocumento) return alert('Completá el número de documento.');
    if (tipoCliente !== 'Mayorista' && (!nombre || !apellido)) return alert('Completá nombre y apellido.');
    if (!provincia || !localidad || !calleObj || !altura) return alert('Completá provincia, localidad, calle y altura.');
    if (!telefono) return alert('Completá el teléfono.');
    if (!email) return alert('Completá el email.');
    if (!iva) return alert('Seleccioná la condición frente al IVA.');
    if (cuentaCorriente && limite <= 0) return alert('Indicá el límite de crédito permitido para la cuenta corriente.');
    if (tipoCliente === 'Mayorista' && !razonSocial) return alert('La razón social es obligatoria para clientes mayoristas.');
    if (!usuario) return alert('Completá el nombre de usuario.');
    if (!contrasena) return alert('Completá la contraseña.');

    const fechaAlta = new Date().toISOString().slice(0, 10);
    const nuevo = new Cliente(nombre, apellido, tipoDocumento, numeroDocumento, calleObj, altura, telefono, email, iva, tipoCliente, limite, razonSocial, fechaAlta, cuentaCorriente, telefonosAdicionales, usuario, contrasena);
    Object.assign(nuevo, leerPisoDepartamento('mcli'));
    listaClientes.unshift(nuevo);
    renderizarClientesUI();
    guardarDatos();

    if (destinoModalNuevoCliente === 'presupuesto') {
        elegirClientePresupuesto(listaClientes.indexOf(nuevo));
    } else {
        elegirClientePedido(listaClientes.indexOf(nuevo));
    }
    cerrarModalNuevoCliente();
}

const CATALOGO_PRODUCTOS_VENTA = {
    'Pasta': {
        'Fresca': [
            { nombre: 'Fideos frescos al huevo', precio: 2600 },
            { nombre: 'Tagliatelle fresco', precio: 2900 }
        ],
        'Seca': [
            { nombre: 'Tallarines al huevo', precio: 2800 },
            { nombre: 'Ñoquis de papa', precio: 3000 }
        ],
        'Rellena': [
            { nombre: 'Ravioles de ricotta y verdura', precio: 3500 },
            { nombre: 'Sorrentinos de jamón y queso', precio: 4200 }
        ]
    },
    'Salsa': {
        'Clásica': [
            { nombre: 'Salsa fileto en pote', precio: 1200 },
            { nombre: 'Salsa bolognesa en pote', precio: 1800 }
        ]
    }
};

// Catálogo aplanado para el autocompletado del campo único "Producto" (cada ítem conserva su tipo/subtipo original).
const PRODUCTOS_VENTA_FLAT = Object.entries(CATALOGO_PRODUCTOS_VENTA).flatMap(([tipo, subtipos]) =>
    Object.entries(subtipos).flatMap(([subtipo, productos]) =>
        productos.map(p => ({ nombre: p.nombre, precio: p.precio, tipo, subtipo }))
    )
);

// Suma al catálogo de venta un producto activo del catálogo de Producción que todavía no figure en él.
// Devuelve su posición en PRODUCTOS_VENTA_FLAT.
function agregarProductoAlCatalogoVenta(producto) {
    const existente = PRODUCTOS_VENTA_FLAT.findIndex(p => normalizarTexto(p.nombre) === normalizarTexto(producto.nombre));
    if (existente !== -1) return existente;
    const st = subtipoProducto(producto.id_subtipo_producto);
    PRODUCTOS_VENTA_FLAT.push({ nombre: producto.nombre, precio: producto.precio_unitario, tipo: st ? st.tipo : '-', subtipo: st ? st.subtipo : '-' });
    return PRODUCTOS_VENTA_FLAT.length - 1;
}
listaProductos.filter(p => p.estado_activo).forEach(agregarProductoAlCatalogoVenta);

function filtrarProductosAutocompletado() {
    const input = document.getElementById('prod-autocompletar');
    const cont = document.getElementById('prod-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    // Cualquier edición del texto invalida la selección previa hasta que se elija una sugerencia.
    document.getElementById('prod-select').value = '';
    document.getElementById('prod-subtipo-detectado').textContent = '';

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = PRODUCTOS_VENTA_FLAT.filter(p => normalizarTexto(p.nombre).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(p => {
        const idx = PRODUCTOS_VENTA_FLAT.indexOf(p);
        return `<button type="button" onmousedown="event.preventDefault(); elegirProductoAutocompletado(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${p.nombre}</span>
            <span class="block text-[11px] text-slate-400">${p.tipo} · ${p.subtipo}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

function elegirProductoAutocompletado(idx) {
    const p = PRODUCTOS_VENTA_FLAT[idx];
    document.getElementById('prod-autocompletar').value = p.nombre;
    document.getElementById('prod-select').value = `${p.nombre}|${p.precio}|${p.tipo}|${p.subtipo}`;
    document.getElementById('prod-autocompletar-opciones').classList.add('hidden');
    document.getElementById('prod-subtipo-detectado').textContent = `${p.tipo} ${p.subtipo}`;
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#prod-autocompletar') && !e.target.closest('#prod-autocompletar-opciones')) {
        document.getElementById('prod-autocompletar-opciones')?.classList.add('hidden');
    }
});

function agregarProductoPedido() {
    const prodSelect = document.getElementById('prod-select').value;
    const cantidad = parseInt(document.getElementById('prod-cant').value);

    if (!prodSelect) return alert('Elegí un producto de la lista de sugerencias.');
    if (!cantidad || cantidad <= 0) return alert('Ingrese una cantidad válida.');

    const [nombre, precioStr, tipo, subtipo] = prodSelect.split('|');
    const precioUnitario = parseFloat(precioStr);

    const itemExistente = itemsPedidoActual.find(item => item.nombre === nombre && item.tipo === tipo && item.subtipo === subtipo);
    if (!hayStockParaItemPedido(nombre, cantidad + (itemExistente ? itemExistente.cantidad : 0))) return;
    if (itemExistente) {
        itemExistente.cantidad += cantidad;
        itemExistente.subtotal = itemExistente.cantidad * itemExistente.precioUnitario;
    } else {
        itemsPedidoActual.push({ id: Date.now(), nombre, tipo, subtipo, cantidad, precioUnitario, subtotal: precioUnitario * cantidad });
    }
    document.getElementById('prod-autocompletar').value = '';
    document.getElementById('prod-select').value = '';
    document.getElementById('prod-subtipo-detectado').textContent = '';
    document.getElementById('prod-cant').value = 1;
    renderizarTablaPedido();
}

function eliminarItemPedido(id) {
    itemsPedidoActual = itemsPedidoActual.filter(item => item.id !== id);
    renderizarTablaPedido();
}

function renderizarTablaPedido() {
    const tbody = document.getElementById('tabla-items-pedido');
    tbody.innerHTML = '';

    itemsPedidoActual.forEach(item => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        tr.innerHTML = `
            <td class="p-3 font-medium text-slate-800">${item.nombre}</td>
            <td class="p-3 text-slate-500">${item.tipo || '-'}</td>
            <td class="p-3 text-slate-500">${item.subtipo || '-'}</td>
            <td class="p-3 text-center">
                <input type="number" min="1" value="${item.cantidad}" onchange="actualizarCantidadItemPedido(${item.id}, this.value)" class="w-16 text-center border border-slate-300 rounded-md p-1 text-sm outline-none focus:ring-2 focus:ring-red-500">
            </td>
            <td class="p-3 text-right">$ ${item.precioUnitario.toLocaleString()}</td>
            <td class="p-3 text-right font-semibold">$ ${item.subtotal.toLocaleString()}</td>
            <td class="p-3 text-center">
                <button type="button" onclick="eliminarItemPedido(${item.id})" class="text-red-500 hover:text-red-700">
                    <i data-lucide="trash-2" class="w-4 h-4 inline"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
    calcularTotalPedido();
}

function actualizarCantidadItemPedido(id, nuevaCantidad) {
    const cantidad = parseInt(nuevaCantidad);
    const item = itemsPedidoActual.find(i => i.id === id);
    if (!item) return;
    if (!cantidad || cantidad <= 0) { renderizarTablaPedido(); return; }
    if (!hayStockParaItemPedido(item.nombre, cantidad)) { renderizarTablaPedido(); return; }
    item.cantidad = cantidad;
    item.subtotal = item.cantidad * item.precioUnitario;
    renderizarTablaPedido();
}

// (E-3) Stock insuficiente: la cantidad no puede superar el stock disponible del producto. Al modificar un pedido
// que ya descontó stock, se suma lo que ese mismo pedido tenía reservado.
function hayStockParaItemPedido(nombre, cantidad) {
    const pedidoEditado = pedidoEnEdicionId ? listaPedidos.find(p => p.id === pedidoEnEdicionId) : null;
    const yaDescontado = pedidoEditado && pedidoEditado.stockDescontado ? (pedidoEditado.detalle.find(i => i.nombre === nombre)?.cantidad || 0) : 0;
    const disponible = stockDisponibleProducto(nombre) + yaDescontado;
    if (cantidad > disponible) {
        alert(`Stock insuficiente de "${nombre}": hay ${disponible} disponibles. Ajustá la cantidad o programá la entrega para la siguiente jornada de producción.`);
        return false;
    }
    return true;
}

function datosPedidoFormulario() {
    return {
        detalle: itemsPedidoActual,
        esDonacion: document.getElementById('pedido-es-donacion').checked,
        bonificacion: parseFloat(document.getElementById('pedido-bonificacion').value) || 0
    };
}

// El importe se calcula con la estrategia de precio del pedido (patrón Strategy): donación, bonificación o precio regular.
function calcularTotalPedido() {
    const subtotal = itemsPedidoActual.reduce((acc, i) => acc + i.subtotal, 0);
    const datos = datosPedidoFormulario();
    const total = calcularTotalOrdenPedido(datos);
    const bonifMonto = subtotal - total;
    document.getElementById('nota-bonificacion-donacion').classList.toggle('hidden', !datos.esDonacion);
    document.getElementById('cant-items-num').innerText = itemsPedidoActual.length;
    document.getElementById('subtotal-pedido-monto').innerText = `$ ${subtotal.toLocaleString()}`;
    document.getElementById('label-bonificacion-pedido').innerText = datos.esDonacion ? 'Donación (sin costo)' : `Bonificación (${datos.bonificacion}%)`;
    document.getElementById('bonificacion-pedido-monto').innerText = `-$ ${bonifMonto.toLocaleString()}`;
    document.getElementById('total-pedido-monto').innerText = `$ ${total.toLocaleString()}`;
    return total;
}

function actualizarTipoPedidoFormulario() {
    const tipo = document.getElementById('pedido-tipo-pedido').value;
    document.getElementById('wrap-pedido-presupuesto').classList.toggle('hidden', tipo !== 'Pedido especial');
    document.getElementById('wrap-pedido-entrega-inmediata').classList.toggle('hidden', tipo !== 'Venta de mostrador' || !!pedidoEnEdicionId);
    if (tipo !== 'Venta de mostrador') document.getElementById('pedido-entrega-inmediata').checked = false;
    poblarPresupuestosPedido();
}

// (S-2) Pedido especial: se vincula un presupuesto vigente del cliente y se precargan sus productos y precios.
function presupuestoVigente(pr) {
    const hoy = new Date().toISOString().slice(0, 10);
    return pr.estado === 'Pendiente' && (!pr.fecha_vencimiento || pr.fecha_vencimiento >= hoy);
}
function poblarPresupuestosPedido() {
    const select = document.getElementById('pedido-presupuesto');
    if (!select) return;
    const c = clienteSeleccionadoPedido;
    const elegido = presupuestoEnConversionId;
    const opciones = c ? listaPresupuestos.filter(pr => mismoCliente(pr.clienteObj, c) && (presupuestoVigente(pr) || pr.id === elegido)) : [];
    select.innerHTML = `<option value="">${c ? (opciones.length ? 'Elegí el presupuesto' : 'El cliente no tiene presupuestos vigentes') : 'Elegí primero el cliente'}</option>` +
        opciones.map(pr => `<option value="${pr.id}">${formatearIdentificador('PRES', pr.id)} · ${pr.tipo_presupuesto || 'Evento'} · vence ${pr.fecha_vencimiento ? new Date(pr.fecha_vencimiento + 'T00:00:00').toLocaleDateString('es-AR') : '-'}</option>`).join('');
    select.value = elegido ? String(elegido) : '';
}
function vincularPresupuestoPedido() {
    const id = Number(document.getElementById('pedido-presupuesto').value) || null;
    presupuestoEnConversionId = id;
    const pr = id ? listaPresupuestos.find(p => p.id === id) : null;
    if (pr) {
        itemsPedidoActual = pr.detalle.map(i => ({ ...i }));
        if (!document.getElementById('pedido-observaciones').value) document.getElementById('pedido-observaciones').value = pr.observaciones || '';
        renderizarTablaPedido();
    }
}
function irARegistrarPresupuestoDesdePedido() {
    if (!clienteSeleccionadoPedido) return alert('Elegí primero el cliente del pedido especial.');
    const cliente = clienteSeleccionadoPedido;
    irARegistrarPresupuesto();
    elegirClientePresupuesto(listaClientes.indexOf(cliente));
}

// El empleado que registra el pedido ya no se elige manualmente: se autoasigna el usuario que inició sesión.
function mostrarEmpleadoAutoasignado() {
    document.getElementById('pedido-empleado').value = usuarioInternoActual.nombre;
    document.getElementById('pedido-empleado-nombre').textContent = `${usuarioInternoActual.nombre} (${usuarioInternoActual.rol})`;
}

function resetFormularioPedido() {
    itemsPedidoActual = [];
    pedidoEnEdicionId = null;
    presupuestoEnConversionId = null;
    clienteSeleccionadoPedido = null;
    document.getElementById('titulo-form-pedido').innerText = 'Registrar nuevo pedido';
    document.getElementById('btn-confirmar-pedido').innerHTML = '<i data-lucide="check-circle" class="w-4 h-4"></i><span>Confirmar pedido</span>';
    document.getElementById('cliente-autocompletar').value = '';
    document.getElementById('select-cliente-pedido').value = '';
    document.getElementById('ficha-cliente-pedido').classList.add('hidden');
    mostrarEmpleadoAutoasignado();
    document.getElementById('pedido-tipo-pedido').value = 'Venta de mostrador';
    document.getElementById('pedido-es-donacion').checked = false;
    document.getElementById('pedido-es-cuenta-corriente').checked = false;
    document.getElementById('pedido-es-cuenta-corriente').disabled = true;
    document.getElementById('pedido-entrega-inmediata').checked = false;
    document.getElementById('pedido-bonificacion').value = 0;
    document.getElementById('pedido-observaciones').value = '';
    const ahoraPedido = new Date();
    const hoyPedido = ahoraPedido.toISOString().slice(0, 10), horaActualPedido = ahoraPedido.toTimeString().slice(0, 5);
    document.getElementById('pedido-fecha-pedido').value = hoyPedido;
    document.getElementById('pedido-hora-pedido').value = horaActualPedido;
    document.getElementById('pedido-fecha-entrega-estimada').value = hoyPedido;
    document.getElementById('pedido-hora-entrega-estimada').value = horaActualPedido;
    document.getElementById('pedido-fecha-emision').value = hoyPedido;
    document.getElementById('pedido-hora-emision').value = horaActualPedido;
    actualizarTipoPedidoFormulario();
    resetDomicilioEntregaPedido();
    document.getElementById('prod-autocompletar').value = '';
    document.getElementById('prod-select').value = '';
    document.getElementById('prod-subtipo-detectado').textContent = '';
    document.getElementById('prod-cant').value = 1;
    renderizarTablaPedido();
    lucide.createIcons();
}

function validarDatosObligatoriosPedido() {
    if (!clienteSeleccionadoPedido) { alert('Buscá y seleccioná el cliente del pedido.'); return false; }
    if (itemsPedidoActual.length === 0) { alert('Añadí al menos un producto al pedido.'); return false; }
    const fechaPedido = document.getElementById('pedido-fecha-pedido').value, horaPedido = document.getElementById('pedido-hora-pedido').value;
    const fechaEntrega = document.getElementById('pedido-fecha-entrega-estimada').value, horaEntrega = document.getElementById('pedido-hora-entrega-estimada').value;
    if (!fechaPedido || !horaPedido) { alert('Completá la fecha y hora del pedido.'); return false; }
    if (!fechaEntrega || !horaEntrega) { alert('Completá la fecha y hora de entrega.'); return false; }
    if (new Date(`${fechaEntrega}T${horaEntrega}`) < new Date(`${fechaPedido}T${horaPedido}`)) { alert('La entrega no puede ser anterior al pedido.'); return false; }
    const tipo = document.getElementById('pedido-tipo-pedido').value;
    if (tipo === 'Pedido especial') {
        // (E-2) Anticipación insuficiente: el pedido especial se registra con al menos 48 horas de anticipación.
        const horas = (new Date(`${fechaEntrega}T${horaEntrega}`) - new Date(`${fechaPedido}T${horaPedido}`)) / 3600000;
        if (!pedidoEnEdicionId && horas < 48) { alert('El pedido especial debe registrarse con al menos 48 horas de anticipación a la entrega.'); return false; }
        if (!presupuestoEnConversionId) { alert('El pedido especial requiere un presupuesto del cliente: elegilo o registralo.'); return false; }
    }
    return true;
}

// (E-1) Cliente moroso o límite de crédito excedido: con deuda vencida o si la deuda en cuenta corriente,
// sumada a este pedido, supera el límite de crédito, no se registra el pedido.
function verificarLimiteCreditoPedido(cliente, totalNuevo, esCuentaCorriente) {
    if (!cliente || !cliente.tiene_cuenta_corriente) return true;
    const pedidoEditado = pedidoEnEdicionId ? listaPedidos.find(p => p.id === pedidoEnEdicionId) : null;
    const deuda = deudaCuentaCorrienteCliente(cliente) - (pedidoEditado ? saldoPedido(pedidoEditado) : 0);
    const vencida = deudaVencidaCliente(cliente);
    if (vencida > 0) { alert(`El cliente tiene deuda vencida en cuenta corriente ($ ${vencida.toLocaleString()}). Deuda pendiente total: $ ${deuda.toLocaleString()}. No se puede registrar el pedido.`); return false; }
    if (esCuentaCorriente && deuda + totalNuevo > Number(cliente.limite_credito || 0)) {
        alert(`El pedido supera el límite de crédito del cliente ($ ${Number(cliente.limite_credito || 0).toLocaleString()}). Deuda pendiente: $ ${deuda.toLocaleString()}.`);
        return false;
    }
    return true;
}

function confirmarPedido() {
    if (!validarDatosObligatoriosPedido()) return;
    const empleado = usuarioInternoActual.nombre;
    const cliente = clienteSeleccionadoPedido;
    const tipoPedido = document.getElementById('pedido-tipo-pedido').value;
    const esDonacion = document.getElementById('pedido-es-donacion').checked;
    const esCuentaCorriente = !esDonacion && document.getElementById('pedido-es-cuenta-corriente').checked;
    const bonificacion = esDonacion ? 0 : Number(cliente.porcentaje_bonificacion || 0);
    const detalle = itemsPedidoActual.map(i => ({ ...i }));
    const total = calcularTotalOrdenPedido({ detalle, esDonacion, bonificacion });
    if (!esDonacion && !verificarLimiteCreditoPedido(cliente, total, esCuentaCorriente)) return;

    const observaciones = document.getElementById('pedido-observaciones').value.trim();
    const fechaPedido = document.getElementById('pedido-fecha-pedido').value, horaPedido = document.getElementById('pedido-hora-pedido').value;
    const fechaEntregaEstimada = document.getElementById('pedido-fecha-entrega-estimada').value;
    const horaEntregaEstimada = document.getElementById('pedido-hora-entrega-estimada').value;

    // Domicilio de Entrega: "cliente" reusa el domicilio registrado del cliente; "nuevo" guarda uno propio de la orden.
    const esDomicilioNuevo = document.getElementById('pedido-domicilio-opcion-nuevo').checked;
    let calleEntregaObj, alturaEntrega, pisoEntrega = '', departamentoEntrega = '';
    if (esDomicilioNuevo) {
        calleEntregaObj = obtenerCalleSeleccionada('pedEntrega');
        alturaEntrega = document.getElementById('pedEntrega-altura').value.trim();
        ({ piso: pisoEntrega, departamento: departamentoEntrega } = leerPisoDepartamento('pedEntrega'));
        if (!calleEntregaObj || !alturaEntrega) { alert('Completá provincia, localidad, calle y altura del domicilio de entrega, o elegí "Usar domicilio del cliente".'); return; }
    } else {
        calleEntregaObj = cliente.calleObj;
        alturaEntrega = cliente.altura;
        pisoEntrega = cliente.piso || ''; departamentoEntrega = cliente.departamento || '';
    }
    const idCalleEntrega = calleEntregaObj ? calleEntregaObj.id_calle : null;
    const comunes = {
        clienteObj: cliente, cliente: cliente.nombreMostrado, empleado, tipo: cliente.tipo_cliente, tipo_pedido: tipoPedido,
        esEvento: tipoPedido === 'Pedido especial', esDonacion, esCuentaCorriente, bonificacion, observaciones,
        fechaPedido, horaPedido, fechaEntregaEstimada, horaEntregaEstimada, detalle, total,
        calleEntregaObj, alturaEntrega, pisoEntrega, departamentoEntrega, id_calle_entrega: idCalleEntrega,
        idPresupuestoOrigen: tipoPedido === 'Pedido especial' ? presupuestoEnConversionId : null
    };

    if (pedidoEnEdicionId) {
        // Modificar pedido de cliente: recalcula el importe y actualiza el detalle (y el de su comprobante de venta).
        const pedido = listaPedidos.find(p => p.id === pedidoEnEdicionId);
        if (pedido.stockDescontado) reincorporarStockPedido(pedido);
        Object.assign(pedido, comunes);
        if (pedido.estado === 'Entregado' || pedido.estado === 'Despachado') descontarStockPedido(pedido);
        if (!pedido.esDonacion) actualizarComprobanteVenta(pedido);
        guardarDatos();
        alert(`¡Pedido ${formatearIdentificador("PED", pedido.id)} actualizado con éxito!`);
        volverAlListadoVentas();
        return;
    }

    const ahora = new Date();
    const entregaInmediata = tipoPedido === 'Venta de mostrador' && document.getElementById('pedido-entrega-inmediata').checked;
    const nuevoPedido = {
        id: numPedidoContador++, ...comunes, esWeb: false,
        estado: 'Pendiente',
        fecha: ahora.toISOString().slice(0, 10), hora: ahora.toTimeString().slice(0, 5),
        stockDescontado: false
    };
    // (S-1) Venta de mostrador (o donación) con entrega inmediata: descuenta el stock y la orden pasa a "Entregado".
    // Si requiere envío, queda "Pendiente" y su entrega se respalda con el remito.
    if (entregaInmediata) {
        descontarStockPedido(nuevoPedido);
        nuevoPedido.estado = 'Entregado';
        nuevoPedido.fechaEntrega = nuevoPedido.fecha; nuevoPedido.horaEntrega = nuevoPedido.hora;
    }
    listaPedidos.unshift(nuevoPedido);
    // Inclusión de "Emitir comprobante de venta a cliente" (la donación no se factura).
    const comprobante = esDonacion ? null : generarComprobanteVenta(nuevoPedido);

    // El presupuesto vinculado al pedido especial queda aceptado.
    if (nuevoPedido.idPresupuestoOrigen) {
        const presupuesto = listaPresupuestos.find(p => p.id === nuevoPedido.idPresupuestoOrigen);
        if (presupuesto) { presupuesto.estado = 'Aceptado'; presupuesto.idPedidoGenerado = nuevoPedido.id; }
    }
    presupuestoEnConversionId = null;
    guardarDatos();
    alert(`¡Pedido ${formatearIdentificador("PED", nuevoPedido.id)} para "${cliente.nombreMostrado}" registrado (${nuevoPedido.estado})${comprobante ? ` y comprobante de venta ${formatearIdentificador("CV", String(comprobante.id_comprobante_venta_cliente).padStart(4, '0'))} emitido` : ''}!`);
    volverAlListadoVentas();
}

function renderizarTablaPedidosRegistrados() {
    const tbody = document.getElementById('tabla-pedidos-registrados');
    tbody.innerHTML = '';

    const pedidosFacturables = listaPedidos.filter(p => p.estado !== 'Cancelada');
    document.getElementById('kpi-pedidos-pendientes').innerText = listaPedidos.filter(p => p.estado === 'Pendiente').length;
    document.getElementById('kpi-pedidos-preparacion').innerText = listaPedidos.filter(p => p.estado === 'Confirmada' || p.estado === 'En preparación').length;
    document.getElementById('kpi-pedidos-entregados').innerText = listaPedidos.filter(p => p.estado === 'Entregado').length;
    document.getElementById('kpi-pedidos-cancelados').innerText = listaPedidos.filter(p => p.estado === 'Cancelada').length;
    document.getElementById('kpi-pedidos-total').innerText = `$ ${pedidosFacturables.reduce((a, p) => a + p.total, 0).toLocaleString()}`;
    const ticketPromedio = pedidosFacturables.length ? pedidosFacturables.reduce((a, p) => a + p.total, 0) / pedidosFacturables.length : 0;
    document.getElementById('kpi-pedidos-ticket-promedio').innerText = `$ ${Math.round(ticketPromedio).toLocaleString()}`;

    const terminoNumPedido = normalizarTexto(document.getElementById('buscar-num-pedido')?.value || '').trim();
    const terminoCliente = normalizarTexto(document.getElementById('buscar-cliente-pedido')?.value || '').trim();
    const terminoDocumento = normalizarTexto(document.getElementById('buscar-documento')?.value || '').trim();
    const terminoPresupuesto = normalizarTexto(document.getElementById('buscar-presupuesto-pedido')?.value || '').trim();
    const terminoEmpleado = normalizarTexto(document.getElementById('buscar-empleado-pedido')?.value || '').trim();
    const fechaExacta = document.getElementById('buscar-fecha-pedido')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-pedido')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-pedido')?.value || '';

    const pedidosFiltrados = listaPedidos.filter(p => {
        const cliente = p.clienteObj ? p.clienteObj.nombreMostrado : (p.cliente || '');
        const documento = p.clienteObj ? p.clienteObj.numero_documento : '';
        const tipoDocumento = p.clienteObj ? p.clienteObj.tipo_documento : '';
        return (!terminoNumPedido || String(p.id).includes(terminoNumPedido)) &&
            (!terminoCliente || normalizarTexto(cliente).includes(terminoCliente)) &&
            (!terminoDocumento || normalizarTexto(documento).includes(terminoDocumento)) &&
            (!terminoPresupuesto || normalizarTexto(p.idPresupuestoOrigen ? String(p.idPresupuestoOrigen) : '').includes(terminoPresupuesto)) &&
            (!terminoEmpleado || normalizarTexto(p.empleado).includes(terminoEmpleado)) &&
            (!filtroPedidoTipoDocSeleccionado || tipoDocumento === filtroPedidoTipoDocSeleccionado) &&
            (!filtroPedidoEstadoSeleccionado || p.estado === filtroPedidoEstadoSeleccionado) &&
            (!filtroPedidoTipoSeleccionado || p.tipo === filtroPedidoTipoSeleccionado) &&
            coincideTipoPedido(p, filtroPedidoTipoPedidoSeleccionado) &&
            coincideFechaExacta(fechaExacta, p.fecha) &&
            coincideRangoMonto(montoDesde, montoHasta, p.total);
    });

    if (ordenHistorialCampo && ordenHistorialDireccion) {
        pedidosFiltrados.sort((a, b) => {
            const va = (a.clienteObj ? a.clienteObj.nombreMostrado : (a.cliente || '')) || '';
            const vb = (b.clienteObj ? b.clienteObj.nombreMostrado : (b.cliente || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenHistorialDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenHistorial();
    actualizarIconoFiltroTipo();
    actualizarIconoFiltroTipoDoc();
    actualizarIconoFiltroEstado();
    actualizarIconoFiltroTipoPedido();

    if (!pedidosFiltrados.length) {
        tbody.innerHTML = `<tr><td colspan="12" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron pedidos con ese criterio.</td></tr>`;
    }
    pedidosFiltrados.forEach(p => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        const activo = p.estado !== 'Cancelada' && p.estado !== 'Entregado';
        const siguiente = activo ? siguienteEstadoPedido(p) : null;
        const fechaFormateada = p.fecha ? new Date(p.fecha + 'T00:00:00').toLocaleDateString('es-AR') : '-';

        // El comprobante de venta se emite al registrar el pedido (si se anuló, puede emitirse uno nuevo).
        const comprobante = obtenerComprobanteVentaPorPedido(p.id);
        const comprobanteVisible = comprobante && !comprobante.es_anulado;
        const puedeReemitir = !p.esDonacion && p.estado !== 'Cancelada' && (!comprobante || comprobante.es_anulado);
        const requiereRemito = siguiente === 'Despachado' && pedidoRequiereRemito(p);

        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador('PED', p.id)}</td>
            <td class="px-6 py-4 text-slate-500 whitespace-nowrap">${p.idPresupuestoOrigen ? formatearIdentificador('PRES', p.idPresupuestoOrigen) : '-'}</td>
            <td class="px-6 py-4">${p.clienteObj ? p.clienteObj.nombreMostrado : (p.cliente || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${p.clienteObj ? p.clienteObj.tipo_documento : '-'}</td>
            <td class="px-6 py-4 text-slate-500">${p.clienteObj ? p.clienteObj.numero_documento : '-'}</td>
            <td class="px-6 py-4">${badgeTipoCliente(p.tipo)}</td>
            <td class="px-6 py-4">${badgeTipoPedido(p)}</td>
            <td class="px-6 py-4 text-slate-500">${p.esWeb ? '-' : (p.empleado || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${fechaFormateada}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${calcularTotalOrdenPedido(p).toLocaleString()}</td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${COLOR_ESTADO_PEDIDO[p.estado]} text-xs font-semibold rounded-full whitespace-nowrap">${p.estado}</span></td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verDetallePedido(${p.id})" title="Ver detalle" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${(comprobanteVisible && !p.esDonacion) ? `<button onclick="verComprobanteVenta(${p.id})" title="Ver comprobante de venta" class="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 transition"><i data-lucide="file-check-2" class="w-4 h-4"></i></button>` : ''}
                    ${puedeReemitir ? `<button onclick="emitirComprobanteVentaPedido(${p.id})" title="Emitir comprobante de venta" class="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 transition"><i data-lucide="file-plus-2" class="w-4 h-4"></i></button>` : ''}
                    ${pedidoEsEditable(p) ? `<button onclick="editarPedido(${p.id})" title="Modificar pedido" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
                    ${requiereRemito ? `<button onclick="irARegistrarRemitoCliente(${p.id})" title="Emitir remito de entrega" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="truck" class="w-4 h-4"></i></button>` : (siguiente ? `<button onclick="avanzarEstadoPedido(${p.id})" title="Marcar ${siguiente}" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="arrow-right-circle" class="w-4 h-4"></i></button>` : '')}
                    ${pedidoAdmiteDevolucion(p) ? `<button onclick="abrirRegistroComprobanteDevolucion(${p.id})" title="Registrar devolución" class="p-2 rounded-lg text-orange-600 hover:bg-orange-50 transition"><i data-lucide="undo-2" class="w-4 h-4"></i></button>` : ''}
                    ${activo ? `<button onclick="cancelarPedidoListado(${p.id})" title="Cancelar pedido" class="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"><i data-lucide="x-circle" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

function alternarOrdenHistorial(campo) {
    if (ordenHistorialCampo !== campo) {
        ordenHistorialCampo = campo;
        ordenHistorialDireccion = 'asc';
    } else if (ordenHistorialDireccion === 'asc') {
        ordenHistorialDireccion = 'desc';
    } else {
        ordenHistorialCampo = null;
        ordenHistorialDireccion = null;
    }
    renderizarTablaPedidosRegistrados();
}

function actualizarIconosOrdenHistorial() {
    ['cliente'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}`);
        if (!boton) return;
        const activo = ordenHistorialCampo === campo;
        const icono = activo && ordenHistorialDireccion === 'asc' ? 'arrow-up' : activo && ordenHistorialDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.title = activo ? (ordenHistorialDireccion === 'asc' ? 'Ordenado de la A a la Z' : 'Ordenado de la Z a la A') : 'Ordenar de la A a la Z';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroTipoHistorial(valor) {
    filtroPedidoTipoSeleccionado = valor;
    document.getElementById('pop-tipo').classList.add('hidden');
    renderizarTablaPedidosRegistrados();
}

// Filtro externo a la tabla (chips "Todos / Eventos / Donaciones"), independiente de la columna Tipo Cliente.
function elegirFiltroTipoPedido(valor) {
    filtroPedidoTipoPedidoSeleccionado = valor;
    document.getElementById('pop-tipo-pedido').classList.add('hidden');
    renderizarTablaPedidosRegistrados();
}

function actualizarIconoFiltroTipoPedido() {
    const boton = document.getElementById('btn-filtro-tipo-pedido');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPedidoTipoPedidoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-pedido').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPedidoTipoPedidoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPedidoTipoPedidoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPedidoTipoPedidoSeleccionado);
    });
}

function actualizarIconoFiltroTipo() {
    const boton = document.getElementById('btn-filtro-tipo');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPedidoTipoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPedidoTipoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPedidoTipoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPedidoTipoSeleccionado);
    });
}

function elegirFiltroTipoDocHistorial(valor) {
    filtroPedidoTipoDocSeleccionado = valor;
    document.getElementById('pop-tipo-doc').classList.add('hidden');
    renderizarTablaPedidosRegistrados();
}

function actualizarIconoFiltroTipoDoc() {
    const boton = document.getElementById('btn-filtro-tipo-doc');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPedidoTipoDocSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-doc').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPedidoTipoDocSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPedidoTipoDocSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPedidoTipoDocSeleccionado);
    });
}

function elegirFiltroEstadoHistorial(valor) {
    filtroPedidoEstadoSeleccionado = valor;
    document.getElementById('pop-estado').classList.add('hidden');
    renderizarTablaPedidosRegistrados();
}

function actualizarIconoFiltroEstado() {
    const boton = document.getElementById('btn-filtro-estado');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPedidoEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPedidoEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPedidoEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPedidoEstadoSeleccionado);
    });
}

// Diagrama de estados de la orden de pedido: Pendiente -> Confirmada -> En preparación -> Despachado -> Entregado,
// Pendiente -> Entregado (venta de mostrador entregada en el momento) y Cancelada desde cualquier estado previo a la entrega.
// El despacho con vehículo propio de mayoristas (y de las donaciones con envío) se respalda con el remito de entrega.
function pedidoRequiereRemito(pedido) {
    return tipoPedidoTexto(pedido) === 'Venta mayorista' || tipoPedidoTexto(pedido) === 'Pedido especial' || !!pedido.esDonacion;
}
function siguienteEstadoPedido(pedido) {
    return FLUJO_ESTADOS_PEDIDO[FLUJO_ESTADOS_PEDIDO.indexOf(pedido.estado) + 1] || null;
}
function pedidoAdmiteDevolucion(pedido) {
    return pedido.estado === 'Entregado' && !pedido.esDonacion && !listaComprobantesDevolucionCliente.some(c => Number(c.idOrdenPedidoCliente) === pedido.id);
}

function avanzarEstadoPedido(id) {
    const pedido = listaPedidos.find(p => p.id === id);
    if (!pedido) return;
    if (pedido.estado === 'Cancelada' || pedido.estado === 'Entregado') return;
    const siguiente = siguienteEstadoPedido(pedido);
    if (!siguiente) return;
    if (siguiente === 'Despachado' && pedidoRequiereRemito(pedido)) return irARegistrarRemitoCliente(id);
    // Todo pedido especial exige una seña mínima del 50% del total antes de poder marcarse como Entregado.
    if (siguiente === 'Entregado' && tipoPedidoTexto(pedido) === 'Pedido especial') {
        const cobrado = totalCobradoPedido(id);
        const senaMinima = calcularTotalOrdenPedido(pedido) * 0.5;
        if (cobrado < senaMinima) {
            alert(`Este pedido especial requiere una seña mínima del 50% ($ ${senaMinima.toLocaleString()}) antes de marcarse como Entregado. Cobrado hasta ahora: $ ${cobrado.toLocaleString()}.`);
            return;
        }
    }
    if (siguiente === 'Despachado') {
        const faltante = pedido.detalle.find(i => i.cantidad > stockDisponibleProducto(i.nombre));
        if (faltante && !pedido.stockDescontado) return alert(`No hay stock suficiente de "${faltante.nombre}" para despachar el pedido.`);
        descontarStockPedido(pedido);
    }
    if (siguiente === 'Entregado') {
        descontarStockPedido(pedido);
        const ahora = new Date();
        pedido.fechaEntrega = ahora.toISOString().slice(0, 10);
        pedido.horaEntrega = ahora.toTimeString().slice(0, 5);
    }
    pedido.estado = siguiente;
    guardarDatos();
    renderizarTablaPedidosRegistrados();
}

// Registrar cancelación de pedido de cliente: el motivo queda en las observaciones. Si es un pedido especial con la
// producción iniciada ("En preparación"), los productos se incorporan al stock (congelados) y la seña no se devuelve.
function cancelarPedidoListado(id) {
    const pedido = listaPedidos.find(p => p.id === id);
    if (!pedido || pedido.estado === 'Cancelada' || pedido.estado === 'Entregado') return;
    const motivo = (prompt(`Motivo de la cancelación del pedido ${formatearIdentificador("PED", id)}:`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la cancelación.');
    if (pedido.stockDescontado) reincorporarStockPedido(pedido);
    else if (tipoPedidoTexto(pedido) === 'Pedido especial' && pedido.estado === 'En preparación') moverStockProductos(pedido.detalle, +1);
    pedido.observaciones = [pedido.observaciones, `Cancelación: ${motivo}`].filter(Boolean).join(' · ');
    pedido.estado = 'Cancelada';
    anularComprobanteVentaDePedido(id, `Pedido cancelado: ${motivo}`);
    guardarDatos();
    renderizarTablaPedidosRegistrados();
}

// Emitir comprobante de venta a cliente para una orden cuyo comprobante se anuló.
function emitirComprobanteVentaPedido(id) {
    const pedido = listaPedidos.find(p => p.id === id);
    if (!pedido || pedido.estado === 'Cancelada') return alert('No se puede emitir el comprobante de una orden cancelada.');
    const cv = generarComprobanteVenta(pedido);
    guardarDatos();
    alert(`Comprobante de venta ${formatearIdentificador("CV", String(cv.id_comprobante_venta_cliente).padStart(4, '0'))} emitido.`);
    renderizarTablaPedidosRegistrados();
}

function editarPedido(id) {
    const pedido = listaPedidos.find(p => p.id === id);
    if (!pedido || !pedidoEsEditable(pedido)) return;

    pedidoEnEdicionId = id;
    itemsPedidoActual = pedido.detalle.map(i => ({ ...i }));

    document.getElementById('titulo-form-pedido').innerText = `Modificar pedido ${formatearIdentificador("PED", id)}`;
    document.getElementById('btn-confirmar-pedido').innerHTML = '<i data-lucide="save" class="w-4 h-4"></i><span>Guardar cambios</span>';

    elegirClientePedido(listaClientes.indexOf(pedido.clienteObj));

    mostrarEmpleadoAutoasignado();
    presupuestoEnConversionId = pedido.idPresupuestoOrigen || null;
    document.getElementById('pedido-tipo-pedido').value = tipoPedidoTexto(pedido);
    actualizarTipoPedidoFormulario();
    document.getElementById('pedido-es-donacion').checked = !!pedido.esDonacion;
    document.getElementById('pedido-es-cuenta-corriente').checked = !!pedido.esCuentaCorriente;
    document.getElementById('pedido-bonificacion').value = pedido.bonificacion || 0;
    document.getElementById('pedido-observaciones').value = pedido.observaciones || '';
    document.getElementById('pedido-fecha-emision').value = pedido.fecha || '';
    document.getElementById('pedido-hora-emision').value = pedido.hora || '';
    document.getElementById('pedido-fecha-pedido').value = pedido.fechaPedido || pedido.fecha || '';
    document.getElementById('pedido-hora-pedido').value = pedido.horaPedido || pedido.hora || '';
    document.getElementById('pedido-fecha-entrega-estimada').value = pedido.fechaEntregaEstimada || '';
    document.getElementById('pedido-hora-entrega-estimada').value = pedido.horaEntregaEstimada || '';

    const esDomicilioPropio = pedido.calleEntregaObj && (!pedido.clienteObj || pedido.calleEntregaObj.id_calle !== pedido.clienteObj.calleObj?.id_calle || pedido.alturaEntrega !== pedido.clienteObj.altura);
    if (esDomicilioPropio) {
        document.getElementById('pedido-domicilio-opcion-nuevo').checked = true;
        document.getElementById('pedido-domicilio-nuevo-wrap').classList.remove('hidden');
        precargarUbicacionCascada('pedEntrega', pedido.calleEntregaObj);
        document.getElementById('pedEntrega-altura').value = pedido.alturaEntrega || '';
        cargarPisoDepartamento('pedEntrega', { piso: pedido.pisoEntrega, departamento: pedido.departamentoEntrega });
    } else {
        resetDomicilioEntregaPedido();
    }

    document.getElementById('prod-autocompletar').value = '';
    document.getElementById('prod-select').value = '';
    document.getElementById('prod-subtipo-detectado').textContent = '';
    document.getElementById('prod-cant').value = 1;

    renderizarTablaPedido();
    mostrarSubvistaVentas('nuevo-pedido');
    if (window.location.hash !== '#registrar') window.location.hash = 'registrar';
    lucide.createIcons();
}

function verDetallePedido(id) {
    const p = listaPedidos.find(x => x.id === id);
    const c = p.clienteObj;
    const fechaFmt = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const fechaPedidoFormateada = fechaFmt(p.fechaPedido || p.fecha);
    const fechaEntregaFormateada = p.fechaEntrega
        ? new Date(p.fechaEntrega + 'T00:00:00').toLocaleDateString('es-AR')
        : (p.fechaEntregaEstimada ? `${new Date(p.fechaEntregaEstimada + 'T00:00:00').toLocaleDateString('es-AR')} (estimativa)` : 'A confirmar');
    const horaEntregaFormateada = p.horaEntrega || (p.horaEntregaEstimada ? `${p.horaEntregaEstimada} (estimativa)` : '-');

    const subtotalPedido = (p.detalle || []).reduce((acc, i) => acc + i.subtotal, 0);
    const totalPedido = calcularTotalOrdenPedido(p);
    const descuentoPct = p.esDonacion ? 100 : (p.bonificacion || 0);
    const descuentoMonto = subtotalPedido - totalPedido;
    const comprobanteVenta = obtenerComprobanteVentaPorPedido(p.id);
    const comprobanteVisible = comprobanteVenta && !comprobanteVenta.es_anulado && !p.esDonacion;

    // Seña (pedido especial): 50% mínimo del total antes de poder entregar.
    let bloqueSena = '';
    if (tipoPedidoTexto(p) === 'Pedido especial') {
        const cobrado = totalCobradoPedido(p.id);
        const senaMinima = totalPedido * 0.5;
        const senaCubierta = cobrado >= senaMinima;
        bloqueSena = `
        <div class="${senaCubierta ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'} border rounded-lg p-3 text-xs">
            <b>Seña del pedido especial (50% mínimo):</b> ${senaCubierta ? 'Cubierta' : 'Pendiente'} - cobrado $ ${cobrado.toLocaleString()} de $ ${senaMinima.toLocaleString()} requeridos.
        </div>`;
    }

    const filas = (p.detalle || []).map(i => `
        <tr class="border-b border-slate-100">
            <td class="py-2 text-slate-500">${i.tipo || '-'}</td>
            <td class="py-2 text-slate-500">${i.subtipo || '-'}</td>
            <td class="py-2">${i.nombre}</td>
            <td class="py-2 text-center">${i.cantidad}</td>
            <td class="py-2 text-right">$ ${i.precioUnitario.toLocaleString()}</td>
            <td class="py-2 text-right font-medium">$ ${i.subtotal.toLocaleString()}</td>
        </tr>`).join('');

    document.getElementById('area-detalle-pedido').innerHTML = `
        <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 border-b border-slate-200 pb-4">
            <div>
                <h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1>
                <p class="text-xs text-slate-500">Orden de pedido de cliente</p>
                <div class="flex items-center gap-2 mt-2">
                    <p class="text-sm font-bold text-slate-800">${formatearIdentificador('PED', p.id)}</p>
                    <span class="no-print px-2.5 py-1 ${COLOR_ESTADO_PEDIDO[p.estado]} text-xs font-semibold rounded-full whitespace-nowrap">${p.estado}</span>
                </div>
            </div>
            <div class="text-left sm:text-right text-xs text-slate-500 space-y-0.5">
                <p><b class="text-slate-700">Fecha de pedido:</b> ${fechaPedidoFormateada}</p>
                <p><b class="text-slate-700">Hora de pedido:</b> ${p.horaPedido || p.hora || '-'}</p>
                <p><b class="text-slate-700">Emisión:</b> ${fechaFmt(p.fecha)} ${p.hora || ''}</p>
                <p class="pt-1"><b class="text-slate-700">Fecha de entrega:</b> ${fechaEntregaFormateada}</p>
                <p><b class="text-slate-700">Hora de entrega:</b> ${horaEntregaFormateada}</p>
                <p><b class="text-slate-700">Responsable:</b> ${p.empleado}</p>
                <p><b class="text-slate-700">Tipo de pedido:</b> ${tipoPedidoTexto(p)}${p.esDonacion ? ' · Donación' : ''}</p>
                <p><b class="text-slate-700">Cuenta corriente:</b> ${p.esCuentaCorriente ? 'Sí' : 'No'}</p>
                ${p.idPresupuestoOrigen ? `<p><b class="text-slate-700">Presupuesto:</b> ${formatearIdentificador('PRES', p.idPresupuestoOrigen)}</p>` : ''}
            </div>
        </div>

        <div class="grid grid-cols-1 gap-4">
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1 text-xs">
                <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"><i data-lucide="user" class="w-3.5 h-3.5"></i>Cliente ${c ? badgeTipoCliente(c.tipo_cliente) : ''}</h3>
                ${c ? `
                <p><b class="text-slate-700">${c.tipo_cliente === 'Mayorista' ? 'Razón social' : 'Nombre y apellido'}:</b> ${c.tipo_cliente === 'Mayorista' ? (c.razon_social || c.nombreCompleto) : `${c.nombre} ${c.apellido}`}</p>
                <p><b class="text-slate-700">Domicilio de entrega:</b> ${p.calleEntregaObj ? direccionDesdeCalle(p.calleEntregaObj, p.alturaEntrega, p.pisoEntrega, p.departamentoEntrega) : c.direccionCompleta}</p>
                <p><b class="text-slate-700">Teléfono:</b> ${c.telefono || '-'}</p>
                ` : `<p>${p.cliente}</p>`}
            </div>
        </div>

        ${bloqueSena}

        <div>
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Detalle de productos</h3>
            <table class="w-full text-xs text-left">
                <thead class="border-b border-slate-300 uppercase text-slate-500">
                    <tr><th class="py-2">Tipo</th><th class="py-2">Subtipo</th><th class="py-2">Producto</th><th class="py-2 text-center">Cant.</th><th class="py-2 text-right">P. unitario</th><th class="py-2 text-right">Subtotal</th></tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>

        ${p.observaciones ? `
        <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
            <b>Observaciones:</b> ${p.observaciones}
        </div>` : ''}

        <div class="border-t border-slate-200 pt-4 space-y-1">
            <p class="text-xs text-slate-500 text-right">Subtotal: $ ${subtotalPedido.toLocaleString()}</p>
            <p class="text-xs text-emerald-600 text-right">${p.esDonacion ? 'Donación' : 'Descuento'} (${descuentoPct}%): -$ ${descuentoMonto.toLocaleString()}</p>
            <div class="flex items-baseline gap-2"><span class="text-sm font-semibold text-slate-500">Total:</span><span class="text-lg font-bold text-slate-900">$ ${totalPedido.toLocaleString()}</span></div>
        </div>

        ${(p.devoluciones || []).length ? `
        <div>
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Devoluciones registradas</h3>
            <div class="space-y-1.5 text-xs text-slate-600">
                ${p.devoluciones.map(d => `
                <div class="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <p class="font-semibold text-slate-700">${new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-AR')} ${d.hora} - registrado por ${d.registradoPor}</p>
                    <p>${d.items.map(i => `${i.cantidad} × ${i.nombre}`).join(', ')}</p>
                    ${d.motivo ? `<p class="italic text-slate-400">"${d.motivo}"</p>` : ''}
                </div>`).join('')}
            </div>
        </div>` : ''}

        ${comprobanteVisible ? `
        <div class="no-print flex justify-end">
            <button type="button" onclick="verComprobanteVenta(${p.id})" class="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1.5">
                <i data-lucide="file-check-2" class="w-3.5 h-3.5"></i><span>Ver comprobante de venta</span>
            </button>
        </div>` : ''}
    `;
    lucide.createIcons();
    mostrarSubvistaVentas('detalle-pedido');
}

function verComprobanteVenta(idPedido) {
    const pedido = listaPedidos.find(x => x.id === idPedido);
    if (pedido?.esDonacion) return alert('Los pedidos marcados como donación no generan comprobante de venta.');

    const cv = obtenerComprobanteVentaPorPedido(idPedido);
    if (!cv) return alert('Este pedido todavía no tiene un comprobante de venta asociado.');

    document.getElementById('area-comprobante-venta').innerHTML = construirHTMLComprobanteVenta(cv);
    lucide.createIcons();
    mostrarSubvistaVentas('comprobante-venta');
}

// ==========================================
// MÓDULO DE PRESUPUESTOS
// ==========================================
let clienteSeleccionadoPresupuesto = null;
let itemsPresupuestoActual = [];
let presupuestoEnConversionId = null; // id del presupuesto que se está convirtiendo en pedido (se confirma recién al guardar el pedido)
let presupuestoEnEdicionId = null;
let ordenPresupuestoCampo = null;
let ordenPresupuestoDireccion = null;
let filtroPresupuestoTipoSeleccionado = '';
let filtroPresupuestoTipoEventoSeleccionado = ''; // '' | 'Evento' | 'Cena' | 'Fiesta' - filtra por la columna "Tipo de presupuesto"
let filtroPresupuestoTipoDocSeleccionado = '';
let filtroPresupuestoEstadoSeleccionado = '';

function filtrarClientesAutocompletadoPresupuesto() {
    const input = document.getElementById('presup-cliente-autocompletar');
    const cont = document.getElementById('presup-cliente-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('select-presup-cliente').value = '';
    clienteSeleccionadoPresupuesto = null;
    document.getElementById('ficha-cliente-presupuesto').classList.add('hidden');

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = listaClientes.filter(c => normalizarTexto(`${c.nombre || ''} ${c.apellido || ''} ${c.razon_social || ''}`).includes(termino) || normalizarTexto(c.numero_documento).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(c => {
        const idx = listaClientes.indexOf(c);
        return `<button type="button" onmousedown="event.preventDefault(); elegirClientePresupuesto(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${c.nombre} ${c.apellido}</span>
            <span class="block text-[11px] text-slate-400">${c.tipo_cliente} · ${c.documentoCompleto}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#presup-cliente-autocompletar') && !e.target.closest('#presup-cliente-autocompletar-opciones')) {
        document.getElementById('presup-cliente-autocompletar-opciones')?.classList.add('hidden');
    }
});

function elegirClientePresupuesto(idx) {
    clienteSeleccionadoPresupuesto = listaClientes[idx];
    if (!clienteSeleccionadoPresupuesto) return;
    document.getElementById('presup-cliente-autocompletar').value = clienteSeleccionadoPresupuesto.nombreMostrado;
    document.getElementById('select-presup-cliente').value = idx;
    document.getElementById('presup-cliente-autocompletar-opciones').classList.add('hidden');
    cerrarModalNuevoCliente();

    const ficha = document.getElementById('ficha-cliente-presupuesto');
    const c = clienteSeleccionadoPresupuesto;
    ficha.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <p><b class="text-slate-700">Categoría:</b> <span class="inline-block bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">${c.tipo_cliente || '-'}</span></p>
            <p><b class="text-slate-700">Documento:</b> ${c.documentoCompleto || '-'}</p>
            <p><b class="text-slate-700">Dirección:</b> ${c.direccionCompleta || '-'}</p>
        </div>`;
    ficha.classList.remove('hidden');
    calcularTotalPresupuesto();
}

function filtrarProductosAutocompletadoPresupuesto() {
    const input = document.getElementById('presup-prod-autocompletar');
    const cont = document.getElementById('presup-prod-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('presup-prod-select').value = '';
    document.getElementById('presup-prod-subtipo-detectado').textContent = '';

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = PRODUCTOS_VENTA_FLAT.filter(p => normalizarTexto(p.nombre).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(p => {
        const idx = PRODUCTOS_VENTA_FLAT.indexOf(p);
        return `<button type="button" onmousedown="event.preventDefault(); elegirProductoAutocompletadoPresupuesto(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${p.nombre}</span>
            <span class="block text-[11px] text-slate-400">${p.tipo} · ${p.subtipo}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

function elegirProductoAutocompletadoPresupuesto(idx) {
    const p = PRODUCTOS_VENTA_FLAT[idx];
    document.getElementById('presup-prod-autocompletar').value = p.nombre;
    document.getElementById('presup-prod-select').value = `${p.nombre}|${p.precio}|${p.tipo}|${p.subtipo}`;
    document.getElementById('presup-prod-autocompletar-opciones').classList.add('hidden');
    document.getElementById('presup-prod-subtipo-detectado').textContent = `${p.tipo} ${p.subtipo}`;
}

// Alta rápida de un producto desde el presupuesto: queda en el catálogo de Productos (Producción) y, si está
// activo, se suma al catálogo de venta y queda elegido en el buscador.
function abrirModalNuevoProductoPresupuesto() {
    document.getElementById('nprod-nombre').value = document.getElementById('presup-prod-autocompletar').value.trim();
    poblarSelectTipoProducto('nprod-tipo');
    poblarSelectSubtipoProductoCascada('nprod-tipo', 'nprod-subtipo');
    poblarSelectUnidadMedida('nprod-unidad');
    document.getElementById('nprod-precio').value = '';
    document.getElementById('nprod-estado').value = 'true';
    document.getElementById('nprod-stock-actual').value = 0;
    document.getElementById('nprod-stock-minimo').value = 0;
    document.getElementById('nprod-descripcion').value = '';
    document.getElementById('modal-nuevo-producto-presupuesto').classList.remove('hidden');
    lucide.createIcons();
}

function cerrarModalNuevoProductoPresupuesto() {
    document.getElementById('modal-nuevo-producto-presupuesto').classList.add('hidden');
}

function guardarNuevoProductoPresupuesto() {
    const nombre = document.getElementById('nprod-nombre').value.trim();
    const idSubtipo = parseInt(document.getElementById('nprod-subtipo').value);
    const idUnidad = parseInt(document.getElementById('nprod-unidad').value);
    const precio = parseFloat(document.getElementById('nprod-precio').value);
    const estadoActivo = document.getElementById('nprod-estado').value === 'true';
    const stockActual = parseFloat(document.getElementById('nprod-stock-actual').value) || 0;
    const stockMinimo = parseFloat(document.getElementById('nprod-stock-minimo').value) || 0;
    const descripcion = document.getElementById('nprod-descripcion').value.trim();

    if (!nombre) return alert('Ingrese el nombre del producto.');
    if (!idSubtipo) return alert('Seleccione el tipo/subtipo.');
    if (!idUnidad) return alert('Seleccione la unidad de medida.');
    if (!precio || precio <= 0) return alert('Ingrese un precio unitario válido.');
    if (listaProductos.some(p => normalizarTexto(p.nombre) === normalizarTexto(nombre))) return alert(`Ya existe un producto llamado "${nombre}".`);

    const producto = new Producto(numProductoContador++, idSubtipo, idUnidad, nombre, descripcion, precio, stockActual, stockMinimo, estadoActivo);
    listaProductos.push(producto);
    guardarDatos();
    cerrarModalNuevoProductoPresupuesto();

    if (!estadoActivo) return alert(`Producto "${nombre}" registrado como inactivo: no se puede presupuestar hasta activarlo.`);
    elegirProductoAutocompletadoPresupuesto(agregarProductoAlCatalogoVenta(producto));
    alert(`¡Producto "${nombre}" registrado! Ya quedó elegido: indicá la cantidad y agregalo al presupuesto.`);
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#presup-prod-autocompletar') && !e.target.closest('#presup-prod-autocompletar-opciones')) {
        document.getElementById('presup-prod-autocompletar-opciones')?.classList.add('hidden');
    }
});

function agregarProductoPresupuesto() {
    const prodSelect = document.getElementById('presup-prod-select').value;
    const cantidad = parseInt(document.getElementById('presup-prod-cant').value);

    if (!prodSelect) return alert('Elegí un producto de la lista de sugerencias.');
    if (!cantidad || cantidad <= 0) return alert('Ingrese una cantidad válida.');

    const [nombre, precioStr, tipo, subtipo] = prodSelect.split('|');
    const precioUnitario = parseFloat(precioStr);

    const itemExistente = itemsPresupuestoActual.find(item => item.nombre === nombre && item.tipo === tipo && item.subtipo === subtipo);
    if (itemExistente) {
        itemExistente.cantidad += cantidad;
        itemExistente.subtotal = itemExistente.cantidad * itemExistente.precioUnitario;
    } else {
        itemsPresupuestoActual.push({ id: Date.now(), nombre, tipo, subtipo, cantidad, precioUnitario, subtotal: precioUnitario * cantidad });
    }
    document.getElementById('presup-prod-autocompletar').value = '';
    document.getElementById('presup-prod-select').value = '';
    document.getElementById('presup-prod-subtipo-detectado').textContent = '';
    document.getElementById('presup-prod-cant').value = 1;
    renderizarTablaItemsPresupuesto();
}

function eliminarItemPresupuesto(id) {
    itemsPresupuestoActual = itemsPresupuestoActual.filter(item => item.id !== id);
    renderizarTablaItemsPresupuesto();
}

function renderizarTablaItemsPresupuesto() {
    const tbody = document.getElementById('tabla-items-presupuesto');
    tbody.innerHTML = '';
    itemsPresupuestoActual.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="p-3 text-slate-500">${item.tipo}</td>
            <td class="p-3 text-slate-500">${item.subtipo}</td>
            <td class="p-3 font-medium text-slate-800">${item.nombre}</td>
            <td class="p-3 text-center">${item.cantidad}</td>
            <td class="p-3 text-right">$ ${item.precioUnitario.toLocaleString()}</td>
            <td class="p-3 text-right font-semibold">$ ${item.subtotal.toLocaleString()}</td>
            <td class="p-3 text-center">
                <button type="button" onclick="eliminarItemPresupuesto(${item.id})" class="text-red-500 hover:text-red-700">
                    <i data-lucide="trash-2" class="w-4 h-4 inline"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
    calcularTotalPresupuesto();
}

// Total del presupuesto: precio unitario de cada producto con la bonificación del cliente (misma estrategia que el pedido).
function calcularTotalPresupuesto() {
    const subtotal = itemsPresupuestoActual.reduce((acc, i) => acc + i.subtotal, 0);
    const bonifPct = clienteSeleccionadoPresupuesto ? Number(clienteSeleccionadoPresupuesto.porcentaje_bonificacion || 0) : 0;
    document.getElementById('presup-bonificacion').value = bonifPct;
    const total = calcularTotalOrdenPedido({ detalle: itemsPresupuestoActual, bonificacion: bonifPct, esDonacion: false });
    const bonifMonto = subtotal - total;
    document.getElementById('cant-items-presupuesto').innerText = itemsPresupuestoActual.length;
    document.getElementById('subtotal-presupuesto-monto').innerText = `$ ${subtotal.toLocaleString()}`;
    document.getElementById('label-bonificacion-presupuesto').innerText = `Bonificación (${bonifPct}%)`;
    document.getElementById('bonificacion-presupuesto-monto').innerText = `-$ ${bonifMonto.toLocaleString()}`;
    document.getElementById('total-presupuesto-monto').innerText = `$ ${total.toLocaleString()}`;
    return total;
}

// Fecha/Hora de emisión se autocompletan con el momento actual pero quedan editables (ej. para cargar
// un presupuesto que en realidad se emitió antes, por teléfono o en papel).
function autocompletarFechaHoraEmisionPresupuesto() {
    const ahora = new Date();
    document.getElementById('presup-fecha-emision').value = ahora.toISOString().slice(0, 10);
    document.getElementById('presup-hora-emision').value = ahora.toTimeString().slice(0, 5);
}

function mostrarEmpleadoAutoasignadoPresupuesto() {
    document.getElementById('presup-empleado-nombre').textContent = `${usuarioInternoActual.nombre} (${usuarioInternoActual.rol})`;
}

function resetFormularioPresupuesto() {
    itemsPresupuestoActual = [];
    clienteSeleccionadoPresupuesto = null;
    presupuestoEnEdicionId = null;
    document.getElementById('titulo-form-presupuesto').innerText = 'Registrar presupuesto';
    document.getElementById('btn-guardar-presupuesto').innerHTML = '<i data-lucide="check-circle" class="w-4 h-4"></i><span>Guardar presupuesto</span>';
    document.getElementById('presup-cliente-autocompletar').value = '';
    document.getElementById('select-presup-cliente').value = '';
    document.getElementById('ficha-cliente-presupuesto').classList.add('hidden');
    autocompletarFechaHoraEmisionPresupuesto();
    document.getElementById('presup-fecha-vencimiento').value = '';
    mostrarEmpleadoAutoasignadoPresupuesto();
    document.getElementById('presup-tipo-presupuesto').value = 'Evento';
    document.getElementById('presup-bonificacion').value = 0;
    document.getElementById('presup-observaciones').value = '';
    document.getElementById('presup-prod-autocompletar').value = '';
    document.getElementById('presup-prod-select').value = '';
    document.getElementById('presup-prod-subtipo-detectado').textContent = '';
    document.getElementById('presup-prod-cant').value = 1;
    renderizarTablaItemsPresupuesto();
    lucide.createIcons();
}

function irARegistrarPresupuesto() {
    resetFormularioPresupuesto();
    mostrarSubvistaVentas('registrar-presupuesto');
    if (window.location.hash !== '#registrar-presupuesto') window.location.hash = 'registrar-presupuesto';
}

function volverAPresupuestos() {
    renderizarTablaPresupuestos();
    mostrarSubvistaVentas('presupuestos');
    if (window.location.hash !== '#presupuestos') window.location.hash = 'presupuestos';
}

function editarPresupuesto(id) {
    const presupuesto = listaPresupuestos.find(p => p.id === id);
    if (!presupuesto || presupuesto.estado !== 'Pendiente') return;

    presupuestoEnEdicionId = id;
    itemsPresupuestoActual = presupuesto.detalle.map(i => ({ ...i }));

    document.getElementById('titulo-form-presupuesto').innerText = `Editar presupuesto ${formatearIdentificador("PRES", id)}`;
    document.getElementById('btn-guardar-presupuesto').innerHTML = '<i data-lucide="save" class="w-4 h-4"></i><span>Guardar cambios</span>';

    elegirClientePresupuesto(listaClientes.indexOf(presupuesto.clienteObj));
    document.getElementById('presup-fecha-emision').value = presupuesto.fecha || '';
    document.getElementById('presup-hora-emision').value = presupuesto.hora || '';
    document.getElementById('presup-fecha-vencimiento').value = presupuesto.fecha_vencimiento || '';
    document.getElementById('presup-empleado-nombre').textContent = presupuesto.creadoPor || '-';
    document.getElementById('presup-tipo-presupuesto').value = presupuesto.tipo_presupuesto || 'Evento';
    document.getElementById('presup-observaciones').value = presupuesto.observaciones || '';
    document.getElementById('presup-prod-autocompletar').value = '';
    document.getElementById('presup-prod-select').value = '';
    document.getElementById('presup-prod-subtipo-detectado').textContent = '';
    document.getElementById('presup-prod-cant').value = 1;

    renderizarTablaItemsPresupuesto();
    mostrarSubvistaVentas('registrar-presupuesto');
    if (window.location.hash !== '#registrar-presupuesto') window.location.hash = 'registrar-presupuesto';
    lucide.createIcons();
}

function guardarPresupuesto() {
    if (!clienteSeleccionadoPresupuesto) return alert('Buscá y seleccioná el cliente del presupuesto.');
    if (itemsPresupuestoActual.length === 0) return alert('Añadí al menos un producto al presupuesto.');

    const fechaEmision = document.getElementById('presup-fecha-emision').value;
    const horaEmision = document.getElementById('presup-hora-emision').value;
    const fechaVencimiento = document.getElementById('presup-fecha-vencimiento').value;
    if (!fechaEmision || !horaEmision) return alert('Completá la fecha y la hora de emisión.');
    if (!fechaVencimiento) return alert('Completá la fecha de vencimiento.');
    if (fechaVencimiento < fechaEmision) return alert('La fecha de vencimiento no puede ser anterior a la fecha de emisión.');

    const tipo = clienteSeleccionadoPresupuesto.tipo_cliente;
    const tipoPresupuesto = document.getElementById('presup-tipo-presupuesto').value;
    const esEvento = true;
    const bonificacion = Number(clienteSeleccionadoPresupuesto.porcentaje_bonificacion || 0);
    const observaciones = document.getElementById('presup-observaciones').value.trim();
    const detalle = itemsPresupuestoActual.map(i => ({ ...i }));
    const total = calcularTotalPresupuesto();

    if (presupuestoEnEdicionId) {
        const presupuesto = listaPresupuestos.find(p => p.id === presupuestoEnEdicionId);
        Object.assign(presupuesto, { clienteObj: clienteSeleccionadoPresupuesto, cliente: clienteSeleccionadoPresupuesto.nombreMostrado, tipo, tipo_presupuesto: tipoPresupuesto, esEvento, bonificacion, observaciones, detalle, total, fecha: fechaEmision, hora: horaEmision, fecha_vencimiento: fechaVencimiento });
        guardarDatos();
        alert(`¡Presupuesto ${formatearIdentificador("PRES", presupuesto.id)} actualizado con éxito!`);
    } else {
        const nuevoPresupuesto = {
            id: numPresupuestoContador++,
            clienteObj: clienteSeleccionadoPresupuesto,
            cliente: clienteSeleccionadoPresupuesto.nombreMostrado,
            tipo, tipo_presupuesto: tipoPresupuesto, esEvento, bonificacion, observaciones, detalle, total,
            estado: 'Pendiente',
            idPedidoGenerado: null,
            creadoPor: usuarioInternoActual.nombre,
            fecha: fechaEmision, hora: horaEmision, fecha_vencimiento: fechaVencimiento
        };
        listaPresupuestos.unshift(nuevoPresupuesto);
        guardarDatos();
        alert(`¡Presupuesto ${formatearIdentificador("PRES", nuevoPresupuesto.id)} guardado para "${nuevoPresupuesto.cliente}"!`);
    }
    volverAPresupuestos();
}

function renderizarTablaPresupuestos() {
    const tbody = document.getElementById('tabla-presupuestos');
    tbody.innerHTML = '';

    const terminoNumPresupuesto = normalizarTexto(document.getElementById('buscar-num-presupuesto')?.value || '').trim();
    const terminoCliente = normalizarTexto(document.getElementById('buscar-cliente-presupuesto')?.value || '').trim();
    const terminoDocumento = normalizarTexto(document.getElementById('buscar-documento-presupuesto')?.value || '').trim();
    const terminoEmpleado = normalizarTexto(document.getElementById('buscar-empleado-presupuesto')?.value || '').trim();
    const fechaExacta = document.getElementById('buscar-fecha-presupuesto')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-presupuesto')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-presupuesto')?.value || '';
    const fechaVencimientoExacta = document.getElementById('buscar-vencimiento-presupuesto')?.value || '';

    const presupuestosFiltrados = listaPresupuestos.filter(pr => {
        const cliente = pr.clienteObj ? pr.clienteObj.nombreMostrado : (pr.cliente || '');
        const documento = pr.clienteObj ? pr.clienteObj.numero_documento : '';
        const tipoDocumento = pr.clienteObj ? pr.clienteObj.tipo_documento : '';
        return (!terminoNumPresupuesto || String(pr.id).includes(terminoNumPresupuesto)) &&
            (!terminoCliente || normalizarTexto(cliente).includes(terminoCliente)) &&
            (!terminoDocumento || normalizarTexto(documento).includes(terminoDocumento)) &&
            (!terminoEmpleado || normalizarTexto(pr.creadoPor).includes(terminoEmpleado)) &&
            (!filtroPresupuestoTipoDocSeleccionado || tipoDocumento === filtroPresupuestoTipoDocSeleccionado) &&
            (!filtroPresupuestoEstadoSeleccionado || estadoPresupuesto(pr) === filtroPresupuestoEstadoSeleccionado) &&
            (!filtroPresupuestoTipoSeleccionado || pr.tipo === filtroPresupuestoTipoSeleccionado) &&
            (!filtroPresupuestoTipoEventoSeleccionado || (pr.tipo_presupuesto || 'Evento') === filtroPresupuestoTipoEventoSeleccionado) &&
            coincideFechaExacta(fechaExacta, pr.fecha) &&
            coincideRangoMonto(montoDesde, montoHasta, pr.total) &&
            coincideFechaExacta(fechaVencimientoExacta, pr.fecha_vencimiento);
    });

    if (ordenPresupuestoCampo && ordenPresupuestoDireccion) {
        presupuestosFiltrados.sort((a, b) => {
            const va = (a.clienteObj ? a.clienteObj.nombreMostrado : (a.cliente || '')) || '';
            const vb = (b.clienteObj ? b.clienteObj.nombreMostrado : (b.cliente || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenPresupuestoDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenPresupuestos();
    actualizarIconoFiltroTipoPresupuestos();
    actualizarIconoFiltroTipoEventoPresupuestos();
    actualizarIconoFiltroTipoDocPresupuestos();
    actualizarIconoFiltroEstadoPresupuestos();

    if (!presupuestosFiltrados.length) {
        tbody.innerHTML = `<tr><td colspan="12" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron presupuestos con ese criterio.</td></tr>`;
    }
    const coloresEstadoPresupuesto = { 'Aceptado': 'bg-emerald-100 text-emerald-800', 'Pendiente': 'bg-amber-100 text-amber-800', 'Vencido': 'bg-red-100 text-red-700', 'Rechazado': 'bg-slate-200 text-slate-600' };
    presupuestosFiltrados.forEach(pr => {
        const fechaFormateada = pr.fecha ? new Date(pr.fecha + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const vencimientoFormateado = pr.fecha_vencimiento ? new Date(pr.fecha_vencimiento + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const estado = estadoPresupuesto(pr);
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador("PRES", pr.id)}</td>
            <td class="px-6 py-4">${pr.clienteObj ? pr.clienteObj.nombreMostrado : (pr.cliente || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${pr.clienteObj ? pr.clienteObj.tipo_documento : '-'}</td>
            <td class="px-6 py-4 text-slate-500">${pr.clienteObj ? pr.clienteObj.numero_documento : '-'}</td>
            <td class="px-6 py-4">${badgeTipoCliente(pr.tipo)}</td>
            <td class="px-6 py-4"><span class="text-xs px-2 py-0.5 rounded-full whitespace-nowrap bg-violet-100 text-violet-800">${pr.tipo_presupuesto || 'Evento'}</span></td>
            <td class="px-6 py-4 text-slate-500">${pr.creadoPor || '-'}</td>
            <td class="px-6 py-4 text-slate-500">${fechaFormateada}</td>
            <td class="px-6 py-4 text-slate-500">${vencimientoFormateado}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${calcularTotalOrdenPedido(pr).toLocaleString()}</td>
            <td class="px-6 py-4 text-center"><span class="px-2.5 py-1 ${coloresEstadoPresupuesto[estado]} text-xs font-semibold rounded-full whitespace-nowrap">${estado}</span></td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verPresupuesto(${pr.id})" title="Ver presupuesto" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${pr.estado === 'Pendiente' ? `<button onclick="editarPresupuesto(${pr.id})" title="Editar presupuesto" class="p-2 rounded-lg text-amber-600 hover:bg-amber-50 transition"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
                    ${estado === 'Pendiente' ? `<button onclick="generarPedidoDesdePresupuesto(${pr.id})" title="Registrar pedido especial con este presupuesto" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="arrow-right-circle" class="w-4 h-4"></i></button>` : ''}
                    ${pr.estado === 'Pendiente' ? `<button onclick="anularPresupuesto(${pr.id})" title="Registrar rechazo del cliente" class="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"><i data-lucide="ban" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

function anularPresupuesto(id) {
    const pr = listaPresupuestos.find(p => p.id === id);
    if (!pr || pr.estado !== 'Pendiente') return;
    if (!confirm(`¿Registrar que el cliente rechazó el presupuesto ${formatearIdentificador("PRES", id)}?`)) return;
    pr.estado = 'Rechazado';
    guardarDatos();
    renderizarTablaPresupuestos();
}

function alternarOrdenPresupuestos(campo) {
    if (ordenPresupuestoCampo !== campo) {
        ordenPresupuestoCampo = campo;
        ordenPresupuestoDireccion = 'asc';
    } else if (ordenPresupuestoDireccion === 'asc') {
        ordenPresupuestoDireccion = 'desc';
    } else {
        ordenPresupuestoCampo = null;
        ordenPresupuestoDireccion = null;
    }
    renderizarTablaPresupuestos();
}

function actualizarIconosOrdenPresupuestos() {
    ['cliente'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}-presupuesto`);
        if (!boton) return;
        const activo = ordenPresupuestoCampo === campo;
        const icono = activo && ordenPresupuestoDireccion === 'asc' ? 'arrow-up' : activo && ordenPresupuestoDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.title = activo ? (ordenPresupuestoDireccion === 'asc' ? 'Ordenado de la A a la Z' : 'Ordenado de la Z a la A') : 'Ordenar de la A a la Z';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroTipoPresupuestos(valor) {
    filtroPresupuestoTipoSeleccionado = valor;
    document.getElementById('pop-tipo-presupuesto').classList.add('hidden');
    renderizarTablaPresupuestos();
}

function elegirFiltroTipoEventoPresupuestos(valor) {
    filtroPresupuestoTipoEventoSeleccionado = valor;
    document.getElementById('pop-tipo-evento-presupuesto').classList.add('hidden');
    renderizarTablaPresupuestos();
}

function actualizarIconoFiltroTipoEventoPresupuestos() {
    const boton = document.getElementById('btn-filtro-tipo-evento-presupuesto');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPresupuestoTipoEventoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-evento-presupuesto').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPresupuestoTipoEventoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPresupuestoTipoEventoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPresupuestoTipoEventoSeleccionado);
    });
}

function actualizarIconoFiltroTipoPresupuestos() {
    const boton = document.getElementById('btn-filtro-tipo-presupuesto');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPresupuestoTipoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-presupuesto').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPresupuestoTipoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPresupuestoTipoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPresupuestoTipoSeleccionado);
    });
}

function elegirFiltroTipoDocPresupuestos(valor) {
    filtroPresupuestoTipoDocSeleccionado = valor;
    document.getElementById('pop-tipo-doc-presupuesto').classList.add('hidden');
    renderizarTablaPresupuestos();
}

function actualizarIconoFiltroTipoDocPresupuestos() {
    const boton = document.getElementById('btn-filtro-tipo-doc-presupuesto');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPresupuestoTipoDocSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-doc-presupuesto').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPresupuestoTipoDocSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPresupuestoTipoDocSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPresupuestoTipoDocSeleccionado);
    });
}

function elegirFiltroEstadoPresupuestos(valor) {
    filtroPresupuestoEstadoSeleccionado = valor;
    document.getElementById('pop-estado-presupuesto').classList.add('hidden');
    renderizarTablaPresupuestos();
}

function actualizarIconoFiltroEstadoPresupuestos() {
    const boton = document.getElementById('btn-filtro-estado-presupuesto');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPresupuestoEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado-presupuesto').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPresupuestoEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPresupuestoEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPresupuestoEstadoSeleccionado);
    });
}

function verPresupuesto(id) {
    const pr = listaPresupuestos.find(p => p.id === id);
    if (!pr) return;
    const fechaFormateada = pr.fecha ? new Date(pr.fecha + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const vencimientoFormateado = pr.fecha_vencimiento ? new Date(pr.fecha_vencimiento + 'T00:00:00').toLocaleDateString('es-AR') : '-';

    const c = pr.clienteObj;
    // Tarjeta de cliente estilo "Pedidos" (misma caja usada en Comprobante de Venta), con Tipo de Cliente y Teléfono extra.
    document.getElementById('presupuesto-cliente-franja').innerHTML = tarjetaClienteHTML(c, pr.cliente, c ? [
        `<b class="text-slate-700">Teléfono:</b> ${c.telefono || '-'}`
    ] : []);
    document.getElementById('presupuesto-numero').innerText = `${formatearIdentificador("PRES", String(pr.id).padStart(4, '0'))}`;
    document.getElementById('presupuesto-fecha').innerHTML = `
        <span class="block">Fecha: ${fechaFormateada}</span>
        <span class="block">Hora: ${pr.hora || '-'}</span>
        <span class="block">Vencimiento: ${vencimientoFormateado}</span>
        <span class="block">Responsable: ${pr.creadoPor || '-'}</span>`;

    // Para Mayoristas o presupuestos de Evento, el % de bonificación se exhibe de forma destacada junto al estado.
    const badgeBonif = document.getElementById('presupuesto-bonificacion-badge');
    if (pr.bonificacion && (pr.tipo === 'Mayorista' || pr.esEvento)) {
        badgeBonif.textContent = `Bonificación ${pr.bonificacion}%`;
        badgeBonif.classList.remove('hidden');
    } else {
        badgeBonif.classList.add('hidden');
    }

    document.getElementById('presupuesto-detalle-body').innerHTML = pr.detalle.map(i => `
        <tr>
            <td class="py-2 text-slate-500">${i.tipo}</td>
            <td class="py-2 text-slate-500">${i.subtipo}</td>
            <td class="py-2">${i.nombre}</td>
            <td class="py-2 text-center">${i.cantidad}</td>
            <td class="py-2 text-right">$ ${i.precioUnitario.toLocaleString()}</td>
            <td class="py-2 text-right">$ ${i.subtotal.toLocaleString()}</td>
        </tr>`).join('');
    document.getElementById('presupuesto-observaciones-wrap').innerHTML = pr.observaciones
        ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${pr.observaciones}</p>`
        : '';
    const subtotalPresupuesto = pr.detalle.reduce((acc, i) => acc + i.subtotal, 0);
    const bonifMonto = subtotalPresupuesto * ((pr.bonificacion || 0) / 100);
    document.getElementById('presupuesto-desglose-monto').innerHTML = `
        <span class="block text-xs font-normal text-slate-500">Subtotal: $ ${subtotalPresupuesto.toLocaleString()}</span>
        <span class="block text-xs font-normal text-emerald-600">Bonificación (${pr.bonificacion || 0}%): -$ ${bonifMonto.toLocaleString()}</span>`;
    document.getElementById('presupuesto-total-monto').innerText = `$ ${pr.total.toLocaleString()}`;

    const wrapGenerar = document.getElementById('presupuesto-generar-pedido-wrap');
    wrapGenerar.innerHTML = pr.estado === 'Pendiente'
        ? `<button type="button" onclick="editarPresupuesto(${pr.id})" class="bg-slate-100 border border-slate-300 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-200 flex items-center space-x-2"><i data-lucide="pencil" class="w-4 h-4"></i><span>Editar</span></button>
           <button type="button" onclick="generarPedidoDesdePresupuesto(${pr.id})" class="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center space-x-2"><i data-lucide="arrow-right-circle" class="w-4 h-4"></i><span>Generar pedido</span></button>`
        : pr.idPedidoGenerado ? `<p class="text-xs text-slate-500">Aceptado: se vinculó al pedido ${formatearIdentificador("PED", pr.idPedidoGenerado)}.</p>` : '';
    lucide.createIcons();
    mostrarSubvistaVentas('presupuesto');
}

// Precarga el formulario de Registrar Pedido con los datos del presupuesto. La conversión se confirma
// recién cuando el pedido efectivamente se guarda (ver el final de confirmarPedido).
function generarPedidoDesdePresupuesto(id) {
    const pr = listaPresupuestos.find(p => p.id === id);
    if (!pr || pr.estado !== 'Pendiente') return;

    if (!presupuestoVigente(pr)) return alert('El presupuesto está vencido: no puede vincularse a un pedido.');
    resetFormularioPedido();
    presupuestoEnConversionId = id;

    // (S-2) Pedido especial: se vincula el presupuesto y se precargan sus productos y precios.
    elegirClientePedido(listaClientes.indexOf(pr.clienteObj));
    document.getElementById('pedido-tipo-pedido').value = 'Pedido especial';
    actualizarTipoPedidoFormulario();
    document.getElementById('pedido-observaciones').value = pr.observaciones || '';
    vincularPresupuestoPedido();

    mostrarSubvistaVentas('nuevo-pedido');
    if (window.location.hash !== '#registrar') window.location.hash = 'registrar';
    lucide.createIcons();
}

// ==========================================
// MÓDULO DE DEVOLUCIÓN DE PEDIDOS
// ==========================================
let formularioDevolucionInicializado = false;
let comprobanteDevolucionDetalleActualId = null;

function cantidadYaDevuelta(pedido, item) {
    return listaComprobantesDevolucionCliente
        .filter(c => c.idOrdenPedidoCliente === pedido.id)
        .flatMap(c => c.detalle || [])
        .filter(d => d.nombreProducto === item.nombre || d.idProducto === item.nombre)
        .reduce((total, d) => total + (Number(d.cantidad) || 0), 0);
}

function pedidosDisponiblesParaDevolucion() {
    return listaPedidos.filter(p => p.estado === 'Entregado' && (p.detalle || []).some(i => i.cantidad - cantidadYaDevuelta(p, i) > 0));
}

function prepararFormularioComprobanteDevolucion(idPedido = null) {
    const select = document.getElementById('devolucion-pedido');
    if (!select) return;
    const pedidos = pedidosDisponiblesParaDevolucion();
    select.innerHTML = `<option value="">Elegí un pedido entregado</option>` + pedidos.map(p =>
        `<option value="${p.id}" ${Number(idPedido) === p.id ? 'selected' : ''}>${formatearIdentificador('PED', p.id)} · ${p.clienteObj ? p.clienteObj.nombreMostrado : p.cliente}</option>`
    ).join('');
    const ahora = new Date();
    const fecha = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
    const hora = ahora.toTimeString().slice(0, 5);
    document.getElementById('devolucion-emision-fecha').value = fecha;
    document.getElementById('devolucion-emision-hora').value = hora;
    document.getElementById('devolucion-fecha').value = fecha;
    document.getElementById('devolucion-hora').value = hora;
    document.getElementById('devolucion-motivo').value = '';
    document.getElementById('devolucion-empleado').value = usuarioInternoActual?.nombre || '';
    formularioDevolucionInicializado = true;
    renderizarItemsRegistroDevolucion();
}

function abrirRegistroComprobanteDevolucion(idPedido = null) {
    prepararFormularioComprobanteDevolucion(idPedido);
    mostrarSubvistaVentas('registrar-devolucion');
    if (window.location.hash !== '#registrar-devolucion') window.location.hash = 'registrar-devolucion';
    lucide.createIcons();
}

// Compatibilidad con el botón de devolución presente en la fila del pedido.
function abrirModalDevolucion(idPedido) { abrirRegistroComprobanteDevolucion(idPedido); }

function volverAComprobantesDevolucion() {
    formularioDevolucionInicializado = false;
    renderizarTablaComprobantesDevolucion();
    mostrarSubvistaVentas('comprobantes-devolucion');
    if (window.location.hash !== '#comprobantes-devolucion') window.location.hash = 'comprobantes-devolucion';
}

function renderizarItemsRegistroDevolucion() {
    const tbody = document.getElementById('tabla-items-registro-devolucion');
    const pedido = listaPedidos.find(p => p.id === Number(document.getElementById('devolucion-pedido')?.value));
    if (!tbody) return;
    if (!pedido) {
        tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400">Elegí un pedido para cargar sus productos.</td></tr>`;
        return;
    }
    tbody.innerHTML = pedido.detalle.map((item, idx) => {
        const yaDevuelto = cantidadYaDevuelta(pedido, item);
        const disponible = Math.max(0, +(item.cantidad - yaDevuelto).toFixed(3));
        return `<tr class="hover:bg-slate-50">
            <td class="px-4 py-3 font-medium text-slate-800">${item.nombre}</td>
            <td class="px-4 py-3 text-center">${item.cantidad}</td>
            <td class="px-4 py-3 text-center text-slate-500">${yaDevuelto}</td>
            <td class="px-4 py-3 text-center"><input type="number" id="devolucion-cantidad-${idx}" min="0" max="${disponible}" step="0.001" value="0" ${disponible <= 0 ? 'disabled' : ''} class="w-24 text-center border border-slate-300 rounded-md p-1.5 text-sm outline-none focus:ring-2 focus:ring-red-500 disabled:bg-slate-100"></td>
            <td class="px-4 py-3 text-center"><input type="checkbox" id="devolucion-stock-${idx}" ${disponible <= 0 ? 'disabled' : ''} class="w-4 h-4 accent-red-600" title="Reincorporar al stock"></td>
        </tr>`;
    }).join('');
}

function renderizarTablaComprobantesDevolucion() {
    const tbody = document.getElementById('tabla-comprobantes-devolucion');
    if (!tbody) return;
    const termino = normalizarTexto(document.getElementById('buscar-comprobantes-devolucion')?.value || '').trim();
    const comprobantes = listaComprobantesDevolucionCliente.filter(c => {
        const pedido = listaPedidos.find(p => p.id === c.idOrdenPedidoCliente);
        const cliente = c.clienteObj ? c.clienteObj.nombreMostrado : (pedido?.cliente || '');
        return !termino || [c.idComprobanteDevolucionCliente, c.idOrdenPedidoCliente, cliente, c.motivoDevolucion, c.empleado]
            .some(v => normalizarTexto(String(v || '')).includes(termino));
    }).slice().sort((a, b) => b.idComprobanteDevolucionCliente - a.idComprobanteDevolucionCliente);
    const totalItems = comprobantes.reduce((total, c) => total + (c.detalle || []).reduce((suma, d) => suma + (Number(d.cantidad) || 0), 0), 0);
    const totalReincorporado = comprobantes.reduce((total, c) => total + (c.detalle || []).filter(d => d.seReincorporaAlStock).reduce((suma, d) => suma + (Number(d.cantidad) || 0), 0), 0);
    document.getElementById('kpi-devoluciones-total').textContent = listaComprobantesDevolucionCliente.length;
    document.getElementById('kpi-devoluciones-unidades').textContent = totalItems.toLocaleString('es-AR');
    document.getElementById('kpi-devoluciones-stock').textContent = totalReincorporado.toLocaleString('es-AR');
    tbody.innerHTML = comprobantes.length ? comprobantes.map(c => {
        const pedido = listaPedidos.find(p => p.id === c.idOrdenPedidoCliente);
        const cliente = c.clienteObj ? c.clienteObj.nombreMostrado : (pedido?.cliente || '-');
        const unidades = (c.detalle || []).reduce((suma, d) => suma + (Number(d.cantidad) || 0), 0);
        const alStock = (c.detalle || []).some(d => d.seReincorporaAlStock);
        const fecha = c.fechaDevolucion ? new Date(`${c.fechaDevolucion}T00:00:00`).toLocaleDateString('es-AR') : '-';
        return `<tr class="hover:bg-slate-50">
            <td class="px-6 py-3 font-semibold text-slate-900">${formatearIdentificador('DEV', c.idComprobanteDevolucionCliente)}</td>
            <td class="px-6 py-3 text-slate-600">${formatearIdentificador('PED', c.idOrdenPedidoCliente)}</td>
            <td class="px-6 py-3">${cliente}</td>
            <td class="px-6 py-3 text-slate-500">${fecha} ${c.horaDevolucion || ''}</td>
            <td class="px-6 py-3 text-slate-500 max-w-[240px] truncate" title="${c.motivoDevolucion}">${c.motivoDevolucion}</td>
            <td class="px-6 py-3 text-center">${unidades}</td>
            <td class="px-6 py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full ${alStock ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${alStock ? 'Sí' : 'No'}</span></td>
            <td class="px-6 py-3 text-center whitespace-nowrap">
                <button type="button" onclick="verComprobanteDevolucion(${c.idComprobanteDevolucionCliente})" title="Ver comprobante" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                <button type="button" onclick="imprimirComprobanteDevolucion(${c.idComprobanteDevolucionCliente})" title="Imprimir comprobante" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"><i data-lucide="printer" class="w-4 h-4"></i></button>
            </td>
        </tr>`;
    }).join('') : `<tr><td colspan="8" class="px-6 py-10 text-center text-slate-400">No hay comprobantes de devolución${termino ? ' con ese criterio' : ''}.</td></tr>`;
    lucide.createIcons();
}

function guardarComprobanteDevolucion() {
    const pedido = listaPedidos.find(p => p.id === Number(document.getElementById('devolucion-pedido').value));
    const motivo = document.getElementById('devolucion-motivo').value.trim();
    const fechaEmision = document.getElementById('devolucion-emision-fecha').value;
    const horaEmision = document.getElementById('devolucion-emision-hora').value;
    const fechaDevolucion = document.getElementById('devolucion-fecha').value;
    const horaDevolucion = document.getElementById('devolucion-hora').value;
    // (E-1) La orden debe estar "Entregado" y no tener una devolución registrada.
    if (!pedido || !pedidoAdmiteDevolucion(pedido)) return alert('Elegí un pedido entregado que no tenga una devolución registrada.');
    if (!motivo) return alert('Indicá el motivo de la devolución.');
    if (!fechaEmision || !horaEmision || !fechaDevolucion || !horaDevolucion) return alert('Completá las fechas y horas de emisión y devolución.');

    const detalles = [];
    const reincorporar = [];
    for (let idx = 0; idx < pedido.detalle.length; idx++) {
        const item = pedido.detalle[idx];
        const input = document.getElementById(`devolucion-cantidad-${idx}`);
        const crudo = input?.value || '0';
        const cantidad = Number(crudo);
        const yaDevuelto = cantidadYaDevuelta(pedido, item);
        const disponible = Math.max(0, +(item.cantidad - yaDevuelto).toFixed(3));
        if (!Number.isFinite(cantidad) || cantidad < 0) return alert(`Ingresá una cantidad válida para "${item.nombre}".`);
        if (cantidad > disponible) return alert(`No se puede devolver más de ${disponible} unidades de "${item.nombre}".`);
        if (cantidad <= 0) continue;
        const seReincorporaAlStock = !!document.getElementById(`devolucion-stock-${idx}`)?.checked;
        detalles.push(new DetalleComprobanteDevolucionCliente(
            numComprobanteDevolucionClienteContador, item.nombre, cantidad, seReincorporaAlStock, item.nombre, item.tipo || '', item.subtipo || ''
        ));
        if (seReincorporaAlStock) reincorporar.push({ nombre: item.nombre, cantidad });
    }
    if (!detalles.length) return alert('Agregá al menos un producto y una cantidad válida.');

    const id = numComprobanteDevolucionClienteContador++;
    // Inclusión de "Emitir orden de reposición a cliente": mismos productos y cantidades devueltos, sin cargo.
    const ordenReposicion = emitirOrdenReposicionDeDevolucion(pedido, detalles, id);
    const comprobante = new ComprobanteDevolucionCliente(
        id, pedido.id, ordenReposicion.idOrdenReposicionCliente,
        fechaEmision, horaEmision, fechaDevolucion, horaDevolucion, motivo,
        pedido.clienteObj?.numero_documento || null, pedido.clienteObj, usuarioInternoActual?.nombre || '', detalles
    );
    listaComprobantesDevolucionCliente.unshift(comprobante);
    if (!pedido.devoluciones) pedido.devoluciones = [];
    pedido.devoluciones.push({
        id, registradoPor: usuarioInternoActual?.nombre || '', motivo, fecha: fechaDevolucion, hora: horaDevolucion,
        fechaEmision, horaEmision, items: detalles.map(d => ({ nombre: d.nombreProducto, tipo: d.tipo, subtipo: d.subtipo, cantidad: d.cantidad }))
    });
    pedido.devuelto = true;
    if (reincorporar.length) moverStockProductos(reincorporar, +1);
    guardarDatos();
    formularioDevolucionInicializado = false;
    renderizarTablaPedidosRegistrados();
    alert(`Devolución registrada: comprobante ${formatearIdentificador('DEV', id)} y orden de reposición ${formatearIdentificador('ORP', ordenReposicion.idOrdenReposicionCliente)} (${nombreEstadoOrdenReposicion(ordenReposicion.idEstado)}).`);
    volverAComprobantesDevolucion();
}

function verComprobanteDevolucion(id) {
    comprobanteDevolucionDetalleActualId = id;
    renderizarDetalleComprobanteDevolucion(id);
    mostrarSubvistaVentas('comprobante-devolucion-detalle');
    const hash = `comprobante-devolucion-detalle-${id}`;
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
}

function volverADetalleComprobanteDevolucion() {
    volverAComprobantesDevolucion();
}

function imprimirComprobanteDevolucion(id) {
    const comprobanteId = id === undefined ? comprobanteDevolucionDetalleActualId : Number(id);
    if (!listaComprobantesDevolucionCliente.some(c => c.idComprobanteDevolucionCliente === Number(comprobanteId))) return;
    verComprobanteDevolucion(comprobanteId);
    document.body.classList.add('imprimir-devolucion-activa');
    window.addEventListener('afterprint', () => document.body.classList.remove('imprimir-devolucion-activa'), { once: true });
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}

function renderizarDetalleComprobanteDevolucion(id) {
    const comprobante = listaComprobantesDevolucionCliente.find(c => c.idComprobanteDevolucionCliente === Number(id));
    const area = document.getElementById('area-comprobante-devolucion-detalle');
    if (!comprobante || !area) return;
    comprobanteDevolucionDetalleActualId = comprobante.idComprobanteDevolucionCliente;
    const pedido = listaPedidos.find(p => p.id === comprobante.idOrdenPedidoCliente);
    const cliente = comprobante.clienteObj ? comprobante.clienteObj.nombreMostrado : (pedido?.cliente || '-');
    const ordenReposicion = listaOrdenesReposicionCliente.find(o => o.idOrdenReposicionCliente === Number(comprobante.idOrdenReposicionCliente));
    const detalleReposicion = (ordenReposicion?.detalle || []).map(d => `<li>${d.nombreProducto || listaProductos.find(p => p.id_producto === Number(d.idProducto))?.nombre || d.idProducto} × ${d.cantidad}</li>`).join('');
    const filas = comprobante.detalle.map(d => `
        <tr class="border-b border-slate-100">
            <td class="py-3 font-medium">${d.nombreProducto || d.idProducto}</td>
            <td class="py-3 text-center">${d.cantidad}</td>
            <td class="py-3 text-center"><span class="text-xs px-2.5 py-1 rounded-full ${d.seReincorporaAlStock ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${d.seReincorporaAlStock ? 'Sí' : 'No'}</span></td>
        </tr>`).join('');
    area.innerHTML = `
        <div class="border-b border-slate-200 pb-5 flex justify-between gap-6">
            <div><p class="text-xl font-bold text-red-600">FÁBRICA DE PASTAS</p><p class="text-xs text-slate-500">Comprobante de devolución de cliente</p></div>
            <div class="text-right text-sm"><p class="font-bold text-slate-900">${formatearIdentificador('DEV', comprobante.idComprobanteDevolucionCliente)}</p><p class="text-slate-500">Pedido ${formatearIdentificador('PED', comprobante.idOrdenPedidoCliente)}</p></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div><p class="text-xs text-slate-500">Cliente</p><p class="font-semibold text-slate-800">${cliente}</p></div>
            <div><p class="text-xs text-slate-500">Registrado por</p><p class="font-semibold text-slate-800">${comprobante.empleado || '-'}</p></div>
            <div><p class="text-xs text-slate-500">Fecha y hora de emisión</p><p class="text-slate-700">${comprobante.fechaEmision ? new Date(`${comprobante.fechaEmision}T00:00:00`).toLocaleDateString('es-AR') : '-'} ${comprobante.horaEmision || ''}</p></div>
            <div><p class="text-xs text-slate-500">Fecha y hora de devolución</p><p class="text-slate-700">${comprobante.fechaDevolucion ? new Date(`${comprobante.fechaDevolucion}T00:00:00`).toLocaleDateString('es-AR') : '-'} ${comprobante.horaDevolucion || ''}</p></div>
            <div class="sm:col-span-2 rounded-lg bg-blue-50 border border-blue-100 p-3"><p class="text-xs text-slate-500">Orden de reposición</p>${ordenReposicion ? `<p class="font-semibold text-slate-800">${formatearIdentificador('ORP', ordenReposicion.idOrdenReposicionCliente)} · ${ordenReposicion.fechaReposicion ? new Date(`${ordenReposicion.fechaReposicion}T00:00:00`).toLocaleDateString('es-AR') : '-'} · ${nombreEstadoOrdenReposicion(ordenReposicion.idEstado)}</p><ul class="mt-1 list-disc pl-4 text-slate-700">${detalleReposicion}</ul><button type="button" onclick="verOrdenReposicion(${ordenReposicion.idOrdenReposicionCliente})" class="no-print mt-2 text-xs font-semibold text-blue-600 hover:underline">Ver orden de reposición</button>` : `<p class="text-slate-700">No aplica</p><button type="button" onclick="abrirRegistroOrdenReposicion(${comprobante.idComprobanteDevolucionCliente})" class="no-print mt-1 text-xs font-semibold text-red-600 hover:underline">Crear orden de reposición</button>`}</div>
            <div class="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3"><p class="text-xs text-slate-500">Motivo de devolución</p><p class="text-slate-800">${comprobante.motivoDevolucion}</p></div>
        </div>
        <div>
            <h3 class="font-semibold text-slate-800 mb-2">Productos devueltos</h3>
            <table class="w-full text-sm text-left"><thead class="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th class="py-2">Producto</th><th class="py-2 text-center">Cantidad</th><th class="py-2 text-center">Reincorporado al stock</th></tr></thead><tbody>${filas}</tbody></table>
        </div>`;
}

// ==========================================
// ÓRDENES DE REPOSICIÓN DE CLIENTES
// ==========================================
let formularioOrdenReposicionInicializado = false;
let itemsOrdenReposicionActual = [];
let ordenReposicionDetalleActualId = null;

function fechaLocalOrdenReposicion() {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}
function horaLocalOrdenReposicion() { return new Date().toTimeString().slice(0, 5); }
function obtenerEmpleadoOrdenReposicion(idEmpleado) {
    return listaEmpleados.find(e => e.legajo === idEmpleado || e.numero_documento === idEmpleado) || null;
}
function obtenerComprobanteDevolucionOrden(id) {
    return listaComprobantesDevolucionCliente.find(c => c.idComprobanteDevolucionCliente === Number(id)) || null;
}
function abrirRegistroOrdenReposicion(idComprobanteDevolucionCliente = 0) {
    const existente = listaOrdenesReposicionCliente.find(o => o.idComprobanteDevolucionCliente === Number(idComprobanteDevolucionCliente));
    if (existente) return verOrdenReposicion(existente.idOrdenReposicionCliente);
    prepararFormularioOrdenReposicion(idComprobanteDevolucionCliente);
    mostrarSubvistaVentas('registrar-orden-reposicion');
    if (window.location.hash !== '#registrar-orden-reposicion') window.location.hash = 'registrar-orden-reposicion';
    lucide.createIcons();
}
function prepararFormularioOrdenReposicion(idComprobanteDevolucionCliente = 0) {
    const ahoraFecha = fechaLocalOrdenReposicion();
    const ahoraHora = horaLocalOrdenReposicion();
    const select = document.getElementById('orden-reposicion-devolucion');
    const comprobantes = listaComprobantesDevolucionCliente.filter(c => !c.idOrdenReposicionCliente || Number(c.idOrdenReposicionCliente) === Number(idComprobanteDevolucionCliente));
    select.innerHTML = `<option value="">Sin comprobante de devolución asociado</option>${comprobantes.map(c => `<option value="${c.idComprobanteDevolucionCliente}" ${Number(idComprobanteDevolucionCliente) === c.idComprobanteDevolucionCliente ? 'selected' : ''}>${formatearIdentificador('DEV', c.idComprobanteDevolucionCliente)} · ${c.motivoDevolucion || 'Devolución'}</option>`).join('')}`;
    document.getElementById('orden-reposicion-empleado').value = usuarioInternoActual?.nombre || '';
    document.getElementById('orden-reposicion-estado').value = '1';
    document.getElementById('orden-reposicion-emision-fecha').value = ahoraFecha;
    document.getElementById('orden-reposicion-emision-hora').value = ahoraHora;
    document.getElementById('orden-reposicion-fecha').value = ahoraFecha;
    document.getElementById('orden-reposicion-hora').value = ahoraHora;
    document.getElementById('orden-reposicion-observaciones').value = '';
    itemsOrdenReposicionActual = [];
    if (idComprobanteDevolucionCliente) precargarDetalleReposicionDesdeDevolucion();
    else agregarItemOrdenReposicion();
    formularioOrdenReposicionInicializado = true;
}
function precargarDetalleReposicionDesdeDevolucion() {
    const comp = obtenerComprobanteDevolucionOrden(document.getElementById('orden-reposicion-devolucion')?.value);
    itemsOrdenReposicionActual = comp ? (comp.detalle || []).map(d => {
        const producto = listaProductos.find(p => p.id_producto === Number(d.idProducto) || normalizarTexto(p.nombre) === normalizarTexto(d.nombreProducto));
        return { idProducto: producto?.id_producto || Number(d.idProducto) || '', cantidad: Number(d.cantidad) || 0, nombreProducto: producto?.nombre || d.nombreProducto || '' };
    }) : [];
    if (!itemsOrdenReposicionActual.length) itemsOrdenReposicionActual.push({ idProducto: '', cantidad: 1, nombreProducto: '' });
    renderizarItemsOrdenReposicion();
}
function agregarItemOrdenReposicion() {
    itemsOrdenReposicionActual.push({ idProducto: '', cantidad: 1, nombreProducto: '' });
    renderizarItemsOrdenReposicion();
}
function quitarItemOrdenReposicion(indice) {
    itemsOrdenReposicionActual.splice(indice, 1);
    renderizarItemsOrdenReposicion();
}
function actualizarItemOrdenReposicion(indice, campo, valor) {
    if (!itemsOrdenReposicionActual[indice]) return;
    if (campo === 'idProducto') {
        const producto = listaProductos.find(p => p.id_producto === Number(valor));
        itemsOrdenReposicionActual[indice].idProducto = producto?.id_producto || '';
        itemsOrdenReposicionActual[indice].nombreProducto = producto?.nombre || '';
    } else itemsOrdenReposicionActual[indice][campo] = valor;
    renderizarItemsOrdenReposicion();
}
function renderizarItemsOrdenReposicion() {
    const tbody = document.getElementById('tabla-items-orden-reposicion');
    if (!tbody) return;
    const productos = listaProductos.filter(p => p.estado_activo !== false);
    tbody.innerHTML = itemsOrdenReposicionActual.length ? itemsOrdenReposicionActual.map((item, idx) => `<tr class="border-b border-slate-100">
        <td class="px-4 py-3"><select onchange="actualizarItemOrdenReposicion(${idx}, 'idProducto', this.value)" class="w-full min-w-48 border border-slate-300 rounded-lg p-2 text-sm"><option value="">Seleccioná un producto</option>${productos.map(p => `<option value="${p.id_producto}" ${Number(item.idProducto) === p.id_producto ? 'selected' : ''}>${p.nombre}</option>`).join('')}${item.nombreProducto && !productos.some(p => p.id_producto === Number(item.idProducto)) ? `<option value="${item.idProducto}" selected>${item.nombreProducto}</option>` : ''}</select></td>
        <td class="px-4 py-3 text-center"><input type="number" min="0.001" step="0.001" value="${item.cantidad}" onchange="actualizarItemOrdenReposicion(${idx}, 'cantidad', this.value)" class="w-28 border border-slate-300 rounded-lg p-2 text-sm text-right"></td>
        <td class="px-4 py-3 text-center"><button type="button" onclick="quitarItemOrdenReposicion(${idx})" title="Quitar producto" class="p-2 rounded-lg text-red-500 hover:bg-red-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td>
    </tr>`).join('') : `<tr><td colspan="3" class="px-4 py-8 text-center text-slate-400">Agregá al menos un producto.</td></tr>`;
    lucide.createIcons();
}
function guardarOrdenReposicion() {
    const fechaEmision = document.getElementById('orden-reposicion-emision-fecha').value;
    const horaEmision = document.getElementById('orden-reposicion-emision-hora').value;
    const fechaReposicion = document.getElementById('orden-reposicion-fecha').value;
    const horaReposicion = document.getElementById('orden-reposicion-hora').value;
    if (!fechaEmision || !horaEmision || !fechaReposicion || !horaReposicion) return alert('Completá las fechas y horas de emisión y reposición.');
    const detalle = [];
    for (const item of itemsOrdenReposicionActual) {
        const producto = listaProductos.find(p => p.id_producto === Number(item.idProducto));
        const cantidad = Number(item.cantidad);
        if (!producto || !Number.isFinite(cantidad) || cantidad <= 0) return alert('Cada línea debe tener un producto y una cantidad válida mayor a cero.');
        detalle.push(new DetalleOrdenReposicionCliente(numOrdenReposicionClienteContador, producto.id_producto, cantidad, producto.nombre));
    }
    if (!detalle.length) return alert('Agregá al menos un producto con cantidad válida.');
    const comp = obtenerComprobanteDevolucionOrden(document.getElementById('orden-reposicion-devolucion').value);
    if (comp?.idOrdenReposicionCliente) return alert('Este comprobante de devolución ya tiene una orden de reposición asociada.');
    const empleado = usuarioInternoActual;
    const id = numOrdenReposicionClienteContador++;
    const orden = new OrdenReposicionCliente(
        id, empleado?.legajo || empleado?.numero_documento || '', Number(document.getElementById('orden-reposicion-estado').value) || 1,
        fechaEmision, horaEmision, fechaReposicion, horaReposicion,
        document.getElementById('orden-reposicion-observaciones').value.trim(), detalle,
        comp?.idComprobanteDevolucionCliente || 0, comp?.idCliente || comp?.clienteObj?.numero_documento || '', false,
        comp?.idOrdenPedidoCliente || 0
    );
    listaOrdenesReposicionCliente.unshift(orden);
    if (comp) comp.idOrdenReposicionCliente = id;
    guardarDatos();
    formularioOrdenReposicionInicializado = false;
    renderizarTablaOrdenesReposicion();
    volverAOrdenesReposicion();
}
function volverAOrdenesReposicion() {
    formularioOrdenReposicionInicializado = false;
    renderizarTablaOrdenesReposicion();
    mostrarSubvistaVentas('ordenes-reposicion');
    if (window.location.hash !== '#ordenes-reposicion') window.location.hash = 'ordenes-reposicion';
}
function renderizarTablaOrdenesReposicion() {
    const tbody = document.getElementById('tabla-ordenes-reposicion');
    if (!tbody) return;
    const termino = normalizarTexto(document.getElementById('buscar-ordenes-reposicion')?.value || '').trim();
    const ordenes = listaOrdenesReposicionCliente.filter(o => {
        const comp = obtenerComprobanteDevolucionOrden(o.idComprobanteDevolucionCliente);
        const empleado = obtenerEmpleadoOrdenReposicion(o.idEmpleado);
        const cliente = listaClientes.find(c => c.numero_documento === o.idCliente);
        return !termino || [o.idOrdenReposicionCliente, o.idComprobanteDevolucionCliente, empleado?.nombreCompleto, cliente?.nombreMostrado, nombreEstadoOrdenReposicion(o.idEstado)]
            .some(v => normalizarTexto(String(v || '')).includes(termino));
    }).slice().sort((a, b) => b.idOrdenReposicionCliente - a.idOrdenReposicionCliente);
    document.getElementById('kpi-ordenes-reposicion-total').textContent = listaOrdenesReposicionCliente.length;
    document.getElementById('kpi-ordenes-reposicion-pendientes').textContent = listaOrdenesReposicionCliente.filter(o => nombreEstadoOrdenReposicion(o.idEstado) === 'Pendiente').length;
    document.getElementById('kpi-ordenes-reposicion-entregadas').textContent = listaOrdenesReposicionCliente.filter(o => nombreEstadoOrdenReposicion(o.idEstado) === 'Entregada').length;
    tbody.innerHTML = ordenes.length ? ordenes.map(o => {
        const estado = nombreEstadoOrdenReposicion(o.idEstado);
        const empleado = obtenerEmpleadoOrdenReposicion(o.idEmpleado);
        const cliente = listaClientes.find(c => c.numero_documento === o.idCliente);
        const siguiente = estado === 'Pendiente' ? 'Entregada' : null;
        return `<tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-900">${formatearIdentificador('ORP', o.idOrdenReposicionCliente)}</td>
            <td class="px-5 py-3">${cliente?.nombreMostrado || '-'}</td>
            <td class="px-5 py-3">${o.idComprobanteDevolucionCliente ? formatearIdentificador('DEV', o.idComprobanteDevolucionCliente) : '-'}</td>
            <td class="px-5 py-3 text-slate-600">${empleado?.nombreCompleto || empleado?.nombre || o.idEmpleado || '-'}</td>
            <td class="px-5 py-3 text-slate-500">${o.fechaReposicion ? new Date(`${o.fechaReposicion}T00:00:00`).toLocaleDateString('es-AR') : '-'}</td>
            <td class="px-5 py-3"><span class="px-2.5 py-1 ${COLOR_ESTADO_ORDEN_REPOSICION_CLIENTE[estado] || 'bg-slate-100 text-slate-700'} text-xs font-semibold rounded-full whitespace-nowrap">${estado}</span></td>
            <td class="px-4 py-3 text-center whitespace-nowrap"><button type="button" onclick="verOrdenReposicion(${o.idOrdenReposicionCliente})" title="Ver detalle" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><i data-lucide="eye" class="w-4 h-4"></i></button><button type="button" onclick="imprimirOrdenReposicion(${o.idOrdenReposicionCliente})" title="Imprimir" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50"><i data-lucide="printer" class="w-4 h-4"></i></button>${siguiente ? `<button type="button" onclick="avanzarEstadoOrdenReposicion(${o.idOrdenReposicionCliente})" title="Registrar entrega" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50"><i data-lucide="package-check" class="w-4 h-4"></i></button>` : ''}</td>
        </tr>`;
    }).join('') : `<tr><td colspan="7" class="px-5 py-10 text-center text-slate-400">No hay órdenes de reposición${termino ? ' con ese criterio' : ''}.</td></tr>`;
    lucide.createIcons();
}
function stockOrdenReposicionDisponible(orden) {
    const cantidadesPorProducto = new Map();
    (orden.detalle || []).forEach(d => {
        const idProducto = Number(d.idProducto);
        cantidadesPorProducto.set(idProducto, (cantidadesPorProducto.get(idProducto) || 0) + (Number(d.cantidad) || 0));
    });
    return [...cantidadesPorProducto.entries()].every(([idProducto, cantidad]) => {
        const producto = listaProductos.find(p => p.id_producto === idProducto);
        return producto && producto.stock_actual >= cantidad;
    });
}
function nombreProductoDeLinea(d) {
    return d.nombreProducto || listaProductos.find(p => p.id_producto === Number(d.idProducto))?.nombre || '';
}

// Emitir orden de reposición a cliente (incluido por la devolución): propone los mismos productos devueltos; si hay
// stock se descuenta y queda "Entregada", y si no queda "Pendiente" de entrega hasta la próxima jornada de producción.
function emitirOrdenReposicionDeDevolucion(pedido, detallesDevolucion, idComprobante) {
    const ahora = new Date();
    const fecha = ahora.toISOString().slice(0, 10), hora = ahora.toTimeString().slice(0, 5);
    const id = numOrdenReposicionClienteContador++;
    const detalle = detallesDevolucion.map(d => {
        const producto = productoPorNombre(d.nombreProducto) || {};
        return new DetalleOrdenReposicionCliente(id, producto.id_producto || d.idProducto, d.cantidad, d.nombreProducto);
    });
    const orden = new OrdenReposicionCliente(id, usuarioInternoActual?.nombre || '', 'Pendiente', fecha, hora, fecha, hora,
        'Reposición sin cargo por devolución.', detalle, idComprobante, pedido.clienteObj?.numero_documento || '', false, pedido.id);
    if (stockOrdenReposicionDisponible(orden)) entregarStockOrdenReposicion(orden);
    listaOrdenesReposicionCliente.unshift(orden);
    return orden;
}

function entregarStockOrdenReposicion(orden) {
    moverStockProductos(orden.detalle.map(d => ({ nombre: nombreProductoDeLinea(d), cantidad: d.cantidad })), -1);
    orden.stockDescontado = true;
    orden.idEstado = idEstadoOrdenReposicion('Entregada');
    const ahora = new Date();
    orden.fechaReposicion = ahora.toISOString().slice(0, 10);
    orden.horaReposicion = ahora.toTimeString().slice(0, 5);
}

// Entrega de una orden de reposición pendiente. (S-1) Si no hay stock del producto devuelto, se elige otro producto
// activo con stock para entregar en su lugar.
function avanzarEstadoOrdenReposicion(id) {
    const orden = listaOrdenesReposicionCliente.find(o => o.idOrdenReposicionCliente === Number(id));
    if (!orden || nombreEstadoOrdenReposicion(orden.idEstado) !== 'Pendiente') return;
    for (const d of orden.detalle) {
        const nombre = nombreProductoDeLinea(d);
        if (stockDisponibleProducto(nombre) >= d.cantidad) continue;
        const alternativas = listaProductos.filter(p => p.estado_activo && p.stock_actual >= d.cantidad).map(p => p.nombre);
        if (!alternativas.length) return alert(`No hay stock de "${nombre}" ni de otro producto: la reposición queda pendiente hasta la próxima jornada de producción.`);
        const elegido = (prompt(`No hay stock de "${nombre}". Escribí el producto que se entrega en su lugar:\n${alternativas.join('\n')}`) || '').trim();
        const reemplazo = listaProductos.find(p => normalizarTexto(p.nombre) === normalizarTexto(elegido) && alternativas.includes(p.nombre));
        if (!reemplazo) return alert('Elegí un producto de la lista.');
        d.idProducto = reemplazo.id_producto; d.nombreProducto = reemplazo.nombre;
    }
    entregarStockOrdenReposicion(orden);
    guardarDatos();
    renderizarTablaOrdenesReposicion();
}

function verOrdenReposicion(id) {
    ordenReposicionDetalleActualId = Number(id);
    renderizarDetalleOrdenReposicion(id);
    mostrarSubvistaVentas('orden-reposicion-detalle');
    const hash = `orden-reposicion-detalle-${id}`;
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
}
function imprimirOrdenReposicion(id) {
    if (id !== undefined) verOrdenReposicion(id);
    else renderizarDetalleOrdenReposicion(ordenReposicionDetalleActualId);
    setTimeout(() => window.print(), 0);
}
function renderizarDetalleOrdenReposicion(id) {
    const orden = listaOrdenesReposicionCliente.find(o => o.idOrdenReposicionCliente === Number(id));
    const area = document.getElementById('area-detalle-orden-reposicion');
    if (!orden || !area) return;
    ordenReposicionDetalleActualId = orden.idOrdenReposicionCliente;
    const estado = nombreEstadoOrdenReposicion(orden.idEstado);
    const empleado = obtenerEmpleadoOrdenReposicion(orden.idEmpleado);
    const cliente = listaClientes.find(c => c.numero_documento === orden.idCliente);
    const comp = obtenerComprobanteDevolucionOrden(orden.idComprobanteDevolucionCliente);
    area.innerHTML = `<div class="space-y-5">
        <div class="border-b border-slate-200 pb-5 flex justify-between gap-6"><div><p class="text-xl font-bold text-red-600">FÁBRICA DE PASTAS</p><p class="text-xs text-slate-500">Orden de reposición de cliente</p></div><div class="text-right text-sm"><p class="font-bold text-slate-900">${formatearIdentificador('ORP', orden.idOrdenReposicionCliente)}</p><span class="inline-flex mt-1 px-2.5 py-1 ${COLOR_ESTADO_ORDEN_REPOSICION_CLIENTE[estado]} text-xs font-semibold rounded-full">${estado}</span></div></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm"><div><p class="text-xs text-slate-500">Cliente</p><p class="font-semibold text-slate-800">${cliente?.nombreMostrado || '-'}</p></div><div><p class="text-xs text-slate-500">Responsable</p><p class="font-semibold text-slate-800">${empleado?.nombreCompleto || empleado?.nombre || orden.idEmpleado || '-'}</p></div><div><p class="text-xs text-slate-500">Fecha y hora de emisión</p><p>${new Date(`${orden.fechaEmision}T00:00:00`).toLocaleDateString('es-AR')} ${orden.horaEmision}</p></div><div><p class="text-xs text-slate-500">Fecha y hora de reposición</p><p>${new Date(`${orden.fechaReposicion}T00:00:00`).toLocaleDateString('es-AR')} ${orden.horaReposicion}</p></div><div><p class="text-xs text-slate-500">Pedido asociado</p><p>${orden.idOrdenPedidoCliente ? formatearIdentificador('PED', orden.idOrdenPedidoCliente) : 'No aplica'}</p></div><div><p class="text-xs text-slate-500">Comprobante de devolución asociado</p><p>${comp ? formatearIdentificador('DEV', comp.idComprobanteDevolucionCliente) : 'No aplica'}</p></div></div>
        <div><h3 class="font-semibold text-slate-800 mb-2">Productos a reponer</h3><table class="w-full text-sm text-left"><thead class="bg-slate-50 text-xs text-slate-500 uppercase"><tr><th class="py-2">Producto</th><th class="py-2 text-right">Cantidad</th></tr></thead><tbody>${orden.detalle.map(d => `<tr class="border-b border-slate-100"><td class="py-3 font-medium">${d.nombreProducto || listaProductos.find(p => p.id_producto === Number(d.idProducto))?.nombre || d.idProducto}</td><td class="py-3 text-right">${d.cantidad}</td></tr>`).join('')}</tbody></table></div>
        <div class="rounded-lg bg-slate-50 border border-slate-200 p-3"><p class="text-xs text-slate-500">Observaciones</p><p class="text-slate-800">${orden.observaciones || 'Sin observaciones.'}</p></div>
        <p class="no-print text-xs text-slate-400">Stock ${orden.stockDescontado ? 'descontado al despachar' : 'sin descontar'}.</p>
    </div>`;
}

function initPaginaVentas() {
    inicializarCombosUbicacion();
    renderizarClientesUI();
    renderizarEmpleadosUI();
    renderizarTablaPedidosRegistrados();
    resetFormularioPedido();
    irASubvistaDesdeHash();
    window.addEventListener('hashchange', irASubvistaDesdeHash);
}


// ==========================================
// REMITO DE ENTREGA A CLIENTE (RemitoCliente / DetalleRemitoCliente)
// CU "Emitir remito de entrega a cliente": la orden debe estar "Confirmada" o "En preparación"; se descuenta el
// stock y la orden pasa a "Despachado". Al registrar la firma de recepción, la orden pasa a "Entregado".
// ==========================================
let pedidoRemitoClienteId = null;

function pedidosParaRemitoCliente() {
    return listaPedidos.filter(p => ['Confirmada', 'En preparación'].includes(p.estado) && pedidoRequiereRemito(p));
}

function irARegistrarRemitoCliente(idPedido = null) {
    pedidoRemitoClienteId = idPedido;
    if (window.location.hash !== '#registrar-remito') window.location.hash = 'registrar-remito';
    else irASubvistaDesdeHash();
}

function volverARemitosCliente() {
    pedidoRemitoClienteId = null;
    if (window.location.hash !== '#remitos') window.location.hash = 'remitos';
    else irASubvistaDesdeHash();
}

function prepararFormularioRemitoCliente(idPedido = null) {
    const select = document.getElementById('remito-cliente-pedido');
    const pedidos = pedidosParaRemitoCliente();
    select.innerHTML = `<option value="">${pedidos.length ? 'Elegí la orden de pedido' : 'No hay órdenes confirmadas o en preparación para despachar'}</option>` +
        pedidos.map(p => `<option value="${p.id}">${formatearIdentificador('PED', p.id)} · ${p.clienteObj ? p.clienteObj.nombreMostrado : p.cliente} · ${tipoPedidoTexto(p)}${p.esDonacion ? ' (donación)' : ''}</option>`).join('');
    select.value = idPedido && pedidos.some(p => p.id === idPedido) ? String(idPedido) : '';
    const ahora = new Date();
    document.getElementById('remito-cliente-fecha-entrega').value = ahora.toISOString().slice(0, 10);
    document.getElementById('remito-cliente-hora-entrega').value = ahora.toTimeString().slice(0, 5);
    document.getElementById('remito-cliente-observaciones').value = '';
    mostrarPedidoRemitoCliente();
}

function mostrarPedidoRemitoCliente() {
    const pedido = listaPedidos.find(p => p.id === Number(document.getElementById('remito-cliente-pedido').value));
    const ficha = document.getElementById('ficha-remito-cliente');
    const tbody = document.getElementById('tabla-items-remito-cliente');
    if (!pedido) { ficha.classList.add('hidden'); tbody.innerHTML = '<tr><td colspan="3" class="px-4 py-6 text-center text-slate-400 text-sm">Elegí la orden de pedido.</td></tr>'; return; }
    const c = pedido.clienteObj;
    ficha.innerHTML = `<p><b class="text-slate-700">Cliente:</b> ${c ? c.nombreMostrado : pedido.cliente}</p>
        <p><b class="text-slate-700">Domicilio de entrega:</b> ${pedido.calleEntregaObj ? direccionDesdeCalle(pedido.calleEntregaObj, pedido.alturaEntrega, pedido.pisoEntrega, pedido.departamentoEntrega) : (c ? c.direccionCompleta : '-')}</p>
        <p><b class="text-slate-700">Entrega pactada:</b> ${pedido.fechaEntregaEstimada ? new Date(pedido.fechaEntregaEstimada + 'T00:00:00').toLocaleDateString('es-AR') : '-'} ${pedido.horaEntregaEstimada || ''}</p>`;
    ficha.classList.remove('hidden');
    tbody.innerHTML = pedido.detalle.map(i => {
        const stock = stockDisponibleProducto(i.nombre);
        return `<tr><td class="px-4 py-3">${i.nombre}</td><td class="px-4 py-3 text-center">${i.cantidad}</td><td class="px-4 py-3 text-center ${stock < i.cantidad ? 'text-red-600 font-semibold' : 'text-slate-500'}">${stock}</td></tr>`;
    }).join('');
}

function guardarRemitoCliente() {
    const pedido = listaPedidos.find(p => p.id === Number(document.getElementById('remito-cliente-pedido').value));
    if (!pedido) return alert('Elegí la orden de pedido a despachar.');
    if (!['Confirmada', 'En preparación'].includes(pedido.estado)) return alert('La orden debe estar "Confirmada" o "En preparación".');
    const fechaEntrega = document.getElementById('remito-cliente-fecha-entrega').value;
    const horaEntrega = document.getElementById('remito-cliente-hora-entrega').value;
    if (!fechaEntrega || !horaEntrega) return alert('Completá la fecha y hora de entrega.');
    // (E-1) Stock insuficiente para el despacho.
    const faltante = pedido.detalle.find(i => i.cantidad > stockDisponibleProducto(i.nombre));
    if (faltante && !pedido.stockDescontado) return alert(`No hay stock suficiente de "${faltante.nombre}": regularizá la disponibilidad antes de emitir el remito.`);
    const ahora = new Date();
    const remito = {
        idRemitoCliente: numRemitoClienteContador++, idOrdenPedidoCliente: pedido.id,
        fechaEmision: ahora.toISOString().slice(0, 10), horaEmision: ahora.toTimeString().slice(0, 5),
        fechaEntrega, horaEntrega, firmaRecepcion: '',
        observaciones: document.getElementById('remito-cliente-observaciones').value.trim(),
        detalle: pedido.detalle.map(i => ({ nombre: i.nombre, cantidad: i.cantidad }))
    };
    descontarStockPedido(pedido);
    pedido.estado = 'Despachado';
    listaRemitosCliente.unshift(remito);
    guardarDatos();
    alert(`Remito ${formatearIdentificador('REM', String(remito.idRemitoCliente).padStart(4, '0'))} emitido: el pedido ${formatearIdentificador('PED', pedido.id)} pasó a "Despachado".`);
    pedidoRemitoClienteId = null;
    window.location.hash = `remito-detalle-${remito.idRemitoCliente}`;
}

// (S-1) Recepción firmada: se registra la firma y la orden pasa a "Entregado".
function registrarFirmaRemitoCliente(id) {
    const remito = listaRemitosCliente.find(r => r.idRemitoCliente === id);
    if (!remito || remito.firmaRecepcion) return;
    const firma = (prompt('Aclaración de la firma de recepción:') || '').trim();
    if (!firma) return alert('Ingresá quién firmó la recepción.');
    const pedido = listaPedidos.find(p => p.id === remito.idOrdenPedidoCliente);
    if (pedido && tipoPedidoTexto(pedido) === 'Pedido especial') {
        const senaMinima = calcularTotalOrdenPedido(pedido) * 0.5;
        if (totalCobradoPedido(pedido.id) < senaMinima) return alert(`El pedido especial requiere la seña del 50% ($ ${senaMinima.toLocaleString()}) antes de entregarse.`);
    }
    remito.firmaRecepcion = firma;
    if (pedido && pedido.estado === 'Despachado') {
        pedido.estado = 'Entregado';
        pedido.fechaEntrega = remito.fechaEntrega; pedido.horaEntrega = remito.horaEntrega;
    }
    guardarDatos();
    renderizarTablaRemitosCliente();
}

function renderizarTablaRemitosCliente() {
    const tbody = document.getElementById('tabla-remitos-cliente');
    const termino = normalizarTexto(document.getElementById('buscar-remitos-cliente')?.value || '').trim();
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    document.getElementById('kpi-remitos-cliente-total').textContent = listaRemitosCliente.length;
    document.getElementById('kpi-remitos-cliente-sin-firma').textContent = listaRemitosCliente.filter(r => !r.firmaRecepcion).length;
    document.getElementById('kpi-remitos-cliente-firmados').textContent = listaRemitosCliente.filter(r => r.firmaRecepcion).length;
    const filas = listaRemitosCliente.map(r => ({ r, pedido: listaPedidos.find(p => p.id === r.idOrdenPedidoCliente) })).filter(({ r, pedido }) => {
        const texto = `${formatearIdentificador('REM', String(r.idRemitoCliente).padStart(4, '0'))} ${formatearIdentificador('PED', r.idOrdenPedidoCliente)} ${pedido && pedido.clienteObj ? pedido.clienteObj.nombreMostrado : ''}`;
        return !termino || normalizarTexto(texto).includes(termino);
    });
    tbody.innerHTML = filas.length ? filas.map(({ r, pedido }) => `
        <tr class="hover:bg-slate-50">
            <td class="px-5 py-3 font-semibold text-slate-900">${formatearIdentificador('REM', String(r.idRemitoCliente).padStart(4, '0'))}</td>
            <td class="px-5 py-3 text-slate-500">${formatearIdentificador('PED', r.idOrdenPedidoCliente)}</td>
            <td class="px-5 py-3">${pedido && pedido.clienteObj ? pedido.clienteObj.nombreMostrado : '-'}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fecha(r.fechaEmision)} ${r.horaEmision || ''}</td>
            <td class="px-5 py-3 text-slate-500 whitespace-nowrap">${fecha(r.fechaEntrega)} ${r.horaEntrega || ''}</td>
            <td class="px-5 py-3">${r.firmaRecepcion ? `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-xs font-medium">${r.firmaRecepcion}</span>` : '<span class="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-xs font-medium">Pendiente</span>'}</td>
            <td class="px-4 py-3 text-center whitespace-nowrap">
                <button onclick="window.location.hash='remito-detalle-${r.idRemitoCliente}'" title="Ver remito" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><i data-lucide="eye" class="w-4 h-4"></i></button>
                <button onclick="imprimirRemitoCliente(${r.idRemitoCliente})" title="Imprimir remito" class="p-2 rounded-lg text-blue-600 hover:bg-blue-50"><i data-lucide="printer" class="w-4 h-4"></i></button>
                ${r.firmaRecepcion ? '' : `<button onclick="registrarFirmaRemitoCliente(${r.idRemitoCliente})" title="Registrar firma de recepción" class="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50"><i data-lucide="signature" class="w-4 h-4"></i></button>`}
            </td>
        </tr>`).join('') : '<tr><td colspan="7" class="px-6 py-10 text-center text-slate-400 text-sm">No hay remitos de entrega registrados.</td></tr>';
    lucide.createIcons();
}

function renderizarDetalleRemitoCliente(id) {
    const r = listaRemitosCliente.find(x => x.idRemitoCliente === id);
    const area = document.getElementById('area-detalle-remito-cliente');
    if (!r) { area.innerHTML = '<p class="text-slate-500">Remito no encontrado.</p>'; return; }
    const pedido = listaPedidos.find(p => p.id === r.idOrdenPedidoCliente);
    const c = pedido ? pedido.clienteObj : null;
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    area.innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div><h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1><p class="text-xs text-slate-500">Remito de entrega a cliente</p>
            <p class="text-sm font-bold text-slate-800 mt-2">${formatearIdentificador('REM', String(r.idRemitoCliente).padStart(4, '0'))}</p></div>
            <div class="text-right text-xs text-slate-500 space-y-0.5"><p><b class="text-slate-700">Emisión:</b> ${fecha(r.fechaEmision)} ${r.horaEmision || ''}</p>
            <p><b class="text-slate-700">Entrega:</b> ${fecha(r.fechaEntrega)} ${r.horaEntrega || ''}</p>
            <p><b class="text-slate-700">Orden de pedido:</b> ${formatearIdentificador('PED', r.idOrdenPedidoCliente)}</p></div>
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs space-y-1">
            <p><b class="text-slate-700">Cliente:</b> ${c ? c.nombreMostrado : (pedido ? pedido.cliente : '-')}</p>
            <p><b class="text-slate-700">Domicilio de entrega:</b> ${pedido && pedido.calleEntregaObj ? direccionDesdeCalle(pedido.calleEntregaObj, pedido.alturaEntrega, pedido.pisoEntrega, pedido.departamentoEntrega) : (c ? c.direccionCompleta : '-')}</p>
        </div>
        <table class="w-full text-xs text-left"><thead class="border-b border-slate-300 uppercase text-slate-500"><tr><th class="py-2">Producto</th><th class="py-2 text-center">Cantidad</th></tr></thead>
        <tbody>${r.detalle.map(d => `<tr class="border-b border-slate-100"><td class="py-2">${d.nombre}</td><td class="py-2 text-center">${d.cantidad}</td></tr>`).join('')}</tbody></table>
        ${r.observaciones ? `<p class="text-xs text-slate-600"><b>Observaciones:</b> ${r.observaciones}</p>` : ''}
        <p class="text-xs text-slate-600 pt-6 border-t border-dashed border-slate-300"><b>Firma de recepción:</b> ${r.firmaRecepcion || '______________________'}</p>`;
    lucide.createIcons();
}

function imprimirRemitoCliente(id) {
    renderizarDetalleRemitoCliente(id);
    mostrarSubvistaVentas('remito-cliente-detalle');
    if (window.location.hash !== `#remito-detalle-${id}`) window.location.hash = `remito-detalle-${id}`;
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}
