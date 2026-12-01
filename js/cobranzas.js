// ==========================================
// MÓDULO DE COBRANZAS
// Registrar Cobro -> Pagos (Comprobantes de Pago) -> Reporte de caja.
// El listado de Comprobantes de Venta vive en el módulo de Ventas (js/ventas.js); desde ahí, el ícono
// "Registrar cobro" llega hasta acá pasando el id elegido por sessionStorage (ver irASubvistaDesdeHashCobranzas).
// ==========================================

const SUBVISTAS_COBRANZAS = ['registrar-cobro', 'pagos', 'comprobante-pago', 'reporte-caja', 'cuenta-corriente', 'resumen-deuda', 'medios-pago'];
function mostrarSubvistaCobranzas(subvista) {
    SUBVISTAS_COBRANZAS.forEach(v => document.getElementById(`vista-${v}`).classList.add('hidden'));
    const vistaDestino = document.getElementById(`vista-${subvista}`);
    if (vistaDestino) vistaDestino.classList.remove('hidden');
}

// Navegación por hash: sincroniza el sub-menú del sidebar (#pagos / #registrar-cobro) con la subvista mostrada.
function irASubvistaDesdeHashCobranzas() {
    const hash = (window.location.hash || '').replace('#', '') || 'pagos';
    if (hash === 'registrar-cobro') {
        const idPrefill = sessionStorage.getItem('cobro_prefill_pedido');
        if (idPrefill) {
            sessionStorage.removeItem('cobro_prefill_pedido');
            registrarCobroDesdePedido(parseInt(idPrefill));
        } else if (!comprobanteVentaSeleccionadoCobro) {
            resetFormularioCobro();
        }
        mostrarSubvistaCobranzas('registrar-cobro');
    } else if (hash === 'cuenta-corriente') {
        prepararCuentaCorriente();
        mostrarSubvistaCobranzas('cuenta-corriente');
    } else if (hash === 'reporte-caja') {
        irAReporteCaja();
    } else if (hash === 'medios-pago') {
        renderizarTablaMediosPago();
        mostrarSubvistaCobranzas('medios-pago');
    } else {
        renderizarTablaPagos();
        mostrarSubvistaCobranzas('pagos');
    }
}

// ==========================================
// REGISTRAR COBRO
// ==========================================
let clienteSeleccionadoCobro = null;
let comprobanteVentaSeleccionadoCobro = null;
let comprobantesClienteCobroActual = []; // comprobantes cobrables del cliente elegido, para el modal de selección
let origenComprobantePago = 'registrar-cobro'; // a qué vista vuelve el botón "atrás" del comprobante de pago

function resetFormularioCobro() {
    clienteSeleccionadoCobro = null;
    comprobanteVentaSeleccionadoCobro = null;
    comprobantesClienteCobroActual = [];
    document.getElementById('cobro-cliente-autocompletar').value = '';
    document.getElementById('select-cobro-cliente').value = '';
    document.getElementById('cobro-comprobante-venta').innerHTML = '<option value="" disabled selected>Elegí primero el cliente</option>';
    document.getElementById('btn-elegir-comprobante-cobro').disabled = true;
    document.getElementById('btn-elegir-comprobante-cobro-texto').textContent = 'Elegí primero el cliente';
    document.getElementById('ficha-cv-cobro').classList.add('hidden');
    document.getElementById('cobro-monto').value = '';
    document.getElementById('cobro-monto').disabled = true;
    document.getElementById('nota-saldo-cobro').classList.add('hidden');
    document.getElementById('cobro-medio').selectedIndex = 0;
    document.getElementById('cobro-condicion').selectedIndex = 0;
    const ahora = new Date();
    document.getElementById('cobro-fecha').value = ahora.toISOString().slice(0, 10);
    document.getElementById('cobro-hora').value = ahora.toTimeString().slice(0, 5);
    document.getElementById('cobro-observaciones').value = '';
    aplicarRestriccionCondicionPagoCobro();
    mostrarEmpleadoAutoasignadoCobro();
}

function mostrarEmpleadoAutoasignadoCobro() {
    document.getElementById('cobro-empleado').value = usuarioInternoActual.nombre;
    document.getElementById('cobro-empleado-nombre').textContent = `${usuarioInternoActual.nombre} (${usuarioInternoActual.rol})`;
}

function irARegistrarCobro() {
    resetFormularioCobro();
    mostrarSubvistaCobranzas('registrar-cobro');
    if (window.location.hash !== '#registrar-cobro') window.location.hash = 'registrar-cobro';
}

function filtrarClientesAutocompletadoCobro() {
    const input = document.getElementById('cobro-cliente-autocompletar');
    const cont = document.getElementById('cobro-cliente-autocompletar-opciones');
    const termino = normalizarTexto(input.value).trim();

    document.getElementById('select-cobro-cliente').value = '';
    clienteSeleccionadoCobro = null;
    comprobanteVentaSeleccionadoCobro = null;
    comprobantesClienteCobroActual = [];
    document.getElementById('cobro-comprobante-venta').innerHTML = '<option value="" disabled selected>Elegí primero el cliente</option>';
    document.getElementById('btn-elegir-comprobante-cobro').disabled = true;
    document.getElementById('btn-elegir-comprobante-cobro-texto').textContent = 'Elegí primero el cliente';
    document.getElementById('ficha-cv-cobro').classList.add('hidden');
    document.getElementById('cobro-monto').value = '';

    if (!termino) { cont.classList.add('hidden'); cont.innerHTML = ''; return; }

    const filtrados = listaClientes.filter(c => normalizarTexto(`${c.nombre} ${c.apellido}`).includes(termino) || normalizarTexto(c.numero_documento).includes(termino));
    if (!filtrados.length) {
        cont.innerHTML = `<p class="px-3 py-2 text-xs text-slate-400">Sin resultados.</p>`;
        cont.classList.remove('hidden');
        return;
    }
    cont.innerHTML = filtrados.map(c => {
        const idx = listaClientes.indexOf(c);
        return `<button type="button" onmousedown="event.preventDefault(); elegirClienteCobro(${idx})" class="block w-full text-left px-3 py-2 text-sm hover:bg-slate-100">
            <span class="block truncate">${c.nombre} ${c.apellido}</span>
            <span class="block text-[11px] text-slate-400">${c.tipo_cliente} · ${c.documentoCompleto}</span>
        </button>`;
    }).join('');
    cont.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#cobro-cliente-autocompletar') && !e.target.closest('#cobro-cliente-autocompletar-opciones')) {
        document.getElementById('cobro-cliente-autocompletar-opciones')?.classList.add('hidden');
    }
});

function elegirClienteCobro(idx) {
    clienteSeleccionadoCobro = listaClientes[idx];
    document.getElementById('cobro-cliente-autocompletar').value = clienteSeleccionadoCobro.nombreMostrado;
    document.getElementById('select-cobro-cliente').value = idx;
    document.getElementById('cobro-cliente-autocompletar-opciones').classList.add('hidden');

    // (E-2) El cliente debe tener órdenes de pedido con saldo pendiente.
    comprobantesClienteCobroActual = pedidosConSaldo(clienteSeleccionadoCobro);
    const selectComprobante = document.getElementById('cobro-comprobante-venta');
    const textoVacio = 'Este cliente no tiene órdenes de pedido con saldo pendiente';
    selectComprobante.innerHTML = `<option value="" disabled selected>${comprobantesClienteCobroActual.length ? 'Elegí la orden de pedido' : textoVacio}</option>` +
        comprobantesClienteCobroActual.map(p => `<option value="${p.id}">${formatearIdentificador("PED", p.id)} - saldo $ ${saldoPedido(p).toLocaleString()}</option>`).join('');

    const btn = document.getElementById('btn-elegir-comprobante-cobro');
    btn.disabled = !comprobantesClienteCobroActual.length;
    document.getElementById('btn-elegir-comprobante-cobro-texto').textContent = comprobantesClienteCobroActual.length ? 'Elegí la orden de pedido' : textoVacio;

    aplicarRestriccionCondicionPagoCobro();

    document.getElementById('ficha-cv-cobro').classList.add('hidden');
    document.getElementById('cobro-monto').value = '';
    comprobanteVentaSeleccionadoCobro = null;
}

// Los clientes minoristas solo pueden pagar al Contado: se oculta "Cuenta corriente" y, si estaba elegida, se fuerza a "Contado".
function aplicarRestriccionCondicionPagoCobro() {
    const opcionCtaCte = document.getElementById('cobro-condicion-cuenta-corriente');
    const selectCondicion = document.getElementById('cobro-condicion');
    const nota = document.getElementById('nota-condicion-pago-mostrador');
    const esMostrador = !!clienteSeleccionadoCobro && clienteSeleccionadoCobro.tipo_cliente === 'Minorista';

    opcionCtaCte.classList.toggle('hidden', esMostrador);
    opcionCtaCte.disabled = esMostrador;
    nota.classList.toggle('hidden', !esMostrador);
    if (esMostrador && selectCondicion.value === 'Cuenta corriente') selectCondicion.value = 'Contado';
}

// Abre el modal con la previsualización de cada comprobante cobrable del cliente elegido - muestra cliente,
// fecha, pedido asociado y detalle de productos, para distinguir comprobantes con el mismo monto sin
// depender de memorizar el N° de comprobante.
// Abre el modal con las órdenes de pedido del cliente con saldo pendiente (fecha, tipo, detalle y saldo).
function abrirModalComprobantesCobro() {
    if (!comprobantesClienteCobroActual.length) return;
    const cont = document.getElementById('lista-comprobantes-cobro-modal');
    cont.innerHTML = comprobantesClienteCobroActual.map(p => {
        const fechaFormateada = p.fechaPedido || p.fecha ? new Date((p.fechaPedido || p.fecha) + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const detalle = (p.detalle || []).map(i => `${i.cantidad} × ${i.nombre}`).join(', ');
        return `
        <button type="button" onclick="elegirComprobanteCobroDesdeModal(${p.id})" class="block w-full text-left border border-slate-200 rounded-lg p-3 hover:border-red-400 hover:bg-red-50/40 transition">
            <div class="flex items-center justify-between">
                <span class="font-semibold text-slate-900 text-sm">${formatearIdentificador("PED", p.id)}</span>
                <span class="font-bold text-slate-900 text-sm">Saldo $ ${saldoPedido(p).toLocaleString()}</span>
            </div>
            <p class="text-xs text-slate-500 mt-1">${fechaFormateada} · ${tipoPedidoTexto(p)} · ${p.estado} · total $ ${calcularTotalOrdenPedido(p).toLocaleString()}</p>
            ${detalle ? `<p class="text-xs text-slate-400 mt-1">${detalle}</p>` : ''}
        </button>`;
    }).join('');
    document.getElementById('modal-elegir-comprobante-cobro').classList.remove('hidden');
    lucide.createIcons();
}

function cerrarModalComprobantesCobro() {
    document.getElementById('modal-elegir-comprobante-cobro').classList.add('hidden');
}

function elegirComprobanteCobroDesdeModal(idComprobante) {
    document.getElementById('cobro-comprobante-venta').value = idComprobante;
    seleccionarComprobanteVentaCobro();
    cerrarModalComprobantesCobro();
}

// La orden de pedido elegida: el pago se imputa a ella (puede ser total o parcial, como la seña del pedido especial).
function seleccionarComprobanteVentaCobro() {
    const idPedido = parseInt(document.getElementById('cobro-comprobante-venta').value);
    const ficha = document.getElementById('ficha-cv-cobro');
    const inputMonto = document.getElementById('cobro-monto');
    const textoBoton = document.getElementById('btn-elegir-comprobante-cobro-texto');
    const notaSaldo = document.getElementById('nota-saldo-cobro');
    if (isNaN(idPedido)) {
        ficha.classList.add('hidden'); inputMonto.value = ''; inputMonto.disabled = true; comprobanteVentaSeleccionadoCobro = null;
        notaSaldo.classList.add('hidden');
        if (textoBoton) textoBoton.textContent = comprobantesClienteCobroActual.length ? 'Elegí la orden de pedido' : 'Elegí primero el cliente';
        return;
    }
    const p = listaPedidos.find(x => x.id === idPedido);
    comprobanteVentaSeleccionadoCobro = p;
    const total = calcularTotalOrdenPedido(p);
    const yaCobrado = totalCobradoPedido(p.id);
    const saldoPendiente = saldoPedido(p);
    const especial = tipoPedidoTexto(p) === 'Pedido especial';
    const sena = especial && yaCobrado < total * 0.5 ? Math.round(total * 0.5 - yaCobrado) : 0;
    if (textoBoton) textoBoton.textContent = `${formatearIdentificador("PED", p.id)} - saldo $ ${saldoPendiente.toLocaleString()}`;
    const cv = obtenerComprobanteVentaPorPedido(p.id);
    ficha.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            <p><b class="text-slate-700">Fecha del pedido:</b> ${new Date((p.fechaPedido || p.fecha) + 'T00:00:00').toLocaleDateString('es-AR')}</p>
            <p><b class="text-slate-700">Tipo de pedido:</b> ${tipoPedidoTexto(p)} · ${p.estado}</p>
            <p><b class="text-slate-700">Cuenta corriente:</b> ${p.esCuentaCorriente ? 'Sí' : 'No'}</p>
            <p><b class="text-slate-700">Comprobante de venta:</b> ${cv && !cv.es_anulado ? formatearIdentificador("CV", String(cv.id_comprobante_venta_cliente).padStart(4, '0')) : '-'}</p>
            <p><b class="text-slate-700">Total de la orden:</b> $ ${total.toLocaleString()}</p>
            <p><b class="text-slate-700">Ya cobrado:</b> $ ${yaCobrado.toLocaleString()}</p>
        </div>`;
    ficha.classList.remove('hidden');
    inputMonto.disabled = false;
    inputMonto.max = saldoPendiente;
    inputMonto.value = sena || saldoPendiente;
    document.getElementById('cobro-condicion').value = sena ? 'Seña' : (p.esCuentaCorriente ? 'Cuenta corriente' : 'Contado');
    notaSaldo.textContent = sena
        ? `Pedido especial: seña del 50% pendiente ($ ${sena.toLocaleString()}). Al cobrarla, la orden pasa a "Confirmada". Saldo total: $ ${saldoPendiente.toLocaleString()}.`
        : `Saldo pendiente: $ ${saldoPendiente.toLocaleString()}. Podés registrar un pago parcial.`;
    notaSaldo.classList.remove('hidden');
}

// Precarga cliente y orden de pedido cuando se llega desde Ventas (listado de pedidos o de comprobantes de venta).
function registrarCobroDesdePedido(idPedido) {
    const p = listaPedidos.find(x => x.id === idPedido);
    if (!p || saldoPedido(p) <= 0) return;
    resetFormularioCobro();
    elegirClienteCobro(listaClientes.indexOf(p.clienteObj));
    document.getElementById('cobro-comprobante-venta').value = idPedido;
    seleccionarComprobanteVentaCobro();
    mostrarSubvistaCobranzas('registrar-cobro');
    if (window.location.hash !== '#registrar-cobro') window.location.hash = 'registrar-cobro';
}

let cobroPendienteDeConfirmar = null;

// Valida el formulario y pide una última confirmación (modal) antes de emitir el comprobante de pago.
function procesarCobroYComprobante() {
    const idMedioPago = parseInt(document.getElementById('cobro-medio').value);
    const condicionPago = document.getElementById('cobro-condicion').value;
    const monto = parseFloat(document.getElementById('cobro-monto').value) || 0;
    const fechaPago = document.getElementById('cobro-fecha').value;
    const horaPago = document.getElementById('cobro-hora').value;
    const observaciones = document.getElementById('cobro-observaciones').value.trim();

    if (!clienteSeleccionadoCobro) return alert('Buscá y seleccioná el cliente.');
    if (!comprobanteVentaSeleccionadoCobro) return alert('Seleccioná la orden de pedido a la que se imputa el pago.');
    if (!idMedioPago) return alert('Seleccioná el medio de pago.');
    if (!condicionPago) return alert('Seleccioná la condición de pago.');
    if (!fechaPago) return alert('Seleccioná la fecha de pago.');
    if (!horaPago) return alert('Seleccioná la hora de pago.');
    // (E-1) Importe inválido: mayor a cero y sin superar el saldo pendiente de la orden.
    const saldoPendiente = saldoPedido(comprobanteVentaSeleccionadoCobro);
    if (monto <= 0) return alert('Ingresá un importe mayor a cero.');
    if (monto > saldoPendiente) return alert(`El importe no puede superar el saldo pendiente de la orden ($ ${saldoPendiente.toLocaleString()}).`);

    cobroPendienteDeConfirmar = { pedido: comprobanteVentaSeleccionadoCobro, idMedioPago, condicionPago, importe: monto, observaciones, fechaPago, horaPago, empleado: usuarioInternoActual.nombre };
    const fila = (etiqueta, valor) => `<p class="flex justify-between gap-3"><span class="text-slate-500">${etiqueta}</span><span class="font-medium text-slate-800 text-right">${valor}</span></p>`;
    document.getElementById('resumen-confirmar-cobro').innerHTML = [
        fila('Cliente', clienteSeleccionadoCobro.nombreMostrado),
        fila('Orden de pedido', formatearIdentificador("PED", comprobanteVentaSeleccionadoCobro.id)),
        fila('Condición de pago', condicionPago),
        fila('Medio de pago', nombreMedioPago(idMedioPago)),
        fila('Fecha', `${new Date(fechaPago + 'T00:00:00').toLocaleDateString('es-AR')} ${horaPago}`),
        `<div class="flex justify-between gap-3 pt-2 border-t border-slate-200"><span class="text-slate-500">Monto</span><span class="text-lg font-bold text-slate-900">$ ${monto.toLocaleString()}</span></div>`
    ].join('');
    document.getElementById('modal-confirmar-cobro').classList.remove('hidden');
    lucide.createIcons();
}

function cerrarModalConfirmarCobro() {
    cobroPendienteDeConfirmar = null;
    document.getElementById('modal-confirmar-cobro').classList.add('hidden');
}

function confirmarRegistroCobro() {
    if (!cobroPendienteDeConfirmar) return;
    const pedido = cobroPendienteDeConfirmar.pedido;
    const comprobantePago = registrarComprobantePago(cobroPendienteDeConfirmar);
    cerrarModalConfirmarCobro();
    guardarDatos();
    // Emitir comprobante de pago (extensión): siempre a mayoristas y en pedidos especiales; a particulares, si lo piden.
    const emiteSiempre = pedido.clienteObj?.tipo_cliente === 'Mayorista' || tipoPedidoTexto(pedido) === 'Pedido especial';
    if (emiteSiempre || confirm('Pago registrado. ¿El cliente solicita el comprobante de pago?')) {
        origenComprobantePago = 'registrar-cobro';
        mostrarComprobantePago(comprobantePago.id_comprobante_pago_cliente);
    } else {
        resetFormularioCobro();
        volverAPagos();
    }
}

// ==========================================
// PAGOS (Comprobantes de Pago)
// ==========================================
let ordenPagosCampo = null;
let ordenPagosDireccion = null;
let filtroPagosMedioSeleccionado = '';
let filtroPagosEstadoSeleccionado = '';
let filtroPagosTipoDocSeleccionado = '';
let filtroPagosTipoClienteSeleccionado = '';
let filtroPagosTipoPedidoSeleccionado = '';
let filtroPagosCondicionSeleccionado = '';

function renderizarTablaPagos() {
    const tbody = document.getElementById('tabla-pagos');
    tbody.innerHTML = '';

    document.getElementById('kpi-pagos-total').innerText = listaComprobantesPago.length;
    document.getElementById('kpi-pagos-vigentes').innerText = listaComprobantesPago.filter(cp => !cp.es_anulado).length;
    document.getElementById('kpi-pagos-anulados').innerText = listaComprobantesPago.filter(cp => cp.es_anulado).length;
    actualizarTarjetasMonto();

    const terminoNum = normalizarTexto(document.getElementById('buscar-num-pago')?.value || '').trim();
    const terminoVenta = normalizarTexto(document.getElementById('buscar-venta-pago')?.value || '').trim();
    const terminoCliente = normalizarTexto(document.getElementById('buscar-cliente-pago')?.value || '').trim();
    const terminoDocumento = normalizarTexto(document.getElementById('buscar-documento-pago')?.value || '').trim();
    const fechaPagoExacta = document.getElementById('buscar-fecha-pago')?.value || '';
    const montoDesde = document.getElementById('buscar-monto-desde-pago')?.value || '';
    const montoHasta = document.getElementById('buscar-monto-hasta-pago')?.value || '';

    let filtrados = listaComprobantesPago.filter(cp => {
        const cliente = cp.clienteObj ? cp.clienteObj.nombreMostrado : (cp.cliente || '');
        const documento = cp.clienteObj ? cp.clienteObj.numero_documento : '';
        const tipoDocumento = cp.clienteObj ? cp.clienteObj.tipo_documento : '';
        const tipoCliente = cp.clienteObj ? cp.clienteObj.tipo_cliente : '';
        const estado = cp.es_anulado ? 'Anulado' : 'Vigente';
        return (!terminoNum || String(cp.id_comprobante_pago_cliente).includes(terminoNum)) &&
            (!terminoVenta || String(cp.id_orden_pedido_cliente).includes(terminoVenta)) &&
            (!terminoCliente || normalizarTexto(cliente).includes(terminoCliente)) &&
            (!terminoDocumento || normalizarTexto(documento).includes(terminoDocumento)) &&
            (!filtroPagosTipoDocSeleccionado || tipoDocumento === filtroPagosTipoDocSeleccionado) &&
            (!filtroPagosTipoClienteSeleccionado || tipoCliente === filtroPagosTipoClienteSeleccionado) &&
            (!filtroPagosTipoPedidoSeleccionado || tipoPedidoTexto(cp) === filtroPagosTipoPedidoSeleccionado) &&
            (!filtroPagosCondicionSeleccionado || cp.condicion_pago === filtroPagosCondicionSeleccionado) &&
            (!filtroPagosMedioSeleccionado || String(cp.id_medio_pago) === filtroPagosMedioSeleccionado) &&
            (!filtroPagosEstadoSeleccionado || estado === filtroPagosEstadoSeleccionado) &&
            coincideFechaExacta(fechaPagoExacta, cp.fecha_pago) &&
            coincideRangoMonto(montoDesde, montoHasta, cp.importe);
    });

    if (ordenPagosCampo && ordenPagosDireccion) {
        filtrados.sort((a, b) => {
            const va = (a.clienteObj ? a.clienteObj.nombreMostrado : (a.cliente || '')) || '';
            const vb = (b.clienteObj ? b.clienteObj.nombreMostrado : (b.cliente || '')) || '';
            const cmp = va.localeCompare(vb, 'es');
            return ordenPagosDireccion === 'asc' ? cmp : -cmp;
        });
    }
    actualizarIconosOrdenPagos();
    actualizarIconoFiltroMedioPago();
    actualizarIconoFiltroEstadoPagos();
    actualizarIconoFiltroTipoDocPagos();
    actualizarIconoFiltroTipoClientePagos();
    actualizarIconoFiltroTipoPedidoPagos();
    actualizarIconoFiltroCondicionPagos();

    if (!filtrados.length) {
        tbody.innerHTML = `<tr><td colspan="13" class="px-6 py-10 text-center text-slate-400 text-sm">No se encontraron pagos con ese criterio.</td></tr>`;
    }
    filtrados.forEach(cp => {
        const fechaFormateada = cp.fecha_pago ? new Date(cp.fecha_pago + 'T00:00:00').toLocaleDateString('es-AR') : '-';
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50';
        tr.innerHTML = `
            <td class="px-6 py-4 font-semibold text-slate-900">${formatearIdentificador("CP", String(cp.id_comprobante_pago_cliente).padStart(4, '0'))}</td>
            <td class="px-6 py-4 text-slate-500 whitespace-nowrap">${formatearIdentificador("PED", cp.id_orden_pedido_cliente)}</td>
            <td class="px-6 py-4">${cp.clienteObj ? cp.clienteObj.nombreMostrado : (cp.cliente || '-')}</td>
            <td class="px-6 py-4 text-slate-500">${cp.clienteObj ? cp.clienteObj.tipo_documento : '-'}</td>
            <td class="px-6 py-4 text-slate-500">${cp.clienteObj ? cp.clienteObj.numero_documento : '-'}</td>
            <td class="px-6 py-4">${cp.clienteObj ? badgeTipoCliente(cp.clienteObj.tipo_cliente) : '-'}</td>
            <td class="px-6 py-4">${badgeTipoPedido(cp)}</td>
            <td class="px-6 py-4 text-slate-500">${cp.condicion_pago || '-'}</td>
            <td class="px-6 py-4">${nombreMedioPago(cp.id_medio_pago)}</td>
            <td class="px-6 py-4 text-slate-500">${fechaFormateada}</td>
            <td class="px-6 py-4 text-right font-medium whitespace-nowrap">$ ${cp.importe.toLocaleString()}</td>
            <td class="px-6 py-4 text-center">${cp.es_anulado
                ? `<span class="px-2.5 py-1 bg-slate-200 text-slate-600 text-xs font-semibold rounded-full">Anulado</span>`
                : `<span class="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full">Vigente</span>`}</td>
            <td class="px-6 py-4">
                <div class="flex items-center justify-start gap-1.5">
                    <button onclick="verComprobantePago(${cp.id_comprobante_pago_cliente})" title="Ver comprobante" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"><i data-lucide="eye" class="w-4 h-4"></i></button>
                    ${!cp.es_anulado ? `<button onclick="anularComprobantePagoListado(${cp.id_comprobante_pago_cliente})" title="Anular comprobante" class="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"><i data-lucide="ban" class="w-4 h-4"></i></button>` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

function elegirFiltroTipoDocPagos(valor) {
    filtroPagosTipoDocSeleccionado = valor;
    document.getElementById('pop-tipo-doc-pago').classList.add('hidden');
    renderizarTablaPagos();
}
function actualizarIconoFiltroTipoDocPagos() {
    const boton = document.getElementById('btn-filtro-tipo-doc-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosTipoDocSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-doc-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosTipoDocSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosTipoDocSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosTipoDocSeleccionado);
    });
}

function elegirFiltroTipoClientePagos(valor) {
    filtroPagosTipoClienteSeleccionado = valor;
    document.getElementById('pop-tipo-cliente-pago').classList.add('hidden');
    renderizarTablaPagos();
}
function actualizarIconoFiltroTipoClientePagos() {
    const boton = document.getElementById('btn-filtro-tipo-cliente-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosTipoClienteSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-cliente-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosTipoClienteSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosTipoClienteSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosTipoClienteSeleccionado);
    });
}

function elegirFiltroTipoPedidoPagos(valor) {
    filtroPagosTipoPedidoSeleccionado = valor;
    document.getElementById('pop-tipo-pedido-pago').classList.add('hidden');
    renderizarTablaPagos();
}

function elegirFiltroCondicionPagos(valor) {
    filtroPagosCondicionSeleccionado = valor;
    document.getElementById('pop-condicion-pago').classList.add('hidden');
    renderizarTablaPagos();
}
function actualizarIconoFiltroCondicionPagos() {
    const boton = document.getElementById('btn-filtro-condicion-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosCondicionSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-condicion-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosCondicionSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosCondicionSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosCondicionSeleccionado);
    });
}
function actualizarIconoFiltroTipoPedidoPagos() {
    const boton = document.getElementById('btn-filtro-tipo-pedido-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosTipoPedidoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-tipo-pedido-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosTipoPedidoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosTipoPedidoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosTipoPedidoSeleccionado);
    });
}

// Anular un pago no afecta al pedido/venta: simplemente deja de contar en totalCobradoComprobanteVenta,
// por lo que el Comprobante de Venta asociado vuelve a figurar como "Pendiente" de cobro automáticamente.
function anularComprobantePagoListado(idComprobantePago) {
    const cp = listaComprobantesPago.find(c => c.id_comprobante_pago_cliente === idComprobantePago);
    if (!cp || cp.es_anulado) return;
    // Anular comprobante de pago de cliente: se registran la fecha y el motivo (E-2: el motivo es obligatorio).
    const motivo = (prompt(`Motivo de la anulación del comprobante ${formatearIdentificador("CP", String(idComprobantePago).padStart(4, '0'))}:`) || '').trim();
    if (!motivo) return alert('Ingresá el motivo de la anulación.');
    cp.es_anulado = true;
    cp.fecha_anulacion = new Date().toISOString().slice(0, 10);
    cp.motivo_anulacion = motivo;
    guardarDatos();
    renderizarTablaPagos();
}

function alternarOrdenPagos(campo) {
    if (ordenPagosCampo !== campo) { ordenPagosCampo = campo; ordenPagosDireccion = 'asc'; }
    else if (ordenPagosDireccion === 'asc') { ordenPagosDireccion = 'desc'; }
    else { ordenPagosCampo = null; ordenPagosDireccion = null; }
    renderizarTablaPagos();
}

function actualizarIconosOrdenPagos() {
    ['cliente'].forEach(campo => {
        const boton = document.getElementById(`btn-orden-${campo}-pago`);
        if (!boton) return;
        const activo = ordenPagosCampo === campo;
        const icono = activo && ordenPagosDireccion === 'asc' ? 'arrow-up' : activo && ordenPagosDireccion === 'desc' ? 'arrow-down' : 'arrow-up-down';
        boton.className = `normal-case transition ${activo ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
        boton.innerHTML = `<i data-lucide="${icono}" class="w-3.5 h-3.5"></i>`;
    });
}

function elegirFiltroMedioPago(valor) {
    filtroPagosMedioSeleccionado = valor;
    document.getElementById('pop-medio-pago').classList.add('hidden');
    renderizarTablaPagos();
}
function actualizarIconoFiltroMedioPago() {
    const boton = document.getElementById('btn-filtro-medio-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosMedioSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-medio-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosMedioSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosMedioSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosMedioSeleccionado);
    });
}

function elegirFiltroEstadoPagos(valor) {
    filtroPagosEstadoSeleccionado = valor;
    document.getElementById('pop-estado-pago').classList.add('hidden');
    renderizarTablaPagos();
}
function actualizarIconoFiltroEstadoPagos() {
    const boton = document.getElementById('btn-filtro-estado-pago');
    if (!boton) return;
    boton.className = `normal-case transition ${filtroPagosEstadoSeleccionado ? 'text-red-600' : 'text-slate-400 hover:text-slate-700'}`;
    document.querySelectorAll('.opcion-filtro-estado-pago').forEach(op => {
        op.classList.toggle('bg-red-50', op.dataset.valor === filtroPagosEstadoSeleccionado);
        op.classList.toggle('text-red-700', op.dataset.valor === filtroPagosEstadoSeleccionado);
        op.classList.toggle('font-medium', op.dataset.valor === filtroPagosEstadoSeleccionado);
    });
}

function volverAPagos() {
    renderizarTablaPagos();
    mostrarSubvistaCobranzas('pagos');
    if (window.location.hash !== '#pagos') window.location.hash = 'pagos';
}

function verComprobantePago(id) {
    origenComprobantePago = 'pagos';
    mostrarComprobantePago(id);
}

// ==========================================
// COMPROBANTE DE PAGO (vista impresa, compartida entre Registrar Cobro y Pagos)
// ==========================================
function mostrarComprobantePago(idComprobantePago) {
    const cp = listaComprobantesPago.find(c => c.id_comprobante_pago_cliente === idComprobantePago);
    if (!cp) return;
    // (E-1) Un pago anulado no se emite como comprobante: se muestra marcado como anulado, con la fecha y el motivo.
    const fechaEmisionCP = cp.fecha_emision ? new Date(cp.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const fechaPagoFormateada = cp.fecha_pago ? new Date(cp.fecha_pago + 'T00:00:00').toLocaleDateString('es-AR') : '-';

    document.getElementById('area-comprobante-pago').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4">
            <div class="text-xs text-slate-600 space-y-0.5">
                <p class="text-sm font-bold text-slate-900">${DATOS_EMPRESA.razonSocial}</p>
                <p>${DATOS_EMPRESA.domicilioComercial}</p>
                <p>Condición frente al IVA: ${DATOS_EMPRESA.condicionIva}</p>
                <p>CUIT: ${DATOS_EMPRESA.cuit}</p>
                <p>Fecha de inicio de actividades: ${DATOS_EMPRESA.fechaInicioActividades}</p>
            </div>
            <div class="text-xs text-slate-600 text-right space-y-0.5">
                <p class="text-sm font-bold text-slate-900">${formatearIdentificador("CP", String(cp.id_comprobante_pago_cliente).padStart(4, '0'))}</p>
                <p>Fecha de emisión: ${fechaEmisionCP}${cp.hora_emision ? ` - ${cp.hora_emision}` : ''}</p>
                <p>Fecha pago: ${fechaPagoFormateada} - ${cp.hora_pago || '-'}</p>
                <p>Responsable: ${cp.empleado || '-'}</p>
            </div>
        </div>
        ${tarjetaClienteHTML(cp.clienteObj, cp.cliente, [
            `<b class="text-slate-700">Condición pago:</b> ${cp.condicion_pago}`,
            `<b class="text-slate-700">Medio pago:</b> ${nombreMedioPago(cp.id_medio_pago)}`
        ])}
        ${cp.es_anulado ? `<p class="text-xs"><span class="inline-block px-2.5 py-1 bg-slate-200 text-slate-600 font-semibold rounded-full">Anulado</span> ${cp.fecha_anulacion ? new Date(cp.fecha_anulacion + 'T00:00:00').toLocaleDateString('es-AR') : ''}${cp.motivo_anulacion ? ` · Motivo: ${cp.motivo_anulacion}` : ''}</p>` : ''}
        <div class="text-xs text-slate-500">
            Orden de pedido: ${formatearIdentificador("PED", cp.id_orden_pedido_cliente)}
        </div>
        ${cp.observaciones ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${cp.observaciones}</p>` : ''}
        <div class="border-t border-slate-200 pt-4 text-right">
            <p class="text-lg font-bold text-slate-900">Importe: $ ${cp.importe.toLocaleString()}</p>
        </div>
    `;
    mostrarSubvistaCobranzas('comprobante-pago');
    lucide.createIcons();
}

function volverDesdeComprobantePago() {
    if (origenComprobantePago === 'pagos') {
        volverAPagos();
    } else {
        mostrarSubvistaCobranzas('registrar-cobro');
        if (window.location.hash !== '#registrar-cobro') window.location.hash = 'registrar-cobro';
    }
}

// ==========================================
// REPORTE DE CAJA (reemplaza al antiguo "Cierre de caja" - se recalcula en vivo, sin resetear nada)
// ==========================================
// ==========================================
// REALIZAR CIERRE DE CAJA (se calcula y se muestra; no se guarda)
// ==========================================
function irAReporteCaja() {
    const input = document.getElementById('cierre-caja-fecha');
    if (!input.value) input.value = new Date().toISOString().slice(0, 10);
    renderizarCierreCaja();
    mostrarSubvistaCobranzas('reporte-caja');
    if (window.location.hash !== '#reporte-caja') history.replaceState(null, '', '#reporte-caja');
}

function imprimirCierreCaja() {
    const input = document.getElementById('cierre-caja-fecha');
    if (!input.value) input.value = new Date().toISOString().slice(0, 10);
    renderizarCierreCaja();
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}

function renderizarCierreCaja() {
    const fecha = document.getElementById('cierre-caja-fecha').value || new Date().toISOString().slice(0, 10);
    const totales = totalesCobradosPorMedio(fecha);
    const totalGeneral = totales.reduce((acc, t) => acc + t.total, 0);
    const cobrosDelDia = listaComprobantesPago.filter(cp => !cp.es_anulado && cp.fecha_pago === fecha)
        .sort((a, b) => String(a.hora_pago || '').localeCompare(String(b.hora_pago || '')));
    const generado = new Date();
    document.getElementById('reporte-caja-fecha').innerText = `Fecha: ${new Date(fecha + 'T00:00:00').toLocaleDateString('es-AR')}`;
    document.getElementById('reporte-caja-responsable').innerText = `Responsable: ${usuarioInternoActual?.nombre || 'No identificado'}${usuarioInternoActual?.rol ? ` (${usuarioInternoActual.rol})` : ''}`;
    document.getElementById('reporte-caja-generado').innerText = `Generado: ${generado.toLocaleDateString('es-AR')} ${generado.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
    document.getElementById('reporte-caja-body').innerHTML = totales.map(t => `
        <tr><td class="py-2">${t.medio}</td><td class="py-2 text-right">$ ${t.total.toLocaleString()}</td></tr>
    `).join('');
    document.getElementById('reporte-caja-movimientos').innerHTML = cobrosDelDia.length ? cobrosDelDia.map(cp => `
        <tr><td class="py-2">${formatearIdentificador('CP', String(cp.id_comprobante_pago_cliente).padStart(4, '0'))}</td><td class="py-2">${cp.hora_pago || '-'}</td><td class="py-2">${formatearIdentificador('PED', cp.id_orden_pedido_cliente)}</td><td class="py-2">${cp.cliente || '-'}</td><td class="py-2">${nombreMedioPago(cp.id_medio_pago)}</td><td class="py-2">${cp.empleado || '-'}</td><td class="py-2 text-right">$ ${Number(cp.importe || 0).toLocaleString()}</td></tr>
    `).join('') : '<tr><td colspan="7" class="py-3 text-center text-slate-400">No hay movimientos de cobro para esta fecha.</td></tr>';
    document.getElementById('reporte-caja-total').innerText = `$ ${totalGeneral.toLocaleString()}`;
    // (E-1) Sin cobros en la fecha.
    document.getElementById('cierre-caja-sin-cobros').classList.toggle('hidden', totalGeneral > 0);
    // Comparación con las órdenes de pedido registradas en la fecha.
    const pedidosDelDia = listaPedidos.filter(p => p.fecha === fecha && p.estado !== 'Cancelada' && !p.esDonacion);
    document.getElementById('cierre-caja-pedidos').innerHTML = pedidosDelDia.length ? pedidosDelDia.map(p => {
        const total = calcularTotalOrdenPedido(p);
        const cobrado = cobrosDelDia.filter(cp => Number(cp.id_orden_pedido_cliente) === p.id).reduce((a, cp) => a + cp.importe, 0);
        const diferencia = total - cobrado;
        return `<tr><td class="py-2">${formatearIdentificador('PED', p.id)}</td><td class="py-2">${p.clienteObj ? p.clienteObj.nombreMostrado : p.cliente}${p.esCuentaCorriente ? ' <span class="text-slate-400">(cta. cte.)</span>' : ''}</td><td class="py-2 text-right">$ ${total.toLocaleString()}</td><td class="py-2 text-right">$ ${cobrado.toLocaleString()}</td><td class="py-2 text-right ${diferencia && !p.esCuentaCorriente ? 'text-red-600 font-semibold' : 'text-slate-500'}">$ ${diferencia.toLocaleString()}</td></tr>`;
    }).join('') : '<tr><td colspan="5" class="py-3 text-center text-slate-400">No hay órdenes de pedido registradas en la fecha.</td></tr>';
    const totalPedidos = pedidosDelDia.reduce((a, p) => a + calcularTotalOrdenPedido(p), 0);
    const contadoSinCobrar = pedidosDelDia.filter(p => !p.esCuentaCorriente).reduce((a, p) => a + Math.max(0, calcularTotalOrdenPedido(p) - cobrosDelDia.filter(cp => Number(cp.id_orden_pedido_cliente) === p.id).reduce((x, cp) => x + cp.importe, 0)), 0);
    document.getElementById('cierre-caja-resumen').innerHTML = `Registrado en órdenes del día: <b>$ ${totalPedidos.toLocaleString()}</b> · Recaudado: <b>$ ${totalGeneral.toLocaleString()}</b> · Diferencia en ventas de contado sin cobrar: <b class="${contadoSinCobrar ? 'text-red-600' : ''}">$ ${contadoSinCobrar.toLocaleString()}</b>. Si se detecta un error de cobro, anulá el pago y registrá el cobro correcto.`;
}

// ==========================================
// CONSULTAR CUENTA CORRIENTE DE CLIENTE y EMITIR RESUMEN DE DEUDA
// ==========================================
function prepararCuentaCorriente() {
    const select = document.getElementById('cc-cliente');
    const valor = select.value;
    select.innerHTML = '<option value="">Elegí el cliente</option>' + listaClientes.map((c, i) => `<option value="${i}">${c.nombreMostrado}${c.tiene_cuenta_corriente ? '' : ' (sin cuenta corriente)'}</option>`).join('');
    select.value = valor;
    if (!document.getElementById('cc-mes-resumen').value) document.getElementById('cc-mes-resumen').value = new Date().toISOString().slice(0, 7);
    renderizarCuentaCorriente();
}

function renderizarCuentaCorriente() {
    const cliente = listaClientes[Number(document.getElementById('cc-cliente').value)];
    const resumen = document.getElementById('cc-resumen'), tbody = document.getElementById('cc-tabla'), aviso = document.getElementById('cc-aviso');
    if (!cliente || document.getElementById('cc-cliente').value === '') { resumen.innerHTML = ''; tbody.innerHTML = '<tr><td colspan="7" class="px-5 py-8 text-center text-slate-400">Elegí un cliente.</td></tr>'; aviso.textContent = ''; return; }
    const desde = document.getElementById('cc-desde').value, hasta = document.getElementById('cc-hasta').value, filtro = document.getElementById('cc-filtro').value;
    // (E-1) Cliente sin cuenta corriente: se muestra solo el historial de sus pedidos y pagos.
    const pedidos = listaPedidos.filter(p => mismoCliente(p.clienteObj, cliente) && !p.esDonacion && (cliente.tiene_cuenta_corriente ? p.esCuentaCorriente : true))
        .filter(p => coincideRangoFecha(desde, hasta, p.fecha))
        .filter(p => filtro === 'todos' || (filtro === 'pendientes' ? saldoPedido(p) > 0 : (saldoPedido(p) <= 0 && p.estado !== 'Cancelada')))
        .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
    aviso.textContent = cliente.tiene_cuenta_corriente ? '' : 'El cliente no tiene cuenta corriente habilitada: se muestra el historial de sus pedidos y pagos.';
    const deuda = deudaCuentaCorrienteCliente(cliente);
    const credito = Math.max(0, Number(cliente.limite_credito || 0) - deuda);
    const tarjeta = (t, v, extra = '') => `<div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"><p class="text-xs text-slate-500">${t}</p><p class="text-xl font-bold text-slate-900 ${extra}">${v}</p></div>`;
    resumen.innerHTML = tarjeta('Límite de crédito', cliente.tiene_cuenta_corriente ? `$ ${Number(cliente.limite_credito || 0).toLocaleString()}` : 'No aplica')
        + tarjeta('Saldo total adeudado', `$ ${deuda.toLocaleString()}`, deuda ? 'text-red-600' : '')
        + tarjeta('Crédito disponible', cliente.tiene_cuenta_corriente ? `$ ${credito.toLocaleString()}` : 'No aplica');
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    // (E-2) Sin movimientos.
    tbody.innerHTML = pedidos.length ? pedidos.map(p => {
        const pagos = listaComprobantesPago.filter(cp => Number(cp.id_orden_pedido_cliente) === p.id);
        const pagado = totalCobradoPedido(p.id);
        return `<tr class="hover:bg-slate-50 align-top"><td class="px-5 py-3 font-semibold">${formatearIdentificador('PED', p.id)}</td><td class="px-5 py-3 text-slate-500">${fecha(p.fecha)}</td><td class="px-5 py-3"><span class="px-2 py-0.5 rounded-full text-xs ${COLOR_ESTADO_PEDIDO[p.estado] || ''}">${p.estado}</span></td>
            <td class="px-5 py-3 text-right">$ ${calcularTotalOrdenPedido(p).toLocaleString()}</td><td class="px-5 py-3 text-right">$ ${pagado.toLocaleString()}</td><td class="px-5 py-3 text-right font-semibold ${saldoPedido(p) ? 'text-red-600' : 'text-emerald-700'}">$ ${saldoPedido(p).toLocaleString()}</td>
            <td class="px-5 py-3 text-xs text-slate-600">${pagos.length ? pagos.map(cp => `<div class="${cp.es_anulado ? 'line-through text-slate-400' : ''}">${formatearIdentificador('CP', String(cp.id_comprobante_pago_cliente).padStart(4, '0'))} · ${fecha(cp.fecha_pago)} · ${nombreMedioPago(cp.id_medio_pago)} · $ ${cp.importe.toLocaleString()}${cp.es_anulado ? ' (anulado)' : ''}</div>`).join('') : '-'}</td></tr>`;
    }).join('') : '<tr><td colspan="7" class="px-5 py-8 text-center text-slate-400">No hay pedidos ni pagos para los filtros aplicados.</td></tr>';
    lucide.createIcons();
}

// Emitir resumen de deuda de cliente: pedidos del mes a cuenta corriente con saldo pendiente (se emite, no se guarda).
function emitirResumenDeuda() {
    const cliente = listaClientes[Number(document.getElementById('cc-cliente').value)];
    if (!cliente || document.getElementById('cc-cliente').value === '') return alert('Elegí el cliente.');
    if (!cliente.tiene_cuenta_corriente) return alert('El cliente no tiene cuenta corriente habilitada: no corresponde emitir el resumen.');
    const mes = document.getElementById('cc-mes-resumen').value;
    if (!mes) return alert('Elegí el mes del resumen.');
    const pedidos = pedidosCuentaCorrienteCliente(cliente).filter(p => (p.fecha || '').startsWith(mes) && saldoPedido(p) > 0);
    if (!pedidos.length) return alert('El cliente no tiene saldos pendientes en ese mes: la cuenta está al día.');
    const fecha = f => f ? new Date(f + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const total = pedidos.reduce((a, p) => a + saldoPedido(p), 0);
    document.getElementById('area-resumen-deuda').innerHTML = `
        <div class="flex justify-between items-start border-b border-slate-200 pb-4"><div><h1 class="text-2xl font-bold text-red-600">FÁBRICA DE PASTAS</h1><p class="text-xs text-slate-500">Resumen de deuda en cuenta corriente</p></div>
        <div class="text-right text-xs text-slate-500"><p><b class="text-slate-700">Cliente:</b> ${cliente.nombreMostrado}</p><p><b class="text-slate-700">Mes:</b> ${mes.split('-').reverse().join('/')}</p><p><b class="text-slate-700">Emitido:</b> ${new Date().toLocaleDateString('es-AR')}</p></div></div>
        ${pedidos.map(p => {
            const pagos = pagosVigentesDePedido(p.id);
            return `<div class="border border-slate-200 rounded-lg p-3 text-xs space-y-1"><p class="font-semibold text-slate-800">${formatearIdentificador('PED', p.id)} · ${fecha(p.fecha)} · total $ ${calcularTotalOrdenPedido(p).toLocaleString()}</p>
            <p class="text-slate-500">${p.detalle.map(i => `${i.cantidad} × ${i.nombre}`).join(', ')}</p>
            ${pagos.map(cp => `<p class="text-slate-600">Pago ${fecha(cp.fecha_pago)} · ${nombreMedioPago(cp.id_medio_pago)}: $ ${cp.importe.toLocaleString()}</p>`).join('')}
            <p class="text-right font-semibold">Saldo: $ ${saldoPedido(p).toLocaleString()}</p></div>`;
        }).join('')}
        <div class="border-t border-slate-200 pt-4 flex items-baseline gap-2"><span class="text-sm font-semibold text-slate-500">Deuda total:</span><span class="text-lg font-bold text-slate-900">$ ${total.toLocaleString()}</span></div>
        <p class="text-xs text-slate-400">Se adjunta en la última entrega del mes para saldarlo en la primera entrega del mes siguiente.</p>`;
    mostrarSubvistaCobranzas('resumen-deuda');
    lucide.createIcons();
}

// ==========================================
// ADMINISTRAR MEDIO DE PAGO (alta, modificación y baja lógica)
// ==========================================
let medioPagoEnEdicionId = null;
function resetFormularioMedioPago() {
    medioPagoEnEdicionId = null;
    document.getElementById('mp-nombre').value = '';
    document.getElementById('mp-activo').checked = true;
    document.getElementById('mp-titulo').textContent = 'Nuevo medio de pago';
}
function editarMedioPago(id) {
    const m = MEDIOS_PAGO.find(x => x.id === id);
    if (!m) return;
    medioPagoEnEdicionId = id;
    document.getElementById('mp-nombre').value = m.nombre;
    document.getElementById('mp-activo').checked = m.estado_activo !== false;
    document.getElementById('mp-titulo').textContent = `Modificar "${m.nombre}"`;
}
function guardarMedioPago() {
    const nombre = document.getElementById('mp-nombre').value.trim();
    const activo = document.getElementById('mp-activo').checked;
    if (!nombre) return alert('El nombre del medio de pago no puede estar vacío.');
    if (MEDIOS_PAGO.some(m => m.id !== medioPagoEnEdicionId && normalizarTexto(m.nombre) === normalizarTexto(nombre))) return alert('Ya existe un medio de pago con ese nombre.');
    if (medioPagoEnEdicionId) Object.assign(MEDIOS_PAGO.find(m => m.id === medioPagoEnEdicionId), { nombre, estado_activo: activo });
    else MEDIOS_PAGO.push({ id: Math.max(0, ...MEDIOS_PAGO.map(m => m.id)) + 1, nombre, estado_activo: activo });
    guardarDatos();
    resetFormularioMedioPago();
    renderizarTablaMediosPago();
    poblarMediosPagoCobro();
}
function cambiarEstadoMedioPago(id) {
    const m = MEDIOS_PAGO.find(x => x.id === id);
    if (!m) return;
    m.estado_activo = m.estado_activo === false;
    guardarDatos();
    renderizarTablaMediosPago();
    poblarMediosPagoCobro();
}
function renderizarTablaMediosPago() {
    document.getElementById('tabla-medios-pago').innerHTML = MEDIOS_PAGO.map(m => {
        const activo = m.estado_activo !== false;
        return `<tr class="hover:bg-slate-50"><td class="px-5 py-3 font-medium">${m.nombre}</td><td class="px-5 py-3"><span class="px-2 py-0.5 rounded-full text-xs ${activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${activo ? 'Activo' : 'Inactivo'}</span></td><td class="px-5 py-3 text-slate-500">${listaComprobantesPago.filter(cp => cp.id_medio_pago === m.id).length}</td>
        <td class="px-4 py-3 text-center whitespace-nowrap"><button onclick="editarMedioPago(${m.id})" title="Modificar" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><i data-lucide="pencil" class="w-4 h-4"></i></button><button onclick="cambiarEstadoMedioPago(${m.id})" title="${activo ? 'Marcar como inactivo' : 'Activar'}" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><i data-lucide="${activo ? 'power-off' : 'power'}" class="w-4 h-4"></i></button></td></tr>`;
    }).join('');
    lucide.createIcons();
}
// Solo los medios de pago activos se ofrecen al registrar un pago.
function poblarMediosPagoCobro() {
    const select = document.getElementById('cobro-medio');
    if (!select) return;
    const valor = select.value;
    select.innerHTML = '<option value="" disabled selected>Elegí un medio de pago</option>' + MEDIOS_PAGO.filter(m => m.estado_activo !== false).map(m => `<option value="${m.id}">${m.nombre}</option>`).join('');
    if ([...select.options].some(o => o.value === valor)) select.value = valor;
}

function initPaginaCobranzas() {
    poblarMediosPagoCobro();
    irASubvistaDesdeHashCobranzas();
    window.addEventListener('hashchange', irASubvistaDesdeHashCobranzas);
}
