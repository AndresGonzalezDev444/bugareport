// utils/anomalyDetector.js
// HU11 - Deteccion de anomalias en la actividad de BugaReport.
// Detecta sin bloquear automaticamente actividades legitimas:
//  1) Incrementos inusuales en la creacion de reportes (picos por hora o mismo sector/usuario)
//  2) Multiples intentos fallidos de autenticacion (admin o movil)
//  3) Patrones de solicitudes / errores anormales (rafagas en corto tiempo)

export function detectAnomalies({ incidents = [], logs = [], requests = [] }) {
  const now = Date.now();
  const hourMs = 3_600_000;
  const dayMs = 86_400_000;
  const findings = [];

  // 1) Picos inusuales en creacion de reportes
  const lastHourInc = incidents.filter(i => now - new Date(i.created_at).getTime() <= hourMs);
  const last24hInc  = incidents.filter(i => now - new Date(i.created_at).getTime() <= dayMs);
  const avgHourly   = last24hInc.length / 24;

  if (lastHourInc.length >= 6 && lastHourInc.length > Math.max(avgHourly * 2.5, 5)) {
    findings.push({
      kind: 'spike_reportes',
      severity: lastHourInc.length >= 12 ? 'alta' : 'media',
      detail: {
        resumen: `Incremento inusual: ${lastHourInc.length} reportes en la ultima hora (promedio horario 24h: ${avgHourly.toFixed(1)}).`,
        conteo_hora: lastHourInc.length,
        promedio_24h: Number(avgHourly.toFixed(2)),
      },
    });
  }

  // Rafaga desde un mismo user_id en la ultima hora (sin bloquear al ciudadano)
  const byUser = {};
  lastHourInc.forEach(i => {
    if (i.user_id) byUser[i.user_id] = (byUser[i.user_id] || 0) + 1;
  });
  Object.entries(byUser).forEach(([, count]) => {
    if (count >= 4) {
      findings.push({
        kind: 'spike_reportes',
        severity: 'media',
        detail: {
          resumen: `Un mismo usuario radico ${count} reportes en menos de 1 hora. Requiere revision administrativa (sin bloqueo automatico).`,
          conteo_usuario_hora: count,
        },
      });
    }
  });

  // 2) Multiples intentos fallidos de autenticacion (ultimos 30 min)
  const failedAuth = logs.filter(l =>
    l.operation === 'auth' &&
    now - new Date(l.created_at).getTime() <= 30 * 60_000
  );
  if (failedAuth.length >= 3) {
    findings.push({
      kind: 'auth_fallida',
      severity: failedAuth.length >= 6 ? 'alta' : 'media',
      detail: {
        resumen: `${failedAuth.length} intentos fallidos de autenticacion detectados en los ultimos 30 minutos.`,
        intentos: failedAuth.length,
        fuentes: [...new Set(failedAuth.map(l => l.source))],
      },
    });
  }

  // 3) Patrones de solicitudes o errores anormales
  const recentErrors = logs.filter(l =>
    l.level === 'error' &&
    now - new Date(l.created_at).getTime() <= 15 * 60_000
  );
  if (recentErrors.length >= 5) {
    const byComp = {};
    recentErrors.forEach(e => { byComp[e.component || 'general'] = (byComp[e.component || 'general'] || 0) + 1; });
    findings.push({
      kind: 'solicitudes_anormales',
      severity: 'alta',
      detail: {
        resumen: `Rafaga de ${recentErrors.length} errores tecnicos en los ultimos 15 minutos.`,
        por_componente: byComp,
      },
    });
  }

  const recentReqs = requests.filter(r => now - new Date(r.created_at).getTime() <= hourMs);
  if (recentReqs.length >= 8) {
    findings.push({
      kind: 'solicitudes_anormales',
      severity: 'media',
      detail: {
        resumen: `Patron inusual: ${recentReqs.length} solicitudes ciudadanas recibidas en la ultima hora.`,
        conteo: recentReqs.length,
      },
    });
  }

  return findings;
}
