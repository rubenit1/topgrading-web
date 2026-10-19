/**
 * El commit que corre en este servidor. El despliegue lo consulta para saber que responde la
 * imagen nueva y no el contenedor anterior, que sigue atendiendo mientras el nuevo arranca.
 *
 * Sólo el hash del commit: ningún dato de configuración ni de entorno.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ sha: process.env.GIT_SHA ?? null });
}
