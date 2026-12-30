
# Reglas de negocio

## Gastos

- Todo gasto pertenece a un usuario.
- El importe debe ser mayor a cero.
- Los tipos permitidos son Personal y Profesional.
- El proyecto solamente se guarda para gastos
  de tipo Profesional.
- Al cambiar el tipo, se reinicia la categoría.
- Si cambia a Personal, se limpia el proyecto.
- Las categorías personalizadas pueden agregarse
  desde el formulario.

## Compras en cuotas

- Solamente se crean al registrar un gasto nuevo.
- Cantidad permitida: entre 2 y 48.
- Cada cuota se guarda como una fila independiente.
- Todas comparten installment_group_id.
- El importe se distribuye en centavos.
- Las primeras cuotas reciben el centavo adicional
  cuando existe un resto.
- La suma de las cuotas debe coincidir exactamente
  con el importe original.
- Cada cuota impacta en su mes correspondiente.
- Si el día no existe en el mes destino, utilizar
  el último día válido de ese mes.
- Editar una cuota modifica solamente esa fila.
- Eliminar permite elegir entre una cuota o todo
  el grupo.

## Ingresos

- Todo ingreso pertenece a un usuario.
- El importe debe ser mayor a cero.
- Los ingresos tienen fecha, descripción, categoría,
  fuente y notas.

## Presupuestos

- Son mensuales.
- Se diferencian por Personal y Profesional.
- Existe un presupuesto por usuario, mes y tipo.
- Se guardan mediante upsert.
- El mes se representa con su primer día.
- El importe debe ser mayor a cero.

## Metas de ingresos

- Existe una meta por usuario y mes.
- El importe debe ser mayor a cero.
- Se puede editar y eliminar.

## Métricas

- expenseTotal suma los gastos filtrados.
- professionalTotal considera todo el mes.
- personalTotal considera todo el mes.
- Los presupuestos utilizan los totales mensuales
  sin aplicar los filtros de búsqueda.
- incomeTotal suma los ingresos filtrados.
- netTotal = incomeTotal - expenseTotal.
- La distribución por categoría muestra el top 4
  de los movimientos filtrados correspondientes.

No cambiar estas fórmulas sin autorización.

## Moneda

- Actualmente se permite ARS y EUR.
- El selector cambia el formato de visualización.
- No realiza conversiones de moneda.
- No interpretar el selector como un sistema
  multimoneda real.

## Persistencia

- Los datos financieros se guardan en Supabase.
- El tema, la moneda y las categorías se guardan en Supabase por usuario.
  Se conservan las copias locales anteriores para importar desde cada dispositivo.
- Mantener la separación por usuario.
- No reemplazar persistencia sin una migración
  expresamente aprobada.

## Autenticación

- Acceso mediante email y contraseña.
- No existe registro público.
- Las cuentas se crean desde Supabase.
- Recuperación mediante enlace.
- Cierre de sesión por inactividad de 24 horas.

## Seguridad de datos

- Las tablas utilizan RLS.
- Las operaciones deben limitarse al propietario.
- Mantener filtros por user_id en las consultas.
- No utilizar claves service_role en el navegador.

## Protección de funcionalidades existentes

Agregar servicios y mantenimientos no debe alterar
los cálculos, filtros, cuotas, presupuestos, metas,
preferencias ni datos financieros existentes.

## Ingresos de servicios

Cada servicio con «Registrar ingreso» activo y monto positivo genera
un único ingreso vinculado. Fecha e importe se sincronizan en ambos sentidos.
La eliminación requiere confirmación según las reglas de TRAZA_MODULE.md.
Los totales se calculan sobre ingresos, sin sumar el servicio por separado.

## Ingresos de mantenimientos

Cada mantenimiento realizado con «Registrar ingreso» activo e importe positivo
genera un ingreso independiente con el tipo de servicio como categoría. Se toma la fecha
de realización en Argentina. La fecha prevista no genera movimientos.
Editar el monto lo sincroniza en ambos sentidos. Editar la fecha contable
desde Finanzas conserva la fecha real del trabajo. Borrar el ingreso desde
Finanzas desactiva la casilla y conserva el mantenimiento y el monto.

## Clasificación de ingresos en el Excel mensual

Los ingresos vinculados a un servicio o mantenimiento son profesionales.
El resto son personales, independientemente de su categoría. La clasificación
se calcula al exportar y no modifica los registros de Finanzas.

## Categorías de ingresos de Traza

Al crear el ingreso se guarda el nombre del tipo de servicio como categoría.
El origen Servicio o Mantenimiento se muestra aparte con su icono.
Se conservan las categorías históricas y las ediciones manuales.

## Gestión de categorías

Configuración distingue ingresos y servicios, gastos personales y gastos profesionales.
Renombrar exige confirmación y actualiza los movimientos de ese grupo que coincidan
por nombre, ignorando mayúsculas y espacios exteriores. Los tipos de servicio
vinculados conservan su identificador. No se modifican importes, fechas ni cuotas.
Desactivar oculta la opción en registros nuevos. Mantiene su historial y permite
conservar la categoría al editar un movimiento anterior. No se eliminan categorías.

Reactivar vuelve a habilitar la categoría para nuevas altas y, en Ingresos,
su tipo de servicio asociado, sin modificar movimientos históricos.
