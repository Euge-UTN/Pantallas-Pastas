// ==========================================
// FÁBRICA DE PASTAS - CAPA DE DATOS COMPARTIDA
// Clases del dominio, datos semilla y persistencia en sessionStorage (dura
// solo mientras el navegador esté abierto; lo cargado en una prueba no debe
// acumularse para siempre). Este archivo se incluye en todas las páginas del
// panel interno para que lo cargado en una pantalla (ej. un cliente nuevo)
// esté disponible de inmediato en las demás (ej. el selector de cliente en Ventas).
// ==========================================

function formatearIdentificador(prefijo, valor) {
    const numero = String(valor ?? '').replace(/\D/g, '');
    return `${prefijo}-${numero.padStart(4, '0')}`;
}

// Normaliza texto para búsquedas insensibles a mayúsculas y acentos (ej: "gomez" encuentra "Gómez").
function normalizarTexto(valor) {
    return (valor || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Estado visual de un Presupuesto de Cliente: "Vencido" es una etiqueta calculada (no se guarda en el objeto),
// solo cambia cómo se ve - un presupuesto Pendiente vencido se sigue pudiendo editar, generar pedido o anular igual.
function estadoPresupuesto(pr) {
    if (pr.estado === 'Pendiente' && pr.fecha_vencimiento && pr.fecha_vencimiento < new Date().toISOString().slice(0, 10)) return 'Vencido';
    return pr.estado;
}

// Filtro de fecha exacta: compara el valor de un <input type="date"> (vacío = sin filtro) contra un campo 'YYYY-MM-DD'.
function coincideFechaExacta(valorInputDate, fechaCampo) {
    return !valorInputDate || valorInputDate === fechaCampo;
}

// Filtro de rango de montos: los inputs Desde/Hasta son opcionales e independientes entre sí.
function coincideRangoMonto(desde, hasta, monto) {
    const d = parseFloat(desde);
    const h = parseFloat(hasta);
    if (!isNaN(d) && monto < d) return false;
    if (!isNaN(h) && monto > h) return false;
    return true;
}

// Filtro de rango de fechas: los inputs Desde/Hasta (type="date", formato YYYY-MM-DD) son opcionales e
// independientes entre sí; la comparación de strings ISO funciona igual que una comparación numérica.
function coincideRangoFecha(desde, hasta, fechaCampo) {
    if (!fechaCampo) return !desde && !hasta;
    if (desde && fechaCampo < desde) return false;
    if (hasta && fechaCampo > hasta) return false;
    return true;
}

// ---------- Paginación de listados (5 registros por página) ----------
// Cada listado sigue renderizando todas sus filas; un MutationObserver sobre el <tbody> oculta las que no
// pertenecen a la página actual y dibuja los números de página debajo de la tabla. Si cambia la cantidad de
// filas (filtro, alta, baja) vuelve a la página 1; si no (ordenar, cambiar un estado) se queda en la actual.
const REGISTROS_POR_PAGINA = 5;
const TABLAS_PAGINADAS = [
    'tabla-presupuestos', 'tabla-pedidos-registrados', 'tabla-comprobantes-venta', 'tabla-lista-clientes',
    'tabla-pagos', 'tabla-presupuestos-proveedor', 'tabla-ordenes-compra', 'tabla-remitos', 'tabla-lista-proveedores',
    'tabla-ordenes-produccion', 'tabla-productos', 'tabla-recetas', 'tabla-materias-primas', 'tabla-maquinaria',
    'tabla-ordenes-mantenimiento', 'tabla-lista-empleados', 'tabla-sistema'
];
const estadoPaginacion = {};

function paginarTabla(tbody) {
    const filas = [...tbody.rows];
    const estado = estadoPaginacion[tbody.id] || (estadoPaginacion[tbody.id] = { pagina: 1, total: -1 });
    if (filas.length !== estado.total) { estado.pagina = 1; estado.total = filas.length; }
    const totalPaginas = Math.max(1, Math.ceil(filas.length / REGISTROS_POR_PAGINA));
    estado.pagina = Math.min(estado.pagina, totalPaginas);

    filas.forEach((tr, i) => tr.classList.toggle('hidden', Math.floor(i / REGISTROS_POR_PAGINA) + 1 !== estado.pagina));

    let nav = document.getElementById(`paginacion-${tbody.id}`);
    if (!nav) {
        nav = document.createElement('nav');
        nav.id = `paginacion-${tbody.id}`;
        nav.className = 'no-print flex justify-center items-center gap-1.5 px-4 py-3 border-t border-slate-100';
        (tbody.closest('.overflow-x-auto') || tbody.closest('table')).insertAdjacentElement('afterend', nav);
    }
    nav.classList.toggle('hidden', totalPaginas <= 1);
    nav.innerHTML = totalPaginas <= 1 ? '' : Array.from({ length: totalPaginas }, (_, i) => i + 1).map(n => `
        <button type="button" onclick="irAPaginaTabla('${tbody.id}', ${n})" aria-label="Página ${n}"${n === estado.pagina ? ' aria-current="page"' : ''}
            class="min-w-[2rem] h-8 px-2 rounded-lg text-xs font-semibold transition ${n === estado.pagina ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100 border border-slate-200'}">${n}</button>`).join('');
}

function irAPaginaTabla(idTabla, pagina) {
    estadoPaginacion[idTabla].pagina = pagina;
    paginarTabla(document.getElementById(idTabla));
}

document.addEventListener('DOMContentLoaded', () => {
    TABLAS_PAGINADAS.forEach(id => {
        const tbody = document.getElementById(id);
        if (!tbody) return;
        new MutationObserver(() => paginarTabla(tbody)).observe(tbody, { childList: true });
        paginarTabla(tbody);
    });
});

// ---------- Tarjeta de montos con rango de fechas (dashboards) ----------
// <div data-tarjeta-monto="cobrado|empleados|compras" id="..."></div> se arma sola al cargar la página.
// "Desde"/"Hasta" filtran el monto y se muestra el desglose por medio de pago. En Compras el desglose es por
// condición de pago (las Órdenes de Compra no tienen medio de pago); en Empleados se suma el detalle por empleado.
const CONFIG_TARJETA_MONTO = {
    cobrado: { titulo: 'Monto Cobrado', icono: 'banknote', unidad: ['cobro', 'cobros'], desglose: 'Por medio de pago' },
    empleados: { titulo: 'Monto Cobrado por Empleados', icono: 'hand-coins', unidad: ['cobro', 'cobros'], desglose: 'Por medio de pago' },
    compras: { titulo: 'Monto Total Comprado', icono: 'shopping-basket', unidad: ['orden', 'órdenes'], desglose: 'Por condición de pago' }
};

function movimientosTarjetaMonto(modo, desde, hasta) {
    if (modo === 'compras') {
        return listaOrdenesCompra
            .filter(oc => oc.estado !== 'Cancelada' && coincideRangoFecha(desde, hasta, oc.fecha_emision))
            .map(oc => ({ monto: oc.total, grupo: oc.condicion_pago || 'Sin condición' }));
    }
    return listaComprobantesPago
        .filter(cp => !cp.es_anulado && coincideRangoFecha(desde, hasta, cp.fecha_pago))
        .map(cp => ({ monto: cp.importe, grupo: nombreMedioPago(cp.id_medio_pago), empleado: cp.empleado || 'Sin registrar' }));
}

function desgloseTarjetaMontoHTML(titulo, grupos, total) {
    return `
        <div>
            <p class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">${titulo}</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                ${grupos.map(([nombre, monto]) => {
                    const pct = total ? Math.round(monto / total * 100) : 0;
                    return `
                    <div class="bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <div class="flex items-baseline justify-between gap-2">
                            <span class="text-xs text-slate-600 truncate">${nombre}</span>
                            <span class="text-[11px] text-slate-400">${pct}%</span>
                        </div>
                        <p class="text-sm font-bold text-slate-900">$ ${monto.toLocaleString()}</p>
                        <div class="h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden"><div class="h-full bg-red-500 rounded-full" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('')}
            </div>
        </div>`;
}

function renderizarTarjetaMonto(cont) {
    const modo = cont.dataset.tarjetaMonto;
    const config = CONFIG_TARJETA_MONTO[modo];
    const desde = cont.querySelector('[data-desde]').value;
    const hasta = cont.querySelector('[data-hasta]').value;
    const movimientos = movimientosTarjetaMonto(modo, desde, hasta);
    const total = movimientos.reduce((acc, m) => acc + m.monto, 0);
    const sumarPor = (clave, nombresBase = []) => {
        const sumas = new Map(nombresBase.map(n => [n, 0]));
        movimientos.forEach(m => sumas.set(m[clave], (sumas.get(m[clave]) || 0) + m.monto));
        return [...sumas.entries()];
    };
    const fecha = f => new Date(f + 'T00:00:00').toLocaleDateString('es-AR');
    const rango = desde && hasta ? `del ${fecha(desde)} al ${fecha(hasta)}` : desde ? `desde el ${fecha(desde)}` : hasta ? `hasta el ${fecha(hasta)}` : 'todo el período';

    cont.querySelector('[data-total]').textContent = `$ ${total.toLocaleString()}`;
    cont.querySelector('[data-resumen]').textContent = `${movimientos.length} ${config.unidad[movimientos.length === 1 ? 0 : 1]} · ${rango}`;
    const gruposBase = modo === 'compras' ? ['Contado', 'Cuenta Corriente'] : MEDIOS_PAGO.map(m => m.nombre);
    cont.querySelector('[data-desglose]').innerHTML =
        desgloseTarjetaMontoHTML(config.desglose, sumarPor('grupo', gruposBase), total) +
        (modo === 'empleados' ? desgloseTarjetaMontoHTML('Por empleado', sumarPor('empleado').sort((a, b) => b[1] - a[1]), total) : '');
}

function montarTarjetaMonto(cont) {
    const config = CONFIG_TARJETA_MONTO[cont.dataset.tarjetaMonto];
    cont.classList.add(...'bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4'.split(' '));
    cont.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3">
                <div class="p-2.5 bg-red-100 text-red-600 rounded-lg"><i data-lucide="${config.icono}" class="w-5 h-5"></i></div>
                <div>
                    <p class="text-xs text-slate-500">${config.titulo}</p>
                    <p data-total class="text-2xl font-bold text-slate-900">$ 0</p>
                    <p data-resumen class="text-[11px] text-slate-400"></p>
                </div>
            </div>
            <div class="flex flex-wrap items-end gap-2 text-xs">
                <label class="text-slate-500">Desde:<input type="date" data-desde class="block mt-0.5 border border-slate-300 rounded-lg px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-red-500"></label>
                <label class="text-slate-500">Hasta:<input type="date" data-hasta class="block mt-0.5 border border-slate-300 rounded-lg px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-red-500"></label>
                <button type="button" data-limpiar title="Ver todo el período" class="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
        </div>
        <div data-desglose class="space-y-4"></div>`;
    cont.querySelectorAll('[data-desde], [data-hasta]').forEach(input => input.addEventListener('change', () => renderizarTarjetaMonto(cont)));
    cont.querySelector('[data-limpiar]').addEventListener('click', () => {
        cont.querySelector('[data-desde]').value = '';
        cont.querySelector('[data-hasta]').value = '';
        renderizarTarjetaMonto(cont);
    });
    renderizarTarjetaMonto(cont);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Para refrescar las tarjetas cuando cambian los datos sin recargar la página (ej. nuevo cobro u orden de compra).
function actualizarTarjetasMonto() {
    document.querySelectorAll('[data-tarjeta-monto]').forEach(cont => { if (cont.querySelector('[data-total]')) renderizarTarjetaMonto(cont); });
}

document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-tarjeta-monto]').forEach(montarTarjetaMonto));

// ---------- Teléfonos múltiples (botón "+" en Clientes, Proveedores y Empleados) ----------
// Agrega una fila de teléfono adicional al formulario identificado por "prefijo" (ej: 'cli', 'prov', 'emp').
function agregarCampoTelefono(prefijo) {
    const cont = document.getElementById(`${prefijo}-telefonos-wrap`);
    if (!cont) return;
    const fila = document.createElement('div');
    fila.className = 'flex gap-2 mt-2';
    fila.innerHTML = `
        <input type="text" class="telefono-adicional-${prefijo} w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none" placeholder="Otro teléfono">
        <button type="button" onclick="this.closest('div').remove()" title="Quitar teléfono" class="shrink-0 w-9 h-9 flex items-center justify-center bg-slate-100 hover:bg-red-100 text-slate-500 hover:text-red-600 rounded-lg transition"><i data-lucide="x" class="w-4 h-4"></i></button>`;
    cont.appendChild(fila);
    lucide.createIcons();
}

function obtenerTelefonosAdicionales(prefijo) {
    return [...document.querySelectorAll(`.telefono-adicional-${prefijo}`)].map(i => i.value.trim()).filter(Boolean);
}

function limpiarCamposTelefono(prefijo) {
    const cont = document.getElementById(`${prefijo}-telefonos-wrap`);
    if (!cont) return;
    [...cont.querySelectorAll(`.telefono-adicional-${prefijo}`)].forEach(i => i.closest('div').remove());
}

// Reconstruye las filas de teléfonos adicionales al abrir un formulario en modo edición.
function precargarTelefonosAdicionales(prefijo, telefonos) {
    limpiarCamposTelefono(prefijo);
    (telefonos || []).forEach(tel => {
        agregarCampoTelefono(prefijo);
        const inputs = document.querySelectorAll(`.telefono-adicional-${prefijo}`);
        inputs[inputs.length - 1].value = tel;
    });
}

// Muestra/oculta y marca como obligatorio el Límite de Crédito según si el cliente tiene cuenta corriente habilitada.
// Prefijo genérico para poder reusarla en cualquier formulario de alta de cliente (Clientes, el modal rápido de Ventas, etc.).
function actualizarVisibilidadLimiteCliente(prefijo = 'cli') {
    const tieneCtaCte = document.getElementById(`${prefijo}-cuenta-corriente`).checked;
    document.getElementById(`wrap-${prefijo}-limite`).classList.toggle('hidden', !tieneCtaCte);
    if (!tieneCtaCte) document.getElementById(`${prefijo}-limite`).value = 0;
    else if (!parseFloat(document.getElementById(`${prefijo}-limite`).value)) document.getElementById(`${prefijo}-limite`).value = 50000;
}

// Si el cliente es Mayorista, la Razón Social deja de ser opcional (se usa como nombreMostrado en toda facturación
// mayorista) y, a la inversa, Nombre/Apellido pasan a ser opcionales (muchos mayoristas se dan de alta solo con
// la razón social de la empresa, sin una persona de contacto puntual).
function actualizarVisibilidadRazonSocialCliente(prefijo = 'cli') {
    const select = document.getElementById(`${prefijo}-tipo-cliente`) || document.getElementById(`${prefijo}-tipo`);
    const esMayorista = select.value === 'Mayorista';

    const inputRazonSocial = document.getElementById(`${prefijo}-razon-social`);
    const marcadorRazonSocial = document.getElementById(`${prefijo}-razon-social-requerido`);
    inputRazonSocial.required = esMayorista;
    if (marcadorRazonSocial) marcadorRazonSocial.classList.toggle('hidden', !esMayorista);

    ['nombre', 'apellido'].forEach(campo => {
        const input = document.getElementById(`${prefijo}-${campo}`);
        const marcador = document.getElementById(`${prefijo}-${campo}-requerido`);
        if (!input) return;
        input.required = !esMayorista;
        if (marcador) marcador.classList.toggle('hidden', esMayorista);
    });
}

// Redondea una cantidad a un máximo de 2 decimales (sin ceros de relleno), usado en las grillas de materia
// prima y maquinaria de Producción para evitar números largos tras sumas/restas de stock.
function formatearCantidad(n) {
    return (Math.round((Number(n) || 0) * 100) / 100).toString();
}

// Badge con el teléfono principal + "+N" si hay adicionales, usado en las tablas de Clientes/Proveedores/Empleados.
function badgeTelefonos(persona) {
    const completos = persona.telefonosCompletos;
    if (!completos.length) return '-';
    if (completos.length === 1) return completos[0];
    return `${completos[0]} <span class="text-slate-400" title="${completos.slice(1).join(', ')}">+${completos.length - 1}</span>`;
}

// ---------- Popovers de búsqueda/filtro por columna y combos con búsqueda (Ventas, Cobranzas, Compras) ----------
// Se posicionan con position:fixed calculada por JS (no absolute) para que floten por encima de todo
// sin que el contenedor con scroll horizontal de la tabla les agregue una barra de scroll vertical.
function togglePopoverColumna(id) {
    document.querySelectorAll('.popover-columna').forEach(p => { if (p.id !== id) p.classList.add('hidden'); });
    const panel = document.getElementById(id);
    const abrir = panel.classList.contains('hidden');

    if (abrir) {
        const wrapper = panel.closest('.popover-trigger');
        const rect = wrapper.getBoundingClientRect();
        panel.style.position = 'fixed';
        panel.style.top = `${rect.bottom + 6}px`;
        panel.style.left = `${rect.left}px`;
        if (id.startsWith('combo-')) panel.style.width = `${rect.width}px`;
    }
    panel.classList.toggle('hidden');

    // Los combos con búsqueda (Cliente/Empleado/Producto) siempre reabren con el buscador vacío y la lista completa actualizada.
    if (abrir && id.startsWith('combo-')) {
        const input = panel.querySelector('input');
        if (input) {
            input.value = '';
            input.dispatchEvent(new Event('input'));
            input.focus();
        }
    }
}
document.addEventListener('click', (e) => {
    if (!e.target.closest('.popover-trigger')) {
        document.querySelectorAll('.popover-columna').forEach(p => p.classList.add('hidden'));
    }
});

// ---------- Modelo geográfico (Tablas del sistema: Provincia -> Localidad -> Calle -> Código Postal) ----------
class Provincia { constructor(id_provincia, nombre) { this.id_provincia = id_provincia; this.nombre = nombre; } }
class Localidad { constructor(id_localidad, nombre, id_provincia) { this.id_localidad = id_localidad; this.nombre = nombre; this.id_provincia = id_provincia; } }
// El código postal ya no es un atributo de la Calle: vive en la tabla Código_Postal (por calle y rango de alturas).
// `codigo_postal` queda como propiedad calculada para que los formularios y domicilios sigan leyéndolo igual.
class Calle {
    constructor(id_calle, nombre, id_localidad) { this.id_calle = id_calle; this.nombre = nombre; this.id_localidad = id_localidad; }
    get codigo_postal() { return codigoPostalDeCalle(this.id_calle); }
}
class CodigoPostal {
    constructor(id_codigo_postal, id_calle, codigo, altura_desde, altura_hasta) {
        this.id_codigo_postal = id_codigo_postal; this.id_calle = id_calle; this.codigo = codigo;
        this.altura_desde = altura_desde; this.altura_hasta = altura_hasta;
    }
}

// Código postal de una calle: el del tramo que contiene la altura (si se indica) o, si no, el primero cargado.
function codigoPostalDeCalle(id_calle, altura) {
    const tramos = dbCodigosPostales.filter(cp => cp.id_calle === id_calle);
    const h = parseInt(altura);
    const tramo = (!isNaN(h) && tramos.find(cp => h >= cp.altura_desde && h <= cp.altura_hasta)) || tramos[0];
    return tramo ? tramo.codigo : '';
}

// Arma un domicilio legible (calle, altura, localidad, provincia y CP) a partir de una calleObj + altura sueltas.
// Compartida entre Persona.direccionCompleta y cualquier domicilio "suelto" que no pertenezca a una Persona
// (ej. el domicilio de entrega propio de un Pedido, cuando difiere del domicilio registrado del cliente).
function direccionDesdeCalle(calleObj, altura, piso, departamento) {
    if (!calleObj) return altura || '-';
    const loc = dbLocalidades.find(l => l.id_localidad === calleObj.id_localidad);
    const prov = loc ? dbProvincias.find(p => p.id_provincia === loc.id_provincia) : null;
    const nomLoc = loc ? loc.nombre : '';
    const nomProv = prov ? prov.nombre : '';
    const codigo = codigoPostalDeCalle(calleObj.id_calle, altura) || calleObj.codigo_postal;
    const cp = codigo ? ` - CP ${codigo}` : '';
    const pisoDepto = [piso ? `piso ${piso}` : '', departamento ? `depto. ${departamento}` : ''].filter(Boolean).join(' ');
    return `${calleObj.nombre} ${altura || ''}${pisoDepto ? ' ' + pisoDepto : ''}, ${nomLoc} (${nomProv})${cp}`.trim();
}

const dbProvincias = [
    new Provincia(1, 'Buenos Aires'),
    new Provincia(2, 'Santa Fe'),
    new Provincia(3, 'Córdoba')
];
const dbLocalidades = [
    new Localidad(101, 'Trenque Lauquen', 1),
    new Localidad(102, 'La Plata', 1),
    new Localidad(103, 'Rosario', 2),
    new Localidad(104, 'Córdoba Capital', 3)
];
const dbCalles = [
    new Calle(1001, 'Av. Villegas', 101),
    new Calle(1002, 'Calle 9 de Julio', 101),
    new Calle(1003, 'Calle 7', 102),
    new Calle(1004, 'Av. Pellegrini', 103),
    new Calle(1005, 'Av. Colón', 104)
];
const dbCodigosPostales = [
    new CodigoPostal(1, 1001, '6400', 1, 9999),
    new CodigoPostal(2, 1002, '6400', 1, 9999),
    new CodigoPostal(3, 1003, '1900', 1, 9999),
    new CodigoPostal(4, 1004, '2000', 1, 9999),
    new CodigoPostal(5, 1005, '5000', 1, 9999)
];

// ---------- Tablas paramétricas del diagrama de clases (se administran en "Tablas del sistema") ----------
// Los registros que las usan guardan el nombre (ej. condicion_iva: 'Exento'); por eso al renombrar una fila
// se actualizan también los registros que la usaban (ver js/tablas.js).
const dbTiposIva = [
    { id_tipo_iva: 1, nombre_tipo_iva: 'Responsable Inscripto' }, { id_tipo_iva: 2, nombre_tipo_iva: 'Monotributo' },
    { id_tipo_iva: 3, nombre_tipo_iva: 'Exento' }, { id_tipo_iva: 4, nombre_tipo_iva: 'Consumidor Final' }
];
const dbTiposDocumento = [
    { id_tipo_documento: 1, tipo: 'DNI' }, { id_tipo_documento: 2, tipo: 'CUIT' }, { id_tipo_documento: 3, tipo: 'CUIL' }
];
const dbTiposCliente = [
    { id_tipo_cliente: 1, tipo_cliente: 'Minorista' }, { id_tipo_cliente: 2, tipo_cliente: 'Mayorista' }
];
// Tipo_Pedido: modalidades de la orden de pedido (CU "Registrar pedido de cliente"). La donación no es un tipo:
// es el atributo esDonacion de la orden.
const dbTiposPedido = [
    { id_tipo_pedido: 1, tipo: 'Venta de mostrador' }, { id_tipo_pedido: 2, tipo: 'Venta mayorista' }, { id_tipo_pedido: 3, tipo: 'Pedido especial' }
];
// Tipo_Presupuesto: pedidos especiales para eventos, cenas o fiestas.
const dbTiposPresupuesto = [
    { id_tipo_presupuesto: 1, tipo: 'Evento' }, { id_tipo_presupuesto: 2, tipo: 'Cena' }, { id_tipo_presupuesto: 3, tipo: 'Fiesta' }
];
const dbTiposMantenimiento = [
    { id_tipo_mantenimiento: 1, nombre_tipo: 'Preventivo' }, { id_tipo_mantenimiento: 2, nombre_tipo: 'Correctivo' }
];

// Llena un <select> con los nombres de una tabla paramétrica (value = nombre, que es lo que guardan los registros).
// Conserva la primera opción si es un "Elegí..." deshabilitado y el valor elegido si sigue existiendo.
const NOMBRES_TABLA_PARAMETRICA = {
    tiposIva: () => dbTiposIva.map(t => t.nombre_tipo_iva),
    tiposDocumento: () => dbTiposDocumento.map(t => t.tipo),
    tiposCliente: () => dbTiposCliente.map(t => t.tipo_cliente),
    tiposMantenimiento: () => dbTiposMantenimiento.map(t => t.nombre_tipo),
    tiposPedido: () => dbTiposPedido.map(t => t.tipo),
    tiposPresupuesto: () => dbTiposPresupuesto.map(t => t.tipo)
};
function poblarSelectParametrico(select) {
    const nombres = NOMBRES_TABLA_PARAMETRICA[select.dataset.tablaParametrica];
    if (!nombres) return;
    const valorPrevio = select.value;
    const placeholder = select.options[0] && select.options[0].disabled ? select.options[0].outerHTML : '';
    select.innerHTML = placeholder + nombres().map(n => `<option value="${n}">${n}</option>`).join('');
    if (nombres().includes(valorPrevio)) select.value = valorPrevio;
}
function poblarSelectsParametricos() {
    document.querySelectorAll('select[data-tabla-parametrica]').forEach(poblarSelectParametrico);
}

// ---------- Modelo de personas (Cliente / Proveedor / Empleado) ----------
// Piso y departamento del Domicilio (diagrama de clases): se leen y cargan igual en todos los formularios.
function leerPisoDepartamento(prefijo) {
    const valor = campo => (document.getElementById(`${prefijo}-${campo}`)?.value || '').trim();
    return { piso: valor('piso'), departamento: valor('departamento') };
}
function cargarPisoDepartamento(prefijo, origen = {}) {
    ['piso', 'departamento'].forEach(campo => {
        const input = document.getElementById(`${prefijo}-${campo}`);
        if (input) input.value = origen[campo] || '';
    });
}

// Puestos de los actores que ingresan al sistema con "Validar usuario".
const ROLES_CON_INGRESO = ['Administrador', 'Vendedor', 'Encargado de producción'];

class Persona {
    constructor(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, condicion_iva, telefonos_adicionales) {
        this.nombre = nombre;
        this.apellido = apellido || '';
        this.tipo_documento = tipo_documento || 'DNI';
        this.numero_documento = numero_documento;
        this.calleObj = calleObj;
        this.altura = altura;
        this.telefono = telefono;
        this.telefonos_adicionales = telefonos_adicionales || [];
        this.email = email;
        this.condicion_iva = condicion_iva || 'Consumidor Final';
    }

    get nombreCompleto() {
        return `${this.nombre} ${this.apellido}`.trim();
    }

    get telefonosCompletos() {
        return [this.telefono, ...this.telefonos_adicionales].filter(Boolean);
    }

    get documentoCompleto() {
        return `${this.tipo_documento} ${this.numero_documento || '-'}`;
    }

    get direccionCompleta() {
        return direccionDesdeCalle(this.calleObj, this.altura, this.piso, this.departamento);
    }
}

class Cliente extends Persona {
    constructor(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, condicion_iva, tipo_cliente, limite_credito, razon_social, fecha_alta, tiene_cuenta_corriente, telefonos_adicionales, usuario, contrasena) {
        super(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, condicion_iva, telefonos_adicionales);
        this.tipo_cliente = tipo_cliente;
        this.limite_credito = limite_credito;
        this.razon_social = razon_social || '';
        this.fecha_alta = fecha_alta || new Date().toISOString().slice(0, 10);
        this.tiene_cuenta_corriente = !!tiene_cuenta_corriente;
        this.usuario = usuario || '';
        this.contrasena = contrasena || '';
        this.porcentaje_bonificacion = 0;
    }

    get nombreMostrado() {
        return this.razon_social ? this.razon_social : this.nombreCompleto;
    }
}

class Proveedor extends Persona {
    constructor(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, condicion_iva, rubro, razon_social, fecha_alta, tiempo_entrega_estimado, estado_activo, telefonos_adicionales) {
        super(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, condicion_iva, telefonos_adicionales);
        this.rubro = rubro;
        this.razon_social = razon_social;
        this.fecha_alta = fecha_alta || new Date().toISOString().slice(0, 10);
        this.tiempo_entrega_estimado = tiempo_entrega_estimado || '';
        this.estado_activo = estado_activo === undefined ? true : !!estado_activo;
    }

    get nombreMostrado() {
        return this.razon_social || this.nombreCompleto;
    }
}

class Empleado extends Persona {
    constructor(nombre, apellido, tipo_documento, numero_documento, fecha_nacimiento, calleObj, altura, telefono, email, legajo, cargo, fecha_ingreso, sueldo, fecha_alta, turno, telefonos_adicionales, estado_activo) {
        super(nombre, apellido, tipo_documento, numero_documento, calleObj, altura, telefono, email, 'Exento', telefonos_adicionales);
        this.fecha_nacimiento = fecha_nacimiento;
        this.legajo = legajo;
        this.cargo = cargo;
        this.fecha_ingreso = fecha_ingreso;
        this.sueldo = sueldo;
        this.fecha_alta = fecha_alta || fecha_ingreso;
        this.turno = turno || 'Mañana';
        this.estado_activo = estado_activo === undefined ? true : !!estado_activo;
    }
}

// ---------- Modelo de producción (Receta / Maquinaria) ----------
// Receta (diagrama de clases) + su detalle de ingredientes. Cada ingrediente guarda la materia prima y la cantidad
// para la tanda completa; además lleva `cantidad_por_kg` (= cantidad / rendimiento_kg), que es lo que usan las
// Órdenes de Producción para calcular la MP necesaria.
class Receta {
    constructor(id_receta, id_producto, nombre_receta, nombre_producto, cantidad_a_producir, version, estado_activa, procedimiento, rendimiento_kg, fecha_vencimiento) {
        this.id_receta = id_receta; this.id_producto = id_producto;
        this.nombre_receta = nombre_receta; this.nombre_producto = nombre_producto;
        this.cantidad_a_producir = cantidad_a_producir; this.version = version || 1;
        this.estado_activa = estado_activa === undefined ? true : !!estado_activa;
        this.procedimiento = procedimiento || ''; this.rendimiento_kg = rendimiento_kg;
        this.fecha_vencimiento = fecha_vencimiento || null;
    }
    // Insumos de la receta (tabla Detalle_Receta), con los datos que muestran las pantallas ya resueltos.
    get detalle() { return detallesDeReceta(this); }
}

// Detalle_Receta: clave compuesta (id_receta, id_materia_prima), es decir, una materia prima aparece una sola
// vez por receta. `cantidad` es para la tanda completa, expresada en id_unidad_medida.
class DetalleReceta {
    constructor(id_receta, id_materia_prima, id_unidad_medida, cantidad) {
        this.id_receta = id_receta; this.id_materia_prima = id_materia_prima;
        this.id_unidad_medida = id_unidad_medida; this.cantidad = cantidad;
    }
}

// cantidad_por_kg (cantidad / rendimiento_kg) no se guarda: se calcula, y es lo que usa la Orden de Producción
// para escalar la materia prima a la cantidad a fabricar.
function detallesDeReceta(receta) {
    return listaDetallesReceta.filter(d => d.id_receta === receta.id_receta).map(d => {
        const mp = listaMateriasPrimas.find(m => m.id_materia_prima === d.id_materia_prima);
        return {
            id_receta: d.id_receta, id_materia_prima: d.id_materia_prima, id_unidad_medida: d.id_unidad_medida, cantidad: d.cantidad,
            nombre: mp ? mp.nombre_materia_prima : '-',
            unidad: abreviaturaUnidadMedida(d.id_unidad_medida),
            cantidad_por_kg: receta.rendimiento_kg ? +(d.cantidad / receta.rendimiento_kg).toFixed(4) : 0
        };
    });
}

// "Kilogramo (Kg)" -> "kg"
function abreviaturaUnidadMedida(id_unidad_medida) {
    const nombre = nombreUnidadMedida(id_unidad_medida);
    return (nombre.match(/\(([^)]+)\)/) || [, nombre])[1].toLowerCase();
}

// ---------- Stock único de materia prima ----------
// El stock de MP es el stock_actual de cada Materia Prima (pantalla Materias Primas): lo suman los Remitos de
// compra y lo descuentan las Órdenes de Producción. Las recetas y órdenes guardan id_materia_prima; las guardadas
// con el formato anterior traen una clave ('harina', 'mp-7'...), que se traduce acá.
const ID_MATERIA_PRIMA_POR_CLAVE = { harina: 1, huevos: 2, ricotta: 3, mozzarella: 4, cajas: 5 };
function materiaPrimaDeItem(item) {
    const clave = item.clave_mp || '';
    const id = item.id_materia_prima ?? (clave.startsWith('mp-') ? parseInt(clave.slice(3)) : ID_MATERIA_PRIMA_POR_CLAVE[clave]);
    return listaMateriasPrimas.find(m => m.id_materia_prima === id) || null;
}

// ---------- Stock de productos terminados ----------
// Lo descuenta el Comprobante de Venta al emitirse (anularlo lo devuelve) y lo suma el cierre de una Orden de Producción.
function moverStockProductos(items, signo) {
    (items || []).forEach(i => {
        const producto = listaProductos.find(p => normalizarTexto(p.nombre) === normalizarTexto(i.nombre));
        if (producto) producto.stock_actual = +(producto.stock_actual + signo * i.cantidad).toFixed(3);
    });
}

class DetalleComprobanteDevolucionCliente {
    constructor(idComprobanteDevolucionCliente, idProducto, cantidad, seReincorporaAlStock, nombreProducto = '', tipo = '', subtipo = '') {
        this.idComprobanteDevolucionCliente = idComprobanteDevolucionCliente;
        this.idProducto = idProducto;
        this.cantidad = Number(cantidad) || 0;
        this.seReincorporaAlStock = !!seReincorporaAlStock;
        this.nombreProducto = nombreProducto || String(idProducto || '');
        this.tipo = tipo;
        this.subtipo = subtipo;
    }
}

class ComprobanteDevolucionCliente {
    constructor(idComprobanteDevolucionCliente, idOrdenPedidoCliente, idOrdenReposicionCliente, fechaEmision, horaEmision, fechaDevolucion, horaDevolucion, motivoDevolucion, idCliente, clienteObj, empleado, detalle = []) {
        this.idComprobanteDevolucionCliente = idComprobanteDevolucionCliente;
        this.idOrdenPedidoCliente = idOrdenPedidoCliente;
        this.idOrdenReposicionCliente = idOrdenReposicionCliente || 0;
        this.fechaEmision = fechaEmision;
        this.horaEmision = horaEmision;
        this.fechaDevolucion = fechaDevolucion;
        this.horaDevolucion = horaDevolucion;
        this.motivoDevolucion = motivoDevolucion;
        this.idCliente = idCliente;
        this.clienteObj = clienteObj || null;
        this.empleado = empleado || '';
        this.detalle = detalle;
    }
}

// Estados de la orden de reposición (ámbito OrdenReposicionCliente): Pendiente (sin stock, se entrega en la próxima
// jornada de producción) y Entregada.
const ESTADOS_ORDEN_REPOSICION_CLIENTE = ['Pendiente', 'Entregada'];
const COLOR_ESTADO_ORDEN_REPOSICION_CLIENTE = {
    'Pendiente': 'bg-amber-100 text-amber-800', 'Entregada': 'bg-emerald-100 text-emerald-800'
};
function nombreEstadoOrdenReposicion(idEstado) {
    return typeof idEstado === 'string' && ESTADOS_ORDEN_REPOSICION_CLIENTE.includes(idEstado)
        ? idEstado : ESTADOS_ORDEN_REPOSICION_CLIENTE[(Number(idEstado) || 1) - 1] || 'Pendiente';
}
function idEstadoOrdenReposicion(estado) {
    if (Number.isInteger(Number(estado)) && Number(estado) >= 1 && Number(estado) <= ESTADOS_ORDEN_REPOSICION_CLIENTE.length) return Number(estado);
    const indice = ESTADOS_ORDEN_REPOSICION_CLIENTE.indexOf(estado);
    return indice < 0 ? 1 : indice + 1;
}
class DetalleOrdenReposicionCliente {
    constructor(idOrdenReposicionCliente, idProducto, cantidad, nombreProducto = '') {
        this.idOrdenReposicionCliente = idOrdenReposicionCliente;
        this.idProducto = Number(idProducto) || idProducto;
        this.cantidad = Number(cantidad) || 0;
        this.nombreProducto = nombreProducto || '';
    }
}
class OrdenReposicionCliente {
    constructor(idOrdenReposicionCliente, idEmpleado, idEstado, fechaEmision, horaEmision, fechaReposicion, horaReposicion, observaciones, detalle = [], idComprobanteDevolucionCliente = 0, idCliente = '', stockDescontado = false, idOrdenPedidoCliente = 0) {
        this.idOrdenReposicionCliente = idOrdenReposicionCliente;
        this.idEmpleado = idEmpleado || '';
        this.idEstado = idEstadoOrdenReposicion(idEstado);
        this.fechaEmision = fechaEmision;
        this.horaEmision = horaEmision;
        this.fechaReposicion = fechaReposicion;
        this.horaReposicion = horaReposicion;
        this.observaciones = observaciones || '';
        this.detalle = detalle;
        this.idComprobanteDevolucionCliente = Number(idComprobanteDevolucionCliente) || 0;
        this.idCliente = idCliente || '';
        this.stockDescontado = !!stockDescontado;
        this.idOrdenPedidoCliente = Number(idOrdenPedidoCliente) || 0;
    }
}

// Modificar pedido de cliente: solo en "Pendiente" o "Confirmada"; en los pedidos mayoristas y especiales,
// con al menos 48 horas de antelación a la entrega.
const ESTADOS_PEDIDO_EDITABLES = ['Pendiente', 'Confirmada'];
function horasHastaEntregaPedido(pedido, ahora = new Date()) {
    const fecha = pedido.fechaEntregaEstimada || pedido.fechaEntrega;
    if (!fecha) return Infinity;
    return (new Date(`${fecha}T${pedido.horaEntregaEstimada || pedido.horaEntrega || '00:00'}`) - ahora) / 3600000;
}
function pedidoEsEditable(pedido) {
    if (!ESTADOS_PEDIDO_EDITABLES.includes(pedido.estado)) return false;
    const tipo = tipoPedidoTexto(pedido);
    return tipo === 'Venta de mostrador' || horasHastaEntregaPedido(pedido) >= 48;
}

// Marca: entidad compartida entre Maquinaria y Materia Prima (Marca_Maquinaria / Materia_Prima -> Marca del diagrama).
class Marca { constructor(id_marca, nombre) { this.id_marca = id_marca; this.nombre = nombre; } }
const dbMarcas = [
    { id_marca: 1, nombre: 'Imperia' }, { id_marca: 2, nombre: 'Audionvac' }, { id_marca: 3, nombre: 'Famiglia' }, { id_marca: 4, nombre: 'Reggiani' },
    { id_marca: 5, nombre: 'Molinos Cañuelas' }, { id_marca: 6, nombre: 'Avícola Sur' }, { id_marca: 7, nombre: 'Genérica' }
];
function nombreMarca(id_marca) {
    const m = dbMarcas.find(x => x.id_marca === id_marca);
    return m ? m.nombre : '-';
}

class Maquinaria {
    constructor(id_maquinaria, nombre, descripcion, fecha_adquisicion, id_unidad_tiempo, estado, id_marca, modelo) {
        this.id_maquinaria = id_maquinaria; this.nombre = nombre; this.descripcion = descripcion;
        this.fecha_adquisicion = fecha_adquisicion; this.id_unidad_tiempo = id_unidad_tiempo; this.estado = estado || 'Operativa';
        this.id_marca = id_marca || null; this.modelo = modelo || '';
    }
}

// ---------- Producción: catálogos de Producto y Materia Prima (propios del módulo, independientes de los
// catálogos simplificados que ya usan Ventas para vender y Compras/Producción para la lógica de stock) ----------
const dbUnidadesMedida = [
    { id_unidad_medida: 1, nombre: 'Kilogramo (Kg)' }, { id_unidad_medida: 2, nombre: 'Unidad (Un)' },
    { id_unidad_medida: 3, nombre: 'Docena (Dz)' }, { id_unidad_medida: 4, nombre: 'Litro (Lt)' }
];
function nombreUnidadMedida(id_unidad_medida) {
    const u = dbUnidadesMedida.find(x => x.id_unidad_medida === id_unidad_medida);
    return u ? u.nombre : '-';
}

// Tipo_Producto (Pasta, Salsa...) y Subtipo_Producto (Fresca, Seca...), con id_tipo_producto como clave foránea.
// `tipo` y `subtipo` quedan como propiedades calculadas: es el mismo vocabulario que ya usan Pedidos,
// Presupuestos y Comprobantes de Venta.
class TipoProducto { constructor(id_tipo_producto, nombre_tipo_producto) { this.id_tipo_producto = id_tipo_producto; this.nombre_tipo_producto = nombre_tipo_producto; } }
class SubtipoProducto {
    constructor(id_subtipo_producto, id_tipo_producto, nombre_subtipo_producto) {
        this.id_subtipo_producto = id_subtipo_producto; this.id_tipo_producto = id_tipo_producto; this.nombre_subtipo_producto = nombre_subtipo_producto;
    }
    get tipo() { const t = dbTiposProducto.find(x => x.id_tipo_producto === this.id_tipo_producto); return t ? t.nombre_tipo_producto : '-'; }
    get subtipo() { return this.nombre_subtipo_producto; }
}
const dbTiposProducto = [new TipoProducto(1, 'Pasta'), new TipoProducto(2, 'Salsa')];
const dbSubtiposProducto = [
    new SubtipoProducto(1, 1, 'Fresca'), new SubtipoProducto(2, 1, 'Seca'),
    new SubtipoProducto(3, 1, 'Rellena'), new SubtipoProducto(4, 2, 'Clásica')
];
function subtipoProducto(id_subtipo_producto) {
    return dbSubtiposProducto.find(x => x.id_subtipo_producto === id_subtipo_producto) || null;
}

class Producto {
    constructor(id_producto, id_subtipo_producto, id_unidad_medida, nombre, descripcion, precio_unitario, stock_actual, stock_minimo, estado_activo) {
        this.id_producto = id_producto; this.id_subtipo_producto = id_subtipo_producto; this.id_unidad_medida = id_unidad_medida;
        this.nombre = nombre; this.descripcion = descripcion || ''; this.precio_unitario = precio_unitario;
        this.stock_actual = stock_actual || 0; this.stock_minimo = stock_minimo || 0;
        this.estado_activo = estado_activo === undefined ? true : !!estado_activo;
    }
}

class MateriaPrima {
    constructor(id_materia_prima, id_unidad_medida, id_tipo_materia_prima, id_marca, nombre_materia_prima, descripcion, estado_activa, factor_conversion, stock_actual, stock_minimo, stock_maximo, tiene_vencimiento, fecha_vencimiento, precio_unitario) {
        this.id_materia_prima = id_materia_prima; this.id_unidad_medida = id_unidad_medida; this.id_tipo_materia_prima = id_tipo_materia_prima;
        this.id_marca = id_marca || null;
        this.nombre_materia_prima = nombre_materia_prima; this.descripcion = descripcion || '';
        this.estado_activa = estado_activa === undefined ? true : !!estado_activa;
        this.factor_conversion = factor_conversion || 1;
        this.stock_actual = stock_actual || 0; this.stock_minimo = stock_minimo || 0; this.stock_maximo = stock_maximo || 0;
        this.tiene_vencimiento = !!tiene_vencimiento; this.fecha_vencimiento = fecha_vencimiento || null;
        this.precio_unitario = precio_unitario;
    }
}

const ESTADOS_PEDIDO = ['Pendiente', 'Confirmada', 'Cancelada', 'En preparación', 'Despachado', 'Entregado'];
const FLUJO_ESTADOS_PEDIDO = ['Pendiente', 'Confirmada', 'En preparación', 'Despachado', 'Entregado'];
const COLOR_ESTADO_PEDIDO = {
    'Pendiente': 'bg-amber-100 text-amber-800', 'Confirmada': 'bg-sky-100 text-sky-800',
    'Cancelada': 'bg-slate-200 text-slate-600', 'En preparación': 'bg-blue-100 text-blue-800',
    'Despachado': 'bg-indigo-100 text-indigo-800', 'Entregado': 'bg-emerald-100 text-emerald-800'
};

// ---------- Producción: estados de Orden de Producción ----------
const ESTADOS_ORDEN_PRODUCCION = ['Planificada', 'Con faltantes', 'Reservada', 'Cancelada', 'En proceso', 'Suspendida', 'Finalizada'];
const COLOR_ESTADO_ORDEN_PRODUCCION = {
    'Planificada': 'bg-amber-100 text-amber-800', 'Con faltantes': 'bg-red-100 text-red-700',
    'Reservada': 'bg-indigo-100 text-indigo-800', 'Cancelada': 'bg-red-100 text-red-700',
    'En proceso': 'bg-blue-100 text-blue-800', 'Suspendida': 'bg-orange-100 text-orange-800',
    'Finalizada': 'bg-emerald-100 text-emerald-800'
};

// ---------- Mantenimiento: estados de Orden de Mantenimiento (según diagrama de estados del TP) ----------
const ESTADOS_ORDEN_MANTENIMIENTO = ['Pendiente', 'En proceso', 'Suspendida', 'Finalizada', 'Cancelada'];
const COLOR_ESTADO_ORDEN_MANTENIMIENTO = {
    'Pendiente': 'bg-amber-100 text-amber-800', 'En proceso': 'bg-blue-100 text-blue-800',
    'Suspendida': 'bg-orange-100 text-orange-800', 'Finalizada': 'bg-emerald-100 text-emerald-800', 'Cancelada': 'bg-red-100 text-red-700'
};

// Badge de categoría de cliente: el pill principal lleva solo la categoría (Minorista/Mayorista);
// Evento y Donación se muestran aparte como íconos chicos con tooltip, para que nunca desborden la columna.
// Se usa en las tablas de Pedidos, Presupuestos y Comprobantes de Venta.
const COLOR_TIPO_CLIENTE = { 'Mayorista': 'bg-indigo-100 text-indigo-800', 'Minorista': 'bg-teal-100 text-teal-800' };
function badgeTipoCliente(tipo) {
    return `<span class="text-xs ${COLOR_TIPO_CLIENTE[tipo] || 'bg-slate-100 text-slate-700'} px-2 py-1 rounded whitespace-nowrap">${tipo}</span>`;
}

// Tipo de pedido (Tipo_Pedido) de una orden; los comprobantes y pagos lo toman de su orden de pedido.
// La donación (esDonacion) se muestra aparte, como una marca de la orden.
const COLOR_TIPO_PEDIDO = { 'Venta de mostrador': 'bg-slate-100 text-slate-600', 'Venta mayorista': 'bg-indigo-100 text-indigo-800', 'Pedido especial': 'bg-violet-100 text-violet-800', 'Donación': 'bg-pink-100 text-pink-800' };
function pedidoDeDocumento(obj) {
    if (!obj) return {};
    const id = obj.id_orden_pedido_cliente ?? obj.idOrdenPedidoCliente;
    return (id && typeof listaPedidos !== 'undefined' && listaPedidos.find(p => p.id === Number(id))) || obj;
}
function tipoPedidoTexto(obj) {
    const p = pedidoDeDocumento(obj);
    if (p.tipo_pedido) return p.tipo_pedido;
    if (p.esEvento) return 'Pedido especial';
    return p.tipo === 'Mayorista' ? 'Venta mayorista' : 'Venta de mostrador';
}
function esDonacionDocumento(obj) { return !!pedidoDeDocumento(obj).esDonacion; }
function coincideTipoPedido(obj, filtro) {
    if (!filtro) return true;
    return filtro === 'Donación' ? esDonacionDocumento(obj) : tipoPedidoTexto(obj) === filtro;
}
function badgeTipoPedido(obj) {
    const texto = tipoPedidoTexto(obj);
    const donacion = esDonacionDocumento(obj) ? ` <span class="text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${COLOR_TIPO_PEDIDO['Donación']}">Donación</span>` : '';
    return `<span class="text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${COLOR_TIPO_PEDIDO[texto] || 'bg-slate-100 text-slate-600'}">${texto}</span>${donacion}`;
}

// ---------- Patrón Strategy: valorización de la orden de pedido ----------
// EstrategiaPrecio.calcula(precioUnitario, cantidad, porcentajeBonificacion), con tres estrategias concretas.
const ESTRATEGIAS_PRECIO = {
    PrecioMostrador: { calcula: (precioUnitario, cantidad) => precioUnitario * cantidad },
    PrecioBonificacion: { calcula: (precioUnitario, cantidad, porcentaje) => precioUnitario * cantidad * (1 - porcentaje / 100) },
    PrecioDonacion: { calcula: () => 0 }
};
// Elección de la estrategia al registrar el pedido: donación > bonificación del cliente > precio regular.
function estrategiaPrecioPedido(pedido) {
    if (pedido.esDonacion) return ESTRATEGIAS_PRECIO.PrecioDonacion;
    if ((Number(pedido.bonificacion) || 0) > 0) return ESTRATEGIAS_PRECIO.PrecioBonificacion;
    return ESTRATEGIAS_PRECIO.PrecioMostrador;
}
// calcularTotal(): suma, para cada renglón, estrategiaPrecio.calcula(precioUnitario, cantidad, porcentajeBonificacion).
function calcularTotalOrdenPedido(pedido) {
    const estrategia = estrategiaPrecioPedido(pedido);
    const total = (pedido.detalle || []).reduce((acc, i) => acc + estrategia.calcula(Number(i.precioUnitario) || 0, Number(i.cantidad) || 0, Number(pedido.bonificacion) || 0), 0);
    return Math.round(total * 100) / 100;
}

// ---------- Cuenta corriente del cliente (se calcula: no es atributo) ----------
// El pago se imputa a la orden de pedido (ComprobantePagoCliente.idOrdenPedidoCliente).
function pagosVigentesDePedido(idPedido) {
    return (typeof listaComprobantesPago === 'undefined' ? [] : listaComprobantesPago)
        .filter(cp => !cp.es_anulado && Number(cp.id_orden_pedido_cliente) === Number(idPedido));
}
function totalCobradoPedido(idPedido) {
    return pagosVigentesDePedido(idPedido).reduce((acc, cp) => acc + (Number(cp.importe) || 0), 0);
}
function saldoPedido(pedido) {
    if (!pedido || pedido.estado === 'Cancelada' || pedido.esDonacion) return 0;
    return Math.max(0, Math.round((calcularTotalOrdenPedido(pedido) - totalCobradoPedido(pedido.id)) * 100) / 100);
}
function mismoCliente(a, b) { return !!a && !!b && String(a.numero_documento) === String(b.numero_documento); }
function pedidosCuentaCorrienteCliente(cliente) {
    return listaPedidos.filter(p => mismoCliente(p.clienteObj, cliente) && p.esCuentaCorriente && p.estado !== 'Cancelada' && !p.esDonacion);
}
function deudaCuentaCorrienteCliente(cliente) {
    return pedidosCuentaCorrienteCliente(cliente).reduce((acc, p) => acc + saldoPedido(p), 0);
}
// Deuda vencida: saldo de pedidos en cuenta corriente despachados o entregados hace más de 30 días.
const DIAS_VENCIMIENTO_CUENTA_CORRIENTE = 30;
function deudaVencidaCliente(cliente, hoy = new Date()) {
    return pedidosCuentaCorrienteCliente(cliente).filter(p => {
        if (!['Despachado', 'Entregado'].includes(p.estado)) return false;
        const fecha = p.fechaEntrega || p.fechaEntregaEstimada || p.fecha;
        return fecha && (hoy - new Date(fecha + 'T00:00:00')) / 86400000 > DIAS_VENCIMIENTO_CUENTA_CORRIENTE;
    }).reduce((acc, p) => acc + saldoPedido(p), 0);
}

// ---------- Stock de productos ----------
function productoPorNombre(nombre) { return listaProductos.find(p => normalizarTexto(p.nombre) === normalizarTexto(nombre)) || null; }
function stockDisponibleProducto(nombre) { const p = productoPorNombre(nombre); return p ? Number(p.stock_actual) || 0 : 0; }
// La orden descuenta el stock una sola vez: al entregarse en el mostrador, al despacharse (remito) o al donarse.
function descontarStockPedido(pedido) {
    if (!pedido || pedido.stockDescontado) return;
    moverStockProductos(pedido.detalle, -1);
    pedido.stockDescontado = true;
}
function reincorporarStockPedido(pedido) {
    if (!pedido || !pedido.stockDescontado) return;
    moverStockProductos(pedido.detalle, +1);
    pedido.stockDescontado = false;
}

// ---------- Compras: catálogo de materias primas y estados de Orden de Compra ----------
// Tipo de Materia Prima: entidad propia (Tipo_Materia_Prima del diagrama), referenciada por id desde el catálogo.
// modalidad_compra: cómo se le compra al proveedor (por bulto, por unidad, a granel...).
class TipoMateriaPrima { constructor(id_tipo_materia_prima, nombre, modalidad_compra) { this.id_tipo_materia_prima = id_tipo_materia_prima; this.nombre = nombre; this.modalidad_compra = modalidad_compra; } }
const MODALIDADES_COMPRA = ['Por bulto', 'Por unidad', 'Por peso', 'A granel'];
const dbTiposMateriaPrima = [
    { id_tipo_materia_prima: 1, nombre: 'Harina', modalidad_compra: 'Por bulto' }, { id_tipo_materia_prima: 2, nombre: 'Huevos', modalidad_compra: 'Por bulto' },
    { id_tipo_materia_prima: 3, nombre: 'Lácteos', modalidad_compra: 'Por peso' }, { id_tipo_materia_prima: 4, nombre: 'Envases', modalidad_compra: 'Por unidad' }
];
function nombreTipoMateriaPrima(id_tipo_materia_prima) {
    const t = dbTiposMateriaPrima.find(x => x.id_tipo_materia_prima === id_tipo_materia_prima);
    return t ? t.nombre : '-';
}

// Catálogo de compra: Compras compra por envase. `id_materia_prima` indica a qué Materia Prima corresponde y
// `contenido` cuántas unidades de su stock trae cada envase (2 Bolsas 50kg -> +100 kg al recibir el remito).
const CATALOGO_MATERIAS_PRIMAS = [
    { clave: 'harina', id_materia_prima: 1, contenido: 50, id_tipo_materia_prima: 1, id_marca: 5, nombre: 'Harina 0000 (Bolsa 50kg)', precio: 25000 },
    { clave: 'huevos', id_materia_prima: 2, contenido: 30, id_tipo_materia_prima: 2, id_marca: 6, nombre: 'Huevos Frescos (Cajón 30 dzn)', precio: 18000 },
    { clave: 'ricotta', id_materia_prima: 3, contenido: 10, id_tipo_materia_prima: 3, id_marca: 7, nombre: 'Ricotta Fresca (Balde 10kg)', precio: 14000 },
    { clave: 'mozzarella', id_materia_prima: 4, contenido: 5, id_tipo_materia_prima: 3, id_marca: 7, nombre: 'Queso Mozzarella (Bloque 5kg)', precio: 22000 },
    { clave: 'cajas', id_materia_prima: 5, contenido: 100, id_tipo_materia_prima: 4, id_marca: 7, nombre: 'Cajas para Ravioles (Pack x100)', precio: 8500 }
];

// Una materia prima nueva (dada de alta desde Producción o desde Compras) se suma al catálogo de compra con la
// clave "mp-<id>", de a una unidad de stock por vez; la clave queda guardada en el objeto para volver a sumarla
// al recargar (ver cargarDatos).
function agregarMateriaPrimaAlCatalogoCompras(mp) {
    mp.clave_catalogo = mp.clave_catalogo || `mp-${mp.id_materia_prima}`;
    let item = CATALOGO_MATERIAS_PRIMAS.find(c => c.clave === mp.clave_catalogo);
    if (!item) {
        item = { clave: mp.clave_catalogo, id_materia_prima: mp.id_materia_prima, contenido: 1, id_tipo_materia_prima: mp.id_tipo_materia_prima, id_marca: mp.id_marca, nombre: mp.nombre_materia_prima, precio: mp.precio_unitario };
        CATALOGO_MATERIAS_PRIMAS.push(item);
    }
    return CATALOGO_MATERIAS_PRIMAS.indexOf(item);
}

function itemCatalogoComprasDeMateriaPrima(mp) {
    return CATALOGO_MATERIAS_PRIMAS.find(c => c.id_materia_prima === mp.id_materia_prima)
        || CATALOGO_MATERIAS_PRIMAS[agregarMateriaPrimaAlCatalogoCompras(mp)];
}

// Suma al stock de cada Materia Prima lo recibido en un remito (ítems del catálogo de compra, en envases).
function ingresarStockMateriaPrima(itemsRecibidos) {
    itemsRecibidos.forEach(i => {
        const item = CATALOGO_MATERIAS_PRIMAS.find(c => c.clave === i.clave);
        const mp = item && listaMateriasPrimas.find(m => m.id_materia_prima === item.id_materia_prima);
        if (mp) mp.stock_actual = +(mp.stock_actual + i.cantidad * item.contenido).toFixed(3);
    });
}

// ---------- Selects compartidos de los formularios de Producto y Materia Prima ----------
// (Producción los usa en sus altas; Ventas y Compras en los modales de alta rápida de los presupuestos.)
function tiposProductoUnicos() {
    return dbTiposProducto.map(t => t.nombre_tipo_producto);
}

function poblarSelectTipoProducto(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = `<option value="" disabled selected>Elegí un tipo</option>` +
        tiposProductoUnicos().map(t => `<option value="${t}">${t}</option>`).join('');
}

// El usuario elige primero el Tipo (Pasta, Salsa...) y recién después el Subtipo, ya filtrado por ese tipo.
function poblarSelectSubtipoProductoCascada(tipoSelectId, subtipoSelectId) {
    const tipo = document.getElementById(tipoSelectId).value;
    const select = document.getElementById(subtipoSelectId);
    if (!select) return;
    const opciones = dbSubtiposProducto.filter(s => s.tipo === tipo);
    select.innerHTML = opciones.length
        ? opciones.map(s => `<option value="${s.id_subtipo_producto}">${s.subtipo}</option>`).join('')
        : `<option value="" disabled selected>Elegí el tipo primero</option>`;
}

function poblarSelectUnidadMedida(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = dbUnidadesMedida.map(u => `<option value="${u.id_unidad_medida}">${u.nombre}</option>`).join('');
}

function poblarSelectTipoMateriaPrima(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = dbTiposMateriaPrima.map(t => `<option value="${t.id_tipo_materia_prima}">${t.nombre}</option>`).join('');
}

function poblarSelectMarcaMateriaPrima(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = dbMarcas.map(m => `<option value="${m.id_marca}">${m.nombre}</option>`).join('');
}

const COLOR_ESTADO_PRESUPUESTO_PROVEEDOR = {
    'Pendiente': 'bg-amber-100 text-amber-800', 'Confirmado': 'bg-blue-100 text-blue-800', 'Convertido': 'bg-emerald-100 text-emerald-800', 'Comprado': 'bg-violet-100 text-violet-800'
};

const ESTADOS_ORDEN_COMPRA = ['Enviada', 'Recepción parcial', 'Recibida', 'Cancelada'];
const COLOR_ESTADO_ORDEN_COMPRA = {
    'Enviada': 'bg-amber-100 text-amber-800', 'Recepción parcial': 'bg-blue-100 text-blue-800', 'Recibida': 'bg-emerald-100 text-emerald-800', 'Cancelada': 'bg-slate-200 text-slate-600'
};
const COLOR_CONDICION_COMPROBANTE_PAGO_PROVEEDOR = {
    'Vigente': 'bg-emerald-100 text-emerald-800', 'Anulado': 'bg-slate-200 text-slate-600'
};
const COLOR_ESTADO_PAGO_ORDEN_COMPRA = {
    'Pendiente de pago': 'bg-amber-100 text-amber-800', 'Pago parcial': 'bg-blue-100 text-blue-800', 'Pagada': 'bg-emerald-100 text-emerald-800'
};

// ---------- Comprobantes de venta y de pago (surgen de la Orden de Pedido) ----------
// Medio_Pago: los inactivos dejan de ofrecerse al registrar un cobro, pero siguen apareciendo en los ya registrados.
const MEDIOS_PAGO = [
    { id: 1, nombre: 'Efectivo', estado_activo: true },
    { id: 2, nombre: 'Tarjeta de Débito', estado_activo: true },
    { id: 3, nombre: 'Transferencia Bancaria', estado_activo: true },
    { id: 4, nombre: 'QR', estado_activo: true }
];
const TIPOS_COMPROBANTE_VENTA = [
    { id: 1, nombre: 'Factura A', letra: 'A', codigoAfip: '01' },
    { id: 2, nombre: 'Factura B', letra: 'B', codigoAfip: '06' }
];

function nombreMedioPago(id) {
    const medio = MEDIOS_PAGO.find(m => m.id === id);
    return medio ? medio.nombre : '-';
}

function nombreTipoComprobanteVenta(id) {
    const tipo = TIPOS_COMPROBANTE_VENTA.find(t => t.id === id);
    return tipo ? tipo.nombre : '-';
}

// ---------- Datos fiscales de la empresa (datos de ejemplo - reemplazar por los reales) ----------
const DATOS_EMPRESA = {
    razonSocial: 'Fábrica de Pastas S.R.L.',
    domicilioComercial: 'Av. Villegas 450, Trenque Lauquen (Buenos Aires)',
    condicionIva: 'Responsable Inscripto',
    cuit: '30-71234567-8',
    fechaInicioActividades: '01/07/2015'
};

// Encabezado estilo "comprobante fiscal" (letra/código + datos de la empresa), reutilizado por
// Comprobante de Venta y Comprobante de Pago. `datos` = { letra, codigoAfip, numero, fecha, hora, empleado }.
// CUIT y Fecha de Inicio de Actividades van en el bloque izquierdo (datos de la empresa, no del documento puntual).
function encabezadoFiscalHTML(datos) {
    return `
        <div class="grid grid-cols-[1fr_auto_1fr] gap-4 items-start border-b border-slate-200 pb-4">
            <div class="text-xs text-slate-600 space-y-0.5">
                <p class="text-sm font-bold text-slate-900">${DATOS_EMPRESA.razonSocial}</p>
                <p>${DATOS_EMPRESA.domicilioComercial}</p>
                <p>Condición frente al IVA: ${DATOS_EMPRESA.condicionIva}</p>
                <p>CUIT: ${DATOS_EMPRESA.cuit}</p>
                <p>Fecha de Inicio de Actividades: ${DATOS_EMPRESA.fechaInicioActividades}</p>
            </div>
            <div class="text-center border border-slate-300 rounded-md px-4 py-1">
                <p class="text-2xl font-bold text-slate-800 leading-none">${datos.letra}</p>
                <p class="text-[10px] text-slate-500">Cód. ${datos.codigoAfip}</p>
            </div>
            <div class="text-xs text-slate-600 text-right space-y-0.5">
                <p class="text-sm font-bold text-slate-900">${datos.numero}</p>
                <p>Fecha Emisión: ${datos.fecha}</p>
                ${datos.hora ? `<p>Hora de Emisión: ${datos.hora}</p>` : ''}
                ${datos.empleado ? `<p>Responsable: ${datos.empleado}</p>` : ''}
            </div>
        </div>`;
}

// Tarjeta de datos del cliente estilo "Pedidos" (caja gris con ícono + título), usada en Presupuestos y
// en Comprobante de Venta para compartir el mismo lenguaje visual. `filasExtra` son líneas <p> ya armadas
// (ej. Tipo de Cliente, Teléfono, Condición de Venta) que se agregan después de los datos base.
function tarjetaClienteHTML(cliente, nombreFallback, filasExtra = []) {
    const filas = cliente
        ? [
            `<b class="text-slate-700">Nombre:</b> ${cliente.nombreMostrado}`,
            `<b class="text-slate-700">Documento:</b> ${cliente.documentoCompleto}`,
            `<b class="text-slate-700">Domicilio:</b> ${cliente.direccionCompleta}`,
            `<b class="text-slate-700">Condición frente al IVA:</b> ${cliente.condicion_iva}`,
            ...filasExtra
          ]
        : [nombreFallback];
    return `
        <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1 text-xs">
            <h3 class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"><i data-lucide="user" class="w-3.5 h-3.5"></i>Cliente ${cliente ? badgeTipoCliente(cliente.tipo_cliente) : ''}</h3>
            ${filas.map(f => `<p>${f}</p>`).join('')}
        </div>`;
}

// Arma el HTML completo del Comprobante de Venta (encabezado fiscal + cliente + detalle + totales).
// Se usa tanto desde Ventas como desde Cobranzas para no duplicar el formato del documento.
function construirHTMLComprobanteVenta(cv) {
    const tipo = TIPOS_COMPROBANTE_VENTA.find(t => t.id === cv.id_tipo_comprobante_venta) || TIPOS_COMPROBANTE_VENTA[1];
    const fechaFormateada = cv.fecha_emision ? new Date(cv.fecha_emision + 'T00:00:00').toLocaleDateString('es-AR') : '-';
    const descuentoMonto = cv.subtotal * ((cv.porcentaje_bonificacion || 0) / 100);

    const filas = (cv.detalle || []).map(i => `
        <tr class="border-b border-slate-100">
            <td class="py-2 text-slate-500">${i.tipo || '-'}</td>
            <td class="py-2 text-slate-500">${i.subtipo || '-'}</td>
            <td class="py-2">${i.nombre}</td>
            <td class="py-2 text-center">${i.cantidad}</td>
            <td class="py-2 text-right">$ ${i.precio_unitario.toLocaleString()}</td>
            <td class="py-2 text-right">$ ${i.total.toLocaleString()}</td>
        </tr>`).join('');

    return `
        ${encabezadoFiscalHTML({ letra: tipo.letra, codigoAfip: tipo.codigoAfip, numero: `${formatearIdentificador("CV", String(cv.id_comprobante_venta_cliente).padStart(4, '0'))}`, fecha: fechaFormateada, hora: cv.hora_emision, empleado: cv.id_empleado })}
        ${cv.es_anulado ? `<span class="inline-block px-2.5 py-1 bg-slate-200 text-slate-600 text-xs font-semibold rounded-full">Anulado</span>` : ''}
        <p class="no-print text-xs text-slate-400">Pedido asociado: ${formatearIdentificador("PED", cv.id_orden_pedido_cliente)}</p>
        ${tarjetaClienteHTML(cv.clienteObj, cv.cliente, [`<b class="text-slate-700">Condición de Venta:</b> ${cv.condicion_venta}`])}
        <table class="w-full text-xs text-left">
            <thead class="border-b border-slate-300 uppercase text-slate-500">
                <tr><th class="py-2">Tipo</th><th class="py-2">Subtipo</th><th class="py-2">Producto</th><th class="py-2 text-center">Cant.</th><th class="py-2 text-right">P. Unitario</th><th class="py-2 text-right">Subtotal</th></tr>
            </thead>
            <tbody>${filas}</tbody>
        </table>
        <div class="border-t border-slate-200 pt-4 space-y-1">
            ${cv.observaciones ? `<p class="text-xs text-slate-500"><b class="text-slate-700">Observaciones:</b> ${cv.observaciones}</p>` : ''}
            <p class="text-xs text-slate-500 text-right">Subtotal: $ ${cv.subtotal.toLocaleString()}</p>
            <p class="text-xs text-emerald-600 text-right">Bonificación (${cv.porcentaje_bonificacion}%): -$ ${descuentoMonto.toLocaleString()}</p>
            <div class="flex items-baseline gap-2"><span class="text-sm font-semibold text-slate-500">Total:</span><span class="text-lg font-bold text-slate-900">$ ${cv.total.toLocaleString()}</span></div>
        </div>`;
}

// Arma el detalle + subtotal de un Comprobante de Venta a partir del detalle de la Orden de Pedido.
function construirDetalleComprobanteVenta(pedido, idComprobante) {
    return (pedido.detalle || []).map(i => ({
        id_comprobante_venta_cliente: idComprobante,
        id_producto: i.nombre,
        tipo: i.tipo,
        subtipo: i.subtipo,
        nombre: i.nombre,
        cantidad: i.cantidad,
        precio_unitario: i.precioUnitario,
        total: i.subtotal
    }));
}

// El Comprobante de Venta surge automáticamente de la Orden de Pedido una vez confirmada (ver confirmarPedido en ventas.js).
function generarComprobanteVenta(pedido) {
    const subtotal = (pedido.detalle || []).reduce((acc, i) => acc + i.subtotal, 0);
    const idComprobante = numComprobanteVentaContador++;
    const comprobante = {
        id_comprobante_venta_cliente: idComprobante,
        id_tipo_comprobante_venta: (pedido.clienteObj && pedido.clienteObj.condicion_iva === 'Responsable Inscripto') ? 1 : 2,
        id_orden_pedido_cliente: pedido.id,
        id_cliente: pedido.clienteObj ? pedido.clienteObj.numero_documento : null,
        clienteObj: pedido.clienteObj,
        cliente: pedido.cliente,
        id_empleado: pedido.empleado,
        fecha_emision: pedido.fecha,
        hora_emision: pedido.hora,
        condicion_venta: pedido.esCuentaCorriente ? 'Cuenta Corriente' : 'Contado',
        esEvento: !!pedido.esEvento,
        esDonacion: !!pedido.esDonacion,
        esWeb: !!pedido.esWeb,
        es_anulado: false,
        motivo_anulacion: '',
        subtotal,
        porcentaje_bonificacion: pedido.esDonacion ? 100 : (pedido.bonificacion || 0),
        total: pedido.total,
        observaciones: pedido.observaciones || '',
        detalle: construirDetalleComprobanteVenta(pedido, idComprobante)
    };
    listaComprobantesVenta.unshift(comprobante);
    return comprobante;
}

// Actualiza el Comprobante de Venta ya emitido cuando se edita la orden de pedido (devuelve al stock lo que
// descontaba el detalle anterior y descuenta el nuevo, así queda aplicada solo la diferencia).
function actualizarComprobanteVenta(pedido) {
    const existente = obtenerComprobanteVentaPorPedido(pedido.id);
    if (!existente) return generarComprobanteVenta(pedido);
    if (existente.es_anulado) return existente;

    existente.id_tipo_comprobante_venta = (pedido.clienteObj && pedido.clienteObj.condicion_iva === 'Responsable Inscripto') ? 1 : 2;
    existente.id_cliente = pedido.clienteObj ? pedido.clienteObj.numero_documento : null;
    existente.clienteObj = pedido.clienteObj;
    existente.cliente = pedido.cliente;
    existente.id_empleado = pedido.empleado;
    existente.condicion_venta = pedido.esCuentaCorriente ? 'Cuenta Corriente' : 'Contado';
    existente.esEvento = !!pedido.esEvento;
    existente.esDonacion = !!pedido.esDonacion;
    existente.esWeb = !!pedido.esWeb;
    existente.subtotal = (pedido.detalle || []).reduce((acc, i) => acc + i.subtotal, 0);
    existente.porcentaje_bonificacion = pedido.esDonacion ? 100 : (pedido.bonificacion || 0);
    existente.total = pedido.total;
    existente.observaciones = pedido.observaciones || '';
    existente.detalle = construirDetalleComprobanteVenta(pedido, existente.id_comprobante_venta_cliente);
    return existente;
}

function obtenerComprobanteVentaPorPedido(idPedido) {
    return listaComprobantesVenta.find(cv => cv.id_orden_pedido_cliente === idPedido && !cv.es_anulado)
        || listaComprobantesVenta.find(cv => cv.id_orden_pedido_cliente === idPedido);
}

// Anular comprobante de venta a cliente: se marca como anulado con el motivo en las observaciones;
// luego puede emitirse un comprobante nuevo para la misma orden de pedido.
function anularComprobanteVenta(comprobante, motivo = '') {
    if (!comprobante || comprobante.es_anulado) return;
    comprobante.es_anulado = true;
    comprobante.motivo_anulacion = motivo;
    if (motivo) comprobante.observaciones = [comprobante.observaciones, `Anulado: ${motivo}`].filter(Boolean).join(' · ');
}

function anularComprobanteVentaDePedido(idPedido, motivo = 'Pedido cancelado.') {
    listaComprobantesVenta.filter(cv => cv.id_orden_pedido_cliente === idPedido && !cv.es_anulado).forEach(cv => anularComprobanteVenta(cv, motivo));
}

// El pago se imputa a la orden de pedido: la orden está cobrada cuando sus pagos vigentes cubren el total.
function pedidoEstaCobrado(idPedido) {
    const pedido = listaPedidos.find(p => p.id === Number(idPedido));
    return !!pedido && calcularTotalOrdenPedido(pedido) > 0 && saldoPedido(pedido) <= 0;
}

// Cobrado del comprobante de venta = cobrado de su orden de pedido (permite pagos parciales, como la seña).
function totalCobradoComprobanteVenta(idComprobanteVenta) {
    const cv = listaComprobantesVenta.find(c => c.id_comprobante_venta_cliente === idComprobanteVenta);
    return cv ? totalCobradoPedido(cv.id_orden_pedido_cliente) : 0;
}

function comprobanteVentaEstaCobrado(idComprobanteVenta) {
    const cv = listaComprobantesVenta.find(c => c.id_comprobante_venta_cliente === idComprobanteVenta);
    return !!cv && pedidoEstaCobrado(cv.id_orden_pedido_cliente);
}

// Estado de un Comprobante de Venta para el listado de Ventas > Comprobantes de Venta.
function estadoComprobanteVenta(cv) {
    if (cv.es_anulado) return 'Anulada';
    return comprobanteVentaEstaCobrado(cv.id_comprobante_venta_cliente) ? 'Cobrada' : 'Pendiente';
}

// Comprobante de venta "cobrable": no anulado, con saldo (las donaciones emiten un comprobante de $0) y
// todavía no cobrado. Usado tanto por el listado de Ventas (ícono "Registrar cobro") como por Cobranzas > Registrar Cobro.
function comprobanteVentaEsCobrable(cv) {
    const pedido = listaPedidos.find(p => p.id === cv.id_orden_pedido_cliente);
    return !cv.es_anulado && !!pedido && saldoPedido(pedido) > 0;
}

// Total cobrado en una fecha dada (YYYY-MM-DD), agrupado por medio de pago. Reemplaza al antiguo
// "Cierre de Caja" (que solo acumulaba un contador en memoria): esto se recalcula siempre en vivo
// a partir de los comprobantes de pago realmente registrados, por eso no hace falta "cerrar" nada.
function totalesCobradosPorMedio(fecha) {
    const cobrosDelDia = listaComprobantesPago.filter(cp => cp.fecha_pago === fecha && !cp.es_anulado);
    return MEDIOS_PAGO.map(medio => ({
        medio: medio.nombre,
        total: cobrosDelDia.filter(cp => cp.id_medio_pago === medio.id).reduce((acc, cp) => acc + cp.importe, 0)
    }));
}

// ComprobantePagoCliente: el pago se imputa a la orden de pedido (idOrdenPedidoCliente), con fecha y hora de emisión
// (cuándo se registró) y de pago, el medio de pago, la condición de pago y el importe.
function registrarComprobantePago({ pedido, idMedioPago, condicionPago, importe, observaciones, fechaPago, horaPago, empleado }) {
    const ahora = new Date();
    const cv = obtenerComprobanteVentaPorPedido(pedido.id);
    const comprobantePago = {
        id_comprobante_pago_cliente: numComprobantePagoContador++,
        id_orden_pedido_cliente: pedido.id,
        id_comprobante_venta_cliente: cv ? cv.id_comprobante_venta_cliente : null,
        id_cliente: pedido.clienteObj ? pedido.clienteObj.numero_documento : null,
        clienteObj: pedido.clienteObj,
        cliente: pedido.clienteObj ? pedido.clienteObj.nombreMostrado : pedido.cliente,
        esEvento: tipoPedidoTexto(pedido) === 'Pedido especial',
        esDonacion: !!pedido.esDonacion,
        esWeb: !!pedido.esWeb,
        id_medio_pago: idMedioPago,
        fecha_emision: ahora.toISOString().slice(0, 10),
        hora_emision: ahora.toTimeString().slice(0, 5),
        fecha_pago: fechaPago || ahora.toISOString().slice(0, 10),
        hora_pago: horaPago || ahora.toTimeString().slice(0, 5),
        condicion_pago: condicionPago,
        empleado: empleado || '',
        importe,
        observaciones: observaciones || '',
        es_anulado: false, fecha_anulacion: '', motivo_anulacion: ''
    };
    listaComprobantesPago.unshift(comprobantePago);
    // (S-1) Seña de un pedido especial: con el 50% cobrado, la orden pasa de "Pendiente" a "Confirmada".
    if (tipoPedidoTexto(pedido) === 'Pedido especial' && pedido.estado === 'Pendiente' && totalCobradoPedido(pedido.id) >= calcularTotalOrdenPedido(pedido) * 0.5) {
        pedido.estado = 'Confirmada';
    }
    return comprobantePago;
}

// Órdenes de pedido con saldo pendiente (no canceladas ni donaciones), las que pueden recibir un pago.
function pedidosConSaldo(cliente = null) {
    return listaPedidos.filter(p => p.estado !== 'Cancelada' && !p.esDonacion && saldoPedido(p) > 0 && (!cliente || mismoCliente(p.clienteObj, cliente)));
}

// ==========================================
// PERSISTENCIA (sessionStorage) - así lo cargado en una pantalla se ve
// reflejado en el resto de las páginas del panel durante la sesión del
// navegador. Al cerrar el navegador/pestaña los datos de prueba se
// descartan y la próxima sesión vuelve a arrancar con los datos semilla.
// ==========================================
const CLAVE_ALMACENAMIENTO = 'fabricaPastasDB_v5';

function crearPDFComprobanteEjemplo(nombre, proveedor, fecha, total) {
    const limpiar = texto => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '?').replace(/[\\()]/g, '\\$&');
    const lineas = [
        'COMPROBANTE DE EJEMPLO',
        `Proveedor: ${proveedor}`,
        `Fecha de emision: ${fecha}`,
        `Total: $ ${Number(total).toLocaleString('en-US')}`,
        'Documento demostrativo - no valido fiscalmente.'
    ];
    const contenido = `BT /F1 16 Tf 50 740 Td (${limpiar(lineas[0])}) Tj /F1 11 Tf 0 -32 Td (${limpiar(lineas[1])}) Tj 0 -22 Td (${limpiar(lineas[2])}) Tj 0 -22 Td (${limpiar(lineas[3])}) Tj 0 -40 Td (${limpiar(lineas[4])}) Tj ET`;
    const objetos = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objetos.forEach((objeto, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`; });
    const posicionXref = pdf.length;
    pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
    pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${posicionXref}\n%%EOF`;
    return { nombre, tipo: 'application/pdf', datos: `data:application/pdf;base64,${btoa(pdf)}` };
}

function calcularTotalOrdenPedidoSemilla(p) { return calcularTotalOrdenPedido(p); }

function crearDatosIniciales() {
    const clientes = [
        new Cliente('', '', 'CUIT', '30712345678', dbCalles[0], '450', '(02392) 456789', 'compras@hotelplaza.com', 'Responsable Inscripto', 'Mayorista', 150000, 'Hotel Plaza S.A.', '2023-02-10', true, [], 'hotelplaza', 'hotelplaza123'),
        new Cliente('', '', 'CUIT', '30889911224', dbCalles[2], '890', '11-4567-1234', 'donmosa@gmail.com', 'Responsable Inscripto', 'Mayorista', 80000, 'Restaurante Don Mosa', '2023-06-18', true, [], 'donmosa', 'donmosa123'),
        new Cliente('María', 'Gómez', 'DNI', '28554433', dbCalles[1], '245', '11-2233-4455', 'mariagomez@gmail.com', 'Consumidor Final', 'Minorista', 0, '', '2024-01-05', false, [], 'mariagomez', 'mariagomez123'),
        new Cliente('Lucas', 'Fernández', 'DNI', '35667788', dbCalles[4], '120', '0351-556677', 'lucasf@gmail.com', 'Consumidor Final', 'Minorista', 0, '', '2024-03-22', false, [], 'lucasf', 'lucasf123')
    ];
    clientes[0].porcentaje_bonificacion = 15;
    clientes[1].porcentaje_bonificacion = 10;
    const proveedores = [
        new Proveedor('Jorge', 'Funes', 'CUIT', '30501234567', dbCalles[3], '100', '(0341) 4321000', 'ventas@molinos.com', 'Responsable Inscripto', 'Harinas y Sémolas', 'Molinos Cañuelas S.A.', '2021-05-03', '5 días hábiles', true),
        new Proveedor('Marcela', 'Díaz', 'CUIT', '30612398742', dbCalles[1], '1200', '(02392) 489112', 'pedidos@avicolasur.com', 'Responsable Inscripto', 'Huevos Frescos', 'Distribuidora Avícola Sur', '2022-01-20', '2 días hábiles', true),
        new Proveedor('Natalia', 'Pereyra', 'CUIT', '30778899001', dbCalles[2], '340', '0341-455-7788', 'ventas@lacteossanta.com', 'Responsable Inscripto', 'Lácteos y Quesos', 'Lácteos Santa Rosa S.R.L.', '2020-11-12', '3 días hábiles', true),
        new Proveedor('Diego', 'Ibarra', 'CUIT', '30445566778', dbCalles[0], '78', '02392-442211', 'contacto@embalajesnorte.com', 'Monotributo', 'Embalajes y Packaging', 'Embalajes del Norte', '2023-04-02', '7 días hábiles', true),
        new Proveedor('Sofía', 'Molina', 'CUIT', '30667788990', dbCalles[4], '910', '0351-478-2233', 'pedidos@condimentoscba.com', 'Responsable Inscripto', 'Condimentos y Especias', 'Condimentos Córdoba S.A.', '2019-08-25', '4 días hábiles', false),
        new Proveedor('Ramiro', 'Suárez', 'CUIT', '30889900112', dbCalles[1], '560', '011-4890-3344', 'logistica@transpastas.com', 'Responsable Inscripto', 'Logística y Transporte', 'TransPastas Logística', '2022-06-30', '1 día hábil', true)
    ];
    // Condición de pago y pago anticipado (Proveedor del diagrama de clases).
    [['30 días', false], ['Contado', true], ['15 días', false], ['Contado', false], ['30 días', false], ['Contado', true]]
        .forEach(([condicion, anticipado], i) => Object.assign(proveedores[i], { condicion_pago: condicion, exige_pago_anticipado: anticipado }));
    const empleados = [
        new Empleado('Carlos', 'Gómez', 'CUIL', '20334455669', '1988-05-14', dbCalles[0], '1234', '(02392) 15-443322', 'cgomez@pastas.com', 'EMP-0001', 'Encargado de producción', '2021-03-15', 450000, '2021-03-10', 'Mañana'),
        new Empleado('Laura', 'Rodríguez', 'CUIL', '27389900114', '1995-11-20', dbCalles[1], '567', '(02392) 15-887766', 'lrodriguez@pastas.com', 'EMP-0002', 'Vendedor', '2022-08-01', 380000, '2022-07-28', 'Tarde'),
        new Empleado('Martín', 'Acosta', 'CUIL', '23456789012', '1992-02-18', dbCalles[2], '233', '0341-555-9988', 'macosta@pastas.com', 'EMP-0003', 'Ayudante de cocina', '2022-11-05', 350000, '2022-11-01', 'Mañana'),
        new Empleado('Valentina', 'Suárez', 'CUIL', '28901234567', '1998-07-09', dbCalles[3], '45', '0341-444-1122', 'vsuarez@pastas.com', 'EMP-0004', 'Vendedor', '2023-02-20', 360000, '2023-02-15', 'Tarde'),
        new Empleado('Franco', 'Benítez', 'CUIL', '21345678901', '1985-09-30', dbCalles[4], '820', '0351-333-7766', 'fbenitez@pastas.com', 'EMP-0005', 'Repartidor', '2020-05-10', 400000, '2020-05-05', 'Mañana'),
        new Empleado('Camila', 'Torres', 'CUIL', '26789012345', '2000-01-25', dbCalles[0], '150', '02392-556-4433', 'ctorres@pastas.com', 'EMP-0006', 'Administrador', '2024-03-01', 470000, '2024-02-25', 'Noche', [], false)
    ];
    // Empleados que ingresan al sistema (Persona.usuario / Persona.password): los tres actores internos.
    empleados.push(
        new Empleado('Josefina', 'Silva', 'CUIL', '27401234565', '1999-04-12', dbCalles[0], '980', '(02392) 15-112233', 'jsilva@pastas.com', 'EMP-0007', 'Administrador', '2023-01-09', 520000, '2023-01-05', 'Mañana'),
        new Empleado('Eugenia', 'Fernández', 'CUIL', '27412345676', '2000-08-03', dbCalles[1], '410', '(02392) 15-445566', 'efernandez@pastas.com', 'EMP-0008', 'Vendedor', '2023-05-15', 390000, '2023-05-10', 'Tarde')
    );
    [[0, 'produccion'], [6, 'admin'], [7, 'vendedor']].forEach(([i, usuario]) => Object.assign(empleados[i], { usuario, contrasena: '1234' }));
    const maquinaria = [
        new Maquinaria(1, 'Sobadora Industrial', 'Laminadora de masa para pastas secas y rellenas', '2019-03-10', 'Horas', 'Operativa', 1, 'IM-450'),
        new Maquinaria(2, 'Envasadora al Vacío', 'Envasado de productos frescos para conservación', '2021-07-22', 'Turnos', 'Operativa', 2, 'VMS-25'),
        new Maquinaria(3, 'Amasadora Doble Brazo', 'Amasado de grandes volúmenes de masa', '2017-11-05', 'Horas', 'En reparación', 3, 'DB-120'),
        new Maquinaria(4, 'Cortadora de Ravioles', 'Formado y corte de pastas rellenas', '2022-04-18', 'Turnos', 'Operativa', 4, 'RV-300')
    ];
    const productos = [
        new Producto(1, 1, 1, 'Fideos Frescos al Huevo', 'Pasta fresca laminada, lista para cocinar.', 2600, 42, 15, true),
        new Producto(2, 1, 1, 'Tagliatelle Fresco', 'Cinta ancha de pasta fresca al huevo.', 2900, 30, 15, true),
        new Producto(3, 2, 1, 'Tallarines al Huevo', 'Pasta seca de larga duración.', 2800, 85, 20, true),
        new Producto(4, 2, 1, 'Ñoquis de Papa', 'Pasta seca a base de papa.', 3000, 60, 20, true),
        new Producto(5, 3, 1, 'Ravioles de Ricotta y Verdura', 'Pasta rellena, porción familiar.', 3500, 25, 10, true),
        new Producto(6, 3, 1, 'Sorrentinos de Jamón y Queso', 'Pasta rellena, porción familiar.', 4200, 18, 10, true),
        new Producto(7, 4, 4, 'Salsa Fileto en Pote', 'Salsa clásica de tomate.', 1200, 54, 15, true),
        new Producto(8, 4, 4, 'Salsa Bolognesa en Pote', 'Salsa clásica con carne.', 1800, 8, 15, true),
        new Producto(9, 3, 1, 'Sorrentinos de Jamón y Queso (edición anterior)', 'Receta descontinuada, reemplazada por la actual.', 3900, 0, 10, false)
    ];
    const materiasPrimas = [
        new MateriaPrima(1, 1, 1, 5, 'Harina 0000', 'Harina de trigo tipo 0000 para masas.', true, 1, 89.4, 30, 200, false, null, 500),
        new MateriaPrima(2, 3, 2, 6, 'Huevos Frescos', 'Huevos de granja para pasta al huevo.', true, 12, 79.8, 20, 150, true, '2026-11-05', 1500),
        new MateriaPrima(3, 1, 3, 7, 'Ricotta Fresca', 'Ricotta fresca para rellenos.', true, 1, 47, 15, 80, true, '2026-10-28', 2800),
        new MateriaPrima(4, 1, 3, 7, 'Queso Mozzarella', 'Mozzarella en bloque para rellenos.', true, 1, 12, 15, 60, true, '2026-11-10', 4400),
        new MateriaPrima(5, 2, 4, 7, 'Cajas para Ravioles', 'Packaging de cartón para pastas rellenas.', true, 100, 340, 100, 1000, false, null, 85),
        new MateriaPrima(6, 1, 1, 5, 'Sémola de Trigo', 'Sémola para pastas secas de mayor cuerpo.', false, 1, 0, 20, 150, false, null, 550)
    ];
    const recetas = [
        new Receta(1, 5, 'Receta Ravioles de Ricotta', 'Ravioles de Ricotta y Verdura', 10, 2, true,
            'Mezclar la harina con agua y sal hasta lograr una masa lisa; dejar reposar 30 minutos. Estirar en láminas finas con la sobadora. Distribuir el relleno de ricotta y verdura, cubrir con otra lámina y cortar con la cortadora de ravioles. Enharinar y dejar orear antes de envasar.',
            10, '2027-03-31'),
        new Receta(2, 3, 'Receta Tallarines al Huevo', 'Tallarines al Huevo', 10, 1, true,
            'Formar una corona con la harina, incorporar los huevos batidos y amasar hasta integrar. Dejar reposar la masa tapada 20 minutos. Laminar y cortar en tiras de 5 mm. Secar en bandejas antes de envasar.',
            10, '2026-11-15'),
        new Receta(3, 4, 'Receta Ñoquis de Papa', 'Ñoquis de Papa', 10, 1, true,
            'Hervir las papas con cáscara, pelarlas y hacer un puré. Incorporar la harina de a poco hasta obtener una masa que no se pegue. Formar cilindros, cortar en trozos de 2 cm y marcar con tenedor.',
            10, '2027-06-30'),
        new Receta(4, 5, 'Receta Ravioles de Ricotta', 'Ravioles de Ricotta y Verdura', 10, 1, false,
            'Versión anterior: masa con más harina y relleno solo de ricotta.',
            9.5, '2026-06-30')
    ];
    // Detalle_Receta (id_receta, id_materia_prima, id_unidad_medida, cantidad para la tanda completa).
    const detallesReceta = [
        new DetalleReceta(1, 1, 1, 4), new DetalleReceta(1, 3, 1, 3),
        new DetalleReceta(2, 1, 1, 6), new DetalleReceta(2, 2, 3, 1),
        new DetalleReceta(3, 1, 1, 3),
        new DetalleReceta(4, 1, 1, 4.5), new DetalleReceta(4, 3, 1, 3.5)
    ];
    const pedidos = [
        { id: 1052, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esDonacion: false, esWeb: true, bonificacion: 10,
          empleado: 'Sistema Web', observaciones: 'Pedido ingresado automáticamente desde tienda-online.html.', estado: 'Pendiente', fecha: '2026-10-09', hora: '20:15',
          fechaEntregaEstimada: '2026-10-18', horaEntregaEstimada: '19:00',
          detalle: [{ id: 1, nombre: 'Sorrentinos de Jamón y Queso', tipo: 'Pastas Rellenas', cantidad: 25, precioUnitario: 4200, subtotal: 105000 }], total: 84000 },

        { id: 1051, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: false, esWeb: true, bonificacion: 0,
          empleado: 'Sistema Web', observaciones: 'Pedido ingresado automáticamente desde tienda-online.html.', estado: 'Despachado', fecha: '2026-10-08', hora: '21:40',
          detalle: [{ id: 1, nombre: 'Tallarines al Huevo', tipo: 'Pastas Secas', cantidad: 3, precioUnitario: 2800, subtotal: 8400 }], total: 8400 },

        { id: 1050, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esDonacion: false, bonificacion: 15,
          empleado: 'Carlos Gómez', observaciones: 'Evento de fin de semana, retira el chef.', estado: 'Pendiente', fecha: '2026-10-07', hora: '09:30',
          fechaEntregaEstimada: '2026-10-20', horaEntregaEstimada: '10:00',
          detalle: [
              { id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pastas Rellenas', cantidad: 15, precioUnitario: 3500, subtotal: 52500 },
              { id: 2, nombre: 'Tallarines al Huevo', tipo: 'Pastas Secas', cantidad: 10, precioUnitario: 2800, subtotal: 28000 }
          ], total: 68425 },

        { id: 1049, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esDonacion: false, bonificacion: 10,
          empleado: 'Eugenia Fernández', observaciones: 'Pedido habitual quincenal.', estado: 'Pendiente', fecha: '2026-10-06', hora: '14:10',
          fechaEntregaEstimada: '2026-10-17', horaEntregaEstimada: '15:30',
          detalle: [{ id: 1, nombre: 'Tallarines al Huevo', tipo: 'Pastas Secas', cantidad: 8, precioUnitario: 2800, subtotal: 22400 }], total: 20160 },

        // Mostrador normal (ni evento ni donación): nace Pendiente y se entrega en el momento.
        { id: 1048, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Pendiente', fecha: '2026-10-06', hora: '10:45',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 6, precioUnitario: 3000, subtotal: 18000 }], total: 18000 },

        { id: 1047, clienteObj: clientes[3], cliente: 'Lucas Fernández', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Despachado', fecha: '2026-10-04', hora: '16:20',
          detalle: [{ id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pastas Rellenas', cantidad: 5, precioUnitario: 3500, subtotal: 17500 }], total: 17500 },

        { id: 1046, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esDonacion: false, bonificacion: 15,
          empleado: 'Carlos Gómez', observaciones: 'Reposición semanal de salón.', estado: 'Pendiente', fecha: '2026-10-02', hora: '08:50',
          detalle: [
              { id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 12, precioUnitario: 3000, subtotal: 36000 },
              { id: 2, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pastas Rellenas', cantidad: 8, precioUnitario: 3500, subtotal: 28000 }
          ], total: 54400 },

        { id: 1045, clienteObj: clientes[3], cliente: 'Lucas Fernández', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Despachado', fecha: '2026-10-01', hora: '11:00',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 4, precioUnitario: 3000, subtotal: 12000 }], total: 12000 },

        { id: 1044, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'En preparación', fecha: '2026-09-30', hora: '09:15',
          detalle: [{ id: 1, nombre: 'Tallarines al Huevo', tipo: 'Pastas Secas', cantidad: 2, precioUnitario: 2800, subtotal: 5600 }], total: 5600 },

        { id: 1043, clienteObj: clientes[3], cliente: 'Lucas Fernández', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'En preparación', fecha: '2026-09-29', hora: '17:40',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 3, precioUnitario: 3000, subtotal: 9000 }], total: 9000 },

        { id: 1042, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esDonacion: false, bonificacion: 10,
          empleado: 'Eugenia Fernández', observaciones: 'Entrega habitual de los lunes.', estado: 'Despachado', fecha: '2026-09-29', hora: '10:30',
          detalle: [{ id: 1, nombre: 'Sorrentinos de Jamón y Queso', tipo: 'Pastas Rellenas', cantidad: 10, precioUnitario: 4200, subtotal: 42000 }], total: 37800 },

        { id: 1041, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esDonacion: false, bonificacion: 15, idPresupuestoOrigen: 5,
          empleado: 'Carlos Gómez', observaciones: 'Entregar en la cocina del hotel, preguntar por el chef Darío.', estado: 'Despachado', fecha: '2026-09-27', hora: '11:00',
          detalle: [
              { id: 1, nombre: 'Sorrentinos de Jamón y Queso', tipo: 'Pastas Rellenas', cantidad: 15, precioUnitario: 4200, subtotal: 63000 },
              { id: 2, nombre: 'Salsa Bolognesa en Pote', tipo: 'Salsas', cantidad: 15, precioUnitario: 1800, subtotal: 27000 }
          ], total: 76500 },

        { id: 1040, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esEvento: true, esDonacion: false, bonificacion: 20, idPresupuestoOrigen: 2,
          empleado: 'Carlos Gómez', observaciones: 'Pedido para evento de fin de mes.', estado: 'Entregado', fecha: '2026-09-24', hora: '08:30',
          fechaEntrega: '2026-09-25', horaEntrega: '14:00',
          detalle: [{ id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pastas Rellenas', cantidad: 20, precioUnitario: 3500, subtotal: 70000 }], total: 56000 },

        { id: 1039, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: true, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: 'Donación para comedor comunitario.', estado: 'Entregado', fecha: '2026-09-30', hora: '12:00',
          fechaEntrega: '2026-09-30', horaEntrega: '13:15',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 5, precioUnitario: 3000, subtotal: 15000 }], total: 0 },

        { id: 1038, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esDonacion: false, bonificacion: 0,
          empleado: 'Carlos Gómez', observaciones: '', estado: 'Cancelada', fecha: '2026-09-23', hora: '09:00',
          detalle: [{ id: 1, nombre: 'Salsa Fileto en Pote', tipo: 'Salsas', cantidad: 10, precioUnitario: 1200, subtotal: 12000 }], total: 12000 },

        { id: 1037, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esDonacion: false, bonificacion: 10,
          empleado: 'Carlos Gómez', observaciones: '', estado: 'Despachado', fecha: '2026-09-21', hora: '10:00',
          detalle: [{ id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pastas Rellenas', cantidad: 12, precioUnitario: 3500, subtotal: 42000 }], total: 37800 },

        { id: 1036, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Despachado', fecha: '2026-09-20', hora: '13:20',
          detalle: [{ id: 1, nombre: 'Salsa Fileto en Pote', tipo: 'Salsas', cantidad: 4, precioUnitario: 1200, subtotal: 4800 }], total: 4800 },

        { id: 1035, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esDonacion: false, bonificacion: 5,
          empleado: 'Carlos Gómez', observaciones: 'Retira el proveedor habitual del hotel.', estado: 'Despachado', fecha: '2026-09-19', hora: '09:40',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 20, precioUnitario: 3000, subtotal: 60000 }], total: 57000 },

        { id: 1034, clienteObj: clientes[3], cliente: 'Lucas Fernández', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Entregado', fecha: '2026-09-18', hora: '16:00',
          fechaEntrega: '2026-09-18', horaEntrega: '18:30',
          detalle: [{ id: 1, nombre: 'Tallarines al Huevo', tipo: 'Pastas Secas', cantidad: 1, precioUnitario: 2800, subtotal: 2800 }], total: 2800 },

        // Pedido entregado con una devolución parcial registrada en su historial.
        { id: 1033, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esDonacion: false, bonificacion: 0,
          empleado: 'Laura Rodríguez', observaciones: '', estado: 'Entregado', devuelto: true, fecha: '2026-09-17', hora: '10:30',
          fechaEntrega: '2026-09-17', horaEntrega: '11:15',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 4, precioUnitario: 3000, subtotal: 12000 }], total: 12000,
          devoluciones: [{ id: 1, registradoPor: 'Laura Rodríguez', motivo: 'El cliente encontró 1 unidad en mal estado.',
              items: [{ nombre: 'Ñoquis de Papa', tipo: 'Pastas Secas', cantidad: 1 }], fecha: '2026-09-18', hora: '09:40' }] }
    ];

    // Atributos de OrdenPedidoCliente: tipo de pedido, cuenta corriente, fecha y hora del pedido y de entrega,
    // presupuesto vinculado y si la orden ya descontó el stock (entregada o despachada).
    pedidos.forEach(p => {
        p.tipo_pedido = p.esEvento ? 'Pedido especial' : (p.tipo === 'Mayorista' ? 'Venta mayorista' : 'Venta de mostrador');
        p.esCuentaCorriente = !!(p.clienteObj && p.clienteObj.tiene_cuenta_corriente && p.tipo === 'Mayorista');
        p.fechaPedido = p.fecha; p.horaPedido = p.hora;
        if (!p.fechaEntregaEstimada) { p.fechaEntregaEstimada = p.fechaEntrega || p.fecha; p.horaEntregaEstimada = p.horaEntrega || p.hora; }
        p.stockDescontado = ['Despachado', 'Entregado'].includes(p.estado);
        p.total = calcularTotalOrdenPedidoSemilla(p);
    });

    const pedidoConDevolucionEjemplo = pedidos.find(p => p.id === 1033);
    const comprobantesDevolucionCliente = [new ComprobanteDevolucionCliente(
        1, pedidoConDevolucionEjemplo.id, 0, '2026-09-18', '09:40', '2026-09-18', '09:40',
        'El cliente encontró 1 unidad en mal estado.', pedidoConDevolucionEjemplo.clienteObj.numero_documento,
        pedidoConDevolucionEjemplo.clienteObj, 'Laura Rodríguez', [new DetalleComprobanteDevolucionCliente(
            1, 'Ñoquis de Papa', 1, false, 'Ñoquis de Papa', 'Pastas Secas', 'Seca'
        )]
    )];
    const ordenesReposicionCliente = [new OrdenReposicionCliente(
        1, empleados[1].legajo, 'Pendiente', '2026-09-19', '10:00', '2026-09-21', '12:00',
        'Reposición de la unidad informada en el comprobante de devolución.',
        [new DetalleOrdenReposicionCliente(1, 4, 1, 'Ñoquis de Papa')], 1, clientes[2].numero_documento, false, 1033
    )];
    comprobantesDevolucionCliente[0].idOrdenReposicionCliente = 1;

    // Presupuestos: cotizaciones previas a confirmar un pedido. Algunos ya se convirtieron en una de las órdenes de arriba.
    const presupuestos = [
        { id: 7, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esEvento: false,
          observaciones: '', estado: 'Pendiente', idPedidoGenerado: null, creadoPor: 'Eugenia Fernández', fecha: '2026-11-26', hora: '11:20', fecha_vencimiento: '2026-12-20',
          detalle: [{ id: 1, nombre: 'Tallarines al Huevo', tipo: 'Pasta', subtipo: 'Seca', cantidad: 2, precioUnitario: 2800, subtotal: 5600 }], total: 5600 },

        { id: 6, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esEvento: true,
          observaciones: 'Presupuesto para evento de cumpleaños empresarial.', estado: 'Pendiente', idPedidoGenerado: null, creadoPor: 'Josefina Silva', fecha: '2026-11-25', hora: '16:40', fecha_vencimiento: '2026-12-20',
          detalle: [
              { id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pasta', subtipo: 'Rellena', cantidad: 25, precioUnitario: 3500, subtotal: 87500 },
              { id: 2, nombre: 'Salsa Fileto en Pote', tipo: 'Salsa', subtipo: 'Clásica', cantidad: 10, precioUnitario: 1200, subtotal: 12000 }
          ], total: 99500 },

        { id: 5, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esEvento: false,
          observaciones: 'Pedido habitual quincenal del hotel.', estado: 'Convertido', idPedidoGenerado: 1041, creadoPor: 'Carlos Gómez', fecha: '2026-09-26', hora: '09:15', fecha_vencimiento: '2026-10-10',
          detalle: [
              { id: 1, nombre: 'Sorrentinos de Jamón y Queso', tipo: 'Pasta', subtipo: 'Rellena', cantidad: 15, precioUnitario: 4200, subtotal: 63000 },
              { id: 2, nombre: 'Salsa Bolognesa en Pote', tipo: 'Salsa', subtipo: 'Clásica', cantidad: 15, precioUnitario: 1800, subtotal: 27000 }
          ], total: 90000 },

        { id: 4, clienteObj: clientes[3], cliente: 'Lucas Fernández', tipo: 'Minorista', esEvento: true,
          observaciones: 'Reunión familiar de cumpleaños.', estado: 'Pendiente', idPedidoGenerado: null, creadoPor: 'Eugenia Fernández', fecha: '2026-09-25', hora: '14:00', fecha_vencimiento: '2026-10-30',
          detalle: [{ id: 1, nombre: 'Ñoquis de Papa', tipo: 'Pasta', subtipo: 'Seca', cantidad: 6, precioUnitario: 3000, subtotal: 18000 }], total: 18000 },

        { id: 3, clienteObj: clientes[2], cliente: 'María Gómez', tipo: 'Minorista', esEvento: false,
          observaciones: '', estado: 'Pendiente', idPedidoGenerado: null, creadoPor: 'Josefina Silva', fecha: '2026-09-23', hora: '10:05', fecha_vencimiento: '2026-10-20',
          detalle: [{ id: 1, nombre: 'Salsa Fileto en Pote', tipo: 'Salsa', subtipo: 'Clásica', cantidad: 3, precioUnitario: 1200, subtotal: 3600 }], total: 3600 },

        { id: 2, clienteObj: clientes[1], cliente: 'Restaurante Don Mosa', tipo: 'Mayorista', esEvento: true,
          observaciones: 'Pedido para evento de fin de mes.', estado: 'Convertido', idPedidoGenerado: 1040, creadoPor: 'Carlos Gómez', fecha: '2026-09-22', hora: '08:00', fecha_vencimiento: '2026-10-07',
          detalle: [{ id: 1, nombre: 'Ravioles de Ricotta y Verdura', tipo: 'Pasta', subtipo: 'Rellena', cantidad: 20, precioUnitario: 3500, subtotal: 70000 }], total: 70000 },

        { id: 1, clienteObj: clientes[0], cliente: 'Hotel Plaza S.A.', tipo: 'Mayorista', esEvento: true,
          observaciones: 'Evento de fin de año para el personal del hotel.', estado: 'Pendiente', idPedidoGenerado: null, creadoPor: 'Josefina Silva', fecha: '2026-09-20', hora: '17:30', fecha_vencimiento: '2026-10-05',
          detalle: [
              { id: 1, nombre: 'Sorrentinos de Jamón y Queso', tipo: 'Pasta', subtipo: 'Rellena', cantidad: 30, precioUnitario: 4200, subtotal: 126000 },
              { id: 2, nombre: 'Salsa Fileto en Pote', tipo: 'Salsa', subtipo: 'Clásica', cantidad: 20, precioUnitario: 1200, subtotal: 24000 }
          ], total: 150000 }
    ];

    // Presupuesto de cliente: tipo de presupuesto (evento, cena o fiesta) y estados Pendiente, Aceptado y Rechazado
    // (vencido no es un estado: se calcula con la fecha de vencimiento).
    presupuestos.forEach(pr => {
        pr.tipo_presupuesto = pr.esEvento ? 'Evento' : 'Cena';
        pr.esEvento = true;
        if (pr.estado === 'Convertido') pr.estado = 'Aceptado';
        if (pr.estado === 'Anulado') pr.estado = 'Rechazado';
        pr.total = calcularTotalOrdenPedido(pr);
    });
    pedidos.filter(p => p.idPresupuestoOrigen).forEach(p => {
        const pr = presupuestos.find(x => x.id === p.idPresupuestoOrigen);
        if (pr) { pr.estado = 'Aceptado'; pr.idPedidoGenerado = p.id; }
    });

    // El Comprobante de Venta se emite al registrar la orden (inclusión): toda orden que no sea donación tiene uno.
    let contadorComprobanteVenta = 1;
    const comprobantesVenta = pedidos.slice().reverse().filter(pedido => !pedido.esDonacion).map(pedido => {
        const idComprobante = contadorComprobanteVenta++;
        return {
            id_comprobante_venta_cliente: idComprobante,
            id_tipo_comprobante_venta: (pedido.clienteObj && pedido.clienteObj.condicion_iva === 'Responsable Inscripto') ? 1 : 2,
            id_orden_pedido_cliente: pedido.id,
            id_cliente: pedido.clienteObj ? pedido.clienteObj.numero_documento : null,
            clienteObj: pedido.clienteObj,
            cliente: pedido.cliente,
            id_empleado: pedido.empleado,
            fecha_emision: pedido.fecha,
            hora_emision: pedido.hora,
            condicion_venta: pedido.esCuentaCorriente ? 'Cuenta Corriente' : 'Contado',
            esEvento: !!pedido.esEvento,
            esDonacion: !!pedido.esDonacion,
            esWeb: !!pedido.esWeb,
            es_anulado: pedido.estado === 'Cancelada',
            motivo_anulacion: pedido.estado === 'Cancelada' ? 'Pedido cancelado.' : '',
            subtotal: (pedido.detalle || []).reduce((acc, i) => acc + i.subtotal, 0),
            porcentaje_bonificacion: pedido.esDonacion ? 100 : (pedido.bonificacion || 0),
            total: pedido.total,
            observaciones: pedido.observaciones || '',
            detalle: (pedido.detalle || []).map(i => ({
                id_comprobante_venta_cliente: idComprobante, id_producto: i.nombre, tipo: i.tipo, subtipo: i.subtipo, nombre: i.nombre,
                cantidad: i.cantidad, precio_unitario: i.precioUnitario, total: i.subtotal
            }))
        };
    }).reverse();

    // Remitos de entrega a cliente (RemitoCliente): despachos con vehículo propio de pedidos mayoristas y especiales.
    let contadorRemitoCliente = 1;
    const remitosCliente = pedidos.slice().reverse()
        .filter(p => ['Despachado', 'Entregado'].includes(p.estado) && ['Venta mayorista', 'Pedido especial'].includes(p.tipo_pedido))
        .map(p => ({
            idRemitoCliente: contadorRemitoCliente++, idOrdenPedidoCliente: p.id,
            fechaEmision: p.fechaEntregaEstimada || p.fecha, horaEmision: '08:00',
            fechaEntrega: p.fechaEntrega || p.fechaEntregaEstimada || p.fecha, horaEntrega: p.horaEntrega || p.horaEntregaEstimada || '10:00',
            firmaRecepcion: p.estado === 'Entregado' ? 'Recibido por el cliente' : '', observaciones: '',
            detalle: p.detalle.map(i => ({ nombre: i.nombre, cantidad: i.cantidad }))
        }));

    // Pagos ya recibidos para los pedidos que llegaron a "Entregado" (simulan cobros históricos previos a esta sesión).
    let contadorComprobantePago = 1;
    const comprobantesPago = [];
    const pagosHistoricos = [
        { idPedido: 1034, idMedioPago: 1, fecha: '2026-09-18', hora: '18:35', condicionPago: 'Contado', empleado: 'Laura Rodríguez' },
        { idPedido: 1040, idMedioPago: 3, fecha: '2026-09-25', hora: '14:10', condicionPago: 'Cuenta Corriente', empleado: 'Carlos Gómez' },
        { idPedido: 1035, idMedioPago: 2, fecha: '2026-09-19', hora: '10:05', condicionPago: 'Contado', empleado: 'Laura Rodríguez' },
        { idPedido: 1036, idMedioPago: 1, fecha: '2026-09-20', hora: '13:50', condicionPago: 'Contado', empleado: 'Valentina Suárez' },
        { idPedido: 1037, idMedioPago: 4, fecha: '2026-09-21', hora: '11:15', condicionPago: 'Contado', empleado: 'Laura Rodríguez' },
        { idPedido: 1041, idMedioPago: 3, fecha: '2026-09-27', hora: '12:00', condicionPago: 'Cuenta Corriente', empleado: 'Carlos Gómez' },
        { idPedido: 1042, idMedioPago: 1, fecha: '2026-09-29', hora: '11:00', condicionPago: 'Contado', empleado: 'Josefina Silva' }
    ];
    pagosHistoricos.forEach(pago => {
        const cv = comprobantesVenta.find(c => c.id_orden_pedido_cliente === pago.idPedido);
        if (!cv || !cv.total) return;
        comprobantesPago.push({
            id_comprobante_pago_cliente: contadorComprobantePago++,
            id_orden_pedido_cliente: pago.idPedido,
            id_comprobante_venta_cliente: cv.id_comprobante_venta_cliente,
            fecha_emision: pago.fecha, hora_emision: pago.hora, fecha_anulacion: '', motivo_anulacion: '',
            id_cliente: cv.id_cliente,
            clienteObj: cv.clienteObj,
            cliente: cv.cliente,
            esEvento: !!cv.esEvento,
            esDonacion: !!cv.esDonacion,
            esWeb: !!cv.esWeb,
            id_medio_pago: pago.idMedioPago,
            fecha_pago: pago.fecha,
            hora_pago: pago.hora,
            condicion_pago: pago.condicionPago,
            empleado: pago.empleado,
            importe: cv.total,
            observaciones: '',
            es_anulado: false
        });
    });

    // Presupuestos de Proveedores: cotizaciones de materia prima previas a confirmar una orden de compra.
    // (Los de ejemplo no traen archivo adjunto; los nuevos se cargan subiendo el archivo del proveedor.)
    const presupuestosProveedor = [
        { id_presupuesto_proveedor: 6, proveedorObj: proveedores[2], proveedor: proveedores[2].nombreMostrado,
          fecha_emision: '2026-10-04', hora_emision: '10:00', condicion_entrega: 'Entrega en fábrica', fecha_vencimiento: '2026-10-25',
          estado: 'Confirmado', fecha_confirmacion: '2026-10-06', empleado: 'Laura Rodríguez', idOrdenCompraGenerada: null, observaciones: '',
          detalle: [{ clave: 'ricotta', tipo: 'Ricotta', marca: 'Lácteos Santa Rosa', nombre: 'Ricotta Fresca (Balde 10kg)', cantidad: 6, precio_unitario: 15000, subtotal: 90000 }],
          total_estimado: 90000 },

        { id_presupuesto_proveedor: 5, proveedorObj: proveedores[4], proveedor: proveedores[4].nombreMostrado,
          fecha_emision: '2026-09-30', hora_emision: '15:40', condicion_entrega: 'Entrega en fábrica', fecha_vencimiento: '2026-10-18',
          estado: 'Convertido', empleado: 'Carlos Gómez', idOrdenCompraGenerada: 104, observaciones: 'Reposición de condimentos para la línea de salsas.',
          detalle: [{ clave: 'condimentos', tipo: 'Condimentos', marca: 'Condimentos Córdoba', nombre: 'Surtido de Especias (Caja 20kg)', cantidad: 2, precio_unitario: 45000, subtotal: 90000 }],
          total_estimado: 90000 },

        { id_presupuesto_proveedor: 4, proveedorObj: proveedores[3], proveedor: proveedores[3].nombreMostrado,
          fecha_emision: '2026-09-18', hora_emision: '09:50', condicion_entrega: 'Retira el proveedor habitual', fecha_vencimiento: '2026-10-05',
          estado: 'Pendiente', empleado: 'Martín Acosta', idOrdenCompraGenerada: null, observaciones: '',
          detalle: [{ clave: 'embalajes', tipo: 'Embalajes', marca: 'Embalajes del Norte', nombre: 'Cajas de Packaging (Pack x200)', cantidad: 3, precio_unitario: 30000, subtotal: 90000 }],
          total_estimado: 90000 },

        { id_presupuesto_proveedor: 3, proveedorObj: proveedores[1], proveedor: proveedores[1].nombreMostrado,
          fecha_emision: '2026-10-02', hora_emision: '09:30', condicion_entrega: 'Entrega en fábrica', fecha_vencimiento: '2026-10-20',
          estado: 'Confirmado', fecha_confirmacion: '2026-10-03', fecha_notificacion: '2026-10-03', empleado: 'Laura Rodríguez', idOrdenCompraGenerada: null, observaciones: '',
          detalle: [{ clave: 'huevos', tipo: 'Huevos', marca: 'Avícola Sur', nombre: 'Huevos Frescos (Cajón 30 dzn)', cantidad: 4, precio_unitario: 18000, subtotal: 72000 }],
          total_estimado: 72000 },

        { id_presupuesto_proveedor: 2, proveedorObj: proveedores[0], proveedor: proveedores[0].nombreMostrado,
          fecha_emision: '2026-09-28', hora_emision: '11:00', condicion_entrega: 'Retira el proveedor habitual', fecha_vencimiento: '2026-10-15',
          estado: 'Convertido', empleado: 'Carlos Gómez', idOrdenCompraGenerada: 102, observaciones: 'Pedido mensual de harina.',
          detalle: [{ clave: 'harina', tipo: 'Harina', marca: 'Molinos Cañuelas', nombre: 'Harina 0000 (Bolsa 50kg)', cantidad: 10, precio_unitario: 25000, subtotal: 250000 }],
          total_estimado: 250000 },

        { id_presupuesto_proveedor: 1, proveedorObj: proveedores[0], proveedor: proveedores[0].nombreMostrado,
          fecha_emision: '2026-09-15', hora_emision: '10:15', condicion_entrega: 'Entrega en fábrica', fecha_vencimiento: '2026-09-30',
          estado: 'Pendiente', empleado: 'Martín Acosta', idOrdenCompraGenerada: null, observaciones: '',
          detalle: [{ clave: 'harina', tipo: 'Harina', marca: 'Molinos Cañuelas', nombre: 'Harina 0000 (Bolsa 50kg)', cantidad: 5, precio_unitario: 25000, subtotal: 125000 }],
          total_estimado: 125000 }
    ];

    // Órdenes de Compra: algunas surgen de un presupuesto ya convertido, otras se emiten directamente.
    const ordenesCompra = [
        { id: 105, id_presupuesto_proveedor: null, proveedorObj: proveedores[5], proveedor: proveedores[5].nombreMostrado,
          fecha_emision: '2026-10-06', hora_emision: '08:30', condicion_pago: 'Contado', estado: 'Enviada', observaciones: 'Flete para distribución semanal.',
          detalle: [{ clave: 'logistica', tipo: 'Servicio', marca: 'TransPastas', nombre: 'Flete de Distribución', cantidad: 1, precioUnitario: 45000, subtotal: 45000 }],
          total: 45000 },

        { id: 104, id_presupuesto_proveedor: 5, proveedorObj: proveedores[4], proveedor: proveedores[4].nombreMostrado,
          fecha_emision: '2026-10-01', hora_emision: '16:00', condicion_pago: 'Cuenta Corriente', estado: 'Recibida', observaciones: 'Reposición de condimentos para la línea de salsas.',
          detalle: [{ clave: 'condimentos', tipo: 'Condimentos', marca: 'Condimentos Córdoba', nombre: 'Surtido de Especias (Caja 20kg)', cantidad: 2, precioUnitario: 45000, subtotal: 90000 }],
          total: 90000 },

        { id: 103, id_presupuesto_proveedor: null, proveedorObj: proveedores[2], proveedor: proveedores[2].nombreMostrado,
          fecha_emision: '2026-09-22', hora_emision: '11:30', condicion_pago: 'Contado', estado: 'Cancelada', observaciones: 'Se canceló por error en el pedido.',
          detalle: [{ clave: 'ricotta', tipo: 'Ricotta', marca: 'Lácteos Santa Rosa', nombre: 'Ricotta Fresca (Balde 10kg)', cantidad: 4, precioUnitario: 15000, subtotal: 60000 }],
          total: 60000 },

        { id: 102, id_presupuesto_proveedor: 2, proveedorObj: proveedores[0], proveedor: proveedores[0].nombreMostrado,
          fecha_emision: '2026-09-29', hora_emision: '09:00', condicion_pago: 'Cuenta Corriente', estado: 'Enviada', observaciones: 'Pedido mensual de harina.',
          detalle: [{ clave: 'harina', tipo: 'Harina', marca: 'Molinos Cañuelas', nombre: 'Harina 0000 (Bolsa 50kg)', cantidad: 10, precioUnitario: 25000, subtotal: 250000 }],
          total: 250000 },

        { id: 101, id_presupuesto_proveedor: null, proveedorObj: proveedores[1], proveedor: proveedores[1].nombreMostrado,
          fecha_emision: '2026-09-10', hora_emision: '15:20', condicion_pago: 'Contado', estado: 'Recibida', observaciones: '',
          detalle: [{ clave: 'huevos', tipo: 'Huevos', marca: 'Avícola Sur', nombre: 'Huevos Frescos (Cajón 30 dzn)', cantidad: 2, precioUnitario: 18000, subtotal: 36000 }],
          total: 36000 }
    ];

    // Comprobantes de ejemplo asociados a proveedores y compras existentes.
    const comprobantesCompraProveedor = [
        { id: 1, id_orden_compra_proveedor: 102, proveedorObj: proveedores[0], proveedor: proveedores[0].nombreMostrado, fecha_emision: '2026-09-29', total: 250000, empleado: 'Carlos Gómez', archivo: crearPDFComprobanteEjemplo('EJEMPLO-FC-0001.pdf', proveedores[0].nombreMostrado, '2026-09-29', 250000) },
        { id: 2, id_orden_compra_proveedor: 101, proveedorObj: proveedores[1], proveedor: proveedores[1].nombreMostrado, fecha_emision: '2026-09-11', total: 36000, empleado: 'Laura Rodríguez', archivo: crearPDFComprobanteEjemplo('EJEMPLO-FC-0002.pdf', proveedores[1].nombreMostrado, '2026-09-11', 36000) },
        { id: 3, id_orden_compra_proveedor: 104, proveedorObj: proveedores[4], proveedor: proveedores[4].nombreMostrado, fecha_emision: '2026-10-01', total: 90000, empleado: 'Carlos Gómez', archivo: crearPDFComprobanteEjemplo('EJEMPLO-FC-0003.pdf', proveedores[4].nombreMostrado, '2026-10-01', 90000) },
        { id: 4, id_orden_compra_proveedor: 105, proveedorObj: proveedores[5], proveedor: proveedores[5].nombreMostrado, fecha_emision: '2026-10-06', total: 45000, empleado: 'Laura Rodríguez', archivo: crearPDFComprobanteEjemplo('EJEMPLO-FC-0004.pdf', proveedores[5].nombreMostrado, '2026-10-06', 45000) }
    ];
    const comprobantesPagoProveedor = [
        { id: 1, id_comprobante_compra_proveedor: 1, proveedorObj: proveedores[0], proveedor: proveedores[0].nombreMostrado, fecha_emision: '2026-10-02', total: 250000, empleado: 'Carlos Gómez', condicion: 'Vigente', archivo: crearPDFComprobanteEjemplo('EJEMPLO-PAGO-0001.pdf', proveedores[0].nombreMostrado, '2026-10-02', 250000) },
        { id: 2, id_comprobante_compra_proveedor: 2, proveedorObj: proveedores[1], proveedor: proveedores[1].nombreMostrado, fecha_emision: '2026-09-12', total: 36000, empleado: 'Laura Rodríguez', condicion: 'Vigente', archivo: crearPDFComprobanteEjemplo('EJEMPLO-PAGO-0002.pdf', proveedores[1].nombreMostrado, '2026-09-12', 36000) },
        { id: 3, id_comprobante_compra_proveedor: 3, proveedorObj: proveedores[4], proveedor: proveedores[4].nombreMostrado, fecha_emision: '2026-10-05', total: 90000, empleado: 'Carlos Gómez', condicion: 'Vigente', archivo: crearPDFComprobanteEjemplo('EJEMPLO-PAGO-0003.pdf', proveedores[4].nombreMostrado, '2026-10-05', 90000) }
    ];

    // Remitos de Proveedores: mercadería ya recibida contra una Orden de Compra (las Órdenes "Enviada" todavía no tienen remito).
    const remitos = [
        { id_remito_proveedor: 2, id_proveedor: proveedores[4].numero_documento, proveedorObj: proveedores[4], proveedor: proveedores[4].nombreMostrado,
          id_orden_compra_proveedor: 104, fecha_emision: '2026-10-01', hora_emision: '16:05', fecha_entrega: '2026-10-02', hora_entrega: '10:30',
          firma_recepcion: 'Carlos Gómez', observaciones: '',
          detalle: [{ clave: 'condimentos', tipo: 'Condimentos', marca: 'Condimentos Córdoba', nombre: 'Surtido de Especias (Caja 20kg)', cantidad: 2 }] },

        { id_remito_proveedor: 1, id_proveedor: proveedores[1].numero_documento, proveedorObj: proveedores[1], proveedor: proveedores[1].nombreMostrado,
          id_orden_compra_proveedor: 101, fecha_emision: '2026-09-10', hora_emision: '15:25', fecha_entrega: '2026-09-11', hora_entrega: '09:00',
          firma_recepcion: 'Laura Rodríguez', observaciones: 'Entrega completa, sin faltantes.',
          detalle: [{ clave: 'huevos', tipo: 'Huevos', marca: 'Avícola Sur', nombre: 'Huevos Frescos (Cajón 30 dzn)', cantidad: 2 }] }
    ];

    // Órdenes de Producción: datos de prueba. Las Planificadas todavía no reservan stock; Reservada aparta MP,
    // En proceso ya la consumió y Finalizada ya pasó por el Cierre.
    const ordenesProduccion = [
        { id_orden_produccion: 7, id_empleado: 'Carlos Gómez', id_receta: 2,
          fecha_emision: '2026-10-12', hora_emision: '09:30', fecha_inicio: '2026-10-13', hora_inicio: '08:00', fecha_fin: '2026-10-13', hora_fin: '16:00',
          fecha_vencimiento: '2026-11-12', estado: 'Finalizada', observaciones: 'Producción semanal de pastas secas.', stockDescontado: true,
          detalleProductos: [
              { id_receta: 2, nombre_producto: 'Tallarines al Huevo', nombre_receta: 'Receta Tallarines al Huevo', cantidad_planificada: 10, cantidad_real: 9.8, numero_lote_proyectado: 'LOT-8', numero_lote_definitivo: null, fecha_vencimiento: '2026-11-12' }
          ],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 6, cantidad_real: 6.2 }, { id_materia_prima: 2, nombre: 'Huevos Frescos', cantidad_planificada: 1, cantidad_real: 1 }] },

        { id_orden_produccion: 6, id_empleado: 'Laura Rodríguez', id_receta: 1,
          fecha_emision: '2026-10-10', hora_emision: '11:00', fecha_inicio: '2026-10-11', hora_inicio: '07:30', fecha_fin: '2026-10-11', hora_fin: '13:00',
          fecha_vencimiento: '2026-10-26', estado: 'Finalizada', observaciones: '', stockDescontado: true,
          detalleProductos: [
              { id_receta: 1, nombre_producto: 'Ravioles de Ricotta y Verdura', nombre_receta: 'Receta Ravioles de Ricotta', cantidad_planificada: 6, cantidad_real: 6, numero_lote_proyectado: 'LOT-6', numero_lote_definitivo: null, fecha_vencimiento: '2026-10-26' }
          ],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 2.4, cantidad_real: 2.5 }, { id_materia_prima: 3, nombre: 'Ricotta Fresca', cantidad_planificada: 1.8, cantidad_real: 1.9 }] },

        { id_orden_produccion: 5, id_empleado: 'Carlos Gómez', id_receta: 2,
          fecha_emision: '2026-10-08', hora_emision: '08:15', fecha_inicio: '2026-10-08', hora_inicio: '09:00', fecha_fin: '2026-10-08', hora_fin: '12:00',
          fecha_vencimiento: '2026-11-07', estado: 'Finalizada', observaciones: 'Reposición de stock de pastas secas.', stockDescontado: true,
          detalleProductos: [{ id_receta: 2, nombre_producto: 'Tallarines al Huevo', nombre_receta: 'Receta Tallarines al Huevo', cantidad_planificada: 5, cantidad_real: 5, numero_lote_proyectado: 'LOT-5', numero_lote_definitivo: null, fecha_vencimiento: '2026-11-07' }],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 3, cantidad_real: 3.1 }, { id_materia_prima: 2, nombre: 'Huevos Frescos', cantidad_planificada: 0.5, cantidad_real: 0.5 }] },

        { id_orden_produccion: 4, id_empleado: 'Laura Rodríguez', id_receta: 2,
          fecha_emision: '2026-10-07', hora_emision: '09:00', fecha_inicio: '2026-11-03', hora_inicio: '08:00', fecha_fin: '2026-11-03', hora_fin: '12:00',
          estado: 'Reservada', observaciones: '', stockDescontado: false, stockReservado: true,
          detalleProductos: [{ id_receta: 2, nombre_producto: 'Tallarines al Huevo', nombre_receta: 'Receta Tallarines al Huevo', cantidad_planificada: 2, cantidad_real: null, numero_lote_proyectado: 'LOT-4', numero_lote_definitivo: null, fecha_vencimiento: null }],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 1.2 }, { id_materia_prima: 2, nombre: 'Huevos Frescos', cantidad_planificada: 0.2 }] },

        { id_orden_produccion: 3, id_empleado: 'Carlos Gómez', id_receta: 3,
          fecha_emision: '2026-10-06', hora_emision: '10:30', fecha_inicio: '2026-11-04', hora_inicio: '07:00', fecha_fin: '2026-11-04', hora_fin: '10:00',
          estado: 'Planificada', observaciones: '', stockDescontado: false, stockReservado: false,
          detalleProductos: [{ id_receta: 3, nombre_producto: 'Ñoquis de Papa', nombre_receta: 'Receta Ñoquis de Papa', cantidad_planificada: 3, cantidad_real: null, numero_lote_proyectado: 'LOT-3', numero_lote_definitivo: null, fecha_vencimiento: null }],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 0.9 }] },

        { id_orden_produccion: 2, id_empleado: 'Carlos Gómez', id_receta: 1,
          fecha_emision: '2026-10-05', hora_emision: '08:00', fecha_inicio: '2026-10-06', hora_inicio: '07:00', fecha_fin: '2026-10-06', hora_fin: '11:00',
          estado: 'En proceso', observaciones: 'Producción para reponer stock de góndola.', stockDescontado: true,
          detalleProductos: [{ id_receta: 1, nombre_producto: 'Ravioles de Ricotta y Verdura', nombre_receta: 'Receta Ravioles de Ricotta', cantidad_planificada: 10, cantidad_real: null, numero_lote_proyectado: 'LOT-2', numero_lote_definitivo: null, fecha_vencimiento: null }],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 4 }, { id_materia_prima: 3, nombre: 'Ricotta Fresca', cantidad_planificada: 3 }] },

        { id_orden_produccion: 1, id_empleado: 'Laura Rodríguez', id_receta: 3,
          fecha_emision: '2026-10-04', hora_emision: '14:00', fecha_inicio: '2026-10-09', hora_inicio: '08:00', fecha_fin: '2026-10-09', hora_fin: '11:00',
          estado: 'En proceso', observaciones: '', stockDescontado: true,
          detalleProductos: [{ id_receta: 3, nombre_producto: 'Ñoquis de Papa', nombre_receta: 'Receta Ñoquis de Papa', cantidad_planificada: 15, cantidad_real: null, numero_lote_proyectado: 'LOT-1', numero_lote_definitivo: null, fecha_vencimiento: null }],
          detalleMateriaPrima: [{ id_materia_prima: 1, nombre: 'Harina 0000', cantidad_planificada: 4.5 }] }
    ];

    // Órdenes de Mantenimiento: datos de prueba cubriendo los 5 estados del diagrama de estados del TP.
    const ordenesMantenimiento = [
        { id_orden_mantenimiento: 5, id_tipo_mantenimiento: 'Preventivo', id_empleado: 'Laura Rodríguez',
          fecha_emision: '2026-09-15', estado: 'Cancelada', observaciones: 'Se canceló por falta de disponibilidad de la línea.',
          detalle: [{ id_maquinaria: 1, nombre_maquinaria: 'Sobadora Industrial', fecha_inicio: '2026-09-15', hora_inicio: '08:00', fecha_fin: '', hora_fin: '', tareas_realizadas: 'Mantenimiento programado' }] },

        { id_orden_mantenimiento: 4, id_tipo_mantenimiento: 'Correctivo', id_empleado: 'Carlos Gómez',
          fecha_emision: '2026-09-20', estado: 'Suspendida', observaciones: 'Se espera repuesto importado.',
          detalle: [{ id_maquinaria: 4, nombre_maquinaria: 'Cortadora de Ravioles', fecha_inicio: '2026-09-20', hora_inicio: '09:30', fecha_fin: '', hora_fin: '', tareas_realizadas: 'Cambio de cuchillas de corte' }] },

        { id_orden_mantenimiento: 3, id_tipo_mantenimiento: 'Preventivo', id_empleado: 'Laura Rodríguez',
          fecha_emision: '2026-10-05', estado: 'Pendiente', observaciones: '',
          detalle: [{ id_maquinaria: 2, nombre_maquinaria: 'Envasadora al Vacío', fecha_inicio: '2026-10-09', hora_inicio: '08:00', fecha_fin: '', hora_fin: '', tareas_realizadas: 'Revisión de sellado y bomba de vacío' }] },

        { id_orden_mantenimiento: 2, id_tipo_mantenimiento: 'Correctivo', id_empleado: 'Carlos Gómez',
          fecha_emision: '2026-10-03', estado: 'En proceso', observaciones: 'La máquina quedó fuera de servicio hasta finalizar.',
          detalle: [{ id_maquinaria: 3, nombre_maquinaria: 'Amasadora Doble Brazo', fecha_inicio: '2026-10-03', hora_inicio: '09:00', fecha_fin: '', hora_fin: '', tareas_realizadas: 'Reemplazo de motor reductor' }] },

        { id_orden_mantenimiento: 1, id_tipo_mantenimiento: 'Preventivo', id_empleado: 'Carlos Gómez',
          fecha_emision: '2026-10-01', estado: 'Finalizada', observaciones: '',
          detalle: [{ id_maquinaria: 1, nombre_maquinaria: 'Sobadora Industrial', fecha_inicio: '2026-10-01', hora_inicio: '08:00', fecha_fin: '2026-10-01', hora_fin: '10:00', tareas_realizadas: 'Lubricación y ajuste de rodillos' }] }
    ];

    return {
        clientes, proveedores, empleados, maquinaria, productos, materiasPrimas, recetas, detallesReceta, pedidos, comprobantesVenta, comprobantesPago, comprobantesDevolucionCliente, ordenesReposicionCliente,
        presupuestos, remitosCliente, presupuestosProveedor, pedidosMateriaPrima: [], comprobantesCompraProveedor, comprobantesPagoProveedor, comprobantesProveedorDemoInicializados: true, remitos,
        ordenesProduccion, ordenesMantenimiento, ordenesCompra,
        cajaDiaria: 0,
        contadores: {
            recibo: 1, ordenCompra: 106, lote: 10, pedido: 1053, empleado: 9, maquinaria: 5, ordenMant: 6, ordenProduccion: 8,
            comprobanteVenta: contadorComprobanteVenta, comprobantePago: contadorComprobantePago, comprobanteDevolucionCliente: 2, ordenReposicionCliente: 2, presupuesto: 8, presupuestoProveedor: 7,
            comprobanteCompraProveedor: 5, comprobantePagoProveedor: 4, pedidoMateriaPrima: 1, remito: 3, remitoCliente: contadorRemitoCliente,
            producto: productos.length + 1, materiaPrima: materiasPrimas.length + 1, receta: recetas.length + 1
        }
    };
}

function revivirPersona(obj, Clase) {
    return Object.setPrototypeOf(obj, Clase.prototype);
}

// Tablas del sistema que se guardan en la sesión. Las constantes se reemplazan "en el lugar" (mismo arreglo)
// para que todas las funciones que ya las referencian sigan viendo los datos cargados.
const TABLAS_SISTEMA_PERSISTIDAS = {
    provincias: [dbProvincias, Provincia], localidades: [dbLocalidades, Localidad], calles: [dbCalles, Calle],
    codigosPostales: [dbCodigosPostales, CodigoPostal], tiposIva: [dbTiposIva], tiposDocumento: [dbTiposDocumento],
    tiposCliente: [dbTiposCliente], tiposPedido: [dbTiposPedido], tiposPresupuesto: [dbTiposPresupuesto],
    tiposProducto: [dbTiposProducto, TipoProducto], subtiposProducto: [dbSubtiposProducto, SubtipoProducto],
    unidadesMedida: [dbUnidadesMedida], tiposMateriaPrima: [dbTiposMateriaPrima], marcas: [dbMarcas],
    mediosPago: [MEDIOS_PAGO], tiposComprobanteVenta: [TIPOS_COMPROBANTE_VENTA],
    tiposMantenimiento: [dbTiposMantenimiento]
};

function restaurarTablasSistema(guardadas) {
    Object.entries(TABLAS_SISTEMA_PERSISTIDAS).forEach(([clave, [arreglo, Clase]]) => {
        const filas = guardadas && guardadas[clave];
        if (!Array.isArray(filas) || !filas.length) return;
        arreglo.splice(0, arreglo.length, ...filas.map(f => Clase ? Object.setPrototypeOf(f, Clase.prototype) : f));
    });
}

function serializarTablasSistema() {
    return Object.fromEntries(Object.entries(TABLAS_SISTEMA_PERSISTIDAS).map(([clave, [arreglo]]) => [clave, arreglo]));
}

// Los domicilios guardan una copia de la calle: se reemplaza por la Calle vigente (mismo id) para que un cambio
// de nombre o de código postal hecho en "Tablas del sistema" se vea en todos los registros.
function calleVigente(calleObj) {
    return calleObj ? (dbCalles.find(c => c.id_calle === calleObj.id_calle) || calleObj) : calleObj;
}

function cargarDatos() {
    const crudo = sessionStorage.getItem(CLAVE_ALMACENAMIENTO);
    if (!crudo) return crearDatosIniciales();
    try {
        const datos = JSON.parse(crudo);
        if (!datos.comprobantesProveedorDemoInicializados) {
            const datosEjemploComprobantes = crearDatosIniciales();
            if (!(datos.comprobantesCompraProveedor || []).length) datos.comprobantesCompraProveedor = datosEjemploComprobantes.comprobantesCompraProveedor;
            if (!(datos.comprobantesPagoProveedor || []).length) datos.comprobantesPagoProveedor = datosEjemploComprobantes.comprobantesPagoProveedor;
            datos.comprobantesProveedorDemoInicializados = true;
        }
        restaurarTablasSistema(datos.tablasSistema);
        datos.clientes = datos.clientes.map(c => revivirPersona(c, Cliente));
        datos.proveedores = datos.proveedores.map(p => revivirPersona(p, Proveedor));
        datos.empleados = datos.empleados.map(e => revivirPersona(e, Empleado));
        [...datos.clientes, ...datos.proveedores, ...datos.empleados].forEach(per => { per.calleObj = calleVigente(per.calleObj); });
        // Los pedidos y comprobantes guardan el documento del cliente para volver a enlazar la MISMA instancia tras recargar.
        datos.pedidos = (datos.pedidos || []).map(p => {
            const { clienteDocumento, ...resto } = p;
            resto.clienteObj = datos.clientes.find(c => c.numero_documento === clienteDocumento) || null;
            resto.calleEntregaObj = calleVigente(resto.calleEntregaObj);
            if (resto.estado === 'Listo') resto.estado = 'Despachado';
            if (resto.estado === 'Devuelto') { resto.estado = 'Entregado'; resto.devuelto = true; }
            return resto;
        });
        if (!Array.isArray(datos.comprobantesDevolucionCliente)) {
            datos.comprobantesDevolucionCliente = [];
            datos.pedidos.forEach(pedido => (pedido.devoluciones || []).forEach(d => {
                const idComprobante = datos.comprobantesDevolucionCliente.length + 1;
                const fecha = d.fecha || pedido.fecha;
                const hora = d.hora || pedido.hora || '00:00';
                const detalle = (d.items || []).map(item => new DetalleComprobanteDevolucionCliente(
                    idComprobante, item.idProducto ?? item.id ?? item.nombre, item.cantidad, false,
                    item.nombre || String(item.idProducto || item.id || ''), item.tipo || '', item.subtipo || ''
                ));
                datos.comprobantesDevolucionCliente.push(new ComprobanteDevolucionCliente(
                    idComprobante, pedido.id, 0, fecha, hora, fecha, hora, d.motivo || 'Devolución registrada anteriormente.',
                    pedido.clienteObj?.numero_documento, pedido.clienteObj, d.registradoPor || pedido.empleado || '', detalle
                ));
            }));
        }
        datos.comprobantesDevolucionCliente = datos.comprobantesDevolucionCliente.map(c => {
            const { clienteDocumento, ...resto } = c;
            resto.clienteObj = datos.clientes.find(cliente => cliente.numero_documento === (clienteDocumento || resto.idCliente)) || null;
            resto.detalle = (resto.detalle || []).map(d => Object.setPrototypeOf(d, DetalleComprobanteDevolucionCliente.prototype));
            return Object.setPrototypeOf(resto, ComprobanteDevolucionCliente.prototype);
        });
        if (!Array.isArray(datos.ordenesReposicionCliente)) {
            datos.ordenesReposicionCliente = crearDatosIniciales().ordenesReposicionCliente;
        }
        datos.ordenesReposicionCliente = datos.ordenesReposicionCliente.map(o => {
            const resto = { ...o, idEstado: o.idEstado ?? o.estado ?? 1 };
            resto.detalle = (resto.detalle || []).map(d => Object.setPrototypeOf(d, DetalleOrdenReposicionCliente.prototype));
            return Object.setPrototypeOf(resto, OrdenReposicionCliente.prototype);
        });
        datos.ordenesProduccion = (datos.ordenesProduccion || []).map(o => {
            if (o.estado === 'A iniciar') o.estado = 'Planificada';
            if (o.estado === 'En Proceso') o.estado = 'En proceso';
            if (o.estado === 'Planificada' && o.stockDescontado === undefined) o.stockDescontado = false;
            if (o.estado === 'Reservada') o.stockReservado = true;
            return o;
        });
        datos.comprobantesVenta = (datos.comprobantesVenta || []).map(cv => {
            const { clienteDocumento, ...resto } = cv;
            resto.clienteObj = datos.clientes.find(c => c.numero_documento === clienteDocumento) || null;
            return resto;
        });
        datos.comprobantesPago = (datos.comprobantesPago || []).map(cp => {
            const { clienteDocumento, ...resto } = cp;
            resto.clienteObj = datos.clientes.find(c => c.numero_documento === clienteDocumento) || null;
            return resto;
        });
        datos.presupuestos = (datos.presupuestos || []).map(pr => {
            const { clienteDocumento, ...resto } = pr;
            resto.clienteObj = datos.clientes.find(c => c.numero_documento === clienteDocumento) || null;
            return resto;
        });
        // Las órdenes de compra y los presupuestos de proveedor guardan el documento del proveedor para
        // volver a enlazar la MISMA instancia tras recargar (mismo patrón que clienteDocumento).
        datos.ordenesCompra = (datos.ordenesCompra || []).map(oc => {
            const { proveedorDocumento, ...resto } = oc;
            resto.proveedorObj = datos.proveedores.find(p => p.numero_documento === proveedorDocumento) || null;
            return resto;
        });
        datos.presupuestosProveedor = (datos.presupuestosProveedor || []).map(pr => {
            const { proveedorDocumento, ...resto } = pr;
            resto.proveedorObj = datos.proveedores.find(p => p.numero_documento === proveedorDocumento) || null;
            return resto;
        });
        datos.pedidosMateriaPrima = datos.pedidosMateriaPrima || [];
        // Completa presupuestos ya guardados en la sesión que no tengan empleado asignado.
        datos.presupuestosProveedor.forEach((pr, indice) => {
            if (!pr.empleado) pr.empleado = datos.empleados[indice % datos.empleados.length]?.nombreMostrado || datos.empleados[indice % datos.empleados.length]?.nombre || '-';
            pr.destino = pr.destino || (pr.tipo === 'Maquinaria' ? 'Maquinaria' : 'Materia Prima');
            delete pr.tipo;
        });
        datos.comprobantesCompraProveedor = (datos.comprobantesCompraProveedor || []).map(c => { const { proveedorDocumento, ...resto } = c; const documento = proveedorDocumento || resto.proveedorObj?.numero_documento; resto.proveedorObj = datos.proveedores.find(p => p.numero_documento === documento) || null; return resto; });
        datos.comprobantesPagoProveedor = (datos.comprobantesPagoProveedor || []).map(c => {
            const { proveedorDocumento, ...resto } = c;
            const documento = proveedorDocumento || resto.proveedorObj?.numero_documento;
            resto.proveedorObj = datos.proveedores.find(p => p.numero_documento === documento) || null;
            resto.condicion = resto.condicion || resto.estado || 'Vigente';
            delete resto.estado;
            return resto;
        });
        datos.remitos = (datos.remitos || []).map(r => {
            const { proveedorDocumento, ...resto } = r;
            resto.proveedorObj = datos.proveedores.find(p => p.numero_documento === proveedorDocumento) || null;
            return resto;
        });
        datos.maquinaria = datos.maquinaria || [];
        datos.productos = datos.productos && datos.productos.length ? datos.productos : crearDatosIniciales().productos;
        datos.materiasPrimas = datos.materiasPrimas && datos.materiasPrimas.length ? datos.materiasPrimas : crearDatosIniciales().materiasPrimas;
        // Las recetas guardadas con el formato anterior (sin versión ni ingredientes con cantidad) se reemplazan por las de ejemplo.
        const ejemplo = crearDatosIniciales();
        const recetasEjemplo = ejemplo.recetas;
        const detallesMigrados = [];
        datos.recetas = (datos.recetas && datos.recetas.length ? datos.recetas : recetasEjemplo)
            .map(r => r.version ? r : (recetasEjemplo.find(e => e.id_receta === r.id_receta) || r))
            .map(r => {
                // Formato anterior: cantidad_producida y los ingredientes dentro de la receta -> Detalle_Receta aparte.
                if (r.cantidad_a_producir === undefined) r.cantidad_a_producir = r.cantidad_producida;
                delete r.cantidad_producida;
                if (Object.prototype.hasOwnProperty.call(r, 'detalle')) {
                    (r.detalle || []).forEach(d => {
                        const mp = datos.materiasPrimas && datos.materiasPrimas.find(m => m.id_materia_prima === d.id_materia_prima);
                        detallesMigrados.push(new DetalleReceta(r.id_receta, d.id_materia_prima, d.id_unidad_medida || (mp ? mp.id_unidad_medida : 1), d.cantidad));
                    });
                    delete r.detalle;
                }
                return Object.setPrototypeOf(r, Receta.prototype);
            });
        datos.detallesReceta = (datos.detallesReceta || (detallesMigrados.length ? detallesMigrados : ejemplo.detallesReceta))
            .map(d => Object.setPrototypeOf(d, DetalleReceta.prototype));
        datos.ordenesProduccion = datos.ordenesProduccion || [];
        // Orden_Producción.id_receta: las órdenes guardadas antes lo toman de su (primera) línea de producto.
        datos.ordenesProduccion.forEach(o => { if (o.id_receta === undefined) o.id_receta = o.detalleProductos?.[0]?.id_receta ?? null; });
        datos.ordenesMantenimiento = datos.ordenesMantenimiento || [];
        datos.cajaDiaria = datos.cajaDiaria || 0;
        datos.contadores = datos.contadores || crearDatosIniciales().contadores;
        datos.contadores.presupuesto = datos.contadores.presupuesto || 1;
        datos.contadores.presupuestoProveedor = datos.contadores.presupuestoProveedor || 1;
        datos.contadores.presupuestoProveedor = Math.max(datos.contadores.presupuestoProveedor, ...datos.presupuestosProveedor.map(pr => (Number(pr.id_presupuesto_proveedor) || 0) + 1));
        datos.contadores.pedidoMateriaPrima = Math.max(datos.contadores.pedidoMateriaPrima || 1, ...datos.pedidosMateriaPrima.map(p => (Number(p.id_pedido_materia_prima) || 0) + 1));
        datos.contadores.comprobanteCompraProveedor = datos.contadores.comprobanteCompraProveedor || 1;
        datos.contadores.comprobantePagoProveedor = datos.contadores.comprobantePagoProveedor || 1;
        datos.contadores.comprobanteCompraProveedor = Math.max(datos.contadores.comprobanteCompraProveedor, ...datos.comprobantesCompraProveedor.map(c => (Number(c.id) || 0) + 1));
        datos.contadores.comprobantePagoProveedor = Math.max(datos.contadores.comprobantePagoProveedor, ...datos.comprobantesPagoProveedor.map(c => (Number(c.id) || 0) + 1));
        datos.contadores.comprobanteDevolucionCliente = Math.max(datos.contadores.comprobanteDevolucionCliente || 1, ...datos.comprobantesDevolucionCliente.map(c => (Number(c.idComprobanteDevolucionCliente) || 0) + 1));
        datos.contadores.ordenReposicionCliente = Math.max(datos.contadores.ordenReposicionCliente || 1, ...datos.ordenesReposicionCliente.map(o => (Number(o.idOrdenReposicionCliente) || 0) + 1));
        datos.contadores.remito = datos.contadores.remito || 1;
        datos.contadores.producto = datos.contadores.producto || (datos.productos.length + 1);
        datos.contadores.materiaPrima = datos.contadores.materiaPrima || (datos.materiasPrimas.length + 1);
        datos.contadores.receta = Math.max(datos.contadores.receta || 1, ...datos.recetas.map(r => r.id_receta + 1));
        return datos;
    } catch (e) {
        console.error('No se pudo leer la base de la sesión, se reinicia con datos de ejemplo.', e);
        return crearDatosIniciales();
    }
}

const DATOS = cargarDatos();

// Variables globales que usan todas las páginas (mismos nombres que antes, para no reescribir la lógica de cada módulo).
let listaClientes = DATOS.clientes;
let listaProveedores = DATOS.proveedores;
let listaEmpleados = DATOS.empleados;
let listaMaquinaria = DATOS.maquinaria;
let listaProductos = DATOS.productos;
let listaMateriasPrimas = DATOS.materiasPrimas;
listaMateriasPrimas.filter(mp => mp.clave_catalogo && mp.estado_activa).forEach(agregarMateriaPrimaAlCatalogoCompras);
let listaRecetas = DATOS.recetas;
let listaDetallesReceta = DATOS.detallesReceta;
let listaPedidos = DATOS.pedidos;
let listaPresupuestos = DATOS.presupuestos;
let listaComprobantesVenta = DATOS.comprobantesVenta;
let listaComprobantesPago = DATOS.comprobantesPago;
let listaComprobantesDevolucionCliente = DATOS.comprobantesDevolucionCliente || [];
let listaOrdenesReposicionCliente = DATOS.ordenesReposicionCliente || [];
let listaOrdenesProduccion = DATOS.ordenesProduccion;
let listaOrdenesMantenimiento = DATOS.ordenesMantenimiento;
let listaOrdenesCompra = DATOS.ordenesCompra;
let listaPresupuestosProveedor = DATOS.presupuestosProveedor;
let listaPedidosMateriaPrima = DATOS.pedidosMateriaPrima || [];
let listaComprobantesCompraProveedor = DATOS.comprobantesCompraProveedor || [];
let listaComprobantesPagoProveedor = DATOS.comprobantesPagoProveedor || [];
let listaRemitos = DATOS.remitos;
let listaRemitosCliente = DATOS.remitosCliente || [];
let totalCajaAcumulado = DATOS.cajaDiaria;

let numReciboContador = DATOS.contadores.recibo;
let numOrdenCompraContador = DATOS.contadores.ordenCompra;
let numLoteContador = DATOS.contadores.lote;
let numPedidoContador = DATOS.contadores.pedido;
let numPedidoMateriaPrimaContador = DATOS.contadores.pedidoMateriaPrima || 1;
let numEmpleadoContador = DATOS.contadores.empleado;
let numMaquinariaContador = DATOS.contadores.maquinaria;
let numProductoContador = DATOS.contadores.producto;
let numMateriaPrimaContador = DATOS.contadores.materiaPrima;
let numRecetaContador = DATOS.contadores.receta;
let numOrdenMantContador = DATOS.contadores.ordenMant;
let numOrdenProduccionContador = DATOS.contadores.ordenProduccion;
let numComprobanteVentaContador = DATOS.contadores.comprobanteVenta;
let numComprobantePagoContador = DATOS.contadores.comprobantePago;
let numComprobanteDevolucionClienteContador = DATOS.contadores.comprobanteDevolucionCliente || 1;
let numOrdenReposicionClienteContador = DATOS.contadores.ordenReposicionCliente || 1;
let numPresupuestoContador = DATOS.contadores.presupuesto;
let numPresupuestoProveedorContador = DATOS.contadores.presupuestoProveedor;
let numComprobanteCompraProveedorContador = DATOS.contadores.comprobanteCompraProveedor;
let numComprobantePagoProveedorContador = DATOS.contadores.comprobantePagoProveedor;
let numRemitoContador = DATOS.contadores.remito;
let numRemitoClienteContador = DATOS.contadores.remitoCliente || (listaRemitosCliente.length + 1);

function guardarDatos() {
    const serializado = {
        comprobantesProveedorDemoInicializados: true,
        tablasSistema: serializarTablasSistema(),
        clientes: listaClientes,
        proveedores: listaProveedores,
        empleados: listaEmpleados,
        maquinaria: listaMaquinaria,
        productos: listaProductos,
        materiasPrimas: listaMateriasPrimas,
        recetas: listaRecetas,
        detallesReceta: listaDetallesReceta,
        ordenesProduccion: listaOrdenesProduccion,
        ordenesMantenimiento: listaOrdenesMantenimiento,
        cajaDiaria: totalCajaAcumulado,
        contadores: {
            recibo: numReciboContador, ordenCompra: numOrdenCompraContador, lote: numLoteContador,
            pedido: numPedidoContador, empleado: numEmpleadoContador, maquinaria: numMaquinariaContador,
            ordenMant: numOrdenMantContador, ordenProduccion: numOrdenProduccionContador,
            comprobanteVenta: numComprobanteVentaContador, comprobantePago: numComprobantePagoContador,
            comprobanteDevolucionCliente: numComprobanteDevolucionClienteContador,
            ordenReposicionCliente: numOrdenReposicionClienteContador,
            presupuesto: numPresupuestoContador, presupuestoProveedor: numPresupuestoProveedorContador,
            comprobanteCompraProveedor: numComprobanteCompraProveedorContador, comprobantePagoProveedor: numComprobantePagoProveedorContador,
            pedidoMateriaPrima: numPedidoMateriaPrimaContador,
            remito: numRemitoContador, remitoCliente: numRemitoClienteContador, producto: numProductoContador, materiaPrima: numMateriaPrimaContador,
            receta: numRecetaContador
        },
        ordenesCompra: listaOrdenesCompra.map(oc => {
            const { proveedorObj, ...resto } = oc;
            return { ...resto, proveedorDocumento: proveedorObj ? proveedorObj.numero_documento : null };
        }),
        presupuestosProveedor: listaPresupuestosProveedor.map(pr => {
            const { proveedorObj, ...resto } = pr;
            return { ...resto, proveedorDocumento: proveedorObj ? proveedorObj.numero_documento : null };
        }),
        pedidosMateriaPrima: listaPedidosMateriaPrima,
        comprobantesCompraProveedor: listaComprobantesCompraProveedor.map(c => { const { proveedorObj, ...resto } = c; return { ...resto, proveedorDocumento: proveedorObj ? proveedorObj.numero_documento : null }; }),
        comprobantesPagoProveedor: listaComprobantesPagoProveedor.map(c => { const { proveedorObj, ...resto } = c; return { ...resto, proveedorDocumento: proveedorObj ? proveedorObj.numero_documento : null }; }),
        remitos: listaRemitos.map(r => {
            const { proveedorObj, ...resto } = r;
            return { ...resto, proveedorDocumento: proveedorObj ? proveedorObj.numero_documento : null };
        }),
        remitosCliente: listaRemitosCliente,
        pedidos: listaPedidos.map(p => {
            const { clienteObj, ...resto } = p;
            return { ...resto, clienteDocumento: clienteObj ? clienteObj.numero_documento : null };
        }),
        presupuestos: listaPresupuestos.map(pr => {
            const { clienteObj, ...resto } = pr;
            return { ...resto, clienteDocumento: clienteObj ? clienteObj.numero_documento : null };
        }),
        comprobantesVenta: listaComprobantesVenta.map(cv => {
            const { clienteObj, ...resto } = cv;
            return { ...resto, clienteDocumento: clienteObj ? clienteObj.numero_documento : null };
        }),
        comprobantesPago: listaComprobantesPago.map(cp => {
            const { clienteObj, ...resto } = cp;
            return { ...resto, clienteDocumento: clienteObj ? clienteObj.numero_documento : null };
        }),
        comprobantesDevolucionCliente: listaComprobantesDevolucionCliente.map(c => {
            const { clienteObj, ...resto } = c;
            return { ...resto, clienteDocumento: clienteObj ? clienteObj.numero_documento : c.idCliente };
        }),
        ordenesReposicionCliente: listaOrdenesReposicionCliente
    };
    try {
        sessionStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(serializado));
        return true;
    } catch (e) {
        alert('No se pudieron guardar los datos: se llenó el espacio disponible de la sesión (los archivos adjuntos ocupan lugar). Probá con un archivo más liviano.');
        return false;
    }
}

// ---------- Archivos adjuntos (presupuestos de proveedor, remitos y comprobantes de proveedor) ----------
// Se guardan dentro de los datos de la sesión como data URL, por eso se limita el tamaño.
const TAMANIO_MAXIMO_ADJUNTO = 1024 * 1024;

function leerArchivoAdjunto(archivo, soloPdf = false) {
    return new Promise((resolve, reject) => {
        const esPdf = archivo.type === 'application/pdf';
        if (soloPdf ? !esPdf : !(esPdf || archivo.type.startsWith('image/'))) {
            return reject(new Error(soloPdf ? 'El archivo debe ser un PDF.' : 'El archivo debe ser un PDF o una imagen.'));
        }
        if (archivo.size > TAMANIO_MAXIMO_ADJUNTO) return reject(new Error('El archivo supera el máximo de 1 MB.'));
        const lector = new FileReader();
        lector.onload = () => resolve({ nombre: archivo.name, tipo: archivo.type, datos: lector.result });
        lector.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        lector.readAsDataURL(archivo);
    });
}

// Los navegadores no abren data URLs en una pestaña nueva: se convierte a un Blob temporal.
function abrirArchivoAdjunto(adjunto) {
    if (!adjunto) return;
    fetch(adjunto.datos).then(r => r.blob()).then(blob => window.open(URL.createObjectURL(blob), '_blank'));
}

// ==========================================
// UTILIDADES GEOGRÁFICAS COMPARTIDAS (Clientes / Proveedores / Empleados)
// ==========================================
function inicializarCombosUbicacion() {
    const prefijos = ['cli', 'prov', 'emp', 'mcli', 'mprov', 'pedEntrega'];
    prefijos.forEach(prefijo => {
        const selectProv = document.getElementById(`${prefijo}-provincia`);
        if (selectProv) {
            selectProv.innerHTML = '<option value="" disabled selected>Seleccioná una provincia</option>';
            dbProvincias.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.id_provincia;
                opt.innerText = p.nombre;
                selectProv.appendChild(opt);
            });
        }
    });
}

function cargarLocalidadesCascada(prefijo) {
    const idProv = parseInt(document.getElementById(`${prefijo}-provincia`).value);
    const selectLoc = document.getElementById(`${prefijo}-localidad`);
    const selectCalle = document.getElementById(`${prefijo}-calle`);

    selectLoc.innerHTML = '<option value="" disabled selected>Seleccioná una localidad</option>';
    selectCalle.innerHTML = '<option value="" disabled selected>Seleccioná una calle</option>';
    selectCalle.disabled = true;

    if (!idProv) {
        selectLoc.disabled = true;
        return;
    }

    const locsFiltradas = dbLocalidades.filter(l => l.id_provincia === idProv);
    locsFiltradas.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.id_localidad;
        opt.innerText = l.nombre;
        selectLoc.appendChild(opt);
    });
    selectLoc.disabled = false;
}

function cargarCallesCascada(prefijo) {
    const idLoc = parseInt(document.getElementById(`${prefijo}-localidad`).value);
    const selectCalle = document.getElementById(`${prefijo}-calle`);

    selectCalle.innerHTML = '<option value="" disabled selected>Seleccioná una calle</option>';

    if (!idLoc) {
        selectCalle.disabled = true;
        return;
    }

    const callesFiltradas = dbCalles.filter(c => c.id_localidad === idLoc);
    callesFiltradas.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id_calle;
        opt.innerText = c.nombre;
        selectCalle.appendChild(opt);
    });
    selectCalle.disabled = false;
}

function obtenerCalleSeleccionada(prefijo) {
    const idCalle = parseInt(document.getElementById(`${prefijo}-calle`).value);
    return dbCalles.find(c => c.id_calle === idCalle) || null;
}

// El Código Postal depende directamente de la Calle elegida (no se tipea a mano): se autocompleta, de solo
// lectura, apenas se selecciona la calle. Usado en todos los formularios de alta/edición con domicilio.
function actualizarCodigoPostal(prefijo) {
    const campo = document.getElementById(`${prefijo}-cp`);
    if (!campo) return;
    const calle = obtenerCalleSeleccionada(prefijo);
    campo.value = calle ? calle.codigo_postal : '';
}

// Reconstruye la cascada Provincia -> Localidad -> Calle a partir de una calleObj guardada (usado al editar un registro existente).
function precargarUbicacionCascada(prefijo, calleObj) {
    if (!calleObj) return;
    const localidad = dbLocalidades.find(l => l.id_localidad === calleObj.id_localidad);
    if (!localidad) return;
    document.getElementById(`${prefijo}-provincia`).value = localidad.id_provincia;
    cargarLocalidadesCascada(prefijo);
    document.getElementById(`${prefijo}-localidad`).value = localidad.id_localidad;
    cargarCallesCascada(prefijo);
    document.getElementById(`${prefijo}-calle`).value = calleObj.id_calle;
    actualizarCodigoPostal(prefijo);
}

// ==========================================
// RENDERS COMPARTIDOS (alimentan tablas propias y selects de otras páginas)
// ==========================================
function renderizarClientesUI() {
    document.querySelectorAll('.select-cliente-dinamico').forEach(select => {
        select.innerHTML = '<option value="" disabled selected>Seleccioná un cliente</option>';
        listaClientes.forEach(cli => {
            const opt = document.createElement('option');
            opt.value = `${cli.nombreMostrado}|${cli.tipo_cliente}|${cli.nombreMostrado.toLowerCase().includes('hotel') ? 'hotel' : 'normal'}`;
            opt.innerText = `${cli.nombreMostrado} (${cli.tipo_cliente})`;
            select.appendChild(opt);
        });
        const optOtro = document.createElement('option');
        optOtro.value = 'OTRO';
        optOtro.innerText = '- Registrar o ingresar manualmente -';
        select.appendChild(optOtro);
    });
}

function renderizarProveedoresUI() {
    document.querySelectorAll('.select-proveedor-dinamico').forEach(select => {
        select.innerHTML = '';
        listaProveedores.forEach(prov => {
            const opt = document.createElement('option');
            opt.value = prov.nombreMostrado;
            opt.innerText = prov.nombreMostrado;
            select.appendChild(opt);
        });
    });
}

function renderizarEmpleadosUI() {
    ['mant-empleado'].forEach(selectId => {
        const select = document.getElementById(selectId);
        if (!select) return;
        select.innerHTML = '<option value="" disabled selected>Seleccioná un empleado</option>';
        listaEmpleados.forEach(emp => {
            const opt = document.createElement('option');
            opt.value = emp.nombreCompleto; opt.innerText = `${emp.nombreCompleto} (${emp.cargo})`;
            select.appendChild(opt);
        });
    });
}

// Los selects que leen de una tabla del sistema (data-tabla-parametrica="...") se arman al cargar cada página.
// data.js se incluye al final del <body>, así que el HTML ya está disponible acá.
poblarSelectsParametricos();
document.querySelectorAll('select[data-medios-pago]').forEach(select => {
    select.innerHTML = '<option value="" disabled selected>Elegí un medio de pago</option>' +
        MEDIOS_PAGO.filter(m => m.estado_activo !== false).map(m => `<option value="${m.id}">${m.nombre}</option>`).join('');
});
