import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';

/// Peticiones, quejas, reclamos y sugerencias del ciudadano (HU12).
class ServicioSolicitudes {
  ServicioSolicitudes._();
  static final ServicioSolicitudes instancia = ServicioSolicitudes._();

  SupabaseClient get _c => Supabase.instance.client;

  Future<void> crear({
    required String tipo,
    required String asunto,
    required String descripcion,
  }) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) throw const ExcepcionServicio('Inicia sesión para continuar.');
    try {
      await _c.from('citizen_requests').insert({
        'user_id': uid,
        'kind': tipo,
        'subject': asunto.trim(),
        'body': descripcion.trim(),
      });
    } catch (e) {
      throw UtilidadesServicio.traducir(e, accion: 'enviar tu solicitud');
    }
  }

  /// Solicitudes del usuario con sus respuestas (events kind=respuesta).
  Future<List<Solicitud>> obtenerMias() async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) return [];
    try {
      final filas = await _c
          .from('citizen_requests')
          .select()
          .eq('user_id', uid)
          .order('created_at', ascending: false);
      final lista = (filas as List).cast<Map<String, dynamic>>();
      if (lista.isEmpty) return [];

      final porSolicitud = <String, List<RespuestaSolicitud>>{};
      try {
        final eventos = await _c
            .from('citizen_request_events')
            .select()
            .inFilter('request_id', lista.map((f) => f['id'] as String).toList())
            .eq('kind', 'respuesta')
            .order('created_at', ascending: true);
        for (final e in (eventos as List).cast<Map<String, dynamic>>()) {
          porSolicitud
              .putIfAbsent(e['request_id'] as String, () => [])
              .add(RespuestaSolicitud.desdeJson(e));
        }
      } catch (_) {
        // Sin respuestas disponibles: se muestran las solicitudes igualmente.
      }

      return lista
          .map((f) => Solicitud.desdeJson(f, porSolicitud[f['id']] ?? const []))
          .toList();
    } catch (e) {
      throw UtilidadesServicio.traducir(e, accion: 'cargar tus solicitudes');
    }
  }
}
