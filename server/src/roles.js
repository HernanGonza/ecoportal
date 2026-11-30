// Rol que viaja en el pase. Solo para sistemas con `rol_base` y con un adaptador que informe roles:
// sin fila en Personal se envía el rol base, así quitar la fila quita el permiso.
export async function rolPara(personal, empleado, sistema) {
  if (!sistema.rol_base || typeof personal.rol !== 'function') return undefined;
  return (await personal.rol(empleado, sistema.id)) ?? sistema.rol_base;
}
